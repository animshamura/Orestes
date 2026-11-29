// Package orders creates, lists and cancels a signed-in user's orders.
package orders

import (
	"context"
	"net/http"
	"sort"
	"strconv"
	"strings"
	"time"

	"github.com/jackc/pgx/v5/pgxpool"

	"github.com/cloudlens/cloud-native-ecommerce/internal/auth"
	"github.com/cloudlens/cloud-native-ecommerce/internal/shared/httpx"
)

type Publisher interface {
	Publish(ctx context.Context, key string, v any)
}

type Handler struct {
	DB     *pgxpool.Pool
	Events Publisher // optional
}

type itemReq struct {
	ProductID int `json:"product_id"`
	Qty       int `json:"qty"`
}

type createReq struct {
	Promo string    `json:"promo"`
	Items []itemReq `json:"items"`
}

type Item struct {
	ID         int    `json:"id"`
	Name       string `json:"name"`
	Qty        int    `json:"qty"`
	PriceCents int    `json:"price_cents"`
}

type Order struct {
	ID            int       `json:"id"`
	Status        string    `json:"status"`
	TotalCents    int       `json:"total_cents"`
	DiscountCents int       `json:"discount_cents"`
	ShippingCents int       `json:"shipping_cents"`
	CreatedAt     time.Time `json:"created_at"`
	Items         []Item    `json:"items"`
}

// Create godoc
// @Summary Place an order (prices are computed server-side)
// @Tags orders
// @Security BearerAuth
// @Accept json
// @Produce json
// @Success 201 {object} Order
// @Failure 400,401 {object} map[string]string
// @Router /api/v1/orders [post]
func (h *Handler) Create(w http.ResponseWriter, r *http.Request) {
	ctx := r.Context()
	uid, ok := auth.UserID(ctx)
	if !ok {
		httpx.Error(w, http.StatusUnauthorized, "sign in required")
		return
	}
	var req createReq
	if err := httpx.Decode(r, &req); err != nil {
		httpx.Error(w, http.StatusBadRequest, "invalid request body")
		return
	}
	qty := map[int32]int{}
	for _, it := range req.Items {
		if it.ProductID <= 0 || it.Qty < 1 || it.Qty > 99 {
			httpx.Error(w, http.StatusBadRequest, "each item needs a product_id and a qty from 1 to 99")
			return
		}
		qty[int32(it.ProductID)] += it.Qty
		if qty[int32(it.ProductID)] > 99 {
			httpx.Error(w, http.StatusBadRequest, "at most 99 of one product per order")
			return
		}
	}
	if len(qty) == 0 || len(qty) > 50 {
		httpx.Error(w, http.StatusBadRequest, "an order needs 1 to 50 different items")
		return
	}
	ids := make([]int32, 0, len(qty))
	for id := range qty {
		ids = append(ids, id)
	}

	rows, err := h.DB.Query(ctx, `SELECT id, name, price_cents FROM products WHERE id = ANY($1)`, ids)
	if err != nil {
		httpx.Error(w, http.StatusInternalServerError, "could not place order")
		return
	}
	defer rows.Close()
	items := make([]Item, 0, len(ids))
	subtotal := 0
	for rows.Next() {
		var it Item
		if err := rows.Scan(&it.ID, &it.Name, &it.PriceCents); err != nil {
			httpx.Error(w, http.StatusInternalServerError, "could not place order")
			return
		}
		it.Qty = qty[int32(it.ID)]
		subtotal += it.Qty * it.PriceCents
		items = append(items, it)
	}
	rows.Close()
	if rows.Err() != nil {
		httpx.Error(w, http.StatusInternalServerError, "could not place order")
		return
	}
	if len(items) != len(ids) {
		httpx.Error(w, http.StatusBadRequest, "unknown product in order")
		return
	}
	sort.Slice(items, func(i, j int) bool { return items[i].ID < items[j].ID })

	promo := strings.ToUpper(strings.TrimSpace(req.Promo))
	price, ok := Calculate(subtotal, promo)
	if !ok {
		httpx.Error(w, http.StatusBadRequest, "invalid promo code")
		return
	}

	tx, err := h.DB.Begin(ctx)
	if err != nil {
		httpx.Error(w, http.StatusInternalServerError, "could not place order")
		return
	}
	defer func() { _ = tx.Rollback(ctx) }()
	o := Order{Status: "pending", TotalCents: price.Total, DiscountCents: price.Discount, ShippingCents: price.Shipping, Items: items}
	err = tx.QueryRow(ctx,
		`INSERT INTO orders (user_id, status, total_cents, discount_cents, shipping_cents, promo_code)
		 VALUES ($1, 'pending', $2, $3, $4, NULLIF($5::text, '')) RETURNING id, created_at`,
		uid, price.Total, price.Discount, price.Shipping, promo).Scan(&o.ID, &o.CreatedAt)
	if err != nil {
		httpx.Error(w, http.StatusInternalServerError, "could not place order")
		return
	}
	for _, it := range items {
		if _, err := tx.Exec(ctx,
			`INSERT INTO order_items (order_id, product_id, name, qty, price_cents) VALUES ($1, $2, $3, $4, $5)`,
			o.ID, it.ID, it.Name, it.Qty, it.PriceCents); err != nil {
			httpx.Error(w, http.StatusInternalServerError, "could not place order")
			return
		}
	}
	if err := tx.Commit(ctx); err != nil {
		httpx.Error(w, http.StatusInternalServerError, "could not place order")
		return
	}
	if h.Events != nil {
		h.Events.Publish(ctx, strconv.Itoa(o.ID), map[string]any{"event": "order.created", "order_id": o.ID, "user_id": uid, "total_cents": o.TotalCents})
	}
	httpx.JSON(w, http.StatusCreated, o)
}

// List godoc
// @Summary List the signed-in user's orders
// @Tags orders
// @Security BearerAuth
// @Produce json
// @Success 200 {array} Order
// @Router /api/v1/orders [get]
func (h *Handler) List(w http.ResponseWriter, r *http.Request) {
	ctx := r.Context()
	uid, ok := auth.UserID(ctx)
	if !ok {
		httpx.Error(w, http.StatusUnauthorized, "sign in required")
		return
	}
	rows, err := h.DB.Query(ctx,
		`SELECT id, status, total_cents, discount_cents, shipping_cents, created_at
		 FROM orders WHERE user_id = $1 ORDER BY id DESC LIMIT 100`, uid)
	if err != nil {
		httpx.Error(w, http.StatusInternalServerError, "could not load orders")
		return
	}
	defer rows.Close()
	out := []Order{}
	idx := map[int]int{}
	var ids []int32
	for rows.Next() {
		o := Order{Items: []Item{}}
		if err := rows.Scan(&o.ID, &o.Status, &o.TotalCents, &o.DiscountCents, &o.ShippingCents, &o.CreatedAt); err != nil {
			httpx.Error(w, http.StatusInternalServerError, "could not load orders")
			return
		}
		idx[o.ID] = len(out)
		ids = append(ids, int32(o.ID))
		out = append(out, o)
	}
	rows.Close()
	if rows.Err() != nil {
		httpx.Error(w, http.StatusInternalServerError, "could not load orders")
		return
	}
	if len(ids) > 0 {
		ir, err := h.DB.Query(ctx, `SELECT order_id, product_id, name, qty, price_cents FROM order_items WHERE order_id = ANY($1) ORDER BY id`, ids)
		if err != nil {
			httpx.Error(w, http.StatusInternalServerError, "could not load orders")
			return
		}
		defer ir.Close()
		for ir.Next() {
			var oid int
			var it Item
			if err := ir.Scan(&oid, &it.ID, &it.Name, &it.Qty, &it.PriceCents); err != nil {
				httpx.Error(w, http.StatusInternalServerError, "could not load orders")
				return
			}
			out[idx[oid]].Items = append(out[idx[oid]].Items, it)
		}
	}
	httpx.JSON(w, http.StatusOK, out)
}

// Cancel godoc
// @Summary Cancel a pending order
// @Tags orders
// @Security BearerAuth
// @Param id path int true "Order id"
// @Success 200 {object} map[string]any
// @Failure 404 {object} map[string]string
// @Router /api/v1/orders/{id}/cancel [post]
func (h *Handler) Cancel(w http.ResponseWriter, r *http.Request) {
	uid, ok := auth.UserID(r.Context())
	if !ok {
		httpx.Error(w, http.StatusUnauthorized, "sign in required")
		return
	}
	id, err := strconv.Atoi(r.PathValue("id"))
	if err != nil || id <= 0 {
		httpx.Error(w, http.StatusBadRequest, "invalid order id")
		return
	}
	tag, err := h.DB.Exec(r.Context(),
		`UPDATE orders SET status = 'cancelled' WHERE id = $1 AND user_id = $2 AND status = 'pending'`, id, uid)
	if err != nil {
		httpx.Error(w, http.StatusInternalServerError, "could not cancel order")
		return
	}
	if tag.RowsAffected() == 0 {
		httpx.Error(w, http.StatusNotFound, "pending order not found")
		return
	}
	httpx.JSON(w, http.StatusOK, map[string]any{"id": id, "status": "cancelled"})
}

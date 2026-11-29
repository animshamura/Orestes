// Package catalog serves the product list, cached in Redis when available.
package catalog

import (
	"encoding/json"
	"net/http"
	"time"

	"github.com/jackc/pgx/v5/pgxpool"
	"github.com/redis/go-redis/v9"

	"github.com/cloudlens/cloud-native-ecommerce/internal/shared/httpx"
)

type Product struct {
	ID         int    `json:"id"`
	Name       string `json:"name"`
	Category   string `json:"category"`
	PriceCents int    `json:"price_cents"`
	Hue        int    `json:"hue"`
	Blurb      string `json:"blurb"`
}

type Handler struct {
	DB    *pgxpool.Pool
	Cache *redis.Client // optional
}

const cacheKey = "products:v1"

// List godoc
// @Summary List products
// @Tags catalog
// @Produce json
// @Success 200 {array} Product
// @Router /api/v1/products [get]
func (h *Handler) List(w http.ResponseWriter, r *http.Request) {
	ctx := r.Context()
	if h.Cache != nil {
		if b, err := h.Cache.Get(ctx, cacheKey).Bytes(); err == nil {
			w.Header().Set("Content-Type", "application/json")
			w.Header().Set("X-Cache", "HIT")
			_, _ = w.Write(b)
			return
		}
	}
	rows, err := h.DB.Query(ctx, `SELECT id, name, category, price_cents, hue, blurb FROM products ORDER BY id`)
	if err != nil {
		httpx.Error(w, http.StatusInternalServerError, "could not load products")
		return
	}
	defer rows.Close()
	out := []Product{}
	for rows.Next() {
		var p Product
		if err := rows.Scan(&p.ID, &p.Name, &p.Category, &p.PriceCents, &p.Hue, &p.Blurb); err != nil {
			httpx.Error(w, http.StatusInternalServerError, "could not load products")
			return
		}
		out = append(out, p)
	}
	if rows.Err() != nil {
		httpx.Error(w, http.StatusInternalServerError, "could not load products")
		return
	}
	b, _ := json.Marshal(out)
	if h.Cache != nil {
		_ = h.Cache.Set(ctx, cacheKey, b, time.Minute).Err()
	}
	w.Header().Set("Content-Type", "application/json")
	w.Header().Set("X-Cache", "MISS")
	_, _ = w.Write(b)
}

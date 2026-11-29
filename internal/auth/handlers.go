package auth

import (
	"errors"
	"net/http"
	"net/mail"
	"strings"
	"time"

	"github.com/jackc/pgx/v5"
	"github.com/jackc/pgx/v5/pgconn"
	"github.com/jackc/pgx/v5/pgxpool"
	"golang.org/x/crypto/bcrypt"

	"github.com/cloudlens/cloud-native-ecommerce/internal/shared/httpx"
)

type Handler struct {
	DB     *pgxpool.Pool
	Secret []byte
	TTL    time.Duration
}

type credentials struct {
	Email    string `json:"email"`
	Password string `json:"password"`
}

type user struct {
	ID    int    `json:"id"`
	Email string `json:"email"`
}

func validate(c *credentials) string {
	c.Email = strings.ToLower(strings.TrimSpace(c.Email))
	if a, err := mail.ParseAddress(c.Email); err != nil || a.Address != c.Email || len(c.Email) > 254 {
		return "a valid email is required"
	}
	if len(c.Password) < 8 || len(c.Password) > 72 {
		return "password must be 8 to 72 characters"
	}
	return ""
}

func (h *Handler) respond(w http.ResponseWriter, status, id int, email string) {
	ttl := h.TTL
	if ttl == 0 {
		ttl = 24 * time.Hour
	}
	tok := Sign(h.Secret, Claims{Sub: id, Email: email, Exp: time.Now().Add(ttl).Unix()})
	httpx.JSON(w, status, map[string]any{"token": tok, "user": user{ID: id, Email: email}})
}

// Register godoc
// @Summary Create an account
// @Tags auth
// @Accept json
// @Produce json
// @Success 201 {object} map[string]any
// @Failure 400,409 {object} map[string]string
// @Router /api/v1/auth/register [post]
func (h *Handler) Register(w http.ResponseWriter, r *http.Request) {
	var c credentials
	if err := httpx.Decode(r, &c); err != nil {
		httpx.Error(w, http.StatusBadRequest, "invalid request body")
		return
	}
	if msg := validate(&c); msg != "" {
		httpx.Error(w, http.StatusBadRequest, msg)
		return
	}
	hash, err := bcrypt.GenerateFromPassword([]byte(c.Password), bcrypt.DefaultCost)
	if err != nil {
		httpx.Error(w, http.StatusInternalServerError, "could not create account")
		return
	}
	var id int
	err = h.DB.QueryRow(r.Context(),
		`INSERT INTO users (email, password_hash) VALUES ($1, $2) RETURNING id`, c.Email, string(hash)).Scan(&id)
	var pgErr *pgconn.PgError
	switch {
	case errors.As(err, &pgErr) && pgErr.Code == "23505":
		httpx.Error(w, http.StatusConflict, "email already registered")
	case err != nil:
		httpx.Error(w, http.StatusInternalServerError, "could not create account")
	default:
		h.respond(w, http.StatusCreated, id, c.Email)
	}
}

// Login godoc
// @Summary Sign in and receive a JWT
// @Tags auth
// @Accept json
// @Produce json
// @Success 200 {object} map[string]any
// @Failure 400,401 {object} map[string]string
// @Router /api/v1/auth/login [post]
func (h *Handler) Login(w http.ResponseWriter, r *http.Request) {
	var c credentials
	if err := httpx.Decode(r, &c); err != nil {
		httpx.Error(w, http.StatusBadRequest, "invalid request body")
		return
	}
	if msg := validate(&c); msg != "" {
		httpx.Error(w, http.StatusBadRequest, msg)
		return
	}
	var id int
	var hash string
	err := h.DB.QueryRow(r.Context(), `SELECT id, password_hash FROM users WHERE email = $1`, c.Email).Scan(&id, &hash)
	if errors.Is(err, pgx.ErrNoRows) || (err == nil && bcrypt.CompareHashAndPassword([]byte(hash), []byte(c.Password)) != nil) {
		httpx.Error(w, http.StatusUnauthorized, "invalid email or password")
		return
	}
	if err != nil {
		httpx.Error(w, http.StatusInternalServerError, "could not sign in")
		return
	}
	h.respond(w, http.StatusOK, id, c.Email)
}

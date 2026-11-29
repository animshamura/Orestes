package orders

import (
	"net/http"
	"net/http/httptest"
	"strings"
	"testing"
	"time"

	"github.com/stretchr/testify/assert"
	"github.com/stretchr/testify/require"

	"github.com/cloudlens/cloud-native-ecommerce/internal/auth"
)

func TestCalculate(t *testing.T) {
	cases := []struct {
		name     string
		subtotal int
		promo    string
		want     Price
		ok       bool
	}{
		{"empty cart", 0, "", Price{}, true},
		{"pays shipping under threshold", 10000, "", Price{10000, 0, 1500, 11500}, true},
		{"free shipping at threshold", 50000, "", Price{50000, 0, 0, 50000}, true},
		{"promo", 100000, "ORESTES10", Price{100000, 10000, 0, 90000}, true},
		{"unknown promo", 100000, "NOPE", Price{}, false},
	}
	for _, c := range cases {
		t.Run(c.name, func(t *testing.T) {
			got, ok := Calculate(c.subtotal, c.promo)
			assert.Equal(t, c.ok, ok)
			assert.Equal(t, c.want, got)
		})
	}
}

func TestCreateRequiresAuthAndValidInput(t *testing.T) {
	h := &Handler{} // nil DB: validation must fail before any query
	secret := []byte("s")
	handler := auth.Require(secret)(http.HandlerFunc(h.Create))
	token := auth.Sign(secret, auth.Claims{Sub: 1, Exp: time.Now().Add(time.Hour).Unix()})

	post := func(body, tok string) int {
		req := httptest.NewRequest(http.MethodPost, "/", strings.NewReader(body))
		if tok != "" {
			req.Header.Set("Authorization", "Bearer "+tok)
		}
		rec := httptest.NewRecorder()
		handler.ServeHTTP(rec, req)
		return rec.Code
	}
	require.Equal(t, http.StatusUnauthorized, post(`{}`, ""))
	assert.Equal(t, http.StatusBadRequest, post(`{"items":[]}`, token))
	assert.Equal(t, http.StatusBadRequest, post(`{"items":[{"product_id":1,"qty":0}]}`, token))
	assert.Equal(t, http.StatusBadRequest, post(`{"items":[{"product_id":1,"qty":100}]}`, token))
	assert.Equal(t, http.StatusBadRequest, post(`{"items":[{"product_id":1,"qty":1}],"extra":1}`, token))
}

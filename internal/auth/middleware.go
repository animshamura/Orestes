package auth

import (
	"context"
	"net/http"
	"strings"
	"time"

	"github.com/cloudlens/cloud-native-ecommerce/internal/shared/httpx"
)

type ctxKey struct{}

// Require rejects requests without a valid "Authorization: Bearer <jwt>" header.
func Require(secret []byte) func(http.Handler) http.Handler {
	return func(next http.Handler) http.Handler {
		return http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
			tok, ok := strings.CutPrefix(r.Header.Get("Authorization"), "Bearer ")
			if !ok {
				httpx.Error(w, http.StatusUnauthorized, "missing bearer token")
				return
			}
			c, err := Verify(secret, tok, time.Now())
			if err != nil {
				httpx.Error(w, http.StatusUnauthorized, "invalid or expired token")
				return
			}
			next.ServeHTTP(w, r.WithContext(context.WithValue(r.Context(), ctxKey{}, c)))
		})
	}
}

// UserID returns the authenticated user's id from the request context.
func UserID(ctx context.Context) (int, bool) {
	c, ok := ctx.Value(ctxKey{}).(Claims)
	return c.Sub, ok
}

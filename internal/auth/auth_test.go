package auth

import (
	"net/http"
	"net/http/httptest"
	"strings"
	"testing"
	"time"

	"github.com/stretchr/testify/assert"
	"github.com/stretchr/testify/require"
)

var secret = []byte("test-secret")

func TestSignVerify(t *testing.T) {
	now := time.Unix(1_000_000, 0)
	tok := Sign(secret, Claims{Sub: 7, Email: "a@b.co", Exp: now.Add(time.Hour).Unix()})

	c, err := Verify(secret, tok, now)
	require.NoError(t, err)
	assert.Equal(t, 7, c.Sub)

	_, err = Verify(secret, tok+"x", now)
	assert.ErrorIs(t, err, ErrInvalidToken, "tampered signature")
	_, err = Verify([]byte("other"), tok, now)
	assert.ErrorIs(t, err, ErrInvalidToken, "wrong secret")
	_, err = Verify(secret, tok, now.Add(2*time.Hour))
	assert.ErrorIs(t, err, ErrInvalidToken, "expired")
}

func TestRequire(t *testing.T) {
	var got int
	h := Require(secret)(http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
		got, _ = UserID(r.Context())
	}))

	rec := httptest.NewRecorder()
	h.ServeHTTP(rec, httptest.NewRequest(http.MethodGet, "/", nil))
	assert.Equal(t, http.StatusUnauthorized, rec.Code)

	req := httptest.NewRequest(http.MethodGet, "/", nil)
	req.Header.Set("Authorization", "Bearer "+Sign(secret, Claims{Sub: 42, Exp: time.Now().Add(time.Hour).Unix()}))
	rec = httptest.NewRecorder()
	h.ServeHTTP(rec, req)
	assert.Equal(t, http.StatusOK, rec.Code)
	assert.Equal(t, 42, got)
}

func TestRegisterValidation(t *testing.T) {
	h := &Handler{Secret: secret} // nil DB: validation must fail before any query
	cases := map[string]string{
		"bad json":       `{`,
		"unknown field":  `{"email":"a@b.co","password":"longenough","admin":true}`,
		"bad email":      `{"email":"nope","password":"longenough"}`,
		"short password": `{"email":"a@b.co","password":"short"}`,
	}
	for name, body := range cases {
		t.Run(name, func(t *testing.T) {
			rec := httptest.NewRecorder()
			h.Register(rec, httptest.NewRequest(http.MethodPost, "/", strings.NewReader(body)))
			assert.Equal(t, http.StatusBadRequest, rec.Code)
		})
	}
}

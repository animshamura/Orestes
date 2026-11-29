// Package auth implements registration, login and JWT (HS256) verification.
package auth

import (
	"crypto/hmac"
	"crypto/sha256"
	"encoding/base64"
	"encoding/json"
	"errors"
	"strings"
	"time"
)

type Claims struct {
	Sub   int    `json:"sub"`
	Email string `json:"email"`
	Exp   int64  `json:"exp"`
}

var ErrInvalidToken = errors.New("invalid token")

var enc = base64.RawURLEncoding

var header = enc.EncodeToString([]byte(`{"alg":"HS256","typ":"JWT"}`))

func mac(secret []byte, msg string) []byte {
	h := hmac.New(sha256.New, secret)
	h.Write([]byte(msg))
	return h.Sum(nil)
}

func Sign(secret []byte, c Claims) string {
	payload, _ := json.Marshal(c)
	msg := header + "." + enc.EncodeToString(payload)
	return msg + "." + enc.EncodeToString(mac(secret, msg))
}

func Verify(secret []byte, token string, now time.Time) (Claims, error) {
	parts := strings.Split(token, ".")
	if len(parts) != 3 || parts[0] != header {
		return Claims{}, ErrInvalidToken
	}
	sig, err := enc.DecodeString(parts[2])
	if err != nil || !hmac.Equal(sig, mac(secret, parts[0]+"."+parts[1])) {
		return Claims{}, ErrInvalidToken
	}
	raw, err := enc.DecodeString(parts[1])
	if err != nil {
		return Claims{}, ErrInvalidToken
	}
	var c Claims
	if err := json.Unmarshal(raw, &c); err != nil || c.Exp <= now.Unix() || c.Sub <= 0 {
		return Claims{}, ErrInvalidToken
	}
	return c, nil
}

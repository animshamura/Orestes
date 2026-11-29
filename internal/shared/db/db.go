package db

import (
	"context"
	"fmt"
	"net"
	"net/url"
	"os"
	"time"

	"github.com/jackc/pgx/v5/pgxpool"
	"go.uber.org/zap"

	"github.com/cloudlens/cloud-native-ecommerce/internal/shared/config"
)

// Connect opens a pgx pool and waits up to ~30s for PostgreSQL to accept connections.
func Connect(ctx context.Context, c *config.Config, log *zap.Logger) (*pgxpool.Pool, error) {
	ssl := os.Getenv("DATABASE_SSLMODE")
	if ssl == "" {
		ssl = "disable"
	}
	u := url.URL{
		Scheme:   "postgres",
		User:     url.UserPassword(c.Database.User, c.Database.Pass),
		Host:     net.JoinHostPort(c.Database.Host, c.Database.Port),
		Path:     "/" + c.Database.Name,
		RawQuery: "sslmode=" + url.QueryEscape(ssl),
	}
	pool, err := pgxpool.New(ctx, u.String())
	if err != nil {
		return nil, fmt.Errorf("create pool: %w", err)
	}
	var lastErr error
	for i := 1; i <= 30; i++ {
		pctx, cancel := context.WithTimeout(ctx, 2*time.Second)
		lastErr = pool.Ping(pctx)
		cancel()
		if lastErr == nil {
			return pool, nil
		}
		log.Info("waiting for database", zap.Int("attempt", i), zap.Error(lastErr))
		select {
		case <-ctx.Done():
			pool.Close()
			return nil, ctx.Err()
		case <-time.After(time.Second):
		}
	}
	pool.Close()
	return nil, fmt.Errorf("database not reachable: %w", lastErr)
}

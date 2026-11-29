package main

import (
	"context"
	"errors"
	"fmt"
	"net"
	"net/http"
	"os"
	"os/signal"
	"syscall"
	"time"

	"github.com/redis/go-redis/v9"
	"go.uber.org/zap"

	"github.com/cloudlens/cloud-native-ecommerce/internal/auth"
	"github.com/cloudlens/cloud-native-ecommerce/internal/catalog"
	"github.com/cloudlens/cloud-native-ecommerce/internal/gateway"
	"github.com/cloudlens/cloud-native-ecommerce/internal/orders"
	"github.com/cloudlens/cloud-native-ecommerce/internal/shared/config"
	"github.com/cloudlens/cloud-native-ecommerce/internal/shared/db"
	"github.com/cloudlens/cloud-native-ecommerce/internal/shared/events"
	"github.com/cloudlens/cloud-native-ecommerce/internal/shared/logging"
	"github.com/cloudlens/cloud-native-ecommerce/internal/shared/tracing"
	"github.com/cloudlens/cloud-native-ecommerce/pkg/httpserver"
)

// @title Orestes API Gateway
// @version 1.0
// @description A cloud-native e-commerce API gateway service
// @host localhost:8080
// @BasePath /
// @securityDefinitions.apikey BearerAuth
// @in header
// @name Authorization
func main() {
	cfg, err := config.Load()
	if err != nil {
		fmt.Fprintln(os.Stderr, "load config:", err)
		os.Exit(1)
	}
	logger := logging.NewLogger(cfg.App.Env)
	defer func() { _ = logger.Sync() }()

	if cfg.App.Env == "production" && cfg.Auth.JWTSecret == config.DefaultJWTSecret {
		logger.Fatal("JWT_SECRET must be set when APP_ENV=production")
	}

	ctx, cancel := context.WithCancel(context.Background())
	defer cancel()

	shutdownTracing := func(context.Context) error { return nil }
	if os.Getenv("OTEL_EXPORTER_OTLP_ENDPOINT") != "" {
		if sd, err := tracing.Init(ctx, cfg.App.Name); err != nil {
			logger.Warn("tracing disabled", zap.Error(err))
		} else {
			shutdownTracing = sd
		}
	}

	pool, err := db.Connect(ctx, cfg, logger)
	if err != nil {
		logger.Fatal("database", zap.Error(err))
	}
	defer pool.Close()

	rdb := redis.NewClient(&redis.Options{
		Addr:         net.JoinHostPort(cfg.Redis.Host, cfg.Redis.Port),
		DialTimeout:  500 * time.Millisecond,
		ReadTimeout:  500 * time.Millisecond,
		WriteTimeout: 500 * time.Millisecond,
	})
	defer func() { _ = rdb.Close() }()

	pub := events.New(cfg.Kafka.Brokers, "orders.created", logger)
	defer func() { _ = pub.Close() }()

	secret := []byte(cfg.Auth.JWTSecret)
	authH := &auth.Handler{DB: pool, Secret: secret}
	catalogH := &catalog.Handler{DB: pool, Cache: rdb}
	orderH := &orders.Handler{DB: pool, Events: pub}
	authLimit := gateway.RateLimit(10.0/60, 10) // 10 sign-in/sign-up attempts per minute per client
	require := auth.Require(secret)

	routes := func(mux *http.ServeMux) {
		// Readiness now reflects the database.
		mux.HandleFunc("GET /health/ready", func(w http.ResponseWriter, r *http.Request) {
			c, cancel := context.WithTimeout(r.Context(), 2*time.Second)
			defer cancel()
			if err := pool.Ping(c); err != nil {
				http.Error(w, "database unavailable", http.StatusServiceUnavailable)
				return
			}
			_, _ = w.Write([]byte("ready"))
		})
		mux.Handle("POST /api/v1/auth/register", authLimit(http.HandlerFunc(authH.Register)))
		mux.Handle("POST /api/v1/auth/login", authLimit(http.HandlerFunc(authH.Login)))
		mux.HandleFunc("GET /api/v1/products", catalogH.List)
		mux.Handle("POST /api/v1/orders", require(http.HandlerFunc(orderH.Create)))
		mux.Handle("GET /api/v1/orders", require(http.HandlerFunc(orderH.List)))
		mux.Handle("POST /api/v1/orders/{id}/cancel", require(http.HandlerFunc(orderH.Cancel)))
	}

	srv := httpserver.New(gateway.NewRouter(routes), httpserver.Config{Host: cfg.HTTP.Host, Port: cfg.HTTP.Port}, logger)

	errCh := make(chan error, 1)
	go func() { errCh <- srv.Start() }()

	stop := make(chan os.Signal, 1)
	signal.Notify(stop, syscall.SIGINT, syscall.SIGTERM)

	select {
	case err := <-errCh:
		if err != nil && !errors.Is(err, http.ErrServerClosed) {
			logger.Fatal("http server failed", zap.Error(err))
		}
	case sig := <-stop:
		logger.Info("shutting down", zap.String("signal", sig.String()))
		sctx, scancel := context.WithTimeout(context.Background(), 10*time.Second)
		defer scancel()
		if err := srv.Stop(sctx); err != nil {
			logger.Error("graceful shutdown failed", zap.Error(err))
		}
		_ = shutdownTracing(sctx)
	}
}

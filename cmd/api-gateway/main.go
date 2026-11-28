package main

import (
	"context"
	"errors"
	"fmt"
	"net/http"
	"os"
	"os/signal"
	"syscall"
	"time"

	"go.uber.org/zap"

	"github.com/cloudlens/cloud-native-ecommerce/internal/gateway"
	"github.com/cloudlens/cloud-native-ecommerce/internal/shared/config"
	"github.com/cloudlens/cloud-native-ecommerce/internal/shared/logging"
	"github.com/cloudlens/cloud-native-ecommerce/pkg/httpserver"
)

// @title CloudLens API Gateway
// @version 1.0
// @description A cloud-native e-commerce API gateway service
// @host localhost:8080
// @BasePath /
func main() {
	cfg, err := config.Load()
	if err != nil {
		fmt.Fprintln(os.Stderr, "load config:", err)
		os.Exit(1)
	}

	logger := logging.NewLogger(cfg.App.Env)
	defer func() { _ = logger.Sync() }()

	srv := httpserver.New(gateway.NewRouter(), httpserver.Config{
		Host: cfg.HTTP.Host,
		Port: cfg.HTTP.Port,
	}, logger)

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
		ctx, cancel := context.WithTimeout(context.Background(), 10*time.Second)
		defer cancel()
		if err := srv.Stop(ctx); err != nil {
			logger.Error("graceful shutdown failed", zap.Error(err))
		}
	}
}

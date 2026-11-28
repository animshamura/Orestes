# Orestes — Cloud Native Ecommerce Platform

A cloud-native e-commerce platform: a Go API gateway, a React storefront, and a full observability stack, all started with one `docker compose up`.

## Index

1. [Project overview](#1-project-overview)
2. [Features](#2-features)
3. [System architecture](#3-system-architecture)
4. [Technology stack](#4-technology-stack)
5. [Repository structure](#5-repository-structure)
6. [Quick start](#6-quick-start)
7. [Frontend](#7-frontend)
8. [Backend and API](#8-backend-and-api)
9. [Configuration](#9-configuration)
10. [Observability](#10-observability)
11. [Demo screenshots](#11-demo-screenshots)
12. [Development workflow](#12-development-workflow)
13. [Troubleshooting](#13-troubleshooting)
14. [Roadmap](#14-roadmap)
15. [Contributing](#15-contributing)

---

## 1. Project overview

Orestes is built as a modular microservice platform. This milestone delivers the foundation:

- a Go **API gateway** with health checks, Prometheus metrics, OpenTelemetry request spans and Swagger docs
- a React + Vite **storefront** (shop, cart, checkout, orders, live gateway status)
- **infrastructure** for the services still to come: PostgreSQL, Redis and Kafka
- an **observability stack**: Prometheus, Grafana, Loki and Tempo

**Current status.** The gateway exposes health, metrics and docs endpoints only. Product, cart, order, auth and payment services are on the [roadmap](#14-roadmap). Until they exist, the storefront runs in *mock mode* (built-in catalog, orders saved in the browser) and switches to the gateway with one setting.

## 2. Features

**Storefront**
- Product catalog with category filters
- Search, sort by price or name, and a saved-items list (heart)
- Product detail popup with quantity picker
- Persistent cart with quantity controls, free-shipping progress bar and promo code (`ORESTES10`)
- Dark mode and add-to-cart notifications
- Checkout that creates an order (`pending`, total in cents, timestamp, matching the `orders` table)
- Order history with item details and order cancellation
- Live gateway status page: calls `/health/live`, `/health/ready`, `/` and `/metrics` every 5 seconds

**Platform**
- Liveness and readiness probes
- Prometheus metrics endpoint with an alert rule
- Tracing middleware (OpenTelemetry) and structured logging (Zap)
- Swagger / OpenAPI documentation
- Graceful shutdown, 12-factor configuration (Viper)
- SQL migrations applied automatically on first Postgres start

## 3. System architecture

```mermaid
flowchart LR
    U[Browser] -->|HTTP :5173| FE["Frontend<br/>nginx + React SPA"]
    FE -->|"/gw/* proxied"| GW["API Gateway<br/>Go, :8080"]

    GW -.->|planned| PG[("PostgreSQL<br/>:5432")]
    GW -.->|planned| RD[("Redis<br/>:6379")]
    GW -.->|planned| KF[["Kafka<br/>:9092"]]

    PR[Prometheus :9090] -->|scrape /metrics| GW
    GF[Grafana :3000] --> PR
    GF --> LK[Loki :3100]
    GF --> TP[Tempo :3200]
    GW -.->|OTLP traces, planned| TP
```

Solid lines are wired up today. Dashed lines are infrastructure that is running but not yet used by the gateway.

| Component | Role | Port |
| --- | --- | --- |
| Frontend (nginx) | Serves the SPA and proxies `/gw/*` to the gateway, so the browser never makes a cross-origin call | 5173 |
| API Gateway (Go) | Entry point for all API traffic, health, metrics, Swagger | 8080 |
| PostgreSQL 16 | System of record (`users`, `orders`) | 5432 |
| Redis 7 | Cache (reserved) | 6379 |
| Kafka (KRaft) | Event bus (reserved) | 9092 |
| Prometheus | Metrics scraping and alert rules | 9090 |
| Grafana | Dashboards (admin / admin) | 3000 |
| Loki / Tempo | Logs / traces | 3100 / 3200 |

**Request flow (status page).** Browser → `GET /gw/health/live` → nginx rewrites to `GET /health/live` → gateway tracing middleware → health handler → `200 ok`. The same path serves every future `/api/v1/*` call.

## 4. Technology stack

| Layer | Technology |
| --- | --- |
| Frontend | React 18, Vite 5, plain CSS, nginx |
| Backend | Go 1.26, `net/http`, Viper, Zap, OpenTelemetry, swaggo |
| Data | PostgreSQL 16, Redis 7, Kafka 3.7 (KRaft) |
| Observability | Prometheus, Grafana, Loki, Tempo |
| Delivery | Docker, Docker Compose, Make |

## 5. Repository structure

```text
.
├── cmd/api-gateway/        # Gateway entrypoint (main.go)
├── internal/
│   ├── gateway/            # Router, tracing middleware
│   └── shared/             # config, health, logging, monitoring, tracing
├── pkg/httpserver/         # HTTP server with graceful shutdown
├── frontend/               # React + Vite storefront (own Dockerfile + nginx.conf)
│   └── src/                # App.jsx, api.js, styles.css
├── migrations/             # SQL schema (users, orders)
├── monitoring/             # Prometheus, Grafana, Loki, Tempo config
├── deployments/docker/     # Gateway Dockerfile
├── docs/                   # Swagger output and screenshots
├── scripts/
│   ├── run-migrations.sh
│   └── screenshots/        # Playwright script that captures the README images
├── docker-compose.yml
└── Makefile
```

## 6. Quick start

**Prerequisites:** Docker with Compose v2. Go 1.26+ and Node 22+ are only needed for local development.

```bash
docker compose up --build
```

| URL | What |
| --- | --- |
| http://localhost:5173 | Storefront |
| http://localhost:8080/swagger/index.html | Swagger UI |
| http://localhost:8080/health/live | Liveness probe |
| http://localhost:3000 | Grafana (admin / admin) |
| http://localhost:9090 | Prometheus |

Stop and remove everything, including the database volume:

```bash
docker compose down -v
```

## 7. Frontend

Located in `frontend/`. Pages: **Shop**, **Orders**, **Status**, plus a cart drawer.

**Local development**

```bash
cd frontend
npm install
npm run dev          # http://localhost:5173, proxies /gw to localhost:8080
```

Set `GATEWAY_URL` if the gateway is not on `localhost:8080`.

**Mock vs live mode.** All backend access is in `frontend/src/api.js`.

| `VITE_API_MODE` | Behavior |
| --- | --- |
| `mock` (default) | Built-in catalog; cart and orders stored in the browser. Only the Status page calls the gateway. |
| `live` | Calls `GET /api/v1/products`, `GET /api/v1/orders`, `POST /api/v1/orders` on the gateway. These paths are a proposed contract; change them in `api.js` to match your services. |

Vite bakes these values in at build time. In Docker, change the `VITE_API_MODE` build arg for the `frontend` service in `docker-compose.yml` and rebuild.

## 8. Backend and API

| Method | Path | Description |
| --- | --- | --- |
| GET | `/` | Welcome message |
| GET | `/health/live` | Liveness probe (`ok`) |
| GET | `/health/ready` | Readiness probe (`ready`) |
| GET | `/metrics` | Prometheus metrics (`http_requests_total`) |
| GET | `/swagger/index.html` | Interactive API documentation |

**Database schema** (`migrations/001_init_schema.sql`)

- `users(id, email, created_at)`
- `orders(id, user_id → users, status, total_cents, created_at)`

Run migrations manually (the compose setup does this for you on first start): `make migrate`.

**Updating the API docs.** Add godoc annotations to handlers, then regenerate:

```bash
swag init -g cmd/api-gateway/main.go
```

## 9. Configuration

Environment variables, read by the gateway through Viper:

| Variable | Default | Purpose |
| --- | --- | --- |
| `APP_ENV` | `development` | `production` switches to JSON logs |
| `HTTP_HOST` / `HTTP_PORT` | `0.0.0.0` / `8080` | Listen address |
| `DATABASE_HOST` / `PORT` / `USER` / `PASS` / `NAME` | `localhost` / `5432` / `postgres` / `postgres` / `ecommerce` | PostgreSQL |
| `REDIS_HOST` / `REDIS_PORT` | `localhost` / `6379` | Redis |

Frontend: see `frontend/.env.example` (`VITE_API_MODE`, `VITE_API_BASE`).

> The credentials in `docker-compose.yml` are for local development only. Use a secrets manager in any shared environment.

## 10. Observability

- **Metrics:** Prometheus scrapes `api-gateway:8080/metrics` every 15 seconds. The `HighRequestRate` alert in `monitoring/prometheus-alerts.yml` fires above 10 requests per second for 2 minutes.
- **Dashboards:** Grafana provisions a Prometheus data source and an API gateway dashboard from `monitoring/grafana/provisioning/`.
- **Logs and traces:** Loki and Tempo are running. The gateway creates a span per request; exporting spans to Tempo (OTLP on `:4317`) is not wired up yet.

## 11. Demo screenshots

The images below are generated from the running stack with one command (see [Regenerating the screenshots](#regenerating-the-screenshots)).

### Storefront and platform

| | |
| --- | --- |
| ![Home](docs/screenshots/01-home-hero.png)<br>**1. Home.** Hero with the interactive aperture. | ![Catalog](docs/screenshots/02-catalog.png)<br>**2. Catalog.** Product grid with search and sort. |
| ![Search](docs/screenshots/03-search.png)<br>**3. Search.** Filter products as you type. | ![Sort](docs/screenshots/04-sort-price.png)<br>**4. Sort.** Price low to high. |
| ![Category filter](docs/screenshots/05-filter-lenses.png)<br>**5. Category filter.** Chips narrow the grid. | ![Saved items](docs/screenshots/06-saved-items.png)<br>**6. Saved items.** Products marked with the heart. |
| ![Product popup](docs/screenshots/07-product-popup.png)<br>**7. Product popup.** Details and quantity picker. | ![Notification](docs/screenshots/08-add-to-cart-toast.png)<br>**8. Notification.** Confirmation after adding to cart. |
| ![Empty cart](docs/screenshots/09-cart-empty.png)<br>**9. Empty cart.** Points back to the shop. | ![Cart](docs/screenshots/10-cart-items.png)<br>**10. Cart.** Quantities and free-shipping progress. |
| ![Promo code](docs/screenshots/11-promo-applied.png)<br>**11. Promo code.** Discount, shipping and total. | ![Order placed](docs/screenshots/12-order-placed.png)<br>**12. Order placed.** Confirmation with order number. |
| ![Orders](docs/screenshots/13-orders.png)<br>**13. Orders.** History with item details. | ![Order cancelled](docs/screenshots/14-order-cancelled.png)<br>**14. Order cancelled.** Pending orders can be cancelled. |
| ![Dark mode](docs/screenshots/15-dark-mode.png)<br>**15. Dark mode.** Toggle in the header. | ![Mobile](docs/screenshots/16-mobile.png)<br>**16. Mobile.** Responsive layout at 390 px. |
| ![Gateway status](docs/screenshots/17-gateway-status.png)<br>**17. Gateway status.** Live health checks and request count. | ![Swagger UI](docs/screenshots/18-swagger.png)<br>**18. Swagger UI.** Gateway API documentation. |
| ![Prometheus targets](docs/screenshots/19-prometheus-targets.png)<br>**19. Prometheus targets.** The gateway being scraped. | ![Grafana](docs/screenshots/20-grafana.png)<br>**20. Grafana.** Dashboards (admin / admin). |

### Regenerating the screenshots

With the stack running (`docker compose up --build`):

```bash
cd scripts/screenshots
npm install
npm run install-browser
npm run capture
```

Images are written to `docs/screenshots/` at 1440×900 (the mobile shot is 390×844). Override the URLs with `APP_URL`, `GATEWAY_URL`, `PROM_URL` and `GRAFANA_URL` if your ports differ.

## 12. Development workflow

```bash
make test        # go test ./...
make build       # build the gateway binary
make run         # build and run locally
make docker-up   # docker compose up --build -d
make docker-down # docker compose down -v
```

Windows helpers: `build.bat`, `test.bat`, `run.bat`, `docker-up.bat`, `docker-down.bat` (PowerShell equivalents included).

Run the gateway without Docker:

```bash
go run ./cmd/api-gateway
```

## 13. Troubleshooting

| Symptom | Fix |
| --- | --- |
| Status page shows "unreachable" | The gateway isn't running or the proxy target is wrong. Check `docker compose ps` and `docker compose logs api-gateway`. |
| Frontend shows "Couldn't load products" | `VITE_API_MODE=live` is set but the gateway has no `/api/v1/products` yet. Switch back to `mock`. |
| Port already in use | Change the host side of the port mapping in `docker-compose.yml` (for example `"5174:80"`). |
| Tables missing in Postgres | Migrations run only on an empty data volume. Run `docker compose down -v` and start again. |
| Frontend build fails on `npm install` | Commit a `package-lock.json` after a successful local install, then use `npm ci` in `frontend/Dockerfile`. |

## 14. Roadmap

- [ ] Authentication and user management
- [ ] Product and catalog service (replaces the mock catalog)
- [ ] Cart, order and payment flows
- [ ] Event-driven integration over Kafka
- [ ] Export traces to Tempo
- [ ] Kubernetes manifests in `deployments/`

## 15. Contributing

Keep changes aligned with clean architecture, SOLID design, testability, secure configuration and production-ready deployment. Run `make test` before opening a pull request.

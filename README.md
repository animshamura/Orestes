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
13. [Security](#13-security)
14. [Testing and CI](#14-testing-and-ci)
15. [Kubernetes](#15-kubernetes)
16. [Troubleshooting](#16-troubleshooting)
17. [Roadmap](#17-roadmap)
18. [Contributing](#18-contributing)

---

## 1. Project overview

Orestes is built as a modular microservice platform. This milestone delivers the foundation:

- a Go **API gateway** with health checks, Prometheus metrics, OpenTelemetry request spans and Swagger docs
- a React + Vite **storefront** (shop, cart, checkout, orders, live gateway status)
- **infrastructure** for the services still to come: PostgreSQL, Redis and Kafka
- an **observability stack**: Prometheus, Grafana, Loki and Tempo

**Current status.** The gateway now serves a real API: accounts (JWT), a product catalog, and orders stored in PostgreSQL, with Redis caching and Kafka order events. It is a single Go service organised as modules (`auth`, `catalog`, `orders`); payments and a server-side cart are not built yet (see the [roadmap](#17-roadmap)). The storefront runs against this API in Docker (`VITE_API_MODE=live`) and falls back to demo data in `mock` mode.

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

**Backend**
- Register and sign in (bcrypt passwords, HS256 JWT)
- Product catalog from PostgreSQL, cached in Redis for 60 seconds
- Orders: prices, shipping and promo codes are calculated on the server; order history; cancel pending orders
- `order.created` events published to Kafka
- Readiness probe checks the database

**Security**
- Per-client rate limiting (global and stricter on sign-in/sign-up), request size cap, security headers
- Strict JSON validation (unknown fields rejected), parameterised SQL
- Secrets come from the environment; production refuses to start with the default `JWT_SECRET`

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

    GW --> PG[("PostgreSQL<br/>:5432")]
    GW -->|product cache| RD[("Redis<br/>:6379")]
    GW -->|order.created| KF[["Kafka<br/>:9092"]]

    PR[Prometheus :9090] -->|scrape /metrics| GW
    GF[Grafana :3000] --> PR
    GF --> LK[Loki :3100]
    GF --> TP[Tempo :3200]
    GW -->|OTLP traces| TP
```

| Component | Role | Port |
| --- | --- | --- |
| Frontend (nginx) | Serves the SPA and proxies `/gw/*` to the gateway, so the browser never makes a cross-origin call | 5173 |
| API Gateway (Go) | Entry point for all API traffic, health, metrics, Swagger | 8080 |
| PostgreSQL 16 | System of record (`users`, `products`, `orders`, `order_items`) | 5432 |
| Redis 7 | Product cache | 6379 |
| Kafka (KRaft) | Order events (`orders.created`) | 9092 |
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
│   ├── auth/               # Register, login, JWT, auth middleware
│   ├── catalog/            # Product list (PostgreSQL + Redis cache)
│   ├── orders/             # Orders, server-side pricing
│   ├── gateway/            # Router, tracing, rate limit and security middleware
│   └── shared/             # config, db, events (Kafka), httpx, health, logging, monitoring, tracing
├── pkg/httpserver/         # HTTP server with graceful shutdown
├── frontend/               # React + Vite storefront (own Dockerfile + nginx.conf)
│   └── src/                # App.jsx, api.js, styles.css
├── migrations/             # SQL schema (users, orders)
├── monitoring/             # Prometheus, Grafana, Loki, Tempo config
├── deployments/
│   ├── docker/             # Gateway Dockerfile
│   └── k8s/                # Kubernetes manifests
├── .github/workflows/      # CI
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
| `mock` (default for `npm run dev`) | Built-in catalog; cart and orders stored in the browser. No sign-in. |
| `live` (used by Docker Compose) | Uses the gateway API: sign in or create an account, real products, real orders. |

Vite bakes these values in at build time. In Docker, change the `VITE_API_MODE` build arg for the `frontend` service in `docker-compose.yml` and rebuild. For `npm run dev` against a running gateway, create `frontend/.env` with `VITE_API_MODE=live`.

## 8. Backend and API

| Method | Path | Auth | Description |
| --- | --- | --- | --- |
| GET | `/` | – | Welcome message |
| GET | `/health/live` | – | Liveness probe |
| GET | `/health/ready` | – | Readiness probe (checks PostgreSQL) |
| GET | `/metrics` | – | Prometheus metrics |
| GET | `/swagger/index.html` | – | Swagger UI |
| POST | `/api/v1/auth/register` | – | Create an account, returns a JWT |
| POST | `/api/v1/auth/login` | – | Sign in, returns a JWT |
| GET | `/api/v1/products` | – | List products (Redis-cached) |
| POST | `/api/v1/orders` | Bearer | Place an order: `{"promo": "", "items": [{"product_id": 1, "qty": 2}]}` |
| GET | `/api/v1/orders` | Bearer | List your orders with items |
| POST | `/api/v1/orders/{id}/cancel` | Bearer | Cancel a pending order |

Example:

```bash
TOKEN=$(curl -s localhost:8080/api/v1/auth/register -d '{"email":"me@example.com","password":"correct-horse"}' | jq -r .token)
curl -s localhost:8080/api/v1/orders -H "Authorization: Bearer $TOKEN" \
  -d '{"promo":"ORESTES10","items":[{"product_id":1,"qty":1}]}'
```

Errors are JSON: `{"error": "..."}`. Prices are always computed by the server; the client only sends product ids and quantities.

**Database schema** (`migrations/001_init_schema.sql`)

- `users(id, email, password_hash, created_at)`
- `products(id, name, category, price_cents, hue, blurb)`, seeded with 8 items
- `orders(id, user_id → users, status, total_cents, discount_cents, shipping_cents, promo_code, created_at)`
- `order_items(id, order_id → orders, product_id → products, name, qty, price_cents)`

Migrations `001` and `002` run automatically the first time the Postgres volume is created. To apply them manually: `make migrate`.

**Updating the API docs.** Add godoc annotations to handlers, then regenerate:

```bash
swag init -g cmd/api-gateway/main.go
```

The handlers are annotated; the committed `docs/` files predate them, so run this once to see the new endpoints in Swagger UI.

## 9. Configuration

Environment variables, read by the gateway through Viper:

| Variable | Default | Purpose |
| --- | --- | --- |
| `APP_ENV` | `development` | `production` switches to JSON logs |
| `HTTP_HOST` / `HTTP_PORT` | `0.0.0.0` / `8080` | Listen address |
| `DATABASE_HOST` / `PORT` / `USER` / `PASS` / `NAME` | `localhost` / `5432` / `postgres` / `postgres` / `ecommerce` | PostgreSQL |
| `REDIS_HOST` / `REDIS_PORT` | `localhost` / `6379` | Redis |
| `JWT_SECRET` | dev-only default | Signs tokens. **Required in production** (32+ random characters) |
| `KAFKA_BROKERS` | empty | Comma-separated brokers. Empty disables events |
| `OTEL_EXPORTER_OTLP_ENDPOINT` | empty | `host:4317`. Empty disables trace export |
| `DATABASE_SSLMODE` | `disable` | Set to `require` against a managed database |

Frontend: see `frontend/.env.example` (`VITE_API_MODE`, `VITE_API_BASE`).

Copy `.env.example` to `.env` and set `POSTGRES_PASSWORD`, `JWT_SECRET` and `GRAFANA_PASSWORD`; Docker Compose reads it automatically. Without it, insecure development defaults are used. Never commit `.env`.

## 10. Observability

- **Metrics:** Prometheus scrapes `api-gateway:8080/metrics` every 15 seconds. The `HighRequestRate` alert in `monitoring/prometheus-alerts.yml` fires above 10 requests per second for 2 minutes.
- **Dashboards:** Grafana provisions a Prometheus data source and an API gateway dashboard from `monitoring/grafana/provisioning/`.
- **Traces:** the gateway creates a span per request and exports it to Tempo over OTLP when `OTEL_EXPORTER_OTLP_ENDPOINT` is set (Compose sets it). View traces in Grafana's Explore with a Tempo data source.
- **Logs:** structured Zap logs go to stdout. Loki is running but nothing ships logs into it yet.
- **Known limitation:** `http_requests_total` currently counts only scrapes of `/metrics`, not all traffic.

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

## 13. Security

- Passwords are hashed with bcrypt; tokens are HS256 JWTs valid for 24 hours.
- Rate limits: 20 requests/second per client overall, and 10 sign-in/sign-up attempts per minute per client. The client IP is the last `X-Forwarded-For` entry, which is what the nginx proxy appends. If you expose the gateway directly, put a trusted proxy in front.
- Request bodies are capped at 1 MB and unknown JSON fields are rejected.
- The gateway image runs as a non-root user.
- Postgres and Redis ports are bound to `127.0.0.1` in Compose.
- Not yet covered: password reset, email verification, refresh tokens, CSRF-style protections for cookie auth (tokens are sent in headers), and a dependency or image scanning step.

## 14. Testing and CI

```bash
go test ./... -race        # backend
cd frontend && npm test    # frontend (Vitest)
```

Backend tests cover token signing and verification, auth middleware, request validation, order pricing, rate limiting, security headers and the request size cap. Handlers that need PostgreSQL (the SQL paths) do not have integration tests yet.

GitHub Actions (`.github/workflows/ci.yml`) runs `go vet` and `go test`, the frontend tests and build, and both Docker builds on every push and pull request.

**First run:** `go.sum` does not yet contain the new dependencies (pgx, go-redis, kafka-go, x/crypto). The Docker build and CI run `go mod tidy` for you. Run `go mod tidy` locally once, commit the updated `go.mod` and `go.sum`, then remove the `go mod tidy` step from the Dockerfile and the CI workflow.

## 15. Kubernetes

Manifests are in `deployments/k8s/`.

```bash
kubectl apply -f deployments/k8s/00-config.yaml
cp deployments/k8s/secret.example.yaml deployments/k8s/secret.yaml   # edit the values
kubectl apply -f deployments/k8s/secret.yaml
kubectl -n orestes create configmap migrations --from-file=migrations/
kubectl apply -f deployments/k8s/10-data.yaml
kubectl apply -f deployments/k8s/20-app.yaml
```

Before applying `20-app.yaml`, push the two images to your registry and replace `ghcr.io/OWNER/...` and the ingress host. Kafka is not deployed in the cluster; point `KAFKA_BROKERS` at a managed or separately installed broker, or leave it empty. The in-cluster Postgres is a single replica for demo purposes; use a managed database for production.

## 16. Troubleshooting

| Symptom | Fix |
| --- | --- |
| Status page shows "unreachable" | The gateway isn't running or the proxy target is wrong. Check `docker compose ps` and `docker compose logs api-gateway`. |
| Frontend shows "Couldn't load products" | The gateway isn't reachable or the database isn't ready. Check `docker compose logs api-gateway`. Use `mock` mode to run without a backend. |
| Gateway exits immediately with "database not reachable" | PostgreSQL did not start. Check `docker compose logs postgres`; if you changed `POSTGRES_PASSWORD` after the first run, run `docker compose down -v`. |
| Gateway image fails at `go mod tidy` | The build needs internet access to download Go modules. |
| Port already in use | Change the host side of the port mapping in `docker-compose.yml` (for example `"5174:80"`). |
| Tables missing in Postgres | Migrations run only on an empty data volume. Run `docker compose down -v` and start again. |
| Frontend build fails on `npm install` | Commit a `package-lock.json` after a successful local install, then use `npm ci` in `frontend/Dockerfile`. |

## 17. Roadmap

- [x] Authentication and user management
- [x] Product catalog backed by PostgreSQL
- [x] Orders with server-side pricing
- [x] Event publishing to Kafka
- [x] Trace export to Tempo
- [x] Kubernetes manifests and CI
- [ ] Payments
- [ ] Server-side cart
- [ ] Split the modules into separate services
- [ ] Integration tests against a real PostgreSQL
- [ ] Ship logs to Loki; count all requests in `http_requests_total`
- [ ] Admin: manage products

## 18. Contributing

Keep changes aligned with clean architecture, SOLID design, testability, secure configuration and production-ready deployment. Run `make test` before opening a pull request.

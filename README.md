<div align="center">

# Orestes

**A cloud-native e-commerce platform for camera gear: Go API gateway, React storefront and a full observability stack, started with one command.**

![Go](https://img.shields.io/badge/Go-1.26-00ADD8?logo=go&logoColor=white)
![React](https://img.shields.io/badge/React-18-61DAFB?logo=react&logoColor=black)
![Vite](https://img.shields.io/badge/Vite-5-646CFF?logo=vite&logoColor=white)
![PostgreSQL](https://img.shields.io/badge/PostgreSQL-16-4169E1?logo=postgresql&logoColor=white)
![Redis](https://img.shields.io/badge/Redis-7-DC382D?logo=redis&logoColor=white)
![Kafka](https://img.shields.io/badge/Kafka-3.7-231F20?logo=apachekafka&logoColor=white)
![Prometheus](https://img.shields.io/badge/Prometheus-2.53-E6522C?logo=prometheus&logoColor=white)
![Grafana](https://img.shields.io/badge/Grafana-11.2-F46800?logo=grafana&logoColor=white)
![Docker](https://img.shields.io/badge/Docker-Compose-2496ED?logo=docker&logoColor=white)

<img src="docs/screenshots/01-home-hero.png" alt="Orestes storefront home page" width="900">

</div>

---

## Table of Contents

1. [Overview](#1-overview)
2. [Features](#2-features)
3. [Screenshots](#3-screenshots)
4. [Architecture](#4-architecture)
5. [Technology Stack](#5-technology-stack)
6. [Quick Start](#6-quick-start)
7. [Repository Structure](#7-repository-structure)
8. [Frontend](#8-frontend)
9. [Backend and API](#9-backend-and-api)
10. [Configuration](#10-configuration)
11. [Observability](#11-observability)
12. [Development Workflow](#12-development-workflow)
13. [Security](#13-security)
14. [Testing and CI](#14-testing-and-ci)
15. [Kubernetes](#15-kubernetes)
16. [Troubleshooting](#16-troubleshooting)
17. [Roadmap](#17-roadmap)
18. [Contributing](#18-contributing)
19. [License](#19-license)

---

## 1. Overview

Orestes is a modular e-commerce platform built to show how a production-style, cloud-native system fits together. The storefront ("Glass worth looking through.") sells lenses, bodies, filters and support gear, and runs end to end: browse, save, add to cart, apply a promo code, check out and manage orders.

This milestone delivers:

- A Go **API gateway** with accounts (JWT), a product catalog and orders, plus health checks, Prometheus metrics, OpenTelemetry request spans and Swagger docs.
- A React + Vite **storefront** with shop, cart, checkout, order history and a live gateway status page.
- **Data and messaging infrastructure:** PostgreSQL for storage, Redis for caching, Kafka for order events.
- An **observability stack:** Prometheus, Grafana, Loki and Tempo.

**Current status.** The gateway is a single Go service organised into modules (`auth`, `catalog`, `orders`). Payments and a server-side cart are not built yet (see the [roadmap](#17-roadmap)). In Docker the storefront runs against the live API (`VITE_API_MODE=live`); in `mock` mode it falls back to built-in demo data and needs no backend.

---

## 2. Features

**Storefront**

- Product catalog with category filters (Lenses, Bodies, Filters, Support)
- Search, sort by price or name, and a saved-items list (heart)
- Product detail popup with quantity picker
- Persistent cart with quantity controls, a free-shipping progress bar and a promo code (`ORESTES10`)
- Dark mode, add-to-cart notifications and a responsive mobile layout
- Checkout that creates an order (`pending`, total in cents, timestamp)
- Order history with item details and order cancellation
- Live gateway status page that calls `/health/live`, `/health/ready`, `/` and `/metrics` every 5 seconds

**Backend**

- Register and sign in (bcrypt passwords, HS256 JWT)
- Product catalog from PostgreSQL, cached in Redis for 60 seconds
- Orders priced on the server (subtotal, promo, shipping), order history, cancellation of pending orders
- `order.created` events published to Kafka
- Readiness probe that checks the database

**Platform**

- Liveness and readiness probes
- Prometheus metrics endpoint with an alert rule
- OpenTelemetry tracing middleware and structured logging (Zap)
- Swagger / OpenAPI documentation
- Graceful shutdown and 12-factor configuration (Viper)
- SQL migrations applied automatically on first Postgres start

---

## 3. Screenshots

All images are generated from the running stack by a single script (see [Regenerating the screenshots](#regenerating-the-screenshots)).

### 3.1 Browsing and discovery

<table>
  <tr>
    <td width="50%"><img src="docs/screenshots/01-home-hero.png" alt="Home"><br><b>1. Home.</b> Hero with the interactive aperture.</td>
    <td width="50%"><img src="docs/screenshots/02-catalog.png" alt="Catalog"><br><b>2. Catalog.</b> Product grid with search and sort.</td>
  </tr>
  <tr>
    <td width="50%"><img src="docs/screenshots/03-search.png" alt="Search"><br><b>3. Search.</b> Filter products as you type.</td>
    <td width="50%"><img src="docs/screenshots/04-sort-price.png" alt="Sort by price"><br><b>4. Sort.</b> Price, low to high.</td>
  </tr>
  <tr>
    <td width="50%"><img src="docs/screenshots/05-filter-lenses.png" alt="Category filter"><br><b>5. Category filter.</b> Chips narrow the grid.</td>
    <td width="50%"><img src="docs/screenshots/06-saved-items.png" alt="Saved items"><br><b>6. Saved items.</b> Products marked with the heart.</td>
  </tr>
  <tr>
    <td width="50%"><img src="docs/screenshots/07-product-popup.png" alt="Product popup"><br><b>7. Product popup.</b> Details and quantity picker.</td>
    <td width="50%"></td>
  </tr>
</table>

### 3.2 Cart and checkout

<table>
  <tr>
    <td width="50%"><img src="docs/screenshots/08-add-to-cart-toast.png" alt="Add to cart notification"><br><b>8. Notification.</b> Confirmation after adding to cart.</td>
    <td width="50%"><img src="docs/screenshots/09-cart-empty.png" alt="Empty cart"><br><b>9. Empty cart.</b> Points back to the shop.</td>
  </tr>
  <tr>
    <td width="50%"><img src="docs/screenshots/10-cart-items.png" alt="Cart with items"><br><b>10. Cart.</b> Quantities and free-shipping progress.</td>
    <td width="50%"><img src="docs/screenshots/11-promo-applied.png" alt="Promo code applied"><br><b>11. Promo code.</b> Discount, shipping and total.</td>
  </tr>
  <tr>
    <td width="50%"><img src="docs/screenshots/12-order-placed.png" alt="Order placed"><br><b>12. Order placed.</b> Confirmation with order number.</td>
    <td width="50%"></td>
  </tr>
</table>

### 3.3 Orders

<table>
  <tr>
    <td width="50%"><img src="docs/screenshots/13-orders.png" alt="Orders"><br><b>13. Orders.</b> History with item details and status.</td>
    <td width="50%"><img src="docs/screenshots/14-order-cancelled.png" alt="Order cancelled"><br><b>14. Order cancelled.</b> Pending orders can be cancelled.</td>
  </tr>
</table>

### 3.4 Theme and responsive design

<table>
  <tr>
    <td width="70%"><img src="docs/screenshots/15-dark-mode.png" alt="Dark mode"><br><b>15. Dark mode.</b> Toggle in the header.</td>
    <td width="30%"><img src="docs/screenshots/16-mobile.png" alt="Mobile layout"><br><b>16. Mobile.</b> Responsive layout at 390 px.</td>
  </tr>
</table>

### 3.5 Platform and observability

<table>
  <tr>
    <td width="50%"><img src="docs/screenshots/17-gateway-status.png" alt="Gateway status"><br><b>17. Gateway status.</b> Live health checks and request count.</td>
    <td width="50%"><img src="docs/screenshots/18-swagger.png" alt="Swagger UI"><br><b>18. Swagger UI.</b> Gateway API documentation.</td>
  </tr>
  <tr>
    <td width="50%"><img src="docs/screenshots/19-prometheus-targets.png" alt="Prometheus targets"><br><b>19. Prometheus targets.</b> The gateway being scraped (UP).</td>
    <td width="50%"><img src="docs/screenshots/20-grafana.png" alt="Grafana login"><br><b>20. Grafana.</b> Sign-in page.</td>
  </tr>
  <tr>
    <td colspan="2"><img src="docs/screenshots/21-grafana-dashboard.png" alt="Grafana API Gateway Metrics dashboard"><br><b>21. Grafana dashboard.</b> The provisioned <i>API Gateway Metrics</i> dashboard showing request rate.</td>
  </tr>
</table>

> **Note on screenshot 18.** The committed Swagger files in `docs/` predate the auth, catalog and orders handlers, so Swagger UI lists only `/`, `/health/live` and `/health/ready`. Run `swag init -g cmd/api-gateway/main.go` to include the full API (see [Backend and API](#9-backend-and-api)).

### Regenerating the screenshots

With the stack running (`docker compose up --build`):

```bash
cd scripts/screenshots
npm install
npm run install-browser
npm run capture
```

Images are written to `docs/screenshots/` at 1440×900 (the mobile shot is 390×844). Override the target URLs with `APP_URL`, `GATEWAY_URL`, `PROM_URL` and `GRAFANA_URL` if your ports differ.

---

## 4. Architecture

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
| API Gateway (Go) | Entry point for all API traffic, health, metrics and Swagger | 8080 |
| PostgreSQL 16 | System of record (`users`, `products`, `orders`, `order_items`) | 5432 |
| Redis 7 | Product cache | 6379 |
| Kafka (KRaft) | Order events (topic `orders.created`) | 9092 |
| Prometheus | Metrics scraping and alert rules | 9090 |
| Grafana | Dashboards | 3000 |
| Loki / Tempo | Logs / traces | 3100 / 3200 |

**Request flow (status page).** Browser → `GET /gw/health/live` → nginx rewrites to `GET /health/live` → gateway tracing middleware → health handler → `200 ok`. The same path serves every `/api/v1/*` call.

---

## 5. Technology Stack

| Layer | Technology |
| --- | --- |
| Frontend | React 18, Vite 5, plain CSS, nginx, Vitest |
| Backend | Go 1.26, `net/http`, Viper, Zap, OpenTelemetry, swaggo |
| Data | PostgreSQL 16, Redis 7, Kafka 3.7 (KRaft) |
| Observability | Prometheus, Grafana, Loki, Tempo |
| Delivery | Docker, Docker Compose, Make, GitHub Actions, Kubernetes manifests |

---

## 6. Quick Start

**Prerequisites:** Docker with Compose v2. Go 1.26+ and Node 22+ are needed only for local development.

```bash
git clone <your-repo-url>
cd <your-repo-directory>
docker compose up --build
```

| URL | Service |
| --- | --- |
| http://localhost:5173 | Storefront |
| http://localhost:8080/swagger/index.html | Swagger UI |
| http://localhost:8080/health/live | Liveness probe |
| http://localhost:9090 | Prometheus |
| http://localhost:3000 | Grafana (default login `admin` / `admin`) |

Create an account from **Sign in** in the storefront, add products to the cart and place an order.

Stop and remove everything, including the database volume:

```bash
docker compose down -v
```

> **Before sharing a deployment:** copy `.env.example` to `.env` and set `POSTGRES_PASSWORD`, `JWT_SECRET` and `GRAFANA_PASSWORD`. Without it, insecure development defaults are used.

---

## 7. Repository Structure

```text
.
├── cmd/api-gateway/        # Gateway entrypoint (main.go)
├── internal/
│   ├── auth/               # Register, login, JWT, auth middleware
│   ├── catalog/            # Product list (PostgreSQL + Redis cache)
│   ├── orders/             # Orders and server-side pricing
│   ├── gateway/            # Router, tracing, rate limit and security middleware
│   └── shared/             # config, db, events (Kafka), httpx, health, logging, monitoring, tracing
├── pkg/httpserver/         # HTTP server with graceful shutdown
├── frontend/               # React + Vite storefront (own Dockerfile and nginx config)
│   └── src/                # App.jsx, api.js, styles.css
├── migrations/             # SQL schema (users, products, orders)
├── monitoring/             # Prometheus, Grafana, Loki and Tempo configuration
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

---

## 8. Frontend

Located in `frontend/`. Pages: **Shop**, **Orders** and **Status**, plus a cart drawer.

**Local development**

```bash
cd frontend
npm install
npm run dev          # http://localhost:5173, proxies /gw to localhost:8080
```

Set `GATEWAY_URL` if the gateway is not on `localhost:8080`.

**Mock vs live mode.** All backend access lives in `frontend/src/api.js`.

| `VITE_API_MODE` | Behavior |
| --- | --- |
| `mock` (default for `npm run dev`) | Built-in catalog; cart and orders stored in the browser. No sign-in. |
| `live` (used by Docker Compose) | Uses the gateway API: sign in or create an account, real products, real orders. |

Vite bakes these values in at build time. In Docker, change the `VITE_API_MODE` build arg of the `frontend` service in `docker-compose.yml` and rebuild. For `npm run dev` against a running gateway, create `frontend/.env` with `VITE_API_MODE=live`.

**Pricing rules** (calculated by the server, mirrored in the UI)

| Rule | Value |
| --- | --- |
| Promo code `ORESTES10` | 10% off the subtotal |
| Shipping | $15.00, free on subtotals of $500.00 or more |

---

## 9. Backend and API

| Method | Path | Auth | Description |
| --- | --- | --- | --- |
| GET | `/` | none | Welcome message |
| GET | `/health/live` | none | Liveness probe |
| GET | `/health/ready` | none | Readiness probe (checks PostgreSQL) |
| GET | `/metrics` | none | Prometheus metrics |
| GET | `/swagger/index.html` | none | Swagger UI |
| POST | `/api/v1/auth/register` | none | Create an account, returns a JWT |
| POST | `/api/v1/auth/login` | none | Sign in, returns a JWT |
| GET | `/api/v1/products` | none | List products (Redis-cached) |
| POST | `/api/v1/orders` | Bearer | Place an order: `{"promo": "", "items": [{"product_id": 1, "qty": 2}]}` |
| GET | `/api/v1/orders` | Bearer | List your orders with items |
| POST | `/api/v1/orders/{id}/cancel` | Bearer | Cancel a pending order |

**Example**

```bash
TOKEN=$(curl -s localhost:8080/api/v1/auth/register \
  -d '{"email":"me@example.com","password":"correct-horse"}' | jq -r .token)

curl -s localhost:8080/api/v1/orders \
  -H "Authorization: Bearer $TOKEN" \
  -d '{"promo":"ORESTES10","items":[{"product_id":1,"qty":1}]}'
```

Errors are JSON: `{"error": "..."}`. Prices are always computed by the server; the client sends only product ids and quantities.

**Database schema** (`migrations/`)

- `users(id, email, password_hash, created_at)`
- `products(id, name, category, price_cents, hue, blurb)`, seeded with 8 items
- `orders(id, user_id → users, status, total_cents, discount_cents, shipping_cents, promo_code, created_at)`
- `order_items(id, order_id → orders, product_id → products, name, qty, price_cents)`

Migrations `001` and `002` run automatically the first time the Postgres volume is created. To apply them manually, run `make migrate`.

**Updating the API docs.** The handlers are annotated, but the committed `docs/` files predate them. Regenerate once to see every endpoint in Swagger UI:

```bash
swag init -g cmd/api-gateway/main.go
```

---

## 10. Configuration

The gateway reads these environment variables through Viper.

| Variable | Default | Purpose |
| --- | --- | --- |
| `APP_ENV` | `development` | `production` switches to JSON logs |
| `HTTP_HOST` / `HTTP_PORT` | `0.0.0.0` / `8080` | Listen address |
| `DATABASE_HOST` / `PORT` / `USER` / `PASS` / `NAME` | `localhost` / `5432` / `postgres` / `postgres` / `ecommerce` | PostgreSQL |
| `DATABASE_SSLMODE` | `disable` | Set to `require` against a managed database |
| `REDIS_HOST` / `REDIS_PORT` | `localhost` / `6379` | Redis |
| `JWT_SECRET` | dev-only default | Signs tokens. **Required in production** (32+ random characters) |
| `KAFKA_BROKERS` | empty | Comma-separated brokers. Empty disables events |
| `OTEL_EXPORTER_OTLP_ENDPOINT` | empty | `host:4317`. Empty disables trace export |

Frontend variables are listed in `frontend/.env.example` (`VITE_API_MODE`, `VITE_API_BASE`).

Docker Compose reads `.env` automatically (`POSTGRES_PASSWORD`, `JWT_SECRET`, `GRAFANA_PASSWORD`). Never commit `.env`.

---

## 11. Observability

- **Metrics.** Prometheus scrapes `api-gateway:8080/metrics` every 15 seconds. The `HighRequestRate` alert in `monitoring/prometheus-alerts.yml` fires above 10 requests per second for 2 minutes.
- **Dashboards.** Grafana provisions a Prometheus data source and the *API Gateway Metrics* dashboard from `monitoring/grafana/provisioning/`.
- **Traces.** The gateway creates a span per request and exports it to Tempo over OTLP when `OTEL_EXPORTER_OTLP_ENDPOINT` is set (Compose sets it). View traces in Grafana Explore with a Tempo data source.
- **Logs.** Structured Zap logs go to stdout. Loki is running, but nothing ships logs into it yet.
- **Known limitation.** `http_requests_total` currently counts only scrapes of `/metrics`, not all traffic.

---

## 12. Development Workflow

```bash
make test         # go test ./...
make build        # build the gateway binary
make run          # build and run locally
make migrate      # apply SQL migrations manually
make docker-up    # docker compose up --build -d
make docker-down  # docker compose down -v
```

Windows helpers are included: `build.bat`, `test.bat`, `run.bat`, `docker-up.bat` and `docker-down.bat`, with PowerShell equivalents.

Run the gateway without Docker (requires PostgreSQL and Redis, see [Configuration](#10-configuration)):

```bash
go run ./cmd/api-gateway
```

---

## 13. Security

- Passwords are hashed with bcrypt. Tokens are HS256 JWTs valid for 24 hours.
- **Rate limits:** 20 requests per second per client (burst 200), and 10 sign-in or sign-up attempts per minute per client. The client IP is the last `X-Forwarded-For` entry, which is what the nginx proxy appends. If you expose the gateway directly, put a trusted proxy in front.
- Request bodies are capped at 1 MB. Unknown JSON fields are rejected. SQL is parameterised.
- Security headers are set on every response.
- Secrets come from the environment, and production refuses to start with the default `JWT_SECRET`.
- The gateway image runs as a non-root user. Postgres and Redis are bound to `127.0.0.1` in Compose.
- **Not yet covered:** password reset, email verification, refresh tokens, and dependency or image scanning.

---

## 14. Testing and CI

```bash
go test ./... -race        # backend
cd frontend && npm test    # frontend (Vitest)
```

Backend tests cover token signing and verification, auth middleware, request validation, order pricing, rate limiting, security headers and the request size cap. Handlers that need PostgreSQL (the SQL paths) do not have integration tests yet.

GitHub Actions (`.github/workflows/ci.yml`) runs `go vet` and `go test -race -cover`, the frontend tests and build, and both Docker builds on every push and pull request.

> **First run.** `go.sum` may not yet contain the newer dependencies (pgx, go-redis, kafka-go, x/crypto). The Docker build and CI run `go mod tidy` for you. Run `go mod tidy` locally once, commit the updated `go.mod` and `go.sum`, then remove the `go mod tidy` step from the Dockerfile and the CI workflow.

---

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

Before applying `20-app.yaml`, push the two images to your registry and replace `ghcr.io/OWNER/...` and the ingress host. Kafka is not deployed in the cluster: point `KAFKA_BROKERS` at a managed or separately installed broker, or leave it empty. The in-cluster Postgres is a single replica for demo purposes; use a managed database in production.

---

## 16. Troubleshooting

| Symptom | Fix |
| --- | --- |
| Status page shows "unreachable" | The gateway is not running or the proxy target is wrong. Check `docker compose ps` and `docker compose logs api-gateway`. |
| Storefront shows "Couldn't load products" | The gateway is not reachable or the database is not ready. Check `docker compose logs api-gateway`, or use `mock` mode to run without a backend. |
| Gateway exits with "database not reachable" | PostgreSQL did not start. Check `docker compose logs postgres`. If you changed `POSTGRES_PASSWORD` after the first run, run `docker compose down -v`. |
| Tables missing in Postgres | Migrations run only on an empty data volume. Run `docker compose down -v` and start again. |
| Gateway image fails at `go mod tidy` | The build needs internet access to download Go modules. |
| Port already in use | Change the host side of the port mapping in `docker-compose.yml` (for example `"5174:80"`). |
| Frontend build fails on `npm install` | Commit a `package-lock.json` after a successful local install, then use `npm ci` in `frontend/Dockerfile`. |

---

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
- [ ] Ship logs to Loki and count all requests in `http_requests_total`
- [ ] Admin: manage products

---

## 18. Contributing

Contributions are welcome. Keep changes aligned with clean architecture, SOLID design, testability, secure configuration and production-ready deployment.

1. Fork the repository and create a feature branch.
2. Run `make test` and `cd frontend && npm test` before committing.
3. Open a pull request describing the change and how you tested it.

---

## 19. License

No license has been chosen for this project yet. Add a `LICENSE` file to the repository root and reference it here.
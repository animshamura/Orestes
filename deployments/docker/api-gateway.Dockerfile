FROM golang:1.26-alpine AS builder
WORKDIR /src
COPY . .
# go.sum may lag behind go.mod after dependency changes; tidy resolves it inside the build.
RUN go mod tidy && CGO_ENABLED=0 GOOS=linux go build -trimpath -buildvcs=false -ldflags="-s -w" -o /out/api-gateway ./cmd/api-gateway

FROM alpine:3.20
RUN apk --no-cache add ca-certificates && adduser -D -u 10001 app
WORKDIR /app
COPY --from=builder /out/api-gateway /app/api-gateway
USER app
EXPOSE 8080
ENTRYPOINT ["/app/api-gateway"]

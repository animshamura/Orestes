# ---- build ----
FROM node:22-alpine AS build
WORKDIR /app
COPY package.json package-lock.json* ./
RUN npm install
COPY . .
# Vite bakes these in at build time. /gw is proxied to the gateway by nginx below.
ARG VITE_API_MODE=mock
ARG VITE_API_BASE=/gw
ENV VITE_API_MODE=$VITE_API_MODE VITE_API_BASE=$VITE_API_BASE
RUN npm run build

# ---- serve ----
FROM nginx:1.27-alpine
# The official nginx image renders templates/*.template with the env vars below at start-up.
ENV NGINX_RESOLVER=127.0.0.11 GATEWAY_UPSTREAM=http://api-gateway:8080
COPY nginx.conf.template /etc/nginx/templates/default.conf.template
COPY --from=build /app/dist /usr/share/nginx/html
EXPOSE 80

FROM node:24.24.0-alpine AS build
WORKDIR /app

# npm needs every workspace's package.json to match the lock file.
COPY package.json package-lock.json ./
COPY api/package.json api/
COPY web/package.json web/
RUN npm ci --workspace web

COPY shared shared
COPY web web
RUN npm run build --workspace web

FROM ghcr.io/nginx/nginx-unprivileged:1.30.9-alpine
COPY web/nginx.conf /etc/nginx/conf.d/default.conf
COPY --from=build /app/web/dist /usr/share/nginx/html

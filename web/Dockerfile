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
# Only warnings and errors. Many lines about a normal start would hide the one that says "ready".
RUN sed -i 's/error.log notice;/error.log warn;/' /etc/nginx/nginx.conf
COPY web/nginx.conf /etc/nginx/conf.d/default.conf
COPY --from=build /app/web/dist /usr/share/nginx/html

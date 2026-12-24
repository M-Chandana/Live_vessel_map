FROM node:24.24.0-alpine
ENV NODE_ENV=production
WORKDIR /app

# npm needs every workspace's package.json to match the lock file.
COPY package.json package-lock.json ./
COPY api/package.json api/
COPY web/package.json web/
RUN npm ci --omit=dev --workspace api

COPY api/src api/src

USER node
WORKDIR /app/api
CMD ["node", "src/server.js"]

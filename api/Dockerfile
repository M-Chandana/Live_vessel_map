FROM node:24.24.0-alpine AS base
ENV NODE_ENV=production
WORKDIR /app

# npm needs every workspace's package.json to match the lock file.
COPY package.json package-lock.json ./
COPY api/package.json api/
COPY web/package.json web/
RUN npm ci --omit=dev --workspace api

COPY shared shared
COPY api/src api/src
COPY data/*.damaged.csv data/*.planted-faults.json data/

USER node
WORKDIR /app/api

# Used only by compose.test.yaml.
FROM base AS test
USER root
RUN cd /app && npm ci --include=dev --workspace api
USER node
COPY docs/openapi.json /app/docs/
COPY scripts /app/scripts
COPY data/houston_2023-01-01T00.csv /app/data/
COPY api/test test
CMD ["npm", "run", "test:db"]

# Last, so it is the default.
FROM base AS app
CMD ["node", "src/server.js"]

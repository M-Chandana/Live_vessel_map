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
COPY data/*.damaged.csv data/

USER node
WORKDIR /app/api

# Used only by compose.test.yaml.
FROM base AS test
COPY data/*.planted-faults.json /app/data/
COPY api/test test
CMD ["npm", "run", "test:db"]

# Last, so it is the default. It must not contain the list of planted faults.
FROM base AS app
CMD ["node", "src/server.js"]

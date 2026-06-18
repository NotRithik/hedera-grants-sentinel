# syntax=docker/dockerfile:1

FROM node:22-alpine AS build

WORKDIR /app

COPY package.json package-lock.json ./
RUN npm ci

COPY tsconfig.json ./
COPY src ./src
RUN npm run build:server

FROM node:22-alpine AS runtime

WORKDIR /app

ENV NODE_ENV=production \
    PORT=3001 \
    SERVE_WEB=false \
    DATA_DIR=/data \
    GRANT_LEDGER_PATH=/data/grant-submissions.json \
    THEME_POLICY_PATH=/data/theme-policy.json \
    THEME_POLICY_HISTORY_PATH=/data/theme-policy.history.jsonl \
    REVIEW_PACKETS_DIR=/data/review-packets

COPY package.json package-lock.json ./
RUN npm ci --omit=dev

COPY --from=build /app/dist ./dist
COPY examples ./examples
COPY docker ./docker

RUN chmod +x /app/docker/entrypoint.sh

EXPOSE 3001

HEALTHCHECK --interval=30s --timeout=5s --start-period=20s --retries=3 \
  CMD node -e "fetch('http://127.0.0.1:' + (process.env.PORT || 3001) + '/api/health').then(r => process.exit(r.ok ? 0 : 1)).catch(() => process.exit(1))"

ENTRYPOINT ["/app/docker/entrypoint.sh"]

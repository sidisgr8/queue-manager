# Stage 1: Build shared contracts and API
FROM node:22-alpine AS builder
WORKDIR /app

COPY package.json package-lock.json tsconfig.base.json ./
COPY packages/contracts/package.json packages/contracts/tsconfig.json ./packages/contracts/
COPY apps/api/package.json apps/api/tsconfig.json ./apps/api/

RUN npm ci --workspace=@queuesys/contracts --workspace=@queuesys/api --include-workspace-root

COPY packages/contracts/src ./packages/contracts/src
COPY apps/api/src ./apps/api/src

RUN npm run build --workspace=@queuesys/contracts && npm run build --workspace=@queuesys/api

# Stage 2: Minimal production runtime
FROM node:22-alpine AS runner
WORKDIR /app
ENV NODE_ENV=production

COPY package.json package-lock.json ./
COPY packages/contracts/package.json ./packages/contracts/
COPY apps/api/package.json ./apps/api/

RUN npm ci --omit=dev --workspace=@queuesys/contracts --workspace=@queuesys/api --include-workspace-root \
  && npm cache clean --force

COPY --from=builder /app/packages/contracts/dist ./packages/contracts/dist
COPY --from=builder /app/apps/api/dist ./apps/api/dist

USER node
EXPOSE 5000

HEALTHCHECK --interval=30s --timeout=5s --start-period=15s --retries=3 \
  CMD wget -qO- http://127.0.0.1:5000/api/v1/health || exit 1

CMD ["node", "apps/api/dist/index.js"]

# Stage 1: Build shared contracts and React app
FROM node:22-alpine AS builder
WORKDIR /app

ARG VITE_API_URL=http://localhost:5000/api/v1
ARG VITE_SOCKET_URL=http://localhost:5000
ENV VITE_API_URL=$VITE_API_URL
ENV VITE_SOCKET_URL=$VITE_SOCKET_URL

COPY package.json package-lock.json tsconfig.base.json ./
COPY packages/contracts/package.json packages/contracts/tsconfig.json ./packages/contracts/
COPY apps/web/package.json apps/web/tsconfig.json apps/web/tsconfig.app.json apps/web/vite.config.ts apps/web/index.html ./apps/web/

RUN npm ci --workspace=@queuesys/contracts --workspace=@queuesys/web --include-workspace-root

COPY packages/contracts/src ./packages/contracts/src
COPY apps/web/src ./apps/web/src
COPY apps/web/public ./apps/web/public

RUN npm run build --workspace=@queuesys/contracts && npm run build --workspace=@queuesys/web

# Stage 2: Serve static assets with unprivileged Nginx
FROM nginxinc/nginx-unprivileged:1.27-alpine AS runner
COPY apps/web/nginx.conf /etc/nginx/conf.d/default.conf
COPY --from=builder /app/apps/web/dist /usr/share/nginx/html

EXPOSE 8080

HEALTHCHECK --interval=30s --timeout=5s --start-period=10s --retries=3 \
  CMD wget -qO- http://127.0.0.1:8080/ >/dev/null || exit 1

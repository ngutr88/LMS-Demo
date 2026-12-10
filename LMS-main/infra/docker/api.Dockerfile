# =============================================================================
# E-LEARNING VBS (TKV) — MULTI-STAGE DOCKERFILE CHO NESTJS CORE API (@lms/api)
# File: infra/docker/api.Dockerfile
# Base Image: Node.js 22 LTS Alpine (Hardened non-root runtime — ATTT Cấp độ 2)
# Build Context: Thư mục gốc Monorepo (.)
# =============================================================================

# -----------------------------------------------------------------------------
# Stage 1: Cài đặt dependencies cho toàn bộ npm workspaces
# -----------------------------------------------------------------------------
FROM node:22-alpine AS deps
WORKDIR /app

COPY package.json package-lock.json* turbo.json tsconfig.base.json ./
COPY packages/shared-types/package.json ./packages/shared-types/package.json
COPY packages/design-tokens/package.json ./packages/design-tokens/package.json
COPY packages/api-client/package.json ./packages/api-client/package.json
COPY apps/api/package.json ./apps/api/package.json

RUN npm install --no-audit --no-fund

# -----------------------------------------------------------------------------
# Stage 2: Biên dịch các gói dùng chung (@lms/*) & NestJS Backend (@lms/api)
# -----------------------------------------------------------------------------
FROM node:22-alpine AS builder
WORKDIR /app

COPY --from=deps /app/node_modules ./node_modules
COPY package.json package-lock.json* turbo.json tsconfig.base.json ./
COPY packages ./packages
COPY apps/api ./apps/api

RUN npm run build --workspace=@lms/shared-types \
 && npm run build --workspace=@lms/design-tokens \
 && npm run build --workspace=@lms/api \
 && npm prune --omit=dev

# -----------------------------------------------------------------------------
# Stage 3: Production Runner tối giản, thực thi dưới quyền non-root (node)
# -----------------------------------------------------------------------------
FROM node:22-alpine AS runner
WORKDIR /app

ENV NODE_ENV=production
ENV API_HOST=0.0.0.0
ENV API_PORT=4000
ENV PORT=4000
ENV TZ=UTC

COPY --from=builder --chown=node:node /app/package.json ./package.json
COPY --from=builder --chown=node:node /app/node_modules ./node_modules
COPY --from=builder --chown=node:node /app/packages/shared-types/package.json ./packages/shared-types/package.json
COPY --from=builder --chown=node:node /app/packages/shared-types/dist ./packages/shared-types/dist
COPY --from=builder --chown=node:node /app/packages/design-tokens/package.json ./packages/design-tokens/package.json
COPY --from=builder --chown=node:node /app/packages/design-tokens/dist ./packages/design-tokens/dist
COPY --from=builder --chown=node:node /app/apps/api/package.json ./apps/api/package.json
COPY --from=builder --chown=node:node /app/apps/api/dist ./apps/api/dist

USER node
WORKDIR /app/apps/api

EXPOSE 4000

HEALTHCHECK --interval=15s --timeout=5s --start-period=20s --retries=5 \
  CMD node -e "fetch('http://127.0.0.1:4000/api/v1/health').then(r=>process.exit(r.ok?0:1)).catch(()=>process.exit(1))"

CMD ["node", "dist/main.js"]

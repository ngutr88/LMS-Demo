# =============================================================================
# E-LEARNING VBS (TKV) — MULTI-STAGE DOCKERFILE CHO NEXT.JS WEB APP (@lms/web)
# File: infra/docker/web.Dockerfile
# Base Image: Node.js 22 LTS Alpine (Zero External CDN — ATTT Cấp độ 2)
# Build Context: Thư mục gốc Monorepo (.)
# =============================================================================

# -----------------------------------------------------------------------------
# Stage 1: Cài đặt dependencies cho npm workspaces
# -----------------------------------------------------------------------------
FROM node:22-alpine AS deps
WORKDIR /app

ENV NEXT_TELEMETRY_DISABLED=1

COPY package.json package-lock.json* turbo.json tsconfig.base.json ./
COPY packages/shared-types/package.json ./packages/shared-types/package.json
COPY packages/design-tokens/package.json ./packages/design-tokens/package.json
COPY packages/api-client/package.json ./packages/api-client/package.json
COPY apps/web/package.json ./apps/web/package.json

RUN npm install --no-audit --no-fund

# -----------------------------------------------------------------------------
# Stage 2: Biên dịch @lms/* packages & Next.js Production Bundle (@lms/web)
# -----------------------------------------------------------------------------
FROM node:22-alpine AS builder
WORKDIR /app

ARG NEXT_PUBLIC_API_URL=/api/v1
ARG INTERNAL_API_ORIGIN=http://api:4000
ENV NEXT_PUBLIC_API_URL=${NEXT_PUBLIC_API_URL}
ENV INTERNAL_API_ORIGIN=${INTERNAL_API_ORIGIN}
ENV NEXT_TELEMETRY_DISABLED=1
ENV NODE_ENV=production

COPY --from=deps /app/node_modules ./node_modules
COPY package.json package-lock.json* turbo.json tsconfig.base.json ./
COPY packages ./packages
COPY apps/web ./apps/web

RUN npm run build --workspace=@lms/shared-types \
 && npm run build --workspace=@lms/design-tokens \
 && npm run build --workspace=@lms/api-client \
 && npm run build --workspace=@lms/web \
 && npm prune --omit=dev

# -----------------------------------------------------------------------------
# Stage 3: Production Runner tối giản, thực thi dưới quyền non-root (node)
# -----------------------------------------------------------------------------
FROM node:22-alpine AS runner
WORKDIR /app

ENV NODE_ENV=production
ENV NEXT_TELEMETRY_DISABLED=1
ENV PORT=3000
ENV HOSTNAME=0.0.0.0
ENV INTERNAL_API_ORIGIN=http://api:4000

COPY --from=builder --chown=node:node /app/package.json ./package.json
COPY --from=builder --chown=node:node /app/node_modules ./node_modules
COPY --from=builder --chown=node:node /app/packages ./packages
COPY --from=builder --chown=node:node /app/apps/web/package.json ./apps/web/package.json
COPY --from=builder --chown=node:node /app/apps/web/next.config.mjs ./apps/web/next.config.mjs
COPY --from=builder --chown=node:node /app/apps/web/public ./apps/web/public
COPY --from=builder --chown=node:node /app/apps/web/.next ./apps/web/.next

USER node
WORKDIR /app/apps/web

EXPOSE 3000

HEALTHCHECK --interval=15s --timeout=5s --start-period=20s --retries=5 \
  CMD node -e "fetch('http://127.0.0.1:3000/login').then(r=>process.exit(r.status<500?0:1)).catch(()=>process.exit(1))"

CMD ["npm", "run", "start"]

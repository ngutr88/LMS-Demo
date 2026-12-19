FROM golang:1.27-alpine AS gate
WORKDIR /gate
COPY infra/render/gate.go .
RUN CGO_ENABLED=0 go build -trimpath -o /gate-demo gate.go

FROM node:24-alpine AS build
WORKDIR /app
ENV NEXT_TELEMETRY_DISABLED=1 NEXT_PUBLIC_API_URL=/api/v1
COPY package.json package-lock.json tsconfig.base.json ./
COPY apps/api/package.json apps/api/
COPY apps/web/package.json apps/web/
COPY packages packages
RUN npm ci --include=dev --no-audit --no-fund
COPY apps/api apps/api
COPY apps/web apps/web
RUN npm run build -w @lms/shared-types -w @lms/design-tokens -w @lms/api-client -w @lms/api -w @lms/web \
 && npm prune --omit=dev --no-audit --no-fund

FROM node:24-alpine
WORKDIR /app
ENV NODE_ENV=production NEXT_TELEMETRY_DISABLED=1 NEXT_PUBLIC_API_URL=/api/v1 \
    STORAGE_MODE=in-memory AUTH_AD_DRIVER=mock-ldap SWAGGER_ENABLED=false \
    RECERTIFICATION_SCHEDULER_ENABLED=false API_PORT=4000 API_HOST=127.0.0.1
COPY --from=gate /gate-demo /usr/local/bin/gate-demo
COPY --from=build /app/node_modules node_modules
COPY --from=build /app/packages packages
COPY --from=build /app/apps/api/dist apps/api/dist
COPY --from=build /app/apps/web/public apps/web/public
COPY --from=build --chown=node:node /app/apps/web/.next apps/web/.next
COPY apps/web/package.json apps/web/next.config.mjs apps/web/
COPY infra/render/run.cjs .
USER node
EXPOSE 10000
CMD ["node","run.cjs"]

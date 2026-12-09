# syntax=docker/dockerfile:1
# Build from the repo root — see apps/booking-service/Dockerfile for why.

FROM node:20-alpine AS builder
RUN corepack enable
WORKDIR /repo
COPY . .
RUN pnpm install --frozen-lockfile
RUN pnpm --filter @booking-ticket-system/event-contracts build
RUN pnpm --filter @booking-ticket-system/object-storage build
RUN pnpm --filter @booking-ticket-system/event-service build
# keep optional deps: sharp ships its native linux-musl binary as an optional dependency
RUN pnpm prune --prod

FROM node:20-alpine AS runtime
ENV NODE_ENV=production
WORKDIR /repo
COPY --from=builder /repo ./
WORKDIR /repo/apps/event-service
EXPOSE 3002
CMD ["node", "dist/main.js"]

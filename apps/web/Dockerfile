# syntax=docker/dockerfile:1
# Build from the repo root — pnpm workspace, same reasoning as the backend
# services' Dockerfiles (see apps/booking-service/Dockerfile).

FROM node:20-alpine AS builder
RUN corepack enable
WORKDIR /repo
COPY . .
RUN pnpm install --frozen-lockfile
ARG VITE_API_BASE_URL=
ARG VITE_NOTIFICATION_WS_URL=
ENV VITE_API_BASE_URL=$VITE_API_BASE_URL
ENV VITE_NOTIFICATION_WS_URL=$VITE_NOTIFICATION_WS_URL
# .env.<mode> files are excluded by .dockerignore — pass the area explicitly
# (customer | organization | admin | checker; empty = customer).
ARG VITE_APP_AREA=
ENV VITE_APP_AREA=$VITE_APP_AREA
RUN pnpm --filter @booking-ticket-system/web build

FROM nginx:1.27-alpine AS runtime
COPY apps/web/nginx.conf /etc/nginx/conf.d/default.conf
COPY --from=builder /repo/apps/web/dist /usr/share/nginx/html
EXPOSE 80

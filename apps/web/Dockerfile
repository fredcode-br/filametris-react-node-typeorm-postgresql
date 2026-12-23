# syntax=docker/dockerfile:1
FROM node:22-alpine AS build
RUN corepack enable
WORKDIR /app
COPY pnpm-lock.yaml pnpm-workspace.yaml package.json tsconfig.base.json ./
COPY packages/shared/package.json packages/shared/
COPY packages/calc-engine/package.json packages/calc-engine/
COPY apps/web/package.json apps/web/
RUN pnpm install --frozen-lockfile --filter @filametris/web...
COPY packages packages
COPY apps/web apps/web
# Empty VITE_API_URL: the browser calls /api on the same origin (proxied by nginx).
ARG VITE_API_URL=
ENV VITE_API_URL=$VITE_API_URL
RUN pnpm --filter @filametris/web build

FROM nginx:1.27-alpine AS runtime
COPY apps/web/nginx.conf /etc/nginx/conf.d/default.conf
COPY --from=build /app/apps/web/dist /usr/share/nginx/html
EXPOSE 80

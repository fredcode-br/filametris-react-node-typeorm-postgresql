# syntax=docker/dockerfile:1
FROM node:22-alpine AS base
RUN corepack enable
WORKDIR /app

FROM base AS build
COPY pnpm-lock.yaml pnpm-workspace.yaml package.json tsconfig.base.json ./
COPY packages/shared/package.json packages/shared/
COPY packages/calc-engine/package.json packages/calc-engine/
COPY apps/api/package.json apps/api/
RUN pnpm install --frozen-lockfile --filter @filametris/api...
COPY packages packages
COPY apps/api apps/api
RUN pnpm --filter @filametris/api... build \
  && pnpm deploy --filter @filametris/api --prod --legacy /out

FROM node:22-alpine AS runtime
ENV NODE_ENV=production
WORKDIR /app
COPY --from=build /out .
# The uploads volume inherits this owner on first mount.
RUN mkdir -p /app/uploads && chown node:node /app/uploads
USER node
EXPOSE 3333
CMD ["node", "dist/server.js"]

# syntax=docker/dockerfile:1
# Single image with the API and the web app on the same port (used by Railway, see docs/DEPLOY.md).
# Docker Compose keeps separate images: apps/api/Dockerfile and apps/web/Dockerfile.
FROM node:22-alpine AS build
RUN corepack enable
WORKDIR /app
COPY pnpm-lock.yaml pnpm-workspace.yaml package.json tsconfig.base.json ./
COPY packages/shared/package.json packages/shared/
COPY packages/calc-engine/package.json packages/calc-engine/
COPY apps/api/package.json apps/api/
COPY apps/web/package.json apps/web/
RUN pnpm install --frozen-lockfile --filter @extrumio/api... --filter @extrumio/web...
COPY packages packages
COPY apps apps
# Empty VITE_API_URL: the browser calls /api on the same origin.
ENV VITE_API_URL=
RUN pnpm --filter @extrumio/api... --filter @extrumio/web build \
  && pnpm deploy --filter @extrumio/api --prod --legacy /out

FROM node:22-alpine AS runtime
ENV NODE_ENV=production WEB_DIST_DIR=/app/web
WORKDIR /app
COPY --from=build /out .
COPY --from=build /app/apps/web/dist ./web
RUN mkdir -p /app/uploads && chown node:node /app/uploads
USER node
EXPOSE 3333
CMD ["node", "dist/server.js"]

# The whole site as one server. Fly.io builds this for each release.
FROM node:24-slim AS web
WORKDIR /app
COPY . .
RUN npm ci
RUN npm run build

FROM node:24-slim
WORKDIR /app
ENV NODE_ENV=production WEB_FOLDER=apps/web/dist
COPY . .
RUN npm ci --omit=dev && npm cache clean --force
COPY --from=web /app/apps/web/dist apps/web/dist
USER node
CMD ["node", "apps/server/src/main.ts"]

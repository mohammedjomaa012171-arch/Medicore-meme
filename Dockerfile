# MediCore / Libre CMMS - Copyright (C) 2026 CreativeMed LLC
# SPDX-License-Identifier: AGPL-3.0-or-later
FROM node:24-bookworm-slim

ENV NODE_ENV=production
WORKDIR /app

COPY --chown=node:node . .
RUN mkdir -p /data && chown node:node /data

ENV LIBRE_HOST=0.0.0.0 \
    LIBRE_PORT=8080 \
    LIBRE_DATA_DIR=/data \
    LIBRE_CONFIG=/app/deploy/medicore.docker.json

EXPOSE 8080
USER node

HEALTHCHECK --interval=30s --timeout=5s --start-period=15s --retries=3 \
  CMD node -e "fetch('http://127.0.0.1:8080/api/health').then(r => process.exit(r.ok ? 0 : 1)).catch(() => process.exit(1))"

CMD ["node", "server/server.js"]

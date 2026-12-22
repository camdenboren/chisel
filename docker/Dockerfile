# SPDX-FileCopyrightText: Camden Boren
# SPDX-License-Identifier: GPL-3.0-or-later

FROM docker.io/library/node:26.15-bookworm-slim AS frontend
WORKDIR /app/front
COPY front/package.json front/package-lock.json ./
ENV CYPRESS_INSTALL_BINARY=0
RUN npm ci --no-audit --no-fund
COPY front ./
RUN npm run build

FROM docker.io/library/golang:1.27.5-bookworm AS backend
WORKDIR /src
COPY back/go.mod back/go.sum ./
RUN go mod download
COPY back ./
COPY --from=frontend /app/front/dist ./web/dist
RUN CGO_ENABLED=0 go build -trimpath -ldflags="-s -w" -o /chisel .

FROM docker.io/library/alpine:3.25.1
RUN apk add --no-cache ca-certificates \
    && adduser -D -H -u 10001 chisel \
    && mkdir -p /data \
    && chown chisel:chisel /data
COPY --from=backend /chisel /usr/local/bin/chisel
USER chisel
VOLUME ["/data"]
EXPOSE 8090
ENTRYPOINT ["chisel"]
CMD ["serve", "--http=0.0.0.0:8090", "--dir=/data"]

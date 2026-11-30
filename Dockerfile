# syntax=docker/dockerfile:1
FROM --platform=$BUILDPLATFORM ubuntu:24.04 AS emulator
RUN apt-get update && apt-get install -y --no-install-recommends qemu-user-static && rm -rf /var/lib/apt/lists/*
FROM ghcr.io/foundry-rs/foundry:v1.5.1 AS foundry
FROM node:20.18.1-bookworm-slim AS node
FROM ubuntu:24.04 AS runtime
COPY --from=node /usr/local /usr/local
COPY --from=emulator /usr/bin/qemu-x86_64-static /usr/local/bin/qemu-x86_64-static
RUN apt-get update && apt-get install -y --no-install-recommends ca-certificates curl git make libc++1 libomp5 libstdc++6 && rm -rf /var/lib/apt/lists/*
COPY --from=foundry /usr/local/bin/forge /usr/local/bin/forge
COPY --from=foundry /usr/local/bin/cast /usr/local/bin/cast
COPY --from=foundry /usr/local/bin/anvil /usr/local/bin/anvil
RUN npm install -g pnpm@9.15.9
WORKDIR /workspace
COPY package.json pnpm-lock.yaml pnpm-workspace.yaml ./
COPY app/package.json app/package.json
COPY relayer/package.json relayer/package.json
COPY packages/sdk/package.json packages/sdk/package.json
COPY packages/compression/package.json packages/compression/package.json
COPY packages/compression/index.js packages/compression/index.js
RUN pnpm install --frozen-lockfile
COPY . .
ENV PATH="/workspace/.toolchain/bin:$PATH"
RUN bash scripts/install-toolchain.sh && bash scripts/build-circuits.sh && forge build --root contracts --sizes --skip test && node scripts/licences.mjs && node scripts/prepare-app.mjs && pnpm --dir app build
FROM runtime AS tests
RUN pnpm exec playwright install --with-deps chromium
CMD ["bash", "scripts/test-all.sh"]
FROM nginx:1.27.5-alpine AS app
COPY --from=runtime /workspace/app/dist /usr/share/nginx/html
COPY app/nginx.conf /etc/nginx/conf.d/default.conf
EXPOSE 5173

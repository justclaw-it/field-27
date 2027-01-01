# A Field-27 demo in one container: the database, Auth, the Data API, Storage, the app and a small
# front door, already migrated and filled with the made-up Acme Paving company. One container is one
# visitor's sandbox, thrown away afterwards. See demo/sandbox/README.md. For demos only.
#   docker build -f demo/sandbox/Dockerfile -t field27-demo .

ARG STORAGE=supabase/storage-api:v1.82.1

FROM node:22-alpine@sha256:1314fb30ec37592d5845e5a160d522c0e680972aa534549940b8d73bde88481a AS build
WORKDIR /src
COPY package.json package-lock.json ./
COPY apps/web/package.json apps/web/
COPY apps/api/package.json apps/api/
COPY packages/core/package.json packages/core/
# The secret is for building behind a proxy with its own certificate; without one, Node ignores it.
ENV NODE_EXTRA_CA_CERTS=/run/secrets/ca
RUN --mount=type=secret,id=ca,mode=0444 npm ci --no-audit --no-fund
# Only what the build reads, so a change to the demo's own files doesn't build the app again.
COPY tsconfig.base.json LICENSE NOTICE TERMS ./
COPY apps apps
COPY packages packages
COPY scripts scripts
COPY supabase supabase
COPY brand brand
RUN --mount=type=secret,id=ca,mode=0444 NODE_OPTIONS=--max-old-space-size=4096 npm run build:server \
  && find dist/server -name '*.map' -delete \
  && npx esbuild scripts/seed-demo.mjs --bundle --platform=node --format=esm --outfile=dist/seed/scripts/seed-demo.mjs \
       --banner:js="import { createRequire as r } from 'node:module'; const require = r(import.meta.url);"

FROM supabase/gotrue:v2.197.0 AS auth
FROM postgrest/postgrest:v16.4 AS rest
FROM ${STORAGE} AS storage

# Everything that joins Postgres below, as one tree. It holds no passwords, so it can be handed to a
# host that builds the last stage itself (README.md, "Building it somewhere else").
FROM scratch AS parts
COPY deploy/postgres/init/roles.sql /docker-entrypoint-initdb.d/init-scripts/99-roles.sql
COPY deploy/postgres/init/jwt.sql /docker-entrypoint-initdb.d/init-scripts/99-jwt.sql
COPY --from=auth /usr/local/bin/auth /usr/local/bin/auth
COPY --from=auth /usr/local/etc/auth /usr/local/etc/auth
COPY --from=rest /bin/postgrest /usr/local/bin/postgrest
COPY --from=storage /usr/local/bin/node /usr/local/bin/node
COPY --from=storage /usr/lib/libstdc++.so.6 /usr/lib/libgcc_s.so.1 /usr/lib/
COPY --from=storage /app /storage
COPY --from=build /src/dist/server /app
COPY --from=build /src/LICENSE /src/NOTICE /src/TERMS /app/
COPY --from=build /src/dist/seed /demo/seed
COPY demo/sandbox/start.mjs demo/sandbox/door.mjs /demo/

# Postgres, at the version deploy/postgres uses.
FROM supabase/postgres:17.11.0.004@sha256:b15d862126dd2dac02da524696ccfde2dcce2ceaee0a58973b2727befe492706
COPY --from=parts / /
RUN mkdir -p /demo/data && chown -R postgres:postgres /demo
USER postgres
WORKDIR /demo
# The address visitors open. Emailed links use it, so it's fixed when the image is built.
ARG DEMO_URL=http://localhost:8080
# Makes this image's own secrets, applies the migrations, loads the sample company and stops cleanly.
RUN DEMO_URL=$DEMO_URL node start.mjs --build
EXPOSE 8080
STOPSIGNAL SIGTERM
ENTRYPOINT []
CMD ["node", "start.mjs"]

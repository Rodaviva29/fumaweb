# syntax=docker/dockerfile:1

# One way to run this app: `runner`, the production build.
#
# There used to be a second stage running the dev server, because the
# production build compiled the pages into itself and could not show an edit
# until it was rebuilt. It reads them from disk as it serves now, so the dev
# server has nothing left to offer a deployment.

# Node 22 for `node:sqlite`, which the editor's session store uses -- it is
# built into the runtime, so there is no native module to compile and no
# database server to run.
FROM node:22-alpine AS base
# Next's SWC binaries are built against glibc symbols that musl lacks.
# `su-exec` lets the entrypoint fix a root-owned bind mount and then run
# the server as `node` anyway.
RUN apk add --no-cache libc6-compat su-exec
ENV PNPM_HOME="/pnpm"
ENV PATH="$PNPM_HOME:$PATH"
# Pinned rather than whatever corepack defaults to, so the lockfile is read by
# the same pnpm that wrote it.
RUN corepack enable && corepack prepare pnpm@10.13.1 --activate
# `.npmrc` silences this for pnpm-run processes; the server is started
# directly, so it needs its own. `node:sqlite` is still flagged experimental on
# Node 22 and warns once per process without it.
ENV NODE_OPTIONS=--disable-warning=ExperimentalWarning
WORKDIR /app


# --- dependencies ----------------------------------------------------------
# Its own stage so a source change does not re-resolve the tree. The pnpm
# store is a cache mount: it survives between builds but is not in the image.
FROM base AS deps
COPY package.json pnpm-lock.yaml .npmrc ./
RUN --mount=type=cache,id=pnpm,target=/pnpm/store pnpm install --frozen-lockfile


# --- build -----------------------------------------------------------------
FROM base AS builder
COPY --from=deps /app/node_modules ./node_modules
COPY . .
# `content/` is compiled into the build here -- see the note at the top.
RUN pnpm build


# --- production ------------------------------------------------------------
FROM base AS runner
ENV NODE_ENV=production
ENV HOSTNAME=0.0.0.0
ENV PORT=3000

# `output: 'standalone'` leaves these two out, because it cannot know whether
# they are served by the app or by something in front of it.
COPY --from=builder --chown=node:node /app/.next/standalone ./
COPY --from=builder --chown=node:node /app/.next/static ./.next/static
COPY --from=builder --chown=node:node /app/public ./public

# Written at run time, so they are here to be mounted over -- and to exist,
# writable, when they are not.
COPY --from=builder --chown=node:node /app/content ./content
COPY --from=builder --chown=node:node /app/docs.config.json ./docs.config.json
RUN mkdir -p .data public/docs-assets && chown -R node:node .data public

# Pristine copies of every path a volume can cover. An empty mount is filled
# from these on first start -- see `docker-entrypoint.sh`.
RUN mkdir -p .seed
RUN cp -R content .seed/content
RUN cp docs.config.json .seed/docs.config.json
RUN cp -R public/docs-assets .seed/docs-assets
RUN chown -R node:node .seed

COPY --chown=node:node docker-entrypoint.sh /usr/local/bin/docker-entrypoint.sh
RUN chmod +x /usr/local/bin/docker-entrypoint.sh

# Started as root so the entrypoint can chown a mount the host made for root;
# it drops to `node` before the server runs.
EXPOSE 3000
ENTRYPOINT ["/usr/local/bin/docker-entrypoint.sh"]
CMD ["node", "server.js"]

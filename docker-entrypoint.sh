#!/bin/sh
# Prepare the mounted paths, then hand over to the server.
#
# Two things a bind mount does that break this app, and neither can be fixed
# from inside the application:
#
#   1. Mounting an empty host directory over `/app/content` hides the pages
#      that shipped in the image, so the site boots with nothing in it. A
#      platform that pre-creates volume directories -- Coolify does -- makes
#      that the normal first deploy, not an edge case. Each path below is
#      therefore seeded from a pristine copy kept at `/app/.seed`, but only
#      while the mount is still empty: a volume with anything in it is the
#      source of truth and is never written over.
#
#   2. The directory a platform creates is owned by root, and the server runs
#      as `node` (uid 1000), which then cannot save a page. When this script
#      starts as root it fixes the ownership of exactly those paths and drops
#      to `node` before exec'ing. Started as anyone else -- `user:` in compose,
#      a platform that forces a uid -- it skips both and runs as whoever it is.
set -e

APP_DIR=/app
SEED_DIR="$APP_DIR/.seed"
CONFIG_FILE=${FUMAWEB_CONFIG_FILE:-$APP_DIR/docs.config.json}

# `ls -A` is empty for an empty directory, so this is "nothing here yet".
is_empty() {
  [ -z "$(ls -A "$1" 2>/dev/null)" ]
}

seed_directory() {
  source_path=$1
  target_path=$2

  [ -d "$source_path" ] || return 0
  mkdir -p "$target_path"
  if is_empty "$target_path"; then
    cp -R "$source_path/." "$target_path/"
  fi
}

seed_directory "$SEED_DIR/content" "$APP_DIR/content"
seed_directory "$SEED_DIR/docs-assets" "$APP_DIR/public/docs-assets"

# The settings file is seeded rather than left to the application's own
# fallback, so the operator can see and edit it on the host from day one.
if [ ! -f "$CONFIG_FILE" ] && [ -f "$SEED_DIR/docs.config.json" ]; then
  mkdir -p "$(dirname "$CONFIG_FILE")"
  cp "$SEED_DIR/docs.config.json" "$CONFIG_FILE"
fi

if [ "$(id -u)" = '0' ]; then
  chown -R node:node \
    "$APP_DIR/content" \
    "$APP_DIR/public/docs-assets" \
    "$APP_DIR/.data" \
    "$(dirname "$CONFIG_FILE")" 2>/dev/null || true

  exec su-exec node:node "$@"
fi

exec "$@"

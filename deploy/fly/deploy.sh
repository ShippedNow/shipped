#!/usr/bin/env bash
# Deploy the current checkout to one Shipped instance.
#   deploy/fly/deploy.sh <fly-app-name> [extra fly deploy flags]
set -euo pipefail
app="${1:?usage: deploy.sh <fly-app-name> [fly deploy flags]}"
shift
root="$(cd "$(dirname "$0")/../.." && pwd)"
cd "$root"
exec fly deploy "$root" \
  --app "$app" \
  --config deploy/fly/fly.toml \
  --dockerfile Dockerfile \
  --env "SHIPPED_RELEASE=$(git rev-parse --short HEAD 2>/dev/null || echo dev)" \
  "$@"

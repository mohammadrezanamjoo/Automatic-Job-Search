#!/usr/bin/env bash
set -euo pipefail
cd "$(dirname "$0")/.."
for file in server/*.js server/lib/*.js; do node --check "$file"; done
npm run check
npm test
npm run build
npm audit --omit=dev --audit-level=high

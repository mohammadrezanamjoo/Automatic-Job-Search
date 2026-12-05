#!/usr/bin/env bash
set -euo pipefail
cd "$(dirname "$0")/.."
smoke_name="jobradar-smoke-$$"
smoke_volume="${smoke_name}-data"
cleanup() {
  docker rm -f "$smoke_name" >/dev/null 2>&1 || true
  docker volume rm "$smoke_volume" >/dev/null 2>&1 || true
}
trap cleanup EXIT
docker volume create "$smoke_volume" >/dev/null
docker run -d --name "$smoke_name" --read-only --tmpfs /tmp:rw,noexec,nosuid,size=32m \
  --cap-drop ALL --security-opt no-new-privileges:true \
  -e SETUP_TOKEN=smoke-only-bootstrap -e ENCRYPTION_KEY="$(openssl rand -hex 32)" \
  -p 127.0.0.1::3100 -v "$smoke_volume:/app/data" jobradar:local >/dev/null
smoke_port="$(docker port "$smoke_name" 3100/tcp | cut -d: -f2)"
for attempt in $(seq 1 30); do
  if curl -fsS "http://127.0.0.1:$smoke_port/api/health" >/dev/null 2>&1; then break; fi
  sleep 1
done
curl -fsS "http://127.0.0.1:$smoke_port/api/health"
curl -fsS "http://127.0.0.1:$smoke_port/" | head -c 100
curl -fsS -X POST -H 'Content-Type: application/json' \
  -d '{"password":"docker-smoke-password-123","setupToken":"smoke-only-bootstrap"}' \
  "http://127.0.0.1:$smoke_port/api/auth/setup"
docker restart "$smoke_name" >/dev/null
smoke_port="$(docker port "$smoke_name" 3100/tcp | cut -d: -f2)"
for attempt in $(seq 1 30); do
  if curl -fsS "http://127.0.0.1:$smoke_port/api/health" >/dev/null 2>&1; then break; fi
  sleep 1
done
curl -fsS "http://127.0.0.1:$smoke_port/api/auth" | python3 -c 'import json,sys; assert not json.load(sys.stdin)["setupRequired"]; print("PASS: hardened Docker runtime, database persistence after restart")'

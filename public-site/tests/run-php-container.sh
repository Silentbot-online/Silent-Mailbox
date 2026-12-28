#!/bin/sh
set -eu

cd "$(dirname "$0")/.."
container_name="silent-mailbox-php-test-$$"
cleanup() { docker rm -f "$container_name" >/dev/null 2>&1 || true; }
trap cleanup EXIT HUP INT TERM

docker run -d --name "$container_name" -p 127.0.0.1::8765 \
  -v "$(pwd):/app:ro" -w /app php:8.3-cli \
  php -S 0.0.0.0:8765 -t public_html tests/router.php >/dev/null
port=$(docker port "$container_name" 8765/tcp | sed 's/.*://')
python3 tests/test_mcp.py "http://127.0.0.1:$port"

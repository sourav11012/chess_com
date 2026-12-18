#!/usr/bin/env bash
set -euo pipefail
set -m # Give each service a process group so cleanup also stops its children.

cd "$(dirname "${BASH_SOURCE[0]}")"

if ! command -v node >/dev/null 2>&1; then
  echo "Install Node.js 22 before running this script." >&2
  exit 1
fi

# shortcut: installs only missing dependencies, reinstall after changing package files.
if [[ ! -f backend/node_modules/express/package.json ]]; then
  (cd backend && npm ci)
fi
if [[ ! -x frontend/node_modules/.bin/react-scripts ]]; then
  if ! command -v pnpm >/dev/null 2>&1; then
    echo "Install pnpm 10 with npm install -g pnpm@10, then retry." >&2
    exit 1
  fi
  (cd frontend && pnpm install --frozen-lockfile)
fi

backend_pid=""
frontend_pid=""
cleanup() {
  for pid in "$backend_pid" "$frontend_pid"; do
    if [[ -n "$pid" ]]; then
      kill -- "-$pid" 2>/dev/null || true
    fi
  done
  for pid in "$backend_pid" "$frontend_pid"; do
    if [[ -n "$pid" ]]; then
      wait "$pid" 2>/dev/null || true
    fi
  done
}
trap cleanup EXIT
trap 'exit 130' INT
trap 'exit 143' TERM

echo "Starting the app at http://localhost:3001 (API: http://localhost:3000)."
echo "Press Ctrl+C to stop both services."

(cd backend && exec env PORT=3000 node server.js) &
backend_pid=$!
(cd frontend && exec env PORT=3001 BROWSER=none CI=true ./node_modules/.bin/react-scripts start) &
frontend_pid=$!

while kill -0 "$backend_pid" 2>/dev/null && kill -0 "$frontend_pid" 2>/dev/null; do
  sleep 1
done

status=0
if ! kill -0 "$backend_pid" 2>/dev/null; then
  wait "$backend_pid" || status=$?
else
  wait "$frontend_pid" || status=$?
fi
exit "$status"

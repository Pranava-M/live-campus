#!/usr/bin/env sh
# Starts all of Live Campus on macOS or Linux: backend (http://localhost:8090), website (http://localhost:5180)
# and, when there is something to count, the camera counter. Logs go to backend/data/logs/. Ctrl+C stops it all.
#   ./start.sh          use the cameras in camera-agent/cameras.json
#   ./start.sh --demo   count people in a public sample video instead of CCTV
set -eu

ROOT=$(cd "$(dirname "$0")" && pwd)
DEMO=0
[ "${1:-}" = "--demo" ] && DEMO=1
LOGS="$ROOT/backend/data/logs"
SETTINGS="$ROOT/camera-agent/cameras.json"
VENV="$ROOT/camera-agent/.venv-unix"
PIDS=""

need() {
  command -v "$1" >/dev/null 2>&1 || { echo "Missing '$1'. $2" >&2; exit 1; }
}
up() {
  curl -fsS -o /dev/null --max-time 3 "$1" 2>/dev/null
}
stop_all() {
  for p in $PIDS; do kill "$p" 2>/dev/null || true; done
}
trap 'stop_all' EXIT
trap 'exit 130' INT TERM

need java "Install a Java Development Kit 17 or newer (https://adoptium.net)."
need node "Install Node.js 20 or newer (https://nodejs.org)."
need npm  "Install Node.js 20 or newer (https://nodejs.org)."
need curl "Install curl."
mkdir -p "$LOGS"

if [ ! -d "$ROOT/frontend/node_modules" ]; then
  echo "Installing the website's packages (first run only)..."
  (cd "$ROOT/frontend" && npm install --no-audit --no-fund)
fi

if up http://localhost:8090/actuator/health; then
  echo "The backend is already running on http://localhost:8090."
else
  echo "Starting the backend on http://localhost:8090 (log: backend/data/logs/backend.log)..."
  (cd "$ROOT/backend" && exec sh ./mvnw -q -Dspring-boot.run.profiles=dev spring-boot:run) >"$LOGS/backend.log" 2>&1 &
  PIDS="$PIDS $!"
fi

if up http://localhost:5180; then
  echo "The website is already running on http://localhost:5180."
else
  echo "Starting the website on http://localhost:5180 (log: backend/data/logs/frontend.log)..."
  (cd "$ROOT/frontend" && exec npm run dev) >"$LOGS/frontend.log" 2>&1 &
  PIDS="$PIDS $!"
fi

echo "Waiting for the backend. The first run downloads Maven and the libraries, so it can take a few minutes..."
waited=0
until up http://localhost:8090/actuator/health; do
  if [ "$waited" -ge 600 ]; then
    echo "The backend didn't start within 10 minutes. See backend/data/logs/backend.log:" >&2
    tail -n 30 "$LOGS/backend.log" >&2 || true
    exit 1
  fi
  sleep 3
  waited=$((waited + 3))
done
echo "Backend is up."

cameras_ready() {
  [ -f "$SETTINGS" ] && ! grep -qE 'camera-ip|PASTE|CHANGE_ME' "$SETTINGS"
}

run_counter=0
if [ "$DEMO" = 1 ] || cameras_ready; then
  run_counter=1
elif [ ! -f "$SETTINGS" ]; then
  cp "$ROOT/camera-agent/cameras.example.json" "$SETTINGS"
fi

if [ "$run_counter" = 1 ]; then
  need python3 "Install Python 3.9 or newer for the camera counter."
  if [ ! -x "$VENV/bin/python" ]; then
    echo "Setting up the camera counter (first run only; downloads the person detector)..."
    python3 -m venv "$VENV"
    "$VENV/bin/python" -m pip install -q --upgrade pip
    if [ "$(uname -s)" = "Linux" ] && ! command -v nvidia-smi >/dev/null 2>&1; then
      # No NVIDIA GPU: the CPU build of PyTorch is a fraction of the download.
      "$VENV/bin/python" -m pip install -q torch torchvision --index-url https://download.pytorch.org/whl/cpu
    fi
    "$VENV/bin/python" -m pip install -q -r "$ROOT/camera-agent/requirements.txt" || { rm -rf "$VENV"; echo "Installing the camera counter failed." >&2; exit 1; }
  fi
  if [ "$DEMO" = 1 ]; then set -- --demo; else set --; fi
  echo "Starting the camera counter (log: backend/data/logs/camera.log)..."
  (cd "$ROOT/camera-agent" && exec "$VENV/bin/python" counter.py "$@") >"$LOGS/camera.log" 2>&1 &
  PIDS="$PIDS $!"
else
  echo "No cameras yet. Put each camera's name and stream address in camera-agent/cameras.json and run this again,"
  echo "or run ./start.sh --demo to try it with a sample video."
fi

echo ""
echo "Live Campus is running at http://localhost:5180  (Ctrl+C stops it)"
echo "The first account you create becomes the admin. The verification email is shown on the screen."
if command -v open >/dev/null 2>&1; then open http://localhost:5180 >/dev/null 2>&1 || true
elif command -v xdg-open >/dev/null 2>&1; then xdg-open http://localhost:5180 >/dev/null 2>&1 || true
fi
wait

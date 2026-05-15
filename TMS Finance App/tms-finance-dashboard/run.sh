#!/usr/bin/env bash
set -euo pipefail

SCRIPT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
cd "$SCRIPT_DIR"

# Check Python
if ! command -v python3 &>/dev/null; then
  echo "Error: python3 not found." >&2
  exit 1
fi

# Install dependencies if needed
if ! python3 -c "import webview, pandas" &>/dev/null 2>&1; then
  echo "Installing dependencies..."
  python3 -m pip install -r requirements.txt
fi

python3 main.py

#!/usr/bin/env bash
set -euo pipefail

SCRIPT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
VENV_DIR="$SCRIPT_DIR/.venv"
REQ_FILE="$SCRIPT_DIR/requirements-frozen.txt"

# Locate Python >= 3.10
PYTHON_BIN=""
for candidate in python3.14 python3.13 python3.12 python3.11 python3.10 python3; do
    if command -v "$candidate" &>/dev/null; then
        if "$candidate" -c 'import sys; sys.exit(0 if sys.version_info >= (3, 10) else 1)' 2>/dev/null; then
            PYTHON_BIN="$candidate"
            break
        fi
    fi
done

if [ -z "$PYTHON_BIN" ]; then
    echo "Error: Python >= 3.10 is required to recreate this environment." >&2
    exit 1
fi

echo "==> Using Python interpreter: $($PYTHON_BIN --version) ($PYTHON_BIN)"
echo "==> Creating virtual environment at: $VENV_DIR"
rm -rf "$VENV_DIR"
"$PYTHON_BIN" -m venv "$VENV_DIR"

echo "==> Writing frozen requirements to: $REQ_FILE"
cat << 'EOF' > "$REQ_FILE"
pillow>=10.0.0
numpy>=1.24.0
EOF

echo "==> Upgrading pip..."
"$VENV_DIR/bin/pip" install --upgrade pip

echo "==> Installing frozen dependencies..."
"$VENV_DIR/bin/pip" install -r "$REQ_FILE"

echo "==> Successfully recreated virtual environment at $VENV_DIR"

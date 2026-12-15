#!/usr/bin/env bash
set -euo pipefail

if ! command -v gitleaks >/dev/null 2>&1; then
  echo "[ERROR] gitleaks is not installed. Install via brew/apt/choco before committing." >&2
  exit 1
fi

gitleaks protect --staged --redact --config .gitleaks.toml

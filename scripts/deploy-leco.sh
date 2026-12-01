#!/usr/bin/env bash
# Đẩy mã nguồn từ máy Windows lên leco rồi khởi động lại container.
# Chạy trong Git Bash:  bash scripts/deploy-leco.sh
# Không đụng tới data/, .env và các mục tiêu đang có trên leco (chỉ ghi đè file trùng tên).
set -euo pipefail
unset NO_COLOR
SSH=/c/Windows/System32/OpenSSH/ssh.exe
REMOTE_DIR='~/giam-sat-muc-tieu'
cd "$(dirname "$0")/.."

tar czf - --exclude=node_modules --exclude=data --exclude=.env --exclude=.git --exclude=.claude \
  --exclude='goals/demo-*' --exclude=samples \
  src public importers scripts test goals package.json package-lock.json docker-compose.yml README.md .gitignore \
  | "$SSH" leco-https "mkdir -p $REMOTE_DIR && tar xzf - -C $REMOTE_DIR"

"$SSH" leco-https "cd $REMOTE_DIR && docker compose up -d && docker compose restart && sleep 4 && curl -fsS http://10.7.0.21:4400/healthz"
echo
echo "Đã triển khai."

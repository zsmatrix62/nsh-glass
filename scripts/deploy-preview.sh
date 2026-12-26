#!/usr/bin/env bash
# 把 build-preview.sh 的产物同步到线上部署目录，并做 HTTP 校验。
# 默认是 dry-run：只打印目标与产物规模，不写任何文件。
# 真正部署需要显式传 --confirm：
#   scripts/deploy-preview.sh --confirm
# 会写入 /home/kyle/prototypes/nsh-glass/（rsync -a --delete）。
set -euo pipefail

ROOT="$(cd "$(dirname "${BASH_SOURCE[0]}")/.." && pwd)"
cd "$ROOT"
export PATH="$HOME/.local/bin:$PATH"

TARGET="/home/kyle/prototypes/nsh-glass/"
BUILD_OUT=".nsh/out/web"
URL="https://proto.eeerr.cc/nsh-glass/"
CONFIRM=0
SKIP_BUILD=0
while [[ $# -gt 0 ]]; do
  case "$1" in
    --confirm) CONFIRM=1; shift ;;
    --skip-build) SKIP_BUILD=1; shift ;;
    --target) TARGET="${2:?--target 需要目录}"; shift 2 ;;
    --url) URL="${2:?--url 需要 URL}"; shift 2 ;;
    -h|--help) sed -n '2,9p' "$0"; exit 0 ;;
    *) echo "未知参数：$1" >&2; exit 2 ;;
  esac
done

if [[ "$SKIP_BUILD" -eq 1 ]]; then
  OUT="$BUILD_OUT"
else
  bash "$ROOT/scripts/build-preview.sh" --out "$BUILD_OUT"
  OUT="$BUILD_OUT"
fi

APP_DIR="$(find "$OUT" -maxdepth 2 -type f -name index.html -printf '%h\n' | head -n 1 || true)"
if [[ -z "${APP_DIR:-}" || ! -s "$APP_DIR/index.html" ]]; then
  echo "[deploy] 失败：产物目录无有效 index.html（先运行 scripts/build-preview.sh）" >&2
  exit 1
fi
FILE_COUNT="$(find "$APP_DIR" -type f | wc -l | tr -d ' ')"
TOTAL_BYTES="$(find "$APP_DIR" -type f -printf '%s\n' | awk '{s+=$1} END {print s+0}')"
if [[ "$FILE_COUNT" -lt 5 || "$TOTAL_BYTES" -lt 100000 ]]; then
  echo "[deploy] 失败：产物为空或过小（files=$FILE_COUNT bytes=$TOTAL_BYTES）" >&2
  exit 1
fi

echo "[deploy] 产物：$APP_DIR（$FILE_COUNT files, $TOTAL_BYTES bytes）"
echo "[deploy] 目标目录：$TARGET"
echo "[deploy] 校验 URL：$URL"

if [[ "$CONFIRM" -ne 1 ]]; then
  echo "[deploy] DRY-RUN：未写入目标目录。确认覆盖请加 --confirm"
  exit 0
fi

mkdir -p "$TARGET"
echo "[deploy] 执行 rsync -a --delete $APP_DIR/ $TARGET"
rsync -a --delete "$APP_DIR/" "$TARGET"

if ! grep -q 'rel="icon"' "$TARGET/index.html"; then
  echo "[deploy] 失败：部署后的 index.html 缺少 favicon 注入" >&2
  exit 1
fi

STATUS="$(curl -sI -o /dev/null -w '%{http_code}' "$URL")"
echo "[deploy] curl -sI $URL -> HTTP $STATUS"
if [[ "$STATUS" != "200" && "$STATUS" != "301" && "$STATUS" != "302" ]]; then
  echo "[deploy] 失败：HTTP $STATUS" >&2
  exit 1
fi
echo "[deploy] OK"

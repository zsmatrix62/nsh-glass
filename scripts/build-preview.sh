#!/usr/bin/env bash
# 打包预览应用到静态 Web 站点，并注入 favicon，避免浏览器请求 /favicon.ico 产生 404。
# 用法：scripts/build-preview.sh [--out DIR]
# 默认输出到仓库内 .nsh/out/web（已在 .gitignore 中忽略）。
# 只构建，不触碰线上部署目录。
set -euo pipefail

ROOT="$(cd "$(dirname "${BASH_SOURCE[0]}")/.." && pwd)"
cd "$ROOT"
export PATH="$HOME/.local/bin:$PATH"

OUT=".nsh/out/web"
while [[ $# -gt 0 ]]; do
  case "$1" in
    --out) OUT="${2:?--out 需要目录}"; shift 2 ;;
    -h|--help) sed -n '2,8p' "$0"; exit 0 ;;
    *) echo "未知参数：$1" >&2; exit 2 ;;
  esac
done

if ! command -v nsh >/dev/null 2>&1; then
  echo "找不到 nsh CLI（需要 NSH >= 0.11，PATH 包含 \$HOME/.local/bin）" >&2
  exit 1
fi

rm -rf "$OUT"
mkdir -p "$OUT"
echo "[build] nsh package preview --target web --out $OUT"
nsh package preview --target web --out "$OUT"

# 产物位于 $OUT/<应用名>/（preview 的 name 是 "NSH Glass"）；找到含 index.html 的目录。
APP_DIR="$(find "$OUT" -maxdepth 2 -type f -name index.html -printf '%h\n' | head -n 1)"
if [[ -z "${APP_DIR:-}" ]]; then
  echo "[build] 失败：$OUT 下未找到 index.html" >&2
  exit 1
fi
if [[ ! -f "$APP_DIR/index.html" || ! -s "$APP_DIR/index.html" ]]; then
  echo "[build] 失败：$APP_DIR/index.html 不存在或为空" >&2
  exit 1
fi

# 注入 favicon（幂等）：<link rel="icon" href="data:,">
if ! grep -q 'rel="icon"' "$APP_DIR/index.html"; then
  python3 - "$APP_DIR/index.html" <<'PY'
import pathlib, sys
p = pathlib.Path(sys.argv[1])
html = p.read_text()
tag = '<link rel="icon" href="data:,">\n'
if "</head>" not in html:
    raise SystemExit("index.html 缺少 </head>，无法注入 favicon")
p.write_text(html.replace("</head>", tag + "</head>", 1))
PY
fi
grep -q 'rel="icon"' "$APP_DIR/index.html" || { echo "[build] 失败：favicon 注入未生效" >&2; exit 1; }

# 校验产物非空
FILE_COUNT="$(find "$APP_DIR" -type f | wc -l | tr -d ' ')"
TOTAL_BYTES="$(find "$APP_DIR" -type f -printf '%s\n' | awk '{s+=$1} END {print s+0}')"
if [[ "$FILE_COUNT" -lt 5 || "$TOTAL_BYTES" -lt 100000 ]]; then
  echo "[build] 失败：产物过少（file_count=$FILE_COUNT, bytes=$TOTAL_BYTES）" >&2
  exit 1
fi

echo "[build] OK: $APP_DIR ($FILE_COUNT files, $TOTAL_BYTES bytes)"
echo "APP_DIR=$APP_DIR"

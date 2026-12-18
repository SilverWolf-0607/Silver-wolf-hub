#!/usr/bin/env bash
# 助理模式（local-assistant）· 手机版离线安装（装到 dsh-go 的 profile）
#
# 用法：
#   bash install.sh            # 装到 web profile（dsh-go 手机版默认）
#   bash install.sh <profile>  # 装到别的 profile
#
# 前提：本机已经有 dsh 命令（打开过一次 dsh-go 的本机引擎就会有）。
# 网页版：改用 local-assistant-0.2.0-web.tgz，见「网页版安装说明.md」。
set -euo pipefail

HERE="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
PROFILE="${1:-web}"
DSH_DIR="${DSH_HOME:-$HOME/.dsh}"

# 自动找同目录里的 npm 包（版本号变了也不用改脚本）
PKG="$(ls "$HERE"/local-assistant-*.tgz 2>/dev/null | grep -v -- '-web\.tgz$' | head -1)"
if [ -z "$PKG" ] || [ ! -f "$PKG" ]; then
  echo "✗ 找不到 local-assistant-*.tgz（不要用 -web.tgz 或 -src.tar.gz）" >&2
  exit 1
fi
NAME="$(basename "$PKG")"

if ! command -v dsh >/dev/null 2>&1; then
  echo "✗ 没有找到 dsh 命令。" >&2
  echo "  先在 App 里打开本机引擎，或确认终端用的是 dsh-go 自带的运行时。" >&2
  exit 1
fi

# 先把包收进 ~/.dsh 固定位置再安装：否则 profile 里会记下 file:/sdcard/... 这种
# 绝对路径，别人挪走/删掉原始文件后，以后任何一次 pnpm install 都会失败。
STORE="$DSH_DIR/dsh-go/plugins/.packages"
mkdir -p "$STORE"
cp -f "$PKG" "$STORE/$NAME"
echo "==> 包已归档到 $STORE/$NAME"

echo "==> 安装 local-assistant 到 profile「$PROFILE」"
dsh plugin --profile "$PROFILE" add "$STORE/$NAME"

echo
echo "✓ 装好了。还剩一步："
echo "  App →「引擎」页 → 重启引擎（插件只有重启后才会加载）"
echo
echo "重启后：新对话时把模式切到「助理模式」，直接说任务即可。"
echo "如果模式下拉里没有「助理模式」，看这个文件："
echo "  \$DSH_HOME/profiles/$PROFILE/node_modules/local-assistant/data/preset-declare.json"

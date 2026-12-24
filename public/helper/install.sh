#!/bin/bash
# 돈작가 도우미 설치 (맥) — 터미널에 한 줄:
#   curl -fsSL https://cardnews-remixer.vercel.app/helper/install.sh | bash
# 지우기:
#   curl -fsSL https://cardnews-remixer.vercel.app/helper/install.sh | bash -s uninstall
set -e
BASE="${DONJAKGA_BASE:-https://cardnews-remixer.vercel.app}"
DIR="$HOME/Library/Application Support/DonjakgaHelper"
LABEL="com.donjakga.helper"
PLIST="$HOME/Library/LaunchAgents/$LABEL.plist"
UIDN="$(id -u)"

say() { printf '\n\033[1m%s\033[0m\n' "$1"; }

if [ "${1:-}" = "uninstall" ]; then
  launchctl bootout "gui/$UIDN/$LABEL" 2>/dev/null || true
  rm -f "$PLIST"
  rm -rf "$DIR"
  say "돈작가 도우미를 지웠어요."
  exit 0
fi

say "돈작가 도우미 설치를 시작해요 (1~2분)"
mkdir -p "$DIR" "$HOME/Library/LaunchAgents"

if [ ! -d "/Applications/Google Chrome.app" ] && [ ! -d "/Applications/Microsoft Edge.app" ]; then
  say "⚠️ 크롬이 없어요. https://www.google.com/chrome 에서 크롬을 먼저 설치한 뒤 다시 실행해 주세요."
  exit 1
fi

# Node 22 이상 — 없으면 도우미 폴더 안에만 받아 둔다 (컴퓨터 전체에 설치하지 않음)
NODE=""
if command -v node >/dev/null 2>&1; then
  V="$(node -p 'process.versions.node.split(".")[0]' 2>/dev/null || echo 0)"
  if [ "$V" -ge 22 ] 2>/dev/null; then NODE="$(command -v node)"; fi
fi
if [ -z "$NODE" ] && [ -x "$DIR/node/bin/node" ]; then NODE="$DIR/node/bin/node"; fi
if [ -z "$NODE" ]; then
  say "1/3 Node 받는 중…"
  ARCH="$(uname -m)"; [ "$ARCH" = "x86_64" ] && ARCH="x64"
  SUMS="$(curl -fsSL https://nodejs.org/dist/latest-v22.x/SHASUMS256.txt)"
  FILE="$(printf '%s\n' "$SUMS" | awk '{print $2}' | grep -E "^node-v22\.[0-9.]+-darwin-$ARCH\.tar\.gz$" | head -1)"
  [ -n "$FILE" ] || { say "Node 파일을 찾지 못했어요. 인터넷 연결을 확인해 주세요."; exit 1; }
  TMP="$(mktemp -d)"
  curl -fsSL "https://nodejs.org/dist/latest-v22.x/$FILE" -o "$TMP/$FILE"
  WANT="$(printf '%s\n' "$SUMS" | awk -v f="$FILE" '$2==f{print $1}')"
  GOT="$(shasum -a 256 "$TMP/$FILE" | awk '{print $1}')"
  [ "$WANT" = "$GOT" ] || { say "받은 Node 파일이 맞지 않아요. 다시 실행해 주세요."; exit 1; }
  rm -rf "$DIR/node"; mkdir -p "$DIR/node"
  tar -xzf "$TMP/$FILE" -C "$DIR/node" --strip-components=1
  rm -rf "$TMP"
  NODE="$DIR/node/bin/node"
fi

say "2/3 도우미 받는 중…"
curl -fsSL "$BASE/helper/donjakga-helper.mjs" -o "$DIR/donjakga-helper.new.mjs"
"$NODE" --check "$DIR/donjakga-helper.new.mjs"
mv "$DIR/donjakga-helper.new.mjs" "$DIR/donjakga-helper.mjs"

say "3/3 컴퓨터 켤 때 저절로 켜지게 등록하는 중…"
cat > "$PLIST" <<EOF
<?xml version="1.0" encoding="UTF-8"?>
<!DOCTYPE plist PUBLIC "-//Apple//DTD PLIST 1.0//EN" "http://www.apple.com/DTDs/PropertyList-1.0.dtd">
<plist version="1.0"><dict>
  <key>Label</key><string>$LABEL</string>
  <key>ProgramArguments</key><array><string>$NODE</string><string>$DIR/donjakga-helper.mjs</string></array>
  <key>RunAtLoad</key><true/>
  <key>KeepAlive</key><true/>
  <key>StandardOutPath</key><string>$DIR/helper.log</string>
  <key>StandardErrorPath</key><string>$DIR/helper.log</string>
</dict></plist>
EOF
launchctl bootout "gui/$UIDN/$LABEL" 2>/dev/null || true
launchctl bootstrap "gui/$UIDN" "$PLIST"

for i in $(seq 1 20); do
  if curl -fsS "http://127.0.0.1:17345/status" >/dev/null 2>&1; then
    say "✅ 설치 끝! 돈작가 스튜디오 › API 연결 화면으로 돌아가면 초록불이 켜져요."
    exit 0
  fi
  sleep 0.5
done
say "도우미가 아직 안 켜졌어요. 잠시 뒤 API 연결 화면을 새로고침해 보세요. (기록: $DIR/helper.log)"

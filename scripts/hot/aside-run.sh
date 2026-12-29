#!/bin/zsh
# 매일 아침 launchd 가 실행: 최신 코드 받기 → Aside 켜기 → 인기 카드뉴스 수집·업로드
export PATH="/opt/homebrew/bin:/usr/local/bin:/usr/bin:/bin:$HOME/.local/bin"
BASE="$HOME/.cardnews-hot"
mkdir -p "$BASE/logs"
LOG="$BASE/logs/$(date +%Y-%m-%d).log"
# 맥이 잠들지 않게 하면서 명령의 종료 코드를 그대로 돌려준다 (caffeinate 로 감싸면 종료 코드 2(사람 확인)가 안 넘어와 재시도만 반복했음)
run_awake() { caffeinate -i -w $$ & local cpid=$!; "$@"; local rc=$?; kill $cpid 2>/dev/null; return $rc; }
# 한 번 실행이 다음 날 아침까지 이어지면 launchd 가 그날 실행을 건너뛴다 → 재시도는 이 시각까지만
DEADLINE=$(( $(date +%s) + 6*3600 ))
{
  echo "===== $(date '+%F %T') ====="
  [ -d "$BASE/repo/.git" ] || git clone -q https://github.com/amagetdon/cardnews-remixer.git "$BASE/repo"
  git -C "$BASE/repo" fetch -q origin
  # main 에 Aside 수집기가 들어가 있으면 main, 아직 머지 전이면 작업 브랜치 코드 사용
  if git -C "$BASE/repo" cat-file -e origin/main:scripts/hot/aside-collect.mjs 2>/dev/null; then REF=origin/main; else REF=origin/feat/aside-collector; fi
  git -C "$BASE/repo" checkout -q --detach "$REF"
  [ -f "$BASE/sharp/node_modules/sharp/lib/index.js" ] || npm i --prefix "$BASE/sharp" sharp@0.34.5 --silent
  # 다음 실행부터는 최신 실행 스크립트를 쓰도록 스스로 갱신
  cp "$BASE/repo/scripts/hot/aside-run.sh" "$BASE/run.sh.new" && mv "$BASE/run.sh.new" "$BASE/run.sh" && chmod +x "$BASE/run.sh"
  # 영상 만들기 > 인기 영상 (쇼핑 릴스) — 출처가 타임투 순위판이면 Aside·인스타가 필요 없으니 맨 먼저 돌린다
  # (사진 수집이 인스타 사람 확인·Aside 먹통으로 몇 시간 재시도해도 인기 영상은 매일 갱신되게)
  # 수집 출처는 scripts/accounts.json 의 "source" 하나로 정한다: "timeto"(타임투 순위판) / "instagram"(이 Aside 로 직접)
  REELS="$BASE/repo/scripts/reels/aside-collect-reels.mjs"
  SRC=$(node -e 'try{process.stdout.write(String(require(process.argv[1]).source||"timeto"))}catch(e){process.stdout.write("timeto")}' "$BASE/repo/scripts/accounts.json")
  if [ -f "$REELS" ] && [ "$SRC" != "instagram" ]; then
    run_awake node "$REELS" || echo "❌ 인기 영상 수집 실패 — 어제 데이터 그대로"
  fi
  pgrep -xq Aside || { open -ga Aside; sleep 30; }
  # 실패하면(Aside 먹통·인터넷 끊김 등) 기존 데이터는 그대로 두고, 15분 간격으로 최대 5번 다시 시도
  # caffeinate: 수집하는 동안 맥이 잠들지 않게
  ok=0; T0=$(date +%s)
  for i in 1 2 3 4 5; do
    run_awake node "$BASE/repo/scripts/hot/aside-collect.mjs"; rc=$?
    if [ $rc = 0 ]; then ok=1; break; fi
    # 인스타 '사람인지 확인' 화면(종료 코드 2)이면 다시 시도하지 않고 바로 다음 단계로
    if [ $rc = 2 ]; then echo "⛔ 인스타 사람 확인 화면 — 카드뉴스 수집 건너뜀 (기존 데이터 유지)"; break; fi
    if [ $(( $(date +%s) + 900 )) -gt $DEADLINE ]; then echo "⏱ 재시도 시간(6시간)이 지나서 오늘은 그만 — 내일 아침 다시"; break; fi
    echo "다시 시도 ($i/5) — 15분 뒤"; sleep 900
  done
  [ $ok = 1 ] || echo "❌ 오늘 수집 실패 — 사이트에는 어제 데이터가 그대로 보여요"
  T1=$(date +%s); echo "⏱ 사진 수집 $(( (T1-T0)/60 ))분"
  # 영상 만들기 > 인기 영상 (쇼핑 릴스) — 실패해도 카드뉴스 수집에는 영향 없음
  # 수집 출처는 scripts/accounts.json 의 "source" 하나로 정한다: "timeto"(타임투 순위판) / "instagram"(이 Aside 로 직접)
  # 사람 확인 화면이 떴으면(rc 2) 인스타를 더 열지 않는다
  if [ -f "$REELS" ] && [ "$SRC" = "instagram" ] && [ "$rc" != 2 ]; then
    sleep 600  # 인스타를 연달아 열지 않게 10분 쉬고 시작
    run_awake node "$REELS" || echo "❌ 인기 영상 수집 실패 — 어제 데이터 그대로"
    T2=$(date +%s); echo "⏱ 영상 수집 $(( (T2-T1)/60 ))분 · 사진+영상 합계 $(( (T2-T0)/60 ))분"
  fi
} >> "$LOG" 2>&1
# 30일 지난 로그 정리
find "$BASE/logs" -name '*.log' -mtime +30 -delete

// 인기 영상(쇼핑 릴스) 수집기 — 출처 두 가지, scripts/accounts.json 의 "source" 하나로 바꾼다.
//   "timeto"    : 타임투 공유 순위판(정기 수집 + 수강생 관측) 목록을 그대로 받아 온다. Aside·인스타 로그인 필요 없음.
//                 직원 코드는 이 맥의 ~/Desktop/타임투-직원-배포-2026-12-03/2. 직원 코드.txt 에서 실행할 때만 읽고
//                 저장소·로그·GitHub·Vercel 어디에도 남기지 않는다 (TIMETO_CODE_FILE 로 경로 변경 가능).
//   "instagram" : Aside 브라우저(인스타 로그인 상태)로 계정별 최근 릴스의 조회수·댓글을 직접 모은다.
//                 매일 아침 aside-run.sh 가 인기 카드뉴스(사진 게시물) 수집 바로 뒤에 같은 Aside 로 이어서 돈다.
//
// 인기 카드뉴스 수집(scripts/hot/aside-collect.mjs)과 같은 방식: 이 맥에서 매일 아침 aside-run.sh 가 실행.
// 인스타 내부 API(clips/user)를 로그인한 탭 안에서 불러 릴스 목록을 한 번에 받는다 (격자 마우스 올리기보다 빠르고 정확).
// 결과는 reels-data 브랜치에 reels.json + thumbs/<code>.webp 로 올린다 (사이트는 10분 안에 반영).
//
// 계정 목록: scripts/accounts.json — 사진·영상이 같이 쓰는 하나의 목록 (GitHub main 기준, 고치면 다음 실행부터 반영)
// 인스타 직접(instagram) 모드: 바로 앞에 도는 사진 수집기(scripts/hot/aside-collect.mjs)가 계정을 한 번 훑으며
//   본 릴스를 BASE/reels-seen.json 에 넘겨 준다 → 먼저 합치고,
//   이어서 모든 계정의 릴스 탭을 직접 훑어 조회수·댓글·영상 주소를 채운다 (격자에는 조회수가 안 나옴).
// 카테고리: 사진 쪽과 같은 카테고리·규칙 (classify.mjs — 캡션 + 썸네일 속 글자·장면, 이 맥 안에서만, AI 키 없음)
// AI 를 쓰지 않는 스크립트 조종(aside repl)이라 Aside 크레딧이 들지 않는다.
//
// 사용: node scripts/reels/aside-collect-reels.mjs            (수집 + 업로드)
//       node scripts/reels/aside-collect-reels.mjs --no-push  (수집만)
//       REELS_ACCOUNTS=a,b node scripts/reels/aside-collect-reels.mjs --no-push  (일부 계정만 시험)

import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { execFileSync } from "node:child_process";
import { fileURLToPath } from "node:url";
import { classifyReel } from "./classify.mjs";

const HERE = path.dirname(fileURLToPath(import.meta.url));
const HOME = os.homedir();
const BASE = process.env.HOT_BASE || path.join(HOME, ".cardnews-hot");
const OUT = path.join(BASE, "reels-data");
const ASIDE = process.env.ASIDE_BIN || path.join(HOME, ".local/bin/aside");
const REPO = process.env.HOT_DATA_REPO || "amagetdon/cardnews-remixer";
const BRANCH = "reels-data";
const PER_ACCOUNT = Number(process.env.REELS_PER_ACCOUNT || 36); // 계정당 최근 릴스 몇 개
const BATCH = 4; // 한 번의 Aside 실행에서 볼 계정 수 (1회 150초 제한)
const KEEP_DAYS = 60; // 이보다 오래된 릴스는 목록에서 뺀다
const PUSH = !process.argv.includes("--no-push");

const log = (...a) => console.log(new Date().toLocaleTimeString("ko-KR"), ...a);
const sh = (cmd, args, opts = {}) => execFileSync(cmd, args, { encoding: "utf8", stdio: ["ignore", "pipe", "pipe"], ...opts });

function repl(code) {
  const wrapped = `
let __out;
try { ${code} } finally { for (const __t of [...tabs]) { try { await closeTab(__t); } catch (e) {} } }
console.log("@@OUT@@" + JSON.stringify(__out));`;
  const stdout = execFileSync(ASIDE, ["repl", wrapped], { encoding: "utf8", timeout: 170_000, maxBuffer: 50 * 1024 * 1024 });
  const line = stdout.split("\n").reverse().find((l) => l.startsWith("@@OUT@@"));
  if (!line) throw new Error(`Aside 응답을 못 읽었어요: ${stdout.slice(-400)}`);
  return JSON.parse(line.slice(7));
}

/**
 * 계정 여러 개의 최근 릴스 — 로그인한 탭으로 각 계정의 릴스 탭(/계정/reels/)을 열고,
 * 인스타 화면이 스스로 받아 오는 graphql 응답(clips_connection)을 그대로 읽는다.
 * (2026-12 기준 clips/user · web_profile_info 내부 API 는 404 로 막힘)
 */
export function scrapeReels(accounts) {
  return repl(`
const out = {};
let cur = null;
const bucket = [];
await openTab("about:blank");
page.on("response", async (res) => {
  try {
    if (res.status() === 429 && res.url().includes("instagram.com/")) out.__limited = true;
    if (!res.url().includes("/graphql")) return;
    const t = await res.text();
    if (t.includes("clips_connection")) bucket.push({ who: cur, t });
  } catch (e) {}
});
const pick = (o, want, d = 0, acc = []) => {
  if (!o || typeof o !== "object" || d > 40) return acc;
  if (o.code && o.product_type === "clips") { acc.push(o); return acc; }
  for (const v of Array.isArray(o) ? o : Object.values(o)) pick(v, want, d + 1, acc);
  return acc;
};
for (const u of ${JSON.stringify(accounts)}) {
  cur = u;
  const t0 = Date.now();
  try {
    await page.goto("https://www.instagram.com/" + u + "/reels/");
    await sleep(3500);
    // 인스타가 '사람인지 확인' 화면으로 보내면 즉시 멈춘다 (자동으로 풀지 않는다 — 사람이 Aside 에서 직접 확인)
    if (["accounts/suspended", "challenge", "accounts/login"].some((k) => page.url().includes(k))) { out.__blocked = page.url().slice(0, 120); break; }
    const gone = await page.evaluate(() => /이용할 수 없습니다|isn't available|페이지를 사용할 수 없습니다/.test(document.title + " " + document.body.innerText.slice(0, 600)));
    for (let k = 0; k < 2 && !gone; k++) { await page.mouse.wheel(0, 2400); await sleep(1800); }
    const seen = new Map();
    for (const b of bucket.filter((x) => x.who === u)) {
      try {
        for (const m of pick(JSON.parse(b.t))) {
          if ((m.user?.username || m.owner?.username || u).toLowerCase() !== u.toLowerCase()) continue;
          seen.set(m.code, {
            code: m.code,
            takenAt: m.taken_at || 0,
            views: m.play_count ?? m.ig_play_count ?? m.view_count ?? null,
            likes: null, // 릴스 탭 응답의 like_count 는 믿을 수 없음(늘 3 등) → 안 씀
            comments: m.comment_count ?? 0,
            duration: m.video_duration ?? null,
            caption: (m.caption?.text || "").slice(0, 600),
            thumbUrl: m.image_versions2?.candidates?.[0]?.url || "",
            // 영상 파일 주소 (서버에서는 음악 들어간 릴스 영상을 못 받으므로 수집할 때 같이 적어 둔다, 며칠 뒤 만료)
            videoUrl: m.video_versions?.[0]?.url || "",
          });
        }
      } catch (e) {}
    }
    out[u] = { gone, items: [...seen.values()].slice(0, ${PER_ACCOUNT}), ms: Date.now() - t0 };
  } catch (e) { out[u] = { error: String(e).slice(0, 120), items: [] }; }
  if (out.__limited) break; // 429 = 너무 자주 열었다 → 더 열지 않는다
  await sleep(4000 + Math.random() * 5000); // 계정 사이 쉬기 (너무 빠르면 인스타가 사람 확인을 요구함)
}
__out = out;
`);
}

/** 게시물 코드에 든 올린 시각 (초) — 사진 수집기의 dateFromCode 와 같은 인스타 ID 규칙 */
export function takenAtOf(code) {
  const A = "ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789-_";
  let n = 0n;
  for (const ch of code.slice(0, 11)) n = n * 64n + BigInt(A.indexOf(ch));
  return Math.floor((Number(n >> 23n) + 1314220021721) / 1000);
}

const REELS_SEEN = path.join(BASE, "reels-seen.json");
/** 사진 수집기가 20시간 안에 넘겨 준 릴스 목록이 있나 */
function seenFresh() {
  try {
    const s = JSON.parse(fs.readFileSync(REELS_SEEN, "utf8"));
    return Date.now() - s.at < 20 * 3600_000 && Array.isArray(s.reels);
  } catch {
    return false;
  }
}

function loadConfig() {
  const cfg = JSON.parse(fs.readFileSync(path.join(HERE, "..", "accounts.json"), "utf8"));
  const accounts = process.env.REELS_ACCOUNTS ? process.env.REELS_ACCOUNTS.split(",").map((s) => s.trim()).filter(Boolean) : cfg.accounts;
  const source = (process.env.REELS_SOURCE || cfg.source || "timeto").toLowerCase();
  return { accounts, source: source === "instagram" ? "instagram" : "timeto" };
}

// ── 출처 ① 타임투 공유 순위판 ─────────────────────────────────
const TIMETO_API = process.env.TIMETO_API || "https://reels-tracker-sable.vercel.app/api/v1/tracker/overview";
const TIMETO_CODE_FILE = process.env.TIMETO_CODE_FILE || path.join(HOME, "Desktop/타임투-직원-배포-2026-12-03/2. 직원 코드.txt");

/** 직원 코드 — 파일에서 읽기만 하고 출력·저장하지 않는다 */
function timetoCode() {
  let txt = "";
  try {
    txt = fs.readFileSync(TIMETO_CODE_FILE, "utf8");
  } catch {
    throw new Error("타임투 코드 파일을 못 찾았어요 (TIMETO_CODE_FILE 경로 확인). 기존 데이터는 그대로 둠.");
  }
  const m = txt.match(/TIMETO-[A-Za-z0-9_-]+/);
  if (!m) throw new Error("타임투 코드 파일에서 코드를 못 읽었어요. 기존 데이터는 그대로 둠.");
  return m[0];
}

/** 순위판 전체(최근 90일) — 50개씩 nextOffset 이 없을 때까지 */
async function fetchTimeto() {
  const code = timetoCode();
  const items = [];
  let offset = 0;
  for (let page = 0; page < 60 && offset != null; page++) {
    let j = null;
    for (let tryN = 0; tryN < 3 && !j; tryN++) {
      try {
        const res = await fetch(`${TIMETO_API}?limit=50&offset=${offset}&days=90`, {
          headers: { "X-TTS-Code": code, Accept: "application/json" },
          signal: AbortSignal.timeout(60_000),
        });
        if (res.status === 401 || res.status === 403) throw new Error(`타임투 서버가 코드를 거절했어요 (${res.status}). 기존 데이터는 그대로 둠.`);
        if (!res.ok) throw new Error(`HTTP ${res.status}`);
        j = await res.json();
      } catch (e) {
        if (/거절/.test(e.message)) throw e;
        log(`  ⚠ offset ${offset} 다시 시도 (${tryN + 1}/3): ${String(e.message).slice(0, 80)}`);
        await new Promise((r) => setTimeout(r, 3000));
      }
    }
    if (!j) throw new Error(`타임투 순위판을 받다가 멈췄어요 (offset ${offset}). 기존 데이터는 그대로 둠.`);
    items.push(...(j.items || []));
    offset = j.page?.nextOffset ?? null;
  }
  return items;
}

function fromTimeto(it) {
  return {
    code: it.code,
    account: String(it.username || "").toLowerCase(),
    takenAt: it.takenAt ? Math.round(it.takenAt / 1000) : 0, // 초 단위로 (인스타 직접 수집과 같게)
    views: it.views ?? null,
    likes: it.likes ?? null,
    comments: it.comments ?? 0,
    dailyDelta: it.dailyDelta ?? null,
    category: it.category || "",
    duration: null,
    caption: String(it.caption || "").slice(0, 400),
    thumbUrl: it.thumbUrl || "",
  };
}

function pullData() {
  fs.rmSync(OUT, { recursive: true, force: true });
  let exists = true;
  try {
    exists = sh("git", ["ls-remote", "--heads", `https://github.com/${REPO}.git`, BRANCH], { timeout: 60_000 }).trim() !== "";
  } catch (e) {
    throw new Error(`GitHub 확인 실패 (인터넷 연결 확인): ${String(e.message).slice(0, 150)}`);
  }
  if (!exists) return fs.mkdirSync(path.join(OUT, "thumbs"), { recursive: true });
  sh("git", ["clone", "-q", "--depth", "1", "--branch", BRANCH, `https://github.com/${REPO}.git`, OUT], { timeout: 180_000 });
  fs.rmSync(path.join(OUT, ".git"), { recursive: true, force: true });
  fs.mkdirSync(path.join(OUT, "thumbs"), { recursive: true });
}

function pushData() {
  fs.writeFileSync(path.join(OUT, "vercel.json"), '{"git":{"deploymentEnabled":false}}');
  const g = (...a) => sh("git", ["-C", OUT, ...a]);
  g("init", "-q", "-b", BRANCH);
  g("add", "-A");
  g("-c", "user.name=reels-aside", "-c", "user.email=aside@users.noreply.github.com", "commit", "-qm", `인기 영상 데이터 ${new Date().toISOString().slice(0, 16)}Z`);
  g("push", "-qf", `https://github.com/${REPO}.git`, BRANCH);
}

/**
 * 카테고리 정하기 — 썸네일을 맥 기본 글자·장면 인식(ocr.swift)으로 한 번 읽어 두고(다음부터는 다시 안 읽음),
 * 캡션과 함께 사진 쪽과 같은 규칙으로 분류한다. swiftc 가 없으면 캡션·수집처 분류만으로 정한다.
 */
function ocrBin() {
  const bin = path.join(BASE, "ocr");
  const src = path.join(HERE, "ocr.swift");
  try {
    if (!fs.existsSync(bin) || fs.statSync(bin).mtimeMs < fs.statSync(src).mtimeMs) sh("swiftc", ["-O", src, "-o", bin]);
    return bin;
  } catch {
    log("⚠ 썸네일 글자 읽기 도구를 못 만들어서 캡션으로만 분류해요");
    return null;
  }
}
export function classifyAll(reels) {
  const todo = Object.values(reels).filter((x) => x.thumb && x.ocr == null);
  const bin = todo.length ? ocrBin() : null;
  if (bin) {
    for (let i = 0; i < todo.length; i += 40) {
      const part = todo.slice(i, i + 40);
      try {
        const out = sh(bin, part.map((x) => path.join(OUT, "thumbs", `${x.code}.webp`)), { maxBuffer: 20 * 1024 * 1024 });
        for (const line of out.trim().split("\n")) {
          if (!line) continue;
          const o = JSON.parse(line);
          const x = reels[o.file.replace(/\.webp$/, "")];
          if (x) Object.assign(x, { ocr: String(o.text || "").slice(0, 200), labels: (o.labels || []).slice(0, 8) });
        }
      } catch (e) {
        log(`⚠ 썸네일 글자 읽기 일부 실패: ${e.message.slice(0, 120)}`);
      }
    }
    log(`  썸네일 읽음 ${todo.length}개`);
  }
  const tally = {};
  for (const x of Object.values(reels)) {
    x.cat = classifyReel(x);
    tally[x.cat] = (tally[x.cat] || 0) + 1;
  }
  log(`  카테고리: ${Object.entries(tally).sort((a, b) => b[1] - a[1]).map(([k, n]) => `${k} ${n}`).join(", ")}`);
}

const PLAY_CHECK = Number(process.env.REELS_PLAY_CHECK || 400); // 한 번 실행에 확인할 최대 개수 (댓글 많은 것부터)
const RECHECK_MS = 3 * 86_400_000; // 못 받는다고 나온 건 3일 뒤 다시 확인
const urlFresh = (u) => {
  try {
    const oe = new URL(u).searchParams.get("oe");
    return !!oe && parseInt(oe, 16) * 1000 > Date.now() + 24 * 3600_000;
  } catch {
    return false;
  }
};
export async function checkPlayable(reels, extract) {
  if (!extract) {
    try {
      await import("../ts-resolve.mjs");
      extract = (await import("../../lib/instagram.ts")).extractReel;
    } catch (e) {
      log(`⚠ 영상 받기 확인 도구를 못 불러와서 건너뜀: ${String(e.message).slice(0, 120)}`);
      return;
    }
  }
  const todo = Object.values(reels)
    .filter((x) => !(x.videoUrl && urlFresh(x.videoUrl)) && !(x.playable === false && Date.now() - (x.checkedAt || 0) < RECHECK_MS))
    .sort((a, b) => (b.comments || 0) - (a.comments || 0))
    .slice(0, PLAY_CHECK);
  let ok = 0, no = 0, streak = 0;
  const silence = console.warn;
  console.warn = () => {}; // extractReel 이 단계별 실패를 경고로 찍는 것 숨김
  try {
    for (let i = 0; i < todo.length; i += 3) {
      const part = todo.slice(i, i + 3);
      const res = await Promise.all(part.map((x) => extract(`https://www.instagram.com/reel/${x.code}/`).then((r) => r, () => null)));
      part.forEach((x, k) => {
        const r = res[k];
        if (r?.videoUrl) Object.assign(x, { videoUrl: r.videoUrl, playable: true, checkedAt: Date.now() }), ok++, (streak = 0);
        else Object.assign(x, { playable: false, checkedAt: Date.now() }), no++, streak++;
      });
      // 연달아 계속 실패하면 인스타가 잠깐 막은 것 — 방금 실패 표시는 되돌리고 그만 (내일 다시)
      if (streak >= 15) {
        for (const x of todo.slice(Math.max(0, i + 3 - streak), i + 3)) if (x.playable === false) (delete x.playable, delete x.checkedAt, no--);
        log("  ⚠ 영상 받기 확인이 계속 실패해서 오늘은 여기까지 (인스타가 잠깐 막은 듯)");
        break;
      }
      await new Promise((r) => setTimeout(r, 400));
    }
  } finally {
    console.warn = silence;
  }
  log(`  영상 받기 확인 ${ok + no}개: 받을 수 있음 ${ok} · 못 받음(음악 릴스 등) ${no}`);
}

let fallbackLeft = Number(process.env.REELS_THUMB_FALLBACK || 400); // 한 번 실행에 대체 주소로 받을 최대 개수 (나머지는 다음 날)

async function saveThumb(code, url, sharp) {
  const file = path.join(OUT, "thumbs", `${code}.webp`);
  if (fs.existsSync(file)) return true;
  const get = async (u) => {
    try {
      const res = await fetch(u, { signal: AbortSignal.timeout(20_000), headers: { "User-Agent": "Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/152.0.0.0 Safari/537.36" } });
      if (!res.ok || !/image/.test(res.headers.get("content-type") || "")) return null;
      return Buffer.from(await res.arrayBuffer());
    } catch {
      return null;
    }
  };
  // ① 받은 표지 주소 (만료됐을 수 있음) → ② 인스타 공개 표지 주소 /p/코드/media/?size=m (로그인 필요 없음)
  let buf = url ? await get(url) : null;
  if (!buf && fallbackLeft > 0) {
    fallbackLeft--;
    buf = await get(`https://www.instagram.com/p/${code}/media/?size=m`);
    await new Promise((r) => setTimeout(r, 150));
  }
  if (!buf) return false;
  try {
    if (sharp) await sharp(buf).resize(360).webp({ quality: 72 }).toFile(file);
    else fs.writeFileSync(file, buf);
    return true;
  } catch {
    return false;
  }
}

async function main() {
  const { accounts, source } = loadConfig();
  log(`인기 영상 수집 시작 — 출처 ${source === "timeto" ? "타임투 순위판" : `인스타 직접 (계정 ${accounts.length}개)`}`);
  pullData();
  const prevFile = path.join(OUT, "reels.json");
  const prev = fs.existsSync(prevFile) ? JSON.parse(fs.readFileSync(prevFile, "utf8")) : { reels: {} };
  const reels = prev.reels || {};
  const followers = {};
  let got = 0;
  let blocked = false;
  const lastAt = {}; // 계정마다 릴스 탭을 마지막으로 받은 때
  const captions = new Map(); // 사진 수집기가 계정을 훑으며 읽은 릴스 캡션
  const put = (it) => {
    if (!it.code || !/^[A-Za-z0-9_-]{5,40}$/.test(it.code)) return;
    const old = reels[it.code];
    // 릴스 탭은 캡션·올린 시각을 안 준다 → 있던 값, 없으면 사진 수집기가 본 캡션·게시물 코드에 든 시각으로 채운다
    it = {
      ...it,
      caption: it.caption || old?.caption || captions.get(it.code) || "",
      takenAt: it.takenAt || old?.takenAt || takenAtOf(it.code),
      duration: it.duration ?? old?.duration ?? null,
    };
    const hist = old?.hist || [];
    if (it.views != null) hist.push([Date.now(), it.views]);
    reels[it.code] = { ...old, ...it, likes: it.likes ?? old?.likes ?? null, videoUrl: it.videoUrl || old?.videoUrl || "", hist: hist.slice(-14), firstSeen: old?.firstSeen || Date.now() };
    got++;
  };

  if (source === "timeto") {
    const items = await fetchTimeto();
    log(`  타임투 순위판 ${items.length}개 받음`);
    for (const it of items) put(fromTimeto(it));
  } else {
    // ① 사진 수집기가 계정을 훑으며 넘겨 준 릴스
    if (seenFresh()) {
      const seen = JSON.parse(fs.readFileSync(REELS_SEEN, "utf8"));
      for (const [a, f] of Object.entries(seen.followers || {})) if (f != null) followers[a] = f;
      for (const it of seen.reels) {
        if (it.caption) captions.set(it.code, String(it.caption).slice(0, 600));
        const old = reels[it.code];
        if (!old) continue; // 새 릴스는 ②에서 계정마다 최근 것만 받는다 (여기 것까지 다 넣으면 썸네일이 수백 MB 로 불어남)
        put({ ...it, comments: it.comments ?? old?.comments ?? 0, views: it.views ?? old?.views ?? null, takenAt: it.takenAt || old?.takenAt || 0, caption: it.caption || old?.caption || "", duration: old?.duration ?? null });
      }
      log(`  사진 수집기가 넘겨 준 릴스로 숫자 갱신 (${seen.reels.length}개 중 이미 있던 것만)`);
    }
    // ② 모든 계정의 릴스 탭을 직접 훑기
    //    (중간에 막혀도 뒤쪽 계정이 계속 빠지지 않게, 받은 지 오래된 계정부터)
    const direct = got;
    for (const a of prev.accounts || []) if (a.at) lastAt[a.name] = a.at;
    const order = [...accounts].sort((a, b) => (lastAt[a] || 0) - (lastAt[b] || 0));
    for (let i = 0; i < order.length && !blocked; i += BATCH) {
      const part = order.slice(i, i + BATCH);
      let r = {};
      try {
        r = scrapeReels(part);
      } catch (e) {
        log(`⚠ ${part.join(",")} 실패: ${e.message.slice(0, 160)}`);
        continue;
      }
      if (r.__blocked) {
        log(`⛔ 인스타가 '사람인지 확인'을 요구해서 바로 멈췄어요. Aside 에서 인스타를 열어 직접 확인해 주세요.`);
        delete r.__blocked;
        blocked = true;
      }
      if (r.__limited) {
        log("⏸ 인스타가 잠깐 막아서(429) 영상 수집은 여기까지 — 받은 것만 저장하고 내일 이어서 해요");
        delete r.__limited;
        blocked = true;
      }
      for (const [u, d] of Object.entries(r)) {
        if (d.followers != null) followers[u] = d.followers;
        if (d.gone) for (const [c, x] of Object.entries(reels)) if (x.account === u) delete reels[c];
        for (const it of d.items) put({ ...it, account: u });
        if (d.items.length || d.gone) lastAt[u] = Date.now();
        log(`  @${u}: 릴스 ${d.items.length}개${d.gone ? " (없어진 계정)" : ""}${d.error ? " 오류 " + d.error : ""}`);
      }
    }
    log(`  릴스 탭에서 직접 받은 릴스 ${got - direct}개`);
  }
  if (!got) {
    if (blocked) {
      log("기존 데이터는 그대로 둠 (사람 확인 풀린 뒤 다음 수집부터 다시 모아요)");
      return;
    }
    throw new Error("릴스를 하나도 못 받았어요. 기존 데이터는 그대로 둠.");
  }
  // 영상을 실제로 받을 수 있는지 미리 확인 (음악 들어간 릴스 등은 인스타가 영상 파일을 안 내줌)
  //  → 받을 수 있으면 영상 주소를 적어 두고(사이트는 이 주소로 바로 받음), 못 받으면 playable:false 로 표시해 인기 영상에서 뺀다
  await checkPlayable(reels);
  // 오래된 것 정리 (takenAt 은 초 단위)
  const cutoff = Date.now() / 1000 - KEEP_DAYS * 86400;
  for (const [c, x] of Object.entries(reels)) if (x.takenAt && x.takenAt < cutoff) delete reels[c];

  let sharp = null;
  try {
    const p = process.env.SHARP_PATH || path.join(BASE, "sharp/node_modules/sharp/lib/index.js");
    sharp = (await import(p)).default;
  } catch {}
  // 썸네일: 인스타 CDN 주소는 며칠 뒤 만료되므로 받을 수 있을 때 webp 로 저장해 둔다 (한 번 받은 건 다시 안 받음)
  let newThumbs = 0;
  // 댓글 많은 것부터 (대체 주소 개수 제한이 있어서 중요한 것부터 채움)
  const codes = Object.keys(reels).sort((a, b) => (reels[b].comments || 0) - (reels[a].comments || 0));
  for (let i = 0; i < codes.length; i += 4) {
    await Promise.all(
      codes.slice(i, i + 4).map(async (c) => {
        const x = reels[c];
        const had = fs.existsSync(path.join(OUT, "thumbs", `${c}.webp`));
        x.thumb = await saveThumb(c, x.thumbUrl, sharp);
        if (x.thumb && !had) newThumbs++;
        delete x.thumbUrl;
      }),
    );
  }
  // 목록에서 빠진 릴스의 썸네일 정리
  for (const f of fs.readdirSync(path.join(OUT, "thumbs"))) if (!reels[f.replace(/\.webp$/, "")]) fs.rmSync(path.join(OUT, "thumbs", f));
  classifyAll(reels);
  const names = source === "timeto" ? [...new Set(Object.values(reels).map((x) => x.account).filter(Boolean))] : accounts;
  fs.writeFileSync(
    prevFile,
    JSON.stringify({ updatedAt: new Date().toISOString(), source, accounts: names.map((a) => ({ name: a, followers: followers[a] ?? null, ...(lastAt[a] ? { at: lastAt[a] } : {}) })), reels }),
  );
  log(`릴스 ${codes.length}개 저장 (새 썸네일 ${newThumbs}개)`);
  if (PUSH) {
    pushData();
    log("✅ reels-data 브랜치에 올렸어요");
  } else log(`✅ 수집만 완료 → ${OUT}`);
}

// 다른 스크립트가 불러 쓸 때(시험 등)는 수집을 돌리지 않는다
if (process.argv[1] && fs.realpathSync(process.argv[1]) === fileURLToPath(import.meta.url)) main().catch((e) => {
  log("❌", e.message);
  process.exit(1);
});

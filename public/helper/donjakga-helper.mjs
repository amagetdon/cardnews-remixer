#!/usr/bin/env node
// 돈작가 도우미 — 내 컴퓨터에서 도는 작은 프로그램.
// 도우미 전용 크롬 창(따로 만든 프로필)을 띄워, 사용자가 그 창에서 직접 로그인해 둔 샤오홍슈·도우인·틱톡에서
// 돈작가 스튜디오가 부탁한 검색어로 영상을 찾고 받아서 스튜디오(브라우저)로 넘겨 준다.
//
// 지키는 것
//  - 로봇 확인(퍼즐·캡차)·로그인은 절대 대신 풀지 않는다. 창을 화면 앞으로 불러오고 "확인해 주세요"라고만 알린다.
//  - 요청 서명(x-s 등)을 만들지 않는다. 사용자가 로그인한 창이 사이트를 평소처럼 열고, 그 화면이 이미 가진 결과만 읽는다.
//  - 로그인 정보(쿠키·비밀번호)는 이 컴퓨터의 전용 프로필에만 남는다. 어디로도 보내지 않고, 쿠키는 이름과 길이만 본다.
//  - 사용자의 원래 크롬 프로필은 건드리지 않는다(전용 프로필 폴더를 따로 쓴다).
//  - 사람처럼 천천히: 검색 사이에 쉬고(흔들림 포함), 10분에 플랫폼마다 검색 횟수를 제한한다.
//  - 127.0.0.1 에만 열고, 돈작가 스튜디오 주소에서 온 요청만 받는다.
//
// 라이브러리 없이 Node 22+ 의 fetch · WebSocket 만 쓴다. 크롬은 DevTools 프로토콜로 조종한다.
import { spawn } from "node:child_process";
import fs from "node:fs";
import http from "node:http";
import os from "node:os";
import path from "node:path";
import { Readable } from "node:stream";

export const VERSION = "1.0.0";
const PORT = Number(process.env.DONJAKGA_HELPER_PORT || 17345);
const HOME = process.platform === "win32"
  ? path.join(process.env.LOCALAPPDATA || path.join(os.homedir(), "AppData", "Local"), "DonjakgaHelper")
  : process.platform === "darwin"
    ? path.join(os.homedir(), "Library", "Application Support", "DonjakgaHelper")
    : path.join(os.homedir(), ".donjakga-helper");
const DIR = process.env.DONJAKGA_HELPER_DIR || HOME;
const PROFILE = path.join(DIR, "chrome-profile");
const STATE = path.join(DIR, "state.json");
const ORIGINS = new Set([
  "https://cardnews-remixer.vercel.app",
  "http://localhost:3417",
  "http://localhost:3000",
  ...String(process.env.DONJAKGA_ORIGINS || "").split(",").map((s) => s.trim()).filter(Boolean),
]);

const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const jitter = (ms) => Math.round(ms * (0.7 + Math.random() * 0.6));
const log = (...a) => console.log(new Date().toISOString(), ...a);

// ── 상태(로그인 확인 결과만 — 쿠키 값은 적지 않는다) ─────────────────────
function readState() { try { return JSON.parse(fs.readFileSync(STATE, "utf8")); } catch { return {}; } }
function saveState(patch) { fs.mkdirSync(DIR, { recursive: true }); fs.writeFileSync(STATE, JSON.stringify({ ...readState(), ...patch }, null, 1)); }

// ── 크롬 ────────────────────────────────────────────────────────────────
function findChrome() {
  if (process.env.DONJAKGA_CHROME) return process.env.DONJAKGA_CHROME;
  const c = process.platform === "win32"
    ? [process.env.PROGRAMFILES, process.env["PROGRAMFILES(X86)"], process.env.LOCALAPPDATA].filter(Boolean).flatMap((d) => [
      path.join(d, "Google", "Chrome", "Application", "chrome.exe"), path.join(d, "Microsoft", "Edge", "Application", "msedge.exe")])
    : ["/Applications/Google Chrome.app/Contents/MacOS/Google Chrome", "/Applications/Microsoft Edge.app/Contents/MacOS/Microsoft Edge", "/usr/bin/google-chrome", "/usr/bin/chromium"];
  return c.find((p) => fs.existsSync(p)) ?? null;
}
const OFF = { left: -32000, top: -32000, width: 1100, height: 850 };
const ON = { left: 80, top: 60, width: 1100, height: 850 };

let br = null; // { child, port, ws, send, visible }
let opening = null;

function readActivePort() {
  try {
    const m = fs.readFileSync(path.join(PROFILE, "DevToolsActivePort"), "utf8").match(/^(\d+)\r?\n(\S+)/);
    return m ? { port: Number(m[1]), target: m[2] } : null;
  } catch { return null; }
}
async function json(url, ms = 2000, init) { return (await fetch(url, { ...init, signal: AbortSignal.timeout(ms) })).json(); }

async function connectPage(port) {
  const pages = (await json(`http://127.0.0.1:${port}/json`)).filter((t) => t.type === "page");
  let page = pages[0];
  if (!page) page = await json(`http://127.0.0.1:${port}/json/new?about:blank`, 5000, { method: "PUT" });
  for (const t of pages.slice(1)) await fetch(`http://127.0.0.1:${port}/json/close/${t.id}`).catch(() => {});
  const ws = new WebSocket(page.webSocketDebuggerUrl);
  await new Promise((ok, no) => { ws.addEventListener("open", ok, { once: true }); ws.addEventListener("error", () => no(new Error("크롬 연결 실패")), { once: true }); });
  let n = 0;
  const wait = new Map();
  const listeners = new Set();
  ws.addEventListener("message", (e) => {
    let m; try { m = JSON.parse(e.data); } catch { return; }
    if (m.id && wait.has(m.id)) { wait.get(m.id)(m); wait.delete(m.id); } else if (m.method) for (const f of listeners) f(m);
  });
  ws.addEventListener("close", () => { for (const f of wait.values()) f({ error: { message: "도우미 창이 닫혔어요" } }); wait.clear(); if (br?.ws === ws) br = null; });
  const send = (method, params = {}, ms = 30_000) => new Promise((resolve, reject) => {
    if (ws.readyState !== WebSocket.OPEN) return reject(new Error("도우미 창이 닫혔어요"));
    const id = ++n;
    const t = setTimeout(() => { wait.delete(id); reject(new Error("크롬이 답하지 않아요")); }, ms);
    wait.set(id, (m) => { clearTimeout(t); m.error ? reject(new Error(m.error.message)) : resolve(m.result); });
    ws.send(JSON.stringify({ id, method, params }));
  });
  await send("Page.enable");
  return { ws, send, listeners };
}

/** 도우미 크롬을 띄우거나 이미 떠 있는 것을 쓴다 */
async function browser() {
  if (br && br.ws.readyState === WebSocket.OPEN) return br;
  if (opening) return opening;
  opening = (async () => {
    const chrome = findChrome();
    if (!chrome) throw new Error("크롬이 없어요. Google Chrome 을 설치해 주세요");
    fs.mkdirSync(PROFILE, { recursive: true });
    // 전에 띄운 도우미 크롬이 남아 있으면 그것에 다시 붙는다
    const left = readActivePort();
    if (left) {
      try {
        await json(`http://127.0.0.1:${left.port}/json/version`, 800);
        const c = await connectPage(left.port);
        br = { child: null, port: left.port, ...c, visible: false };
        return br;
      } catch { /* 없으면 새로 띄운다 */ }
    }
    const stale = left?.target;
    const child = spawn(chrome, [
      "--remote-debugging-port=0", "--remote-debugging-address=127.0.0.1", `--user-data-dir=${PROFILE}`,
      "--no-first-run", "--no-default-browser-check", "--restore-last-session", "--disable-background-mode",
      "--disable-backgrounding-occluded-windows", "--disable-renderer-backgrounding",
      `--window-position=${OFF.left},${OFF.top}`, `--window-size=${OFF.width},${OFF.height}`, "about:blank",
    ], { stdio: "ignore", detached: false });
    child.on("error", () => {});
    let port = 0;
    for (let i = 0; i < 75 && !port; i++) {
      const a = readActivePort();
      if (a && a.target !== stale) port = a.port;
      else await sleep(200);
    }
    if (!port) throw new Error("도우미 크롬을 열지 못했어요");
    for (let i = 0; i < 25; i++) { try { await json(`http://127.0.0.1:${port}/json/version`, 800); break; } catch { await sleep(200); } }
    const c = await connectPage(port);
    br = { child, port, ...c, visible: false };
    child.on("exit", () => { if (br?.child === child) br = null; });
    return br;
  })();
  try { return await opening; } finally { opening = null; }
}

async function place(b, bounds) {
  try {
    const { windowId } = await b.send("Browser.getWindowForTarget");
    await b.send("Browser.setWindowBounds", { windowId, bounds: { windowState: "normal" } });
    await b.send("Browser.setWindowBounds", { windowId, bounds });
  } catch {}
}
async function show(b) {
  await place(b, ON);
  await b.send("Page.bringToFront").catch(() => {});
  b.visible = true;
  if (process.platform === "darwin" && b.child?.pid) {
    // 창을 맨 앞으로 (권한이 없으면 조용히 넘어간다)
    spawn("osascript", ["-e", `tell application "System Events" to set frontmost of (first process whose unix id is ${b.child.pid}) to true`], { stdio: "ignore" }).on("error", () => {});
  }
}
async function hide(b) { await place(b, OFF); b.visible = false; }

async function go(b, url, ms = 6000) {
  const r = await b.send("Page.navigate", { url }, 20_000);
  if (r?.errorText) throw new Error("사이트를 열지 못했어요. 인터넷 연결을 확인해 주세요");
  await sleep(ms);
}
async function run(b, expr, ms = 15_000) {
  const r = await b.send("Runtime.evaluate", { expression: expr, awaitPromise: true, returnByValue: true }, ms);
  if (r.exceptionDetails) throw new Error("화면을 읽지 못했어요");
  return r.result?.value;
}
/** 쿠키는 이름과 길이만 본다 */
async function cookieNames(b, urls) {
  await b.send("Network.enable").catch(() => {});
  const r = await b.send("Network.getCookies", { urls });
  return (r.cookies ?? []).map((c) => ({ name: c.name, len: String(c.value ?? "").length }));
}

// 한 번에 하나씩 (창이 하나라서)
let chain = Promise.resolve();
const queue = (fn) => { const p = chain.then(fn, fn); chain = p.catch(() => {}); return p; };

// ── 플랫폼 ──────────────────────────────────────────────────────────────
const P = {
  xhs: { name: "샤오홍슈", home: "https://www.xiaohongshu.com/explore", gapMs: 9000 },
  douyin: { name: "도우인", home: "https://www.douyin.com/", gapMs: 6000 },
  tiktok: { name: "틱톡", home: "https://www.tiktok.com/login", gapMs: 4000 },
};
const LIMIT_PER_10MIN = 12;
const lastAt = {}, recent = {};
async function pace(platform) {
  const now = Date.now();
  recent[platform] = (recent[platform] ?? []).filter((t) => now - t < 10 * 60_000);
  if (recent[platform].length >= LIMIT_PER_10MIN) throw Object.assign(new Error(`${P[platform].name} 검색을 너무 많이 했어요. 10분 뒤 다시 해 주세요`), { code: "limited" });
  const wait = (lastAt[platform] ?? 0) + jitter(P[platform].gapMs) - now;
  if (wait > 0) await sleep(wait);
  lastAt[platform] = Date.now();
  recent[platform].push(lastAt[platform]);
}

/** 로그인됐는지 — 쿠키 이름·길이 + (샤오홍슈는) 화면이 아는 값 */
async function loggedIn(b, platform) {
  if (platform === "xhs") {
    for (const host of ["https://www.xiaohongshu.com", "https://www.rednote.com"]) {
      const c = await cookieNames(b, [host]);
      if (c.some((x) => x.name === "web_session" && x.len >= 30)) {
        const here = await run(b, "location.hostname").catch(() => "");
        if (!/xiaohongshu|rednote/.test(here)) return true; // 다른 화면이면 쿠키만으로 짐작
        const v = await run(b, `(() => { try { const r = window.__INITIAL_STATE__.user.loggedIn; return (r && typeof r === 'object' ? r._value ?? r.value : r) === true } catch { return null } })()`).catch(() => null);
        return v !== false;
      }
    }
    return false;
  }
  if (platform === "douyin") {
    const c = await cookieNames(b, ["https://www.douyin.com"]);
    return c.some((x) => (x.name === "sessionid" || x.name === "sessionid_ss") && x.len > 10);
  }
  const c = await cookieNames(b, ["https://www.tiktok.com"]);
  return c.some((x) => x.name === "sessionid" && x.len > 10);
}

/** 화면이 확인(퍼즐)·로그인을 요구하는지 — 화면 상태만 돌려준다 */
const INSPECT = `(() => {
  const t = (document.body?.innerText || '').slice(0, 4000);
  const vis = (s) => [...document.querySelectorAll(s)].some((n) => n.getClientRects().length);
  if (/captcha|drag the slider|verify (?:to continue|you are human)|拖动滑块|安全验证|验证码|请完成下列验证|보안 확인/i.test(t)
    || vis('iframe[src*="captcha"], #captcha_container, [id*="captcha-verify"], .captcha_verify_container, #captcha-verify-image, .red-captcha')) return 'verify';
  if (/请先登录|登录后(?:查看|搜索)|登录查看更多|扫码登录|log in to (?:search|continue)/i.test(t)
    || vis('.login-container, .login-modal, [class*="login-mask"], #login-panel-new')) return 'login';
  return 'ok';
})()`;

function needError(platform, code) {
  const n = P[platform].name;
  return Object.assign(new Error(code === "login" ? `${n} 로그인이 필요해요. 도우미 창에서 로그인해 주세요` : `${n} 확인이 필요해요. 도우미 창에서 확인해 주세요`), { code });
}

// 샤오홍슈 검색 화면이 이미 가진 결과 목록(__INITIAL_STATE__)에서 영상 게시물만 읽는다
const XHS_CARDS = `(() => {
  if (!location.pathname.startsWith('/search_result')) return [];
  let f; try { f = window.__INITIAL_STATE__.search.feeds; f = f._value || f.value || f; } catch { return []; }
  const n = (s) => { s = String(s ?? '0'); const m = parseFloat(s) || 0; return /万|w/i.test(s) ? m * 10000 : /k/i.test(s) ? m * 1000 : m; };
  const out = [];
  for (const x of Array.isArray(f) ? f : []) {
    const c = x.noteCard || x.note_card || {};
    if (!x.id || c.type !== 'video') continue;
    const tok = x.xsecToken || x.xsec_token || '';
    const u = c.user || {};
    const cover = c.cover || {};
    out.push({ id: x.id, url: location.origin + '/explore/' + x.id + (tok ? '?xsec_token=' + encodeURIComponent(tok) + '&xsec_source=pc_search' : ''),
      title: c.displayTitle || c.display_title || '', author: u.nickname || u.nickName || '', likes: n((c.interactInfo || c.interact_info || {}).likedCount),
      cover: cover.urlDefault || cover.url_default || cover.url || '' });
  }
  return out;
})()`;

async function xhsSearch(b, q, max) {
  const host = (await cookieNames(b, ["https://www.rednote.com"])).some((x) => x.name === "web_session" && x.len >= 30) ? "https://www.rednote.com" : "https://www.xiaohongshu.com";
  await go(b, `${host}/search_result?keyword=${encodeURIComponent(q)}&type=51`, jitter(6000));
  const seen = new Map();
  for (let i = 0; i < 4 && seen.size < max; i++) {
    for (const v of (await run(b, XHS_CARDS)) ?? []) if (!seen.has(v.id)) seen.set(v.id, { platform: "xhs", ...v, duration: 0, play: "" });
    if (!seen.size) {
      const s = await run(b, INSPECT);
      if (s !== "ok") throw needError("xhs", s);
      if (i >= 2) break;
    }
    if (seen.size >= max) break;
    await run(b, "window.scrollBy(0, window.innerHeight * 1.5)");
    await sleep(jitter(2500));
  }
  return [...seen.values()].slice(0, max);
}

/** 샤오홍슈 게시물 화면에서 가장 큰 영상 주소 */
async function xhsVideoUrl(b, url) {
  await go(b, url, jitter(4500));
  const s = await run(b, INSPECT);
  if (s !== "ok") throw needError("xhs", s);
  return run(b, `(() => { try {
    const d = window.__INITIAL_STATE__.note.noteDetailMap; const m = d._value || d.value || d; const n = m[Object.keys(m)[0]].note;
    const s = n.video.media.stream; let best = null;
    for (const arr of Object.values(s)) for (const v of (arr || [])) if (v.masterUrl && (!best || v.height * v.width > best.height * best.width)) best = v;
    return best ? best.masterUrl : null;
  } catch { return null } })()`);
}

// 도우인 검색 — 사용자가 로그인한 창이 검색 화면을 평소처럼 열 때 받아 오는 결과(자기 화면이 쓰는 응답)를 읽는다
function douyinItems(body) {
  let d; try { d = JSON.parse(body); } catch { return []; }
  const list = [...(d.aweme_list ?? []), ...(d.data ?? []).map((x) => x.aweme_info).filter(Boolean)];
  return list.map((a) => {
    const v = a.video ?? {};
    const urls = (v.play_addr?.url_list ?? []).filter((u) => /^https?:/.test(u) && !/playwm/.test(u));
    return {
      platform: "douyin", id: String(a.aweme_id || ""), url: `https://www.douyin.com/video/${a.aweme_id}`, title: String(a.desc || "").slice(0, 200),
      author: a.author?.nickname || "", likes: Number(a.statistics?.digg_count) || 0, plays: Number(a.statistics?.play_count) || 0,
      duration: (Number(v.duration) || 0) / 1000, cover: v.cover?.url_list?.[0] || v.origin_cover?.url_list?.[0] || "",
      play: (urls.find((u) => u.startsWith("https")) || urls[0] || "").replace(/^http:/, "https:"), w: v.width, h: v.height, images: !!a.images?.length,
    };
  }).filter((x) => x.id && x.play && !x.images);
}
async function douyinSearch(b, q, max) {
  await b.send("Network.enable", { maxResourceBufferSize: 20 << 20, maxTotalBufferSize: 60 << 20 }).catch(() => {});
  const want = new Set();
  const done = [];
  const on = (m) => {
    if (m.method === "Network.responseReceived" && /\/aweme\/v1\/web\/(?:search\/item|general\/search\/single|search\/stream)/.test(m.params.response?.url || "")) want.add(m.params.requestId);
    if (m.method === "Network.loadingFinished" && want.has(m.params.requestId)) done.push(m.params.requestId);
  };
  b.listeners.add(on);
  const seen = new Map();
  const drain = async () => {
    while (done.length) {
      const id = done.shift();
      const r = await b.send("Network.getResponseBody", { requestId: id }).catch(() => null);
      if (!r?.body) continue;
      const body = r.base64Encoded ? Buffer.from(r.body, "base64").toString("utf8") : r.body;
      for (const v of douyinItems(body)) if (!seen.has(v.id)) seen.set(v.id, v);
    }
  };
  try {
    await go(b, `https://www.douyin.com/search/${encodeURIComponent(q)}?type=video`, jitter(7000));
    for (let i = 0; i < 4 && seen.size < max; i++) {
      await drain();
      if (!seen.size) {
        const s = await run(b, INSPECT);
        if (s !== "ok") throw needError("douyin", s);
        if (i >= 2) break;
      }
      if (seen.size >= max) break;
      await run(b, "window.scrollBy(0, window.innerHeight * 1.5)");
      await sleep(jitter(2500));
    }
    await drain();
  } finally { b.listeners.delete(on); }
  return [...seen.values()].slice(0, max);
}

// ── 받기 ────────────────────────────────────────────────────────────────
const MEDIA = {
  xhs: { host: /(^|\.)(xhscdn\.com|xhscdn\.net|rednotecdn\.com)$/i, referer: "https://www.xiaohongshu.com/" },
  douyin: { host: /(^|\.)(douyin\.com|douyinvod\.com|douyincdn\.com|iesdouyin\.com|snssdk\.com|amemv\.com|bytecdn\.cn|zjcdn\.com|douyinpic\.com|bytedance\.com|byteimg\.com)$/i, referer: "https://www.douyin.com/" },
};
const UA = "Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0 Safari/537.36";
async function fetchMedia(platform, u) {
  const url = new URL(u);
  if (!MEDIA[platform]?.host.test(url.hostname)) throw new Error("허용되지 않은 영상 주소예요");
  const res = await fetch(url, { headers: { "User-Agent": UA, Referer: MEDIA[platform].referer }, redirect: "follow", signal: AbortSignal.timeout(120_000) });
  if (!res.ok || !res.body) throw new Error("영상을 받지 못했어요");
  return res;
}

// ── 로그인 창 ───────────────────────────────────────────────────────────
let loginWatch = null;
async function openLogin(platform) {
  const b = await browser();
  await go(b, P[platform].home, 1500);
  await show(b);
  // 사용자가 로그인을 마칠 때까지 지켜보기만 한다(입력값·화면 내용은 읽지 않는다). 끝나면 창을 다시 뒤로
  const me = {};
  loginWatch = me;
  void (async () => {
    for (let i = 0; i < 200 && loginWatch === me; i++) {
      await sleep(3000);
      if (!br) return;
      const ok = await loggedIn(br, platform).catch(() => false);
      if (ok) {
        saveState({ [platform]: { ok: true, at: Date.now() } });
        log("login ok", platform);
        await sleep(2500);
        if (loginWatch === me && br) await hide(br);
        loginWatch = null;
        return;
      }
    }
  })();
}

// ── HTTP ────────────────────────────────────────────────────────────────
function cors(req, res) {
  const o = req.headers.origin;
  if (o && ORIGINS.has(o)) {
    res.setHeader("Access-Control-Allow-Origin", o);
    res.setHeader("Vary", "Origin");
    res.setHeader("Access-Control-Allow-Methods", "GET, POST, OPTIONS");
    res.setHeader("Access-Control-Allow-Headers", "content-type");
    res.setHeader("Access-Control-Allow-Private-Network", "true");
    res.setHeader("Access-Control-Expose-Headers", "content-length, x-title");
  }
}
const send = (res, code, body) => { res.writeHead(code, { "content-type": "application/json; charset=utf-8" }); res.end(JSON.stringify(body)); };
async function body(req) {
  let s = "";
  for await (const c of req) { s += c; if (s.length > 20_000) throw new Error("too big"); }
  try { return JSON.parse(s || "{}"); } catch { return {}; }
}

const server = http.createServer(async (req, res) => {
  // 다른 이름으로 들어온 요청(DNS 리바인딩)과 허용 안 된 사이트는 막는다
  const host = String(req.headers.host || "");
  if (host !== `127.0.0.1:${PORT}` && host !== `localhost:${PORT}`) return send(res, 403, { error: "host" });
  const origin = req.headers.origin;
  if (origin && !ORIGINS.has(origin)) return send(res, 403, { error: "origin" });
  cors(req, res);
  if (req.method === "OPTIONS") { res.writeHead(204); return res.end(); }
  const url = new URL(req.url, `http://127.0.0.1:${PORT}`);
  try {
    if (req.method === "GET" && url.pathname === "/status") {
      const st = readState();
      return send(res, 200, { ok: true, app: "donjakga-helper", version: VERSION, chrome: !!findChrome(), open: !!br,
        logins: { xhs: !!st.xhs?.ok, douyin: !!st.douyin?.ok, tiktok: !!st.tiktok?.ok } });
    }
    if (!origin) return send(res, 403, { error: "origin" }); // 아래는 스튜디오 화면에서만
    if (req.method === "POST" && url.pathname === "/login") {
      const { platform } = await body(req);
      if (!P[platform]) return send(res, 400, { error: "platform" });
      await queue(() => openLogin(platform));
      return send(res, 200, { ok: true, message: `도우미 창에서 ${P[platform].name}에 로그인해 주세요` });
    }
    if (req.method === "POST" && url.pathname === "/show") {
      const b = await browser();
      await show(b);
      return send(res, 200, { ok: true });
    }
    if (req.method === "POST" && url.pathname === "/search") {
      const { platform, q, max = 12 } = await body(req);
      if (platform !== "xhs" && platform !== "douyin") return send(res, 400, { error: "platform" });
      const term = String(q || "").slice(0, 60).trim();
      if (!term) return send(res, 400, { error: "q" });
      const out = await queue(async () => {
        const b = await browser();
        try {
          await pace(platform);
          const videos = platform === "xhs" ? await xhsSearch(b, term, Math.min(24, max)) : await douyinSearch(b, term, Math.min(24, max));
          if (videos.length) saveState({ [platform]: { ok: true, at: Date.now() } });
          if (b.visible && !loginWatch) await hide(b);
          return { videos };
        } catch (e) {
          if (e.code === "limited") return { videos: [], need: "limited", message: e.message };
          if (e.code === "verify" || e.code === "login") {
            if (e.code === "login") saveState({ [platform]: { ok: false, at: Date.now() } });
            await show(b); // 사람이 풀도록 창만 앞으로 — 대신 풀지 않는다
            if (e.code === "login") void openLogin(platform);
          }
          return { videos: [], need: e.code || "error", message: e.message };
        }
      });
      log("search", platform, out.videos.length, out.need ?? "");
      return send(res, 200, out);
    }
    if (req.method === "POST" && url.pathname === "/fetch") {
      const { platform, url: page, play } = await body(req);
      if (platform !== "xhs" && platform !== "douyin") return send(res, 400, { error: "platform" });
      let media = play && platform === "douyin" ? String(play) : "";
      if (!media) {
        media = await queue(async () => {
          const b = await browser();
          await sleep(jitter(2000));
          if (platform === "xhs") return xhsVideoUrl(b, String(page || ""));
          return null;
        });
      }
      if (!media) return send(res, 404, { error: "영상 주소를 찾지 못했어요" });
      const r = await fetchMedia(platform, media);
      res.writeHead(200, { "content-type": r.headers.get("content-type") || "video/mp4", ...(r.headers.get("content-length") ? { "content-length": r.headers.get("content-length") } : {}) });
      Readable.fromWeb(r.body).pipe(res);
      return;
    }
    send(res, 404, { error: "not found" });
  } catch (e) {
    log("error", e.message);
    if (!res.headersSent) send(res, 500, { error: e.message || "도우미 오류" });
    else res.end();
  }
});

server.on("error", (e) => {
  if (e.code === "EADDRINUSE") { log("이미 도우미가 켜져 있어요"); process.exit(0); }
  throw e;
});
server.listen(PORT, "127.0.0.1", () => log(`돈작가 도우미 ${VERSION} 켜짐 — http://127.0.0.1:${PORT}`));

const quit = async () => {
  try {
    if (br) {
      const v = await json(`http://127.0.0.1:${br.port}/json/version`, 1000).catch(() => null);
      if (v?.webSocketDebuggerUrl) {
        const ws = new WebSocket(v.webSocketDebuggerUrl);
        await new Promise((r) => { ws.addEventListener("open", r, { once: true }); setTimeout(r, 1000); });
        try { ws.send(JSON.stringify({ id: 1, method: "Browser.close" })); } catch {}
        await sleep(1500);
      }
    }
  } finally { process.exit(0); }
};
process.on("SIGINT", quit);
process.on("SIGTERM", quit);

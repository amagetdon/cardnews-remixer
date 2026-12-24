/**
 * 돈작가 도우미 — 사용자 컴퓨터에서 도는 작은 프로그램(public/helper/donjakga-helper.mjs)과 말하기.
 * 도우미가 켜져 있으면 샤오홍슈·도우인 검색을 더한다. 없으면 지금처럼(틱톡 tikwm · 도우인 링크) 돈다.
 * 로그인 정보는 도우미 전용 크롬 프로필에만 있고, 우리 서버로는 오지 않는다.
 */
export const HELPER_URL = "http://127.0.0.1:17345";
export const HELPER_VERSION = "1.0.0";
export type HelperPlatform = "xhs" | "douyin" | "tiktok";
export const HELPER_NAME: Record<HelperPlatform, string> = { xhs: "샤오홍슈", douyin: "도우인", tiktok: "틱톡" };

export type HelperStatus = { ok: boolean; version: string; chrome: boolean; open: boolean; logins: Record<HelperPlatform, boolean> };
export type HelperVideo = {
  platform: "xhs" | "douyin";
  id: string;
  url: string;
  title: string;
  author: string;
  likes: number;
  plays?: number;
  duration: number;
  cover: string;
  play: string;
};
export type HelperSearch = { videos: HelperVideo[]; need?: "login" | "verify" | "limited" | "error"; message?: string };

const call = async <T,>(path: string, body?: unknown, ms = 90_000): Promise<T> => {
  const res = await fetch(HELPER_URL + path, {
    method: body === undefined ? "GET" : "POST",
    headers: body === undefined ? undefined : { "content-type": "application/json" },
    body: body === undefined ? undefined : JSON.stringify(body),
    signal: AbortSignal.timeout(ms),
  });
  const d = await res.json().catch(() => ({}));
  if (!res.ok) throw new Error(d.error || "도우미가 답하지 않아요");
  return d as T;
};

/** 도우미가 켜져 있으면 상태, 아니면 null (짧게 기다린다) */
export async function helperStatus(ms = 1200): Promise<HelperStatus | null> {
  try {
    const d = await call<HelperStatus & { app?: string }>("/status", undefined, ms);
    return d.app === "donjakga-helper" ? d : null;
  } catch {
    return null;
  }
}
export const helperLogin = (platform: HelperPlatform) => call<{ ok: boolean; message: string }>("/login", { platform }, 30_000);
export const helperShow = () => call<{ ok: boolean }>("/show", {}, 15_000);
export const helperSearch = (platform: "xhs" | "douyin", q: string, max = 12) =>
  call<HelperSearch>("/search", { platform, q, max }, 120_000).catch((e) => ({ videos: [], need: "error", message: (e as Error).message }) as HelperSearch);

/** 도우미가 받은 영상 → blob 주소 (받은 만큼 실제 %) */
export async function helperFetch(v: { platform: "xhs" | "douyin"; url: string; play?: string }, onFrac: (x: number) => void): Promise<string | null> {
  const res = await fetch(HELPER_URL + "/fetch", {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify({ platform: v.platform, url: v.url, play: v.play }),
    signal: AbortSignal.timeout(180_000),
  }).catch(() => null);
  if (!res?.ok || !res.body) return null;
  const total = Number(res.headers.get("content-length") || 0);
  const reader = res.body.getReader();
  const parts: Uint8Array[] = [];
  let got = 0;
  for (;;) {
    const { done, value } = await reader.read();
    if (done) break;
    parts.push(value);
    got += value.length;
    if (total) onFrac(Math.min(1, got / total));
  }
  return URL.createObjectURL(new Blob(parts as BlobPart[], { type: "video/mp4" }));
}

/** 찾은 영상 점수 — 틱톡 점수(tikwm)와 비슷한 눈금: 검색어 겹침 + 좋아요(로그) + 길이 */
export function helperScore(v: HelperVideo, words: string[], target: number): number {
  const t = v.title.toLowerCase();
  let rel = 0;
  for (const w of words) {
    const k = w.toLowerCase().replace(/\s+/g, "");
    if (!k) continue;
    if (t.replace(/\s+/g, "").includes(k)) rel += 2;
    else for (let i = 0; i + 1 < k.length; i++) if (t.includes(k.slice(i, i + 2))) { rel += 0.5; break; }
  }
  const len = v.duration ? Math.min(3, Math.abs(v.duration - target) / 10) : 0.5;
  return rel * 3 + Math.log10((v.plays || v.likes * 30) + 10) - len;
}

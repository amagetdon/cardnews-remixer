import { UserFacingError } from "@/lib/errors";
import { rankFound, type FoundVideo } from "./shared";

/**
 * 자동 소스 찾기 — tikwm.com 무료 공개 API 로 틱톡 공개 영상을 찾고 워터마크 없는 영상 주소를 받는다.
 * 우리 코드는 그 API 만 부른다 (로봇 확인 풀기·우회 없음). 무료라 초당 1번 정도로 천천히 부른다.
 *  1) 키워드 검색 /api/feed/search — 막혀 있으면(확인 화면·JSON 아님) 건너뛰고
 *  2) 해시태그 /api/challenge/search → /api/challenge/posts 로 찾는다 (무료로 열려 있음)
 */
const BASE = "https://www.tikwm.com";
const UA = "Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0 Safari/537.36";
const GAP_MS = 1100;
let last = 0;
const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));

type Raw = {
  video_id?: string; title?: string; cover?: string; origin_cover?: string; duration?: number; play?: string; size?: number;
  play_count?: number; digg_count?: number; is_ad?: boolean; author?: { unique_id?: string };
};

async function call<T>(path: string, params: Record<string, string | number>): Promise<T | null> {
  const wait = last + GAP_MS - Date.now();
  if (wait > 0) await sleep(wait);
  last = Date.now();
  const qs = new URLSearchParams(Object.entries(params).map(([k, v]) => [k, String(v)]));
  try {
    const res = await fetch(`${BASE}${path}?${qs}`, { headers: { "User-Agent": UA, Accept: "application/json" }, signal: AbortSignal.timeout(15_000), cache: "no-store" });
    if (!res.ok || !(res.headers.get("content-type") || "").includes("json")) return null; // 확인 화면 등 — 풀지 않고 넘어간다
    const j = (await res.json()) as { code?: number; data?: T; msg?: string };
    if (j.code !== 0) {
      if (/limit/i.test(j.msg || "")) { await sleep(1500); }
      return null;
    }
    return j.data ?? null;
  } catch {
    return null;
  }
}

const hasHangul = (t: string) => /[\u1100-\u11ff\u3130-\u318f\uac00-\ud7af]/.test(t);
const words = (t: string) => new Set((t.toLowerCase().match(/[a-z]{3,}|\p{Script=Han}{2}/gu) ?? []).filter((w) => !["the", "and", "for", "with", "fyp", "this", "you", "your", "tiktok", "foryou", "viral"].includes(w)));

function toFound(r: Raw, q: Set<string>, target: number, key: string[]): FoundVideo | null {
  if (!r.video_id || !r.play || r.is_ad) return null;
  const d = Number(r.duration) || 0;
  if (d < 5 || d > 90) return null;
  if ((r.size ?? 0) > 40 << 20) return null;
  const title = String(r.title || "");
  if (hasHangul(title)) return null; // 한국 영상은 소스로 쓰지 않는다 (타임투와 같은 기준)
  const tw = words(title);
  let rel = 0;
  for (const w of q) if (tw.has(w) || title.toLowerCase().includes(w)) rel++;
  const low = title.toLowerCase();
  const squash = low.replace(/[\s#_-]/g, "");
  // 제품 이름(첫 검색어·첫 해시태그)이 통째로 들어 있으면 같은 제품일 가능성이 높다, 쇼핑 영상 표시는 덤
  if (key.some((k) => k && squash.includes(k))) rel += 4;
  if (/tiktokshop|tiktokmademebuyit|amazonfinds|founditonamazon|musthave|gadget/.test(squash)) rel += 1;
  const plays = Number(r.play_count) || 0;
  // 관련도(검색어 겹침) + 조회수(로그) + 길이(원본과 비슷할수록)
  const score = rel * 3 + Math.log10(plays + 10) - Math.min(3, Math.abs(d - target) / 10);
  const author = r.author?.unique_id || "";
  return {
    id: r.video_id, title: title.slice(0, 200), cover: r.origin_cover || r.cover || "", duration: d, plays, likes: Number(r.digg_count) || 0,
    author, url: author ? `https://www.tiktok.com/@${author}/video/${r.video_id}` : `https://www.tiktok.com/video/${r.video_id}`, play: r.play, score,
  };
}

/** 검색 몇 번을 하는지 (영어 검색어 2개 + 해시태그 3개까지) */
export const searchCount = (p: { en: string[]; tags: string[] }) => p.en.slice(0, 2).length + p.tags.slice(0, 3).length;

/**
 * 검색어·해시태그로 찾아 점수 순으로. only 를 주면 그 차례의 검색 하나만 한다 (화면이 몇 번째 검색인지 실제로 보여 주려고 하나씩 부른다).
 */
export async function findTiktok(p: { en: string[]; tags: string[]; product: string; duration: number; want?: number; only?: number }): Promise<FoundVideo[]> {
  const q = new Set<string>();
  for (const t of [...p.en, ...p.tags]) for (const w of words(t.replace(/([a-z])(?=[A-Z])/g, "$1 "))) q.add(w);
  const target = Math.min(40, Math.max(10, p.duration || 20));
  const found = new Map<string, FoundVideo>();
  const key = [p.en[0], p.tags[0], p.product].map((k) => String(k || "").toLowerCase().replace(/[\s#_-]/g, "")).filter((k) => /^[a-z0-9]{4,}$/.test(k));
  const add = (list: Raw[] | undefined) => {
    for (const r of list ?? []) {
      const f = toFound(r, q, target, key);
      if (f && !found.has(f.id)) found.set(f.id, f);
    }
  };
  const en = p.en.slice(0, 2);
  const tags = p.tags.slice(0, 3);
  const n = en.length + tags.length;
  void n;
  let i = -1;
  const mine = (k: number) => p.only === undefined || p.only === k;
  for (const term of en) {
    if (!mine(++i)) continue;
    const d = await call<{ videos?: Raw[] }>("/api/feed/search", { keywords: term, count: 20, cursor: 0, HD: 1 });
    add(d?.videos); // 무료 키워드 검색이 막혀 있으면(확인 화면) 빈손 — 해시태그 검색이 메운다
  }
  for (const tag of tags) {
    if (!mine(++i)) continue;
    const s = await call<{ challenge_list?: { id: string; cha_name: string; view_count?: number }[] }>("/api/challenge/search", { keywords: tag, count: 5, cursor: 0 });
    const ch = (s?.challenge_list ?? []).filter((c) => c.id && (c.view_count ?? 0) > 0).sort((a, b) => Number(b.cha_name === tag) - Number(a.cha_name === tag) || (b.view_count ?? 0) - (a.view_count ?? 0))[0];
    if (!ch) continue;
    const posts = await call<{ videos?: Raw[] }>("/api/challenge/posts", { challenge_id: ch.id, count: 20, cursor: 0 });
    add(posts?.videos);
    if (found.size >= 40) break;
  }
  if (p.only !== undefined) return [...found.values()];
  const out = rankFound([...found.values()]);
  if (!out.length) throw new UserFacingError("틱톡에서 같은 제품 영상을 찾지 못했어요. 검색어를 바꾸거나, 영상을 직접 올려 주세요.");
  return out.slice(0, p.want ?? 12);
}

/** 영상 하나의 고화질 주소 — hdplay 는 대개 HEVC(H.265) 720p 이상. 크롬·사파리가 재생 못 하면 화면에서 play 로 되돌린다 */
export async function tiktokHd(url: string): Promise<{ hdplay: string | null; play: string | null }> {
  const d = await call<{ hdplay?: string; play?: string }>("/api/", { url, hd: 1 });
  return { hdplay: d?.hdplay || null, play: d?.play || null };
}

import { UserFacingError } from "@/lib/errors";

/**
 * 소스 찾기 — 틱톡·샤오홍슈·도우인 링크를 붙여 넣으면, **로그인·봇 확인 없이 공개로 받아지는 경우에만** 영상 주소를 찾는다.
 * 봇 확인 화면(틱톡 'Please wait' 등)·로그인 요구가 나오면 풀지 않고 바로 "저장해서 올려 주세요"로 안내한다
 * (확인 화면 풀기·yt-dlp 같은 우회는 하지 않는다).
 */
export type SourcePlatform = "tiktok" | "xhs" | "douyin";
export const SAVE_AND_UPLOAD = "이 링크는 바로 받을 수 없어요 (로그인·로봇 확인이 필요해요). 앱에서 영상을 저장해서 올려 주세요.";

const UA = "Mozilla/5.0 (iPhone; CPU iPhone OS 18_0 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/18.0 Mobile/15E148 Safari/604.1";

export function platformOf(raw: string): SourcePlatform | null {
  let h = "";
  try {
    h = new URL(raw.trim()).hostname.toLowerCase();
  } catch {
    return null;
  }
  if (/(^|\.)tiktok\.com$/.test(h)) return "tiktok";
  if (/(^|\.)(xiaohongshu\.com|xhslink\.com|rednote\.com)$/.test(h)) return "xhs";
  if (/(^|\.)(douyin\.com|iesdouyin\.com)$/.test(h)) return "douyin";
  return null;
}

/** 영상 파일 서버(받기 전용으로 허용하는 곳)와 보낼 referer */
const MEDIA: Record<SourcePlatform, { host: RegExp; referer: string }> = {
  tiktok: { host: /(^|\.)(tiktokcdn\.com|tiktokcdn-us\.com|tiktokcdn-eu\.com|tiktokv\.com|tiktok\.com|tikwm\.com|byteoversea\.com|ibyteimg\.com|muscdn\.com)$/i, referer: "https://www.tiktok.com/" },
  xhs: { host: /(^|\.)(xhscdn\.com|xhscdn\.net|rednotecdn\.com)$/i, referer: "https://www.xiaohongshu.com/" },
  douyin: { host: /(^|\.)(douyin\.com|douyinvod\.com|douyincdn\.com|iesdouyin\.com|snssdk\.com|amemv\.com|bytecdn\.cn|zjcdn\.com|douyinpic\.com)$/i, referer: "https://www.douyin.com/" },
};
export function mediaPlatform(u: string): SourcePlatform | null {
  try {
    const url = new URL(u);
    if (url.protocol !== "https:" && url.protocol !== "http:") return null;
    for (const p of Object.keys(MEDIA) as SourcePlatform[]) if (MEDIA[p].host.test(url.hostname)) return p;
  } catch {}
  return null;
}

async function page(url: string): Promise<{ html: string; finalUrl: string }> {
  const res = await fetch(url, { headers: { "User-Agent": UA, "Accept-Language": "zh-CN,zh;q=0.9,ko;q=0.8,en;q=0.7" }, redirect: "follow", signal: AbortSignal.timeout(15_000), cache: "no-store" });
  if (!res.ok) throw new UserFacingError(SAVE_AND_UPLOAD);
  const html = await res.text();
  // 봇 확인·로그인 화면이면 풀지 않고 멈춘다
  if (/_wafchallengeid|Please wait\.\.\.|captcha|验证码|安全验证|登录后查看/i.test(html.slice(0, 20000)) && html.length < 60000) throw new UserFacingError(SAVE_AND_UPLOAD);
  return { html, finalUrl: res.url };
}

const json = (s: string | undefined) => {
  if (!s) return null;
  try {
    return JSON.parse(s.replace(/\bundefined\b/g, "null"));
  } catch {
    return null;
  }
};

/** 도우인 링크 → 공개 공유 페이지 주소 */
async function douyinSharePage(raw: string): Promise<string> {
  const idOf = (u: string) => u.match(/\/(?:video|note|share\/video)\/(\d{15,20})/)?.[1] || u.match(/[?&](?:modal_id|vid)=(\d{15,20})/)?.[1] || "";
  let id = idOf(raw);
  if (!id) {
    // 짧은 링크는 따라가서 번호를 찾는다
    const res = await fetch(raw, { headers: { "User-Agent": UA }, redirect: "follow", signal: AbortSignal.timeout(15_000), cache: "no-store" }).catch(() => null);
    id = res ? idOf(res.url) : "";
    void res?.body?.cancel();
  }
  if (!id) throw new UserFacingError("도우인 영상 링크에서 영상 번호를 찾지 못했어요. 영상 공유 → 링크 복사로 받은 주소를 넣어 주세요.");
  return `https://www.iesdouyin.com/share/video/${id}/`;
}

/** 공개 링크 → 영상 파일 주소 + 글 (안 되면 SAVE_AND_UPLOAD) */
export async function readSourceLink(raw: string): Promise<{ platform: SourcePlatform; videoUrl: string; caption: string }> {
  const platform = platformOf(raw);
  if (!platform) throw new UserFacingError("틱톡·샤오홍슈·도우인 영상 링크를 넣어 주세요.");
  // 도우인: 어떤 링크든(짧은 링크 v.douyin.com 포함) 영상 번호를 찾아 로그인 없이 열리는 공개 공유 페이지(iesdouyin)로 연다
  const { html } = await page(platform === "douyin" ? await douyinSharePage(raw.trim()) : raw.trim());
  let videoUrl = "";
  let caption = "";
  if (platform === "tiktok") {
    const d = json(html.match(/id="__UNIVERSAL_DATA_FOR_REHYDRATION__"[^>]*>([\s\S]*?)<\/script>/)?.[1]);
    const it = d?.__DEFAULT_SCOPE__?.["webapp.video-detail"]?.itemInfo?.itemStruct;
    videoUrl = it?.video?.playAddr || it?.video?.downloadAddr || "";
    caption = it?.desc || "";
  } else if (platform === "xhs") {
    const st = json(html.match(/window\.__INITIAL_STATE__\s*=\s*([\s\S]*?)<\/script>/)?.[1]);
    const map = st?.note?.noteDetailMap;
    const n = map ? (Object.values(map)[0] as { note?: Record<string, unknown> })?.note : null;
    const streams = (n?.video as { media?: { stream?: Record<string, { masterUrl?: string; width?: number; height?: number }[]> } })?.media?.stream ?? {};
    let best: { masterUrl?: string; width?: number; height?: number } | null = null;
    for (const arr of Object.values(streams)) for (const v of arr ?? []) if (v.masterUrl && (!best || (v.width ?? 0) * (v.height ?? 0) > (best.width ?? 0) * (best.height ?? 0))) best = v;
    videoUrl = best?.masterUrl || "";
    caption = `${(n?.title as string) || ""} ${(n?.desc as string) || ""}`.trim();
  } else {
    const d = json(html.match(/window\._ROUTER_DATA\s*=\s*([\s\S]*?)<\/script>/)?.[1]);
    const loader = d?.loaderData ?? {};
    const item = (Object.values(loader).find((x) => (x as { videoInfoRes?: unknown })?.videoInfoRes) as { videoInfoRes?: { item_list?: { desc?: string; video?: { play_addr?: { url_list?: string[] } } }[] } })?.videoInfoRes?.item_list?.[0];
    // 공유 페이지 주소는 워터마크판(playwm) — 같은 영상의 원본판(play) 주소로 바꿔 받는다
    videoUrl = (item?.video?.play_addr?.url_list?.[0] || "").replace("/playwm/", "/play/");
    caption = item?.desc || "";
  }
  if (!videoUrl || !mediaPlatform(videoUrl)) throw new UserFacingError(SAVE_AND_UPLOAD);
  return { platform, videoUrl: videoUrl.replace(/^http:/, "https:"), caption: caption.slice(0, 1000) };
}

/** 허용한 영상 서버에서만 받아 우리 주소로 넘긴다 */
export async function fetchSourceVideo(u: string): Promise<Response> {
  const p = mediaPlatform(u);
  if (!p) throw new UserFacingError("허용되지 않은 영상 주소예요.");
  const res = await fetch(u, { headers: { "User-Agent": UA, Referer: MEDIA[p].referer }, signal: AbortSignal.timeout(55_000), cache: "no-store" });
  if (!res.ok || !/video|octet-stream/.test(res.headers.get("content-type") || "")) throw new UserFacingError(SAVE_AND_UPLOAD);
  return res;
}

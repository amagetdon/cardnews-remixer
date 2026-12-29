"use client";

/**
 * 영상 템플릿·즐겨찾기·아이디(워터마크)·광고 표시를 계정에 저장해 어느 기기에서든 같게 한다.
 * 화면은 이 브라우저 저장소(localStorage)를 읽고, 바뀔 때마다 계정에도 올린다.
 */
export const VIDEO_KEYS = {
  templates: "video.templates.v1",
  favs: "video.templates.fav",
  active: "video.template.active",
  wmText: "video.watermark.text",
  wmLogo: "video.watermark.logo",
  ad: "video.ad.v1",
} as const;
export const VIDEO_EVENT = "video:data";
const META = "video.sync"; // { uid, at, dirty } — 마지막으로 맞춘 계정·시각, 아직 못 올린 변경이 있는지

type T = { id: string };
export type VideoData = { at: number; templates: T[]; favs: string[]; active: string | null; wmText: string; wmLogo: string; ad: unknown };
export type SyncMeta = { uid?: string; at?: number; dirty?: boolean };

/**
 * 이 기기(local)와 계정(cloud)을 맞춘 결과. push = 계정에 올려야 함
 *  - 이 계정으로 처음 맞추는 기기: 둘을 합친다 (기기마다 따로 저장해 둔 템플릿이 사라지지 않게)
 *  - 그다음부터: 계정이 기준. 못 올린 변경이 있으면 그사이 계정이 안 바뀌었을 때만 이 기기 그대로, 바뀌었으면 합친다
 *  - 다른 계정으로 맞췄던 기기: 그 사람 것을 섞지 않고 계정 것만 쓴다
 */
export function settle(local: VideoData, cloud: VideoData | null, meta: SyncMeta, uid: string): { data: VideoData; push: boolean } {
  const empty: VideoData = { at: 0, templates: [], favs: [], active: null, wmText: "", wmLogo: "", ad: null };
  if (meta.uid && meta.uid !== uid) return { data: cloud ?? empty, push: false };
  if (!cloud) return { data: local, push: true };
  if (meta.uid === uid && !meta.dirty) return { data: cloud, push: false };
  if (meta.uid === uid && meta.at === cloud.at) return { data: local, push: true };
  const seen = new Set(local.templates.map((t) => t.id));
  const mine = !!meta.dirty; // 방금 이 기기에서 바꾼 게 있으면 낱개 설정은 이 기기 것이 먼저
  const one = <V,>(a: V, b: V) => (mine ? a || b : b || a);
  return {
    data: {
      at: cloud.at,
      templates: [...local.templates, ...cloud.templates.filter((t) => !seen.has(t.id))],
      favs: [...new Set([...local.favs, ...cloud.favs])],
      active: one(local.active, cloud.active),
      wmText: one(local.wmText, cloud.wmText),
      wmLogo: one(local.wmLogo, cloud.wmLogo),
      ad: one(local.ad, cloud.ad),
    },
    push: true,
  };
}

const json = <V,>(k: string, or: V): V => {
  try {
    return (JSON.parse(localStorage.getItem(k) || "null") as V) ?? or;
  } catch {
    return or;
  }
};
const arr = <V,>(k: string): V[] => {
  const v = json<unknown>(k, []);
  return Array.isArray(v) ? (v as V[]) : [];
};
const readLocal = (at: number): VideoData => ({
  at,
  templates: arr<T>(VIDEO_KEYS.templates),
  favs: arr<string>(VIDEO_KEYS.favs),
  active: localStorage.getItem(VIDEO_KEYS.active),
  wmText: localStorage.getItem(VIDEO_KEYS.wmText) ?? "",
  wmLogo: localStorage.getItem(VIDEO_KEYS.wmLogo) ?? "",
  ad: json<unknown>(VIDEO_KEYS.ad, null),
});
function writeLocal(d: VideoData) {
  const put = (k: string, v: string | null) => (v ? localStorage.setItem(k, v) : localStorage.removeItem(k));
  put(VIDEO_KEYS.templates, JSON.stringify(d.templates));
  put(VIDEO_KEYS.favs, JSON.stringify(d.favs));
  put(VIDEO_KEYS.active, d.active);
  put(VIDEO_KEYS.wmText, d.wmText);
  put(VIDEO_KEYS.wmLogo, d.wmLogo);
  put(VIDEO_KEYS.ad, d.ad ? JSON.stringify(d.ad) : null);
}
const setMeta = (m: SyncMeta) => localStorage.setItem(META, JSON.stringify(m));

let uid: string | null = null; // 계정 것을 한 번 받아 온 뒤에만 올린다
let timer: ReturnType<typeof setTimeout> | null = null;
let edits = 0;
let running: Promise<void> = Promise.resolve();

async function push(keepalive = false): Promise<void> {
  const me = uid;
  if (!me) return;
  if (timer) clearTimeout(timer);
  timer = null;
  const at = Date.now();
  const mark = edits;
  const body = JSON.stringify({ video: readLocal(at) });
  const r = await fetch("/api/me/data", { method: "PUT", headers: { "Content-Type": "application/json" }, body, keepalive: keepalive && body.length < 60_000 }).catch(() => null);
  if (r?.ok && uid === me) setMeta({ uid: me, at, dirty: edits !== mark });
}
/** 사진·영상 저장을 한 줄로 세운다 (계정 칸 하나를 같이 쓰므로 동시에 저장하면 서로 덮는다) */
export const queue = (f: () => Promise<void>) => (running = running.then(f, f));

/** 영상 템플릿·설정을 저장할 때마다 부른다 (1초 모아서 한 번에). 로그인 전이면 표시만 해 둔다 */
export function videoChanged(): void {
  if (typeof window === "undefined") return;
  edits++;
  try {
    setMeta({ ...json<SyncMeta>(META, {}), dirty: true });
  } catch {}
  if (!uid) return;
  if (timer) clearTimeout(timer);
  timer = setTimeout(() => void queue(push), 1000);
}

/** 계정에서 받은 것과 이 기기 것을 맞춘다 */
export function pullVideo(id: string, cloud: VideoData | null): void {
  try {
    const { data, push: up } = settle(readLocal(0), cloud, json<SyncMeta>(META, {}), id);
    writeLocal(data);
    setMeta({ uid: id, at: data.at, dirty: up });
  } catch {
    return; // 저장 공간이 꽉 참 등 — 이 기기 것을 계정에 올리지 않는다
  }
  uid = id;
  if (json<SyncMeta>(META, {}).dirty) void queue(push);
  window.dispatchEvent(new Event(VIDEO_EVENT));
}

export function videoSignedOut(): void {
  uid = null;
  if (timer) clearTimeout(timer);
  timer = null;
}

if (typeof document !== "undefined")
  document.addEventListener("visibilitychange", () => {
    if (!uid) return;
    // 화면을 떠날 때 못 올린 것은 바로 올리고, 돌아오면 다른 기기에서 바꾼 것을 받아 온다
    if (document.visibilityState === "hidden") return void (timer && queue(() => push(true)));
    void queue(async () => {
      const me = uid;
      if (!me || json<SyncMeta>(META, {}).dirty) return;
      const j = await fetch("/api/me/data").then((r) => (r.ok ? r.json() : null)).catch(() => null);
      if (j?.uid === me && uid === me && j.video && j.video.at !== json<SyncMeta>(META, {}).at) pullVideo(me, j.video);
    });
  });

/** 영상 만들기 > 인기 영상 데이터 (이 맥의 Aside 루틴이 매일 reels-data 브랜치에 저장, scripts/reels/aside-collect-reels.mjs) */
export type HotReel = {
  code: string;
  account: string;
  takenAt: number;
  views: number | null;
  likes?: number | null;
  comments: number;
  duration: number | null;
  caption: string;
  thumb: boolean;
  /** 수집할 때 받아 둔 영상 파일 주소 (인스타 CDN, 며칠 뒤 만료) */
  videoUrl?: string;
  /** 수집할 때 영상 파일을 받을 수 있는지 확인한 결과 (false = 음악 릴스 등 받을 수 없음 → 인기 영상에서 뺌) */
  playable?: boolean;
  checkedAt?: number;
  /** [시각(ms), 조회수] 기록 — 하루 늘어난 조회수 계산용 */
  hist?: [number, number][];
  /** 타임투 순위판이 계산한 하루 늘어난 조회수 */
  dailyDelta?: number | null;
  category?: string;
  /** 수집할 때 정한 카테고리 (사진 쪽과 같은 카테고리 — scripts/reels/classify.mjs) */
  cat?: string;
  /** 썸네일 속 글자·장면 (분류에 씀) */
  ocr?: string;
  labels?: string[];
};
export type ReelsData = {
  updatedAt: string;
  accounts: { name: string; followers: number | null }[];
  reels: Record<string, HotReel>;
};

const REPO = process.env.HOT_DATA_REPO || "amagetdon/cardnews-remixer";
const BRANCH = process.env.REELS_DATA_BRANCH || "reels-data";
export const reelsRawUrl = (file: string) => `https://raw.githubusercontent.com/${REPO}/${BRANCH}/${file}`;

/** 마지막 두 기록 사이 늘어난 조회수 */
export function viewGain(r: HotReel): number {
  if (r.dailyDelta != null) return Math.max(0, r.dailyDelta);
  const h = r.hist ?? [];
  if (h.length < 2) return 0;
  return Math.max(0, h[h.length - 1][1] - h[h.length - 2][1]);
}

/** 인기 영상에 있는 릴스면 수집 때 적어 둔 영상 주소 (만료 전일 때만) */
export async function storedReelVideo(code: string): Promise<{ videoUrl: string; caption: string } | null> {
  try {
    const bucket = Math.floor(Date.now() / 600_000);
    const res = await fetch(`${reelsRawUrl("reels.json")}?v=${bucket}`, { cache: "no-store", signal: AbortSignal.timeout(15_000) });
    if (!res.ok) return null;
    const d = (await res.json()) as ReelsData;
    const r = d.reels?.[code];
    if (!r?.videoUrl) return null;
    const oe = new URL(r.videoUrl).searchParams.get("oe"); // 만료 시각(16진 초)
    if (oe && parseInt(oe, 16) * 1000 < Date.now() + 10 * 60_000) return null;
    return { videoUrl: r.videoUrl, caption: r.caption || "" };
  } catch {
    return null;
  }
}

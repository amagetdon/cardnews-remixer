/** 영상 만들기 > 인기 영상 데이터 (이 맥의 Aside 루틴이 매일 reels-data 브랜치에 저장, scripts/reels/aside-collect-reels.mjs) */
export type HotReel = {
  code: string;
  account: string;
  takenAt: number;
  views: number | null;
  comments: number;
  duration: number | null;
  caption: string;
  thumb: boolean;
  /** [시각(ms), 조회수] 기록 — 하루 늘어난 조회수 계산용 */
  hist?: [number, number][];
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
  const h = r.hist ?? [];
  if (h.length < 2) return 0;
  return Math.max(0, h[h.length - 1][1] - h[h.length - 2][1]);
}

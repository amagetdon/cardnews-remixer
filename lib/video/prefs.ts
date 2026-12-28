/**
 * 영상 만들기 개인 설정 (이 브라우저에 저장) — 타임투쇼핑 STUDIO 설정과 같은 갈래를 우리 방식으로.
 *  - 즐겨찾는 목소리
 *  - 편집 스타일 1~3 (컷 리듬·배치)
 *  - 예시(레퍼런스) 영상 리듬 — 처음 3초 컷 수, 평균 컷 길이
 */
import { isOwnVoice } from "@/lib/video/own-voice";
import { DEFAULT_SPEED } from "@/lib/video/voice";

export type EditStyleId = "basic" | "fast" | "demo" | "beforeafter";
export const EDIT_STYLES: { id: EditStyleId; name: string; desc: string; maxChars: number; gap: number; prompt: string }[] = [
  { id: "basic", name: "기본", desc: "자막 한 줄 = 한 컷, 무난한 속도", maxChars: 16, gap: 0.06, prompt: "" },
  {
    id: "fast",
    name: "편집 스타일 1 · 빠른 컷",
    desc: "줄을 짧게 끊어 컷이 1초 안팎으로 빠르게 바뀜 (첫 3초 컷 4개 이상)",
    maxChars: 11,
    gap: 0.04,
    prompt: "편집 스타일: 빠른 컷. 한 줄을 10자 안팎으로 아주 짧게 끊어 컷이 빠르게 바뀌게. 첫 3초 안에 3~4줄이 지나가도록 첫 문장을 짧은 구절 여러 개로.",
  },
  {
    id: "demo",
    name: "편집 스타일 2 · 시연 집중",
    desc: "대본 절반 이상을 화면 속 동작 설명으로, 클로즈업 장면 우선",
    maxChars: 16,
    gap: 0.06,
    prompt: "편집 스타일: 시연 집중. 대본 줄의 절반 이상을 화면에 보이는 사용 동작을 그대로 말하는 줄로('꾹 누르면', '쭉 당기면'). 시연 줄 장면은 손·제품이 크게 보이는 클로즈업을 고르세요.",
  },
  {
    id: "beforeafter",
    name: "편집 스타일 3 · 비포·애프터",
    desc: "처음엔 불편한 모습(비포), 이어서 제품으로 달라진 모습(애프터) 대비",
    maxChars: 15,
    gap: 0.06,
    prompt: "편집 스타일: 비포·애프터. 처음 2~3줄은 제품 없이 불편한 모습(비포) 장면과 말, 그다음 같은 상황을 제품으로 해결한 모습(애프터) 장면과 말로 대비가 확 느껴지게. 비포 장면이 없으면 제품을 쓰기 전 상태 장면을 고르세요.",
  },
];
export const editStyle = (id?: string) => EDIT_STYLES.find((s) => s.id === id) ?? EDIT_STYLES[0];

/** 예시 영상 리듬 */
export type RefRhythm = { name: string; duration: number; cuts: number; opening3s: number; avgCut: number; medianCut: number };

const FAV = "video.voice.fav";
const REF = "video.reference.v1";
const read = <T,>(k: string, d: T): T => {
  try {
    const v = JSON.parse(localStorage.getItem(k) || "null");
    return v ?? d;
  } catch {
    return d;
  }
};
export const loadFavVoices = (): string[] => read<string[]>(FAV, []);
export const saveFavVoices = (ids: string[]) => localStorage.setItem(FAV, JSON.stringify(ids));
export const loadRefRhythm = (): RefRhythm | null => read<RefRhythm | null>(REF, null);
export const saveRefRhythm = (r: RefRhythm | null) => (r ? localStorage.setItem(REF, JSON.stringify(r)) : localStorage.removeItem(REF));

/** 예시 영상 리듬 → AI 에게 줄 지시 */
export function rhythmPrompt(r: RefRhythm | null): string {
  if (!r) return "";
  return `예시 영상 리듬을 따라 하세요: 처음 3초에 컷 ${r.opening3s}개, 평균 컷 ${r.avgCut.toFixed(1)}초(중간값 ${r.medianCut.toFixed(1)}초). 한 줄 길이를 이 컷 길이에 맞춰 쓰고, 첫 문장은 처음 3초 컷 수만큼 짧은 구절로 나누세요.`;
}
/** 예시 리듬 → 한 줄 최대 글자 (평균 컷 동안 말할 수 있는 만큼, 8~16자) */
export function rhythmMaxChars(r: RefRhythm | null, speed: number): number | null {
  if (!r) return null;
  return Math.round(Math.min(16, Math.max(8, r.avgCut * 6.6 * speed * 1.1)));
}

/** 영상 만들기 설정(목소리·빠르기 등) 저장 칸. v2: 기본 댓글 키워드 '나도' */
export const OPT_KEY = "video.options.v2";
export const OPT_KEY_OLD = "video.options.v1";
export const DEFAULT_VOICE = "yuri";
/** 저장된 목소리. 없어진 목소리(예전 OpenAI 목소리)면 기본 목소리로 */
export const validVoice = (id?: string) => (id && isOwnVoice(id) ? id : DEFAULT_VOICE);
type SavedOpt = { voice?: string; speed?: number; speedV?: number; keyword?: string; narration?: boolean };
const savedOpt = (): SavedOpt => {
  const now = read<SavedOpt | null>(OPT_KEY, null);
  if (now) return now;
  const old = { ...read<SavedOpt>(OPT_KEY_OLD, {}) };
  if (!old.keyword) delete old.keyword; // 비어 있던 키워드는 새 기본값을 쓰게 둔다
  return old;
};
/** 기본 말 빠르기가 1.4배 → 1.2배로 바뀜 (speedV 3) — 예전 기본값 그대로 쓰던 사람만 새 기본으로, 직접 고른 빠르기는 그대로 */
export const SPEED_V = 3;
export const freshSpeed = (o: { speed?: number; speedV?: number }): number =>
  !o.speed || ((o.speedV ?? 0) < SPEED_V && o.speed === 1.4) ? DEFAULT_SPEED : o.speed;
export const loadVoiceChoice = () => {
  const o = savedOpt();
  return { voice: validVoice(o.voice), speed: freshSpeed(o) };
};
/** 목소리만 바꿔 저장 (다른 설정은 그대로). 목소리를 골랐으니 'AI 목소리 넣기'도 켠다 */
export const saveVoiceChoice = (voice: string) => localStorage.setItem(OPT_KEY, JSON.stringify({ ...savedOpt(), voice, narration: true }));

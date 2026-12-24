/** 영상 만들기 — 화면·서버 공통 (서버 전용 openai 를 부르지 않는 것만) */
export type Line = { start: number; end: number; text: string };
export type VideoPlan = { hook: string[]; lines: Line[]; caption: string; cta: string };

export const CTA_SECONDS = 2.5;

export function ctaText(keyword: string) {
  return keyword ? `댓글에 '${keyword}' 남겨주세요` : "제품 정보는 프로필 링크에 있어요";
}

/** 줄마다 끝 시각 = 다음 줄 시작 (마지막 줄은 CTA 전까지) */
export function withEnds(lines: { start: number; text: string }[], duration: number): Line[] {
  const last = Math.max(1, duration - CTA_SECONDS);
  const s = lines
    .map((l) => ({ start: Math.max(0, Math.min(last - 0.5, Number(l.start) || 0)), text: String(l.text || "").trim() }))
    .filter((l) => l.text)
    .sort((a, b) => a.start - b.start);
  return s.map((l, i) => ({ ...l, end: i + 1 < s.length ? Math.max(l.start + 0.6, s[i + 1].start) : last }));
}

/** 목소리 (OpenAI TTS, 이용자 본인 키) */
export const VOICES = [
  { id: "coral", label: "밝은 여자 목소리" },
  { id: "nova", label: "차분한 여자 목소리" },
  { id: "ash", label: "남자 목소리" },
] as const;
export type VoiceId = (typeof VOICES)[number]["id"];

/** 소스 찾기 검색어 (한국어·중국어·영어) */
export type SearchTerms = { product: string; ko: string[]; zh: string[]; en: string[]; tags?: string[] };

/** 자동 소스 찾기에서 찾은 영상 하나 (틱톡 공개 영상, tikwm 무료 API) */
export type FoundVideo = {
  id: string;
  title: string;
  cover: string;
  duration: number;
  plays: number;
  likes: number;
  author: string;
  url: string;
  play: string;
  score: number;
};

/** 찾은 영상 합치기: 같은 영상은 하나로, 점수 순, 한 계정이 다 차지하지 않게 계정마다 2개까지 */
export function rankFound(list: FoundVideo[]): FoundVideo[] {
  const byId = new Map<string, FoundVideo>();
  for (const f of list) if (!byId.has(f.id) || byId.get(f.id)!.score < f.score) byId.set(f.id, f);
  const per = new Map<string, number>();
  return [...byId.values()]
    .sort((a, b) => b.score - a.score)
    .filter((f) => {
      const k = f.author || f.id;
      const c = per.get(k) ?? 0;
      per.set(k, c + 1);
      return c < 2;
    });
}

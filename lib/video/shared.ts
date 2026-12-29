/** 영상 만들기 — 화면·서버 공통 (서버 전용 openai 를 부르지 않는 것만) */
/** scene = 그 줄에 보여 줄 원본 장면 시각(초, AI 가 뜻에 맞춰 고름). 없으면 start */
export type Line = { start: number; end: number; text: string; scene?: number };
/** 대본 품질 기록 — 저장 전 검사에 남은 문제, 장면 맞춤 결과(좋음·애매·없음), 고친 줄·뺀 줄 */
export type PlanQuality = { issues: string[]; rewrote?: boolean; fit?: { good: number; weak: number; none: number }; adjusted?: number[]; omitted?: number[]; score?: number };
export type VideoPlan = { hook: string[]; lines: Line[]; caption: string; cta: string; /** 고정 댓글·자동 DM 문구 */ pinned?: string; dm?: string; persona?: { id: string; name: string }; quality?: PlanQuality };

export const CTA_SECONDS = 2.5;

export function ctaText(keyword: string) {
  // 기본 CTA = 댓글에 '나도' (설정에서 키워드를 바꿀 수 있다)
  return `댓글에 '${keyword || "나도"}' 남겨주세요`;
}

/** 줄마다 끝 시각 = 다음 줄 시작 (마지막 줄은 CTA 전까지) */
export function withEnds(lines: { start: number; text: string; scene?: number }[], duration: number): Line[] {
  const last = Math.max(1, duration - CTA_SECONDS);
  const s = lines
    .map((l) => {
      const start = Math.max(0, Math.min(last - 0.5, Number(l.start) || 0));
      const sc = Number(l.scene);
      return { start, text: String(l.text || "").trim().replace(/[.。]+$/, ""), scene: Number.isFinite(sc) ? Math.max(0, Math.min(duration - 0.3, sc)) : start };
    })
    .filter((l) => l.text)
    .sort((a, b) => a.start - b.start);
  return s.map((l, i) => ({ ...l, end: i + 1 < s.length ? Math.max(l.start + 0.6, s[i + 1].start) : last }));
}

/** 돈작가 목소리 — 돈작가 맥에서 VoxCPM2 로 읽는 무료 목소리. 실제 사람이 아니라 글로 설명해 만든 가상 목소리 (미리 듣기: public/voices) */
export const OWN_VOICES = [
  { id: "yuri", sex: "f", label: "유리 · 텐션 높은 쇼핑 리뷰어", base: 1.1 },
  { id: "jia", sex: "f", label: "지아 · 밝고 친근한 언니", base: 1.1 },
  { id: "seoyeon", sex: "f", label: "서연 · 차분한 내레이션", base: 1.18 },
  { id: "haeun", sex: "f", label: "하은 · 발랄한 20대", base: 1.12 },
  { id: "mina", sex: "f", label: "민아 · 따뜻한 엄마", base: 1.1 },
  { id: "sua", sex: "f", label: "수아 · 통통 튀는 20대 초반", base: 1.12 },
  { id: "naeun", sex: "f", label: "나은 · 똑 부러지는 리뷰어", base: 1.0 },
  { id: "eunji", sex: "f", label: "은지 · 솔직한 동네 언니", base: 1.03 },
  { id: "sunja", sex: "f", label: "순자 · 다정한 할머니", base: 0.95 },
  { id: "doyun", sex: "m", label: "도윤 · 부드러운 30대", base: 1.06 },
  { id: "junho", sex: "m", label: "준호 · 활기찬 리뷰어", base: 1.0 },
  { id: "taesik", sex: "m", label: "태식 · 굵은 40대", base: 0.97 },
  { id: "minjae", sex: "m", label: "민재 · 밝은 20대 초반", base: 1.18 },
  { id: "hyunwoo", sex: "m", label: "현우 · 차분한 내레이션", base: 1.06 },
  { id: "sungho", sex: "m", label: "성호 · 깊은 저음", base: 1.08 },
  { id: "jihoon", sex: "m", label: "지훈 · 달콤한 저음", base: 1.05 },
  { id: "kangmin", sex: "m", label: "강민 · 힘찬 홈쇼핑", base: 0.96 },
  { id: "youngsu", sex: "m", label: "영수 · 푸근한 할아버지", base: 0.95 },
] as const;

/** 화면에서 나눠 보여 주는 묶음 */
export const VOICE_GROUPS = [
  { sex: "f", name: "여성" },
  { sex: "m", name: "남성" },
] as const;

/** 목소리마다 원래 말하는 빠르기가 달라서, 가장 자연스럽게 들리는 빠르기를 1배로 맞추는 값 */
export const voiceBase = (id: string): number => OWN_VOICES.find((v) => v.id === id)?.base ?? 1;
export const voiceLabel = (id: string) => OWN_VOICES.find((v) => v.id === id)?.label ?? id;

/** 소스 찾기 검색어 (한국어·중국어·영어) */
export type SearchTerms = { product: string; ko: string[]; zh: string[]; en: string[]; tags?: string[]; /** 제품 소개가 아닌 영상이면 무슨 영상인지 (예: 떡국 레시피). 제품 영상이면 없음 */ notProduct?: string };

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
  /** 어디서 찾았나 — 없으면 틱톡(tikwm). 샤오홍슈·도우인은 돈작가 도우미가 찾고 받는다 */
  platform?: "tiktok" | "xhs" | "douyin";
};

/** 여러 곳에서 찾은 영상을 곳마다 번갈아 — 한 곳이 위를 다 차지하지 않게 (곳 안에서는 점수 순) */
export function mixFound(list: FoundVideo[]): FoundVideo[] {
  const by = new Map<string, FoundVideo[]>();
  for (const f of rankFound(list)) {
    const k = f.platform ?? "tiktok";
    by.set(k, [...(by.get(k) ?? []), f]);
  }
  const lanes = [...by.values()].sort((a, b) => b[0].score - a[0].score);
  const out: FoundVideo[] = [];
  for (let i = 0; lanes.some((l) => l[i]); i++) for (const l of lanes) if (l[i]) out.push(l[i]);
  return out;
}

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

/**
 * 목소리 없이(기본) 자막만 쓸 때 — 줄마다 읽을 만큼은 보이게 (한 글자 약 0.11초, 1.2~3.2초).
 * 앞 줄이 늘어나면 다음 줄을 뒤로 밀고, 마지막 댓글 안내 자리 전에 끝낸다.
 */
export function readableLines(lines: Line[], duration: number): Line[] {
  const last = Math.max(1, duration - CTA_SECONDS);
  const out: Line[] = [];
  let free = 0;
  for (const l of lines) {
    const need = Math.min(3.2, Math.max(1.2, 0.35 + l.text.replace(/\s/g, "").length * 0.11));
    const start = Math.max(l.start, free);
    if (start >= last - 0.6) break;
    out.push({ text: l.text, start, end: Math.min(last, start + need) });
    free = start + need;
  }
  // 원래 다음 줄까지 비어 있던 시간은 앞 줄을 계속 보여 준다
  return out.map((l, i) => ({ ...l, end: Math.min(last, Math.max(l.end, out[i + 1]?.start ?? last)) }));
}

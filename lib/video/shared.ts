/** 영상 만들기 — 화면·서버 공통 (서버 전용 openai 를 부르지 않는 것만) */
/** scene = 그 줄에 보여 줄 원본 장면 시각(초, AI 가 뜻에 맞춰 고름). 없으면 start */
export type Line = { start: number; end: number; text: string; scene?: number };
/** 대본 품질 기록 — 저장 전 검사에 남은 문제, 장면 맞춤 결과(좋음·애매·없음), 고친 줄·뺀 줄 */
export type PlanQuality = { issues: string[]; rewrote?: boolean; fit?: { good: number; weak: number; none: number }; adjusted?: number[]; omitted?: number[]; score?: number };
export type VideoPlan = { hook: string[]; lines: Line[]; caption: string; cta: string; persona?: { id: string; name: string }; quality?: PlanQuality };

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

/** 돈작가 목소리 — 돈작가 맥에서 Qwen3-TTS 로 읽는 무료 목소리. 실제 사람이 아니라 글로 설명해 만든 가상 목소리 (미리 듣기: public/voices) */
export const OWN_VOICES = [
  { id: "jia", label: "지아 · 밝고 친근한 여자" },
  { id: "seoyeon", label: "서연 · 차분한 여자" },
  { id: "haeun", label: "하은 · 발랄한 여자" },
  { id: "mina", label: "민아 · 따뜻한 엄마 목소리" },
  { id: "yuri", label: "유리 · 아나운서 여자" },
  { id: "junho", label: "준호 · 활기찬 남자" },
  { id: "doyun", label: "도윤 · 부드러운 남자" },
  { id: "taesik", label: "태식 · 굵은 남자" },
] as const;

/** 목소리 (OpenAI TTS, 이용자 본인 키) */
export const VOICES = [
  { id: "coral", label: "코랄 · 밝은 여자" },
  { id: "nova", label: "노바 · 차분한 여자" },
  { id: "shimmer", label: "시머 · 부드러운 여자" },
  { id: "sage", label: "세이지 · 또렷한 여자" },
  { id: "marin", label: "마린 · 자연스러운 여자" },
  { id: "ballad", label: "발라드 · 감성 남자" },
  { id: "ash", label: "애시 · 남자" },
  { id: "echo", label: "에코 · 낮은 남자" },
  { id: "onyx", label: "오닉스 · 굵은 남자" },
  { id: "verse", label: "버스 · 활기찬 남자" },
  { id: "cedar", label: "시더 · 자연스러운 남자" },
  { id: "alloy", label: "얼로이 · 중성" },
] as const;
export type VoiceId = (typeof VOICES)[number]["id"];
export const voiceLabel = (id: string) => [...OWN_VOICES, ...VOICES].find((v) => v.id === id)?.label ?? id;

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

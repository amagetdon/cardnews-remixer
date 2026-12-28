/**
 * 대본 품질 검사 — 저장 전에 걸리면 이유를 붙여 AI 에게 다시 쓰게 한다 (타임투의 저장 전 검사와 같은 생각, 기준은 우리 것).
 *  - 원본 대본·캡션을 40자 넘게 그대로 옮김
 *  - 길이가 페르소나 범위(±15%)·소스 길이 예산 밖
 *  - 이모지, 과장 숫자·효능, 금지어
 *  - 첫 줄에 후킹이 없음 (인사·설명으로 시작, 너무 길거나 짧음)
 *  - 댓글 안내 없음
 * 가볍게 고칠 수 있는 것(줄 끝 마침표·느낌표, 해시태그)은 다시 쓰지 않고 바로 고친다.
 */
import { DISCLOSURE } from "../caption";
import { CAPTION_END, captionCta } from "./post";
import { breakKorean } from "./kbreak";
import { copiedRun, lengthRange, type Persona } from "./persona";

/** 1.0배 빠르기 한국어 내레이션 초당 글자 수(띄어쓰기 빼고) — 타임투 기준과 같은 6.6 */
export const CHARS_PER_SEC = 6.6;
const EMOJI = /[\p{Extended_Pictographic}\u{1F1E6}-\u{1F1FF}]/u;
const HYPE = [
  /\d+\s*%/,
  /\d+\s*배\s*(?:더|빨|많|효과)/,
  /100\s*프로|백\s*프로|완벽하게\s*(?:제거|해결)/,
  /완치|치료|특효|의학|임상|부작용\s*없/,
  /(?:살|체중)\s*\d+\s*(?:kg|키로|킬로)/,
  /평생\s*(?:보장|안\s*)/,
];
/** 완결된 문장 끝 (해요체·합니다체·반말 끝) */
const ENDING = /(?:요|다|죠|죠|네|까|자|래|지|야|어|아|음|함|임|세요|니다)$/;
const WEAK_OPEN = /^(?:안녕하세요|오늘은|여러분|자\s|이번에|소개해|제가\s*소개)/;

export const chars = (s: string) => s.replace(/\s/g, "").length;

/** 소스 길이로 쓸 수 있는 글자 수 (말 빠르기 반영, 여유 10%) */
export function paceBudget(footageSec: number, speed = 1.2): number {
  return Math.floor(footageSec * 0.9 * CHARS_PER_SEC * speed);
}

/** 이 페르소나·소스로 써야 할 글자 범위 — 페르소나 범위를 지키되 소스가 짧으면 위쪽을 줄인다 */
export function targetRange(persona: Persona | undefined, footageSec: number, speed = 1.2): { min: number; max: number } {
  const r = lengthRange(persona?.length ?? "150~260자");
  const budget = paceBudget(Math.max(footageSec, 20), speed); // 컷 편집으로 같은 영상의 다른 순간도 쓰니 20초 아래로는 줄이지 않음
  const max = Math.max(r.min + 20, Math.min(r.max, budget));
  return { min: Math.min(r.min, max - 20), max };
}

/** 줄 끝 마침표·느낌표·물음표·말줄임, 이모지 빼기 (자막·목소리 모두 깔끔하게) */
export function tidyLine(s: string): string {
  return s
    .replace(/[\p{Extended_Pictographic}\u{FE0F}\u{200D}]/gu, "")
    .trim()
    .replace(/[.!?…~]+$/u, "")
    .replace(/[“”"]/g, "'")
    .replace(/\s+/g, " ")
    .trim();
}

/** 광고·고지처럼 보이는 줄 (AI 가 써 넣었거나 예전 형식) — 캡션에서 빼고 고지는 맨 끝에 정확한 문구로 다시 붙인다 */
const AD_LINE = /^\s*[\[(【]?\s*(?:광고|유료\s*광고|협찬|AD)\s*[\])】]?(?:\s|$)|쿠팡\s*파트너스\s*활동|수수료를\s*(?:제공|받)/i;

/** AI 가 스스로 붙인 댓글 안내 줄 — 앱이 정해진 자리에 다시 붙이므로 뺀다 */
const CTA_LINE = /^\s*(?:\p{Extended_Pictographic}\u{FE0F}?\s*)*(?:댓글에\s.{1,24}\s*(?:남겨|달아)\s?주세요|궁금하신\s*분들?은\s*댓글).{0,8}$/u;

/**
 * 캡션 — 이모지+후킹 한 줄, 바로 아래 댓글 안내 → 본문 한 단락 → 마지막 댓글 안내 → 쿠팡 파트너스 고지(맨 끝, 정확한 문구).
 * 해시태그·[광고] 줄·잘못된 고지 문구는 빼고, 첫 줄 이모지는 하나까지.
 */
export function tidyCaption(c: string, cta: string): string {
  const lines = c
    .split("\n")
    .map((l) => l.replace(/(^|\s)#[^\s#]+/g, "").trim())
    .filter((l) => l && !AD_LINE.test(l) && !CTA_LINE.test(l) && l !== cta.trim());
  let n = 0;
  let hook = (lines.shift() ?? "").replace(/\p{Extended_Pictographic}\u{FE0F}?/gu, (m) => (++n > 1 ? "" : m)).trim();
  if (hook && !n) hook = `✨ ${hook}`;
  return [[hook, captionCta(cta)].filter(Boolean).join("\n"), lines.join("\n"), CAPTION_END, DISCLOSURE].filter((x) => x.trim()).join("\n\n");
}

export type Issue = { code: string; msg: string };

/** 한 줄 길이 한도 — 자막 한 줄 글자 수(띄어쓰기 빼고)의 1.3배까지 봐준다 */
export function lineLimit(maxChars: number): number {
  return Math.max(10, Math.round(maxChars * 1.3));
}

/** 줄 비교용: 띄어쓰기·문장부호 빼고 소문자 */
function norm(s: string): string {
  return s.toLowerCase().replace(/[^\p{L}\p{N}]/gu, "");
}
export const REPEAT_OVERLAP = 0.55;
function bigrams(s: string): Set<string> {
  const out = new Set<string>();
  for (let k = 0; k < s.length - 1; k++) out.add(s.slice(k, k + 2));
  return out;
}
/** 같은 말을 되풀이한 줄 쌍 [앞 줄 번호, 뒤 줄 번호] (1부터) — 한 줄이 다른 줄을 품거나, 짧은 줄 기준 두 글자 묶음이 55% 넘게 겹치면 */
export function repeatedLines(texts: string[]): [number, number][] {
  const out: [number, number][] = [];
  const ns = texts.map(norm);
  for (let b = 1; b < ns.length; b++)
    for (let a = 0; a < b; a++) {
      const x = ns[a], y = ns[b];
      if (x.length < 5 || y.length < 5) continue;
      const [short, long] = x.length <= y.length ? [x, y] : [y, x];
      let dup = long.includes(short);
      if (!dup) {
        const bx = bigrams(x), by = bigrams(y);
        let same = 0;
        for (const g of bx) if (by.has(g)) same++;
        dup = same / Math.min(bx.size, by.size) >= REPEAT_OVERLAP;
      }
      if (dup) {
        out.push([a + 1, b + 1]);
        break;
      }
    }
  return out;
}

/** 한 줄 한도를 넘는 줄을 자막 줄 나누기 규칙(연결어미·화제 뒤)으로 쪼갠다 — 다시 쓰기로도 안 고쳐졌을 때 마지막 안전장치 */
export function splitLongLines<T extends { text: string }>(lines: T[], maxChars: number): T[] {
  const lim = lineLimit(maxChars);
  return lines.flatMap((l) => {
    if (chars(l.text) <= lim) return [l];
    const parts = breakKorean(l.text, (s) => chars(s), maxChars, maxChars);
    return parts.length > 1 ? parts.map((text) => ({ ...l, text })) : [l];
  });
}

/** 다시 쓴 대본이 앞 대본보다 나은지 비교할 때 쓰는 나쁨 점수 — 빈 대본은 무조건 가장 나쁨 */
export function badness(issueCount: number, lineCount: number, short: number): number {
  return lineCount === 0 ? Infinity : issueCount + short;
}

/**
 * 대본 쓰기 시간 예산 (Vercel 함수 한도 안에서 쓰기 1번 + 다시 쓰기 2번 + 컷 맞춤 심사가 반드시 끝나게).
 * 남은 시간에서 심사 몫을 떼고, 호출 하나는 perCall 을 넘기지 않는다. 남은 시간이 minCall 보다 적으면 0(호출하지 않음).
 */
export const PLAN_BUDGET = { total: 280_000, judge: 60_000, perCall: 70_000, minCall: 25_000 };
/**
 * 잠깐 막힌 오류면 기다릴 시간(ms), 다시 해도 소용없으면 null.
 * 1분당 한도(429, 잔액 부족 제외)·서버 오류(5xx)·연결 끊김(상태 없음)만 다시. 서버가 알려 준 대기 시간(retry-after)을 따르되 15초까지.
 */
export function retryDelay(o: { status?: number; quota?: boolean; retryAfterSec?: number }, attempt: number): number | null {
  const st = o.status;
  const transient = (st === 429 && !o.quota) || (st !== undefined && st >= 500) || st === undefined || st === 408 || st === 409;
  if (!transient) return null;
  const ra = o.retryAfterSec && Number.isFinite(o.retryAfterSec) ? o.retryAfterSec * 1000 : 2000 * (attempt + 1);
  return Math.min(15_000, Math.max(500, ra));
}

export function callTimeout(startedAt: number, now: number, b = PLAN_BUDGET): number {
  const left = startedAt + b.total - b.judge - now;
  return left < b.minCall ? 0 : Math.min(b.perCall, left);
}

export function checkScript(texts: string[], o: { persona?: Persona; source: string; cta: string; range: { min: number; max: number }; maxChars?: number }): Issue[] {
  const out: Issue[] = [];
  const body = texts.join(" ");
  const n = chars(body);
  if (!texts.length) return [{ code: "empty", msg: "대본이 비었어요" }];
  if (o.source && copiedRun(body, o.source)) out.push({ code: "copy", msg: "원본 캡션·자막을 40자 넘게 그대로 옮긴 부분이 있어요. 전부 새 문장으로 쓰세요" });
  if (n < o.range.min) out.push({ code: "short", msg: `너무 짧아요(${n}자). ${o.range.min}~${o.range.max}자로 늘리세요 — 시연·장점 줄을 더하세요` });
  if (n > o.range.max) out.push({ code: "long", msg: `너무 길어요(${n}자). ${o.range.min}~${o.range.max}자로 줄이세요 — 설명만 하는 문장부터 빼세요` });
  if (texts.some((t) => EMOJI.test(t))) out.push({ code: "emoji", msg: "대본에 이모지가 있어요. 빼세요" });
  const hype = texts.find((t) => HYPE.some((h) => h.test(t)));
  if (hype) out.push({ code: "hype", msg: `과장 숫자·효능 표현이 있어요: '${hype}'. 영상에 보이는 사실로만 쓰세요` });
  const banned = (o.persona?.banned ?? []).filter((w) => w && body.includes(w));
  if (banned.length) out.push({ code: "banned", msg: `쓰면 안 되는 말이 있어요: ${banned.join(", ")}` });
  const first = texts[0] ?? "";
  if (WEAK_OPEN.test(first) || chars(first) < 6 || chars(first) > 24)
    out.push({ code: "hook", msg: `첫 줄 '${first}'이(가) 후킹이 아니에요. 인사·설명 없이 6~24자로, 화면에 바로 보이는 것을 가리키며 궁금하게 시작하세요` });
  const last = texts[texts.length - 1] ?? "";
  if (texts.length > 1 && !ENDING.test(last))
    out.push({ code: "end", msg: `마지막 줄 '${last}'이(가) 문장이 끝나지 않았어요. '~요/~다/~죠'로 끝나는 완결된 문장으로 마무리하세요` });
  if (o.maxChars) {
    const lim = lineLimit(o.maxChars);
    const long = texts.filter((t) => chars(t) > lim);
    if (long.length)
      out.push({ code: "linelen", msg: `한 줄이 너무 길어요(${lim}자 넘음): ${long.slice(0, 3).map((t) => `'${t}'`).join(", ")}. 연결어미(~는데/~고/~면) 뒤에서 두 줄로 나누세요 — 한 줄 ${o.maxChars}자 안팎` });
  }
  const rep = repeatedLines(texts);
  if (rep.length)
    out.push({ code: "repeat", msg: `같은 말을 되풀이했어요: ${rep.slice(0, 3).map(([a, b]) => `${a}번째 '${texts[a - 1]}' ↔ ${b}번째 '${texts[b - 1]}'`).join(", ")}. 뒤 줄은 새 정보(다른 동작·장점)로 바꾸세요` });
  if (!o.cta.trim()) out.push({ code: "cta", msg: "댓글 안내가 없어요" });
  return out;
}

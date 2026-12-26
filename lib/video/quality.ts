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
export function paceBudget(footageSec: number, speed = 1.4): number {
  return Math.floor(footageSec * 0.9 * CHARS_PER_SEC * speed);
}

/** 이 페르소나·소스로 써야 할 글자 범위 — 페르소나 범위를 지키되 소스가 짧으면 위쪽을 줄인다 */
export function targetRange(persona: Persona | undefined, footageSec: number, speed = 1.4): { min: number; max: number } {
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

/**
 * 캡션 — 후킹 한 줄 → 본문 → 댓글 안내 → 쿠팡 파트너스 고지(맨 끝, 정확한 문구).
 * 해시태그·[광고] 줄·잘못된 고지 문구는 빼고, 첫 줄 이모지는 하나까지.
 */
export function tidyCaption(c: string, cta: string): string {
  let lines = c
    .split("\n")
    .map((l) => l.replace(/(^|\s)#[^\s#]+/g, "").trimEnd())
    .filter((l) => !AD_LINE.test(l))
    .filter((l) => l.trim() !== cta.trim());
  while (lines.length && !lines[0].trim()) lines.shift();
  lines = lines.filter((l, i, a) => !(l === "" && a[i - 1] === ""));
  if (lines[0]) {
    let n = 0;
    lines[0] = lines[0].replace(/\p{Extended_Pictographic}\u{FE0F}?/gu, (m) => (++n > 1 ? "" : m)).trim();
  }
  while (lines.length && !lines[lines.length - 1].trim()) lines.pop();
  return [lines.join("\n"), cta, DISCLOSURE].filter((x) => x.trim()).join("\n\n");
}

export type Issue = { code: string; msg: string };

export function checkScript(texts: string[], o: { persona?: Persona; source: string; cta: string; range: { min: number; max: number } }): Issue[] {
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
  if (!o.cta.trim()) out.push({ code: "cta", msg: "댓글 안내가 없어요" });
  return out;
}

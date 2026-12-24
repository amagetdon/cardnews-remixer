/**
 * 아래 자막은 무조건 한 줄 — 두 줄로 줄바꿈하지 않는다.
 * 넓이를 넘는 자막은 글자를 줄이지 않고, 자연스러운 어절·구절 경계에서 잘라 시간을 나눠 여러 개의 한 줄 자막으로 만든다.
 * (DOM 없이 measure 함수만 받아서 테스트할 수 있게 순수 함수로 둔다)
 */

export type Measure = (s: string) => number;
export type TimedLine = { text: string; start: number; end: number };

/** 한 줄에 들어가는지 */
export const fits = (text: string, measure: Measure, maxW: number) => measure(text.trim()) <= maxW;

/** 구절 끝(쉼표·마침표·물결·느낌표 등) 뒤에서 끊으면 더 자연스럽다 */
const PHRASE_END = /[,.!?~…·、，。！？)\]]$|(요|죠|고|서|면|데|니까|는데|지만)$/;

/** 단어 하나가 넓이보다 길면 글자 단위로 자른다 */
function splitWord(w: string, measure: Measure, maxW: number): string[] {
  const out: string[] = [];
  let cur = "";
  for (const ch of [...w]) {
    if (cur && measure(cur + ch) > maxW) {
      out.push(cur);
      cur = ch;
    } else cur += ch;
  }
  if (cur) out.push(cur);
  return out;
}

/**
 * 한 줄에 들어가게 나누기. 조각 수는 가능한 한 적게, 길이는 고르게, 구절 끝에서 끊기를 우선.
 */
export function splitOneLine(text: string, measure: Measure, maxW: number): string[] {
  const t = text.replace(/\s+/g, " ").trim();
  if (!t) return [];
  if (fits(t, measure, maxW)) return [t];
  const words = t.split(" ").flatMap((w) => (measure(w) > maxW ? splitWord(w, measure, maxW) : [w]));
  const total = measure(t);
  for (let k = Math.max(2, Math.ceil(total / maxW)); k <= words.length; k++) {
    const target = total / k;
    const chunks: string[] = [];
    let cur: string[] = [];
    for (let i = 0; i < words.length; i++) {
      const next = [...cur, words[i]].join(" ");
      const left = k - chunks.length - 1; // 이 조각 뒤에 남은 조각 수
      if (cur.length && (measure(next) > maxW || (left > 0 && measure(cur.join(" ")) >= target * 0.8 && PHRASE_END.test(cur[cur.length - 1])) || (left > 0 && measure(next) > target * 1.25))) {
        chunks.push(cur.join(" "));
        cur = [words[i]];
      } else cur.push(words[i]);
    }
    if (cur.length) chunks.push(cur.join(" "));
    if (chunks.length <= k && chunks.every((c) => fits(c, measure, maxW))) return chunks;
  }
  // 마지막 수단: 들어가는 만큼씩 욕심껏
  const out: string[] = [];
  let cur = "";
  for (const w of words) {
    const next = cur ? `${cur} ${w}` : w;
    if (cur && measure(next) > maxW) {
      out.push(cur);
      cur = w;
    } else cur = next;
  }
  if (cur) out.push(cur);
  return out;
}

/** 자막 줄들을 모두 한 줄 자막으로 — 넘치는 줄은 나누고 그 줄의 시간을 글자 수 비율로 나눈다 */
export function splitTimed(lines: TimedLine[], measure: Measure, maxW: number): TimedLine[] {
  return lines.flatMap((l) => {
    const parts = splitOneLine(l.text, measure, maxW);
    if (parts.length <= 1) return parts.length ? [{ ...l, text: parts[0] }] : [];
    const weight = parts.map((p) => p.replace(/\s/g, "").length || 1);
    const sum = weight.reduce((a, b) => a + b, 0);
    const span = Math.max(0.1, l.end - l.start);
    let at = l.start;
    return parts.map((text, i) => {
      const start = at;
      at = i === parts.length - 1 ? l.end : +(at + (span * weight[i]) / sum).toFixed(2);
      return { text, start: +start.toFixed(2), end: at };
    });
  });
}

/** 그리기 직전 안전장치 — 무조건 한 줄 (그래도 넘치면 끝을 … 로). 절대 두 줄을 돌려주지 않는다 */
export function oneLine(text: string, measure: Measure, maxW: number): string {
  let t = text.replace(/\s+/g, " ").trim();
  if (fits(t, measure, maxW)) return t;
  while (t.length > 1 && measure(t + "…") > maxW) t = t.slice(0, -1);
  return t.trimEnd() + "…";
}

/** AI 대본 프롬프트에 넣을 '한 줄 최대 글자 수' — 한글 한 글자 넓이로 계산 */
export function maxCharsFor(measure: Measure, maxW: number): number {
  const per = Math.max(1, measure("가나다라마바사아자차") / 10);
  return Math.max(8, Math.min(24, Math.floor(maxW / per) - 1));
}

/** 어절 단위 줄바꿈 — 최대 2줄, 넘치면 둘째 줄 끝을 … 로 (글자는 절대 줄이지 않는다) */
export function wrap2(measure: Measure, text: string, maxW: number): string[] {
  const words = text.split(/\s+/).filter(Boolean);
  const lines: string[] = [];
  let cur = "";
  for (const w of words) {
    const t = cur ? `${cur} ${w}` : w;
    if (measure(t) > maxW && cur) {
      lines.push(cur);
      cur = w;
    } else cur = t;
  }
  if (cur) lines.push(cur);
  if (lines.length <= 2) return lines;
  let second = lines.slice(1).join(" ");
  while (second.length > 1 && measure(second + "…") > maxW) second = second.slice(0, -1);
  return [lines[0], second.trimEnd() + "…"];
}

/**
 * 그릴 줄 정하기 — 상단 카피(top)는 두 줄까지, 아래 자막·댓글 안내(bottom)는 **무조건 한 줄**.
 * (긴 자막은 미리 splitTimed 로 시간을 나눠 여러 개의 한 줄 자막이 되므로 여기서는 안전장치만)
 */
export function layoutLines(measure: Measure, text: string | string[], maxW: number, anchor: "top" | "bottom"): string[] {
  const list = (Array.isArray(text) ? text : [text]).filter((x) => x && x.trim());
  if (anchor === "bottom") return list.length ? [oneLine(list.join(" "), measure, maxW)] : [];
  return list.flatMap((x) => wrap2(measure, x, maxW)).slice(0, 2);
}

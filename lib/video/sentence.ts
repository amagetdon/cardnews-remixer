/**
 * 문장 통째로 읽기 — 자막 줄마다 따로 읽으면 줄 끝마다 말이 뚝 떨어져 로봇처럼 들린다.
 * 이어지는 줄을 한 문장으로 묶어 한 번에 읽히고, 자막·컷이 바뀔 때는 그 소리 안에서 찾는다.
 */
import { voicedChunks } from "./voice";

/** 문장이 끝나는 줄 (대본 줄에는 마침표가 없어서 말끝으로 안다) */
const END = /(?:[.?!。]|[요다죠까네]|세용|거든|구나|잖아|더라|대박|최고)$/;
/** 아직 말이 이어지는 끝 — 뒤에 아주 살짝 숨을 두는 곳 */
const JOIN = /(?:는데|니까|지만|면|서|고|더니|거나|려고|다가|대신)$/;
const tidy = (s: string) => s.replace(/[\s,]+$/g, "").trim();

/** 한 번에 읽는 최대 글자·줄 수 (너무 길면 뒤가 흐려진다) */
export const SENT = { maxChars: 64, maxLines: 5 };

/** 줄들을 문장으로 묶기 → 문장마다 읽을 글과 들어 있는 줄 번호 [from, to) */
export function groupLines(lines: string[], lim = SENT): { text: string; from: number; to: number }[] {
  const out: { text: string; from: number; to: number }[] = [];
  let from = 0;
  let cur = "";
  const flush = (to: number) => {
    const t = tidy(cur);
    if (to > from) out.push({ text: !t || /[.?!]$/.test(t) ? t : t + (/(?:[^니]까|나요|가요)$/.test(t) ? "?" : "."), from, to });
    from = to;
    cur = "";
  };
  lines.forEach((raw, i) => {
    const l = tidy(raw);
    if (i > from && cur.length + l.length + 1 > lim.maxChars) flush(i);
    cur += (cur ? " " : "") + l;
    const more = JOIN.test(l);
    if ((!more && END.test(l)) || i + 1 - from >= lim.maxLines) flush(i + 1);
    else if (more) cur += ",";
  });
  flush(lines.length);
  return out;
}

/** 읽는 길이 어림: 한글 1, 숫자·영어도 소리 나는 만큼 */
const weight = (s: string) => [...s].reduce((a, c) => a + (/[가-힣]/.test(c) ? 1 : /[0-9]/.test(c) ? 1.6 : /[a-z]/i.test(c) ? 0.6 : 0), 0) || 0.5;

/**
 * 한 문장 소리에서 줄이 바뀌는 때(초) 찾기 → 줄마다 시작 시각.
 * 글자 수로 어림한 자리 둘레에서 말 사이 쉼을 먼저, 없으면 소리가 가장 작아지는 곳을 고른다.
 */
export function lineStarts(x: Float32Array, rate: number, lines: string[]): number[] {
  if (lines.length < 2) return [0];
  const dur = x.length / rate;
  const n = Math.round(rate * 0.01);
  const env = new Float32Array(Math.floor(x.length / n));
  for (let i = 0; i < env.length; i++) {
    let s = 0;
    for (let j = i * n; j < (i + 1) * n; j++) s += x[j] * x[j];
    env[i] = Math.sqrt(s / n);
  }
  const peak = env.reduce((a, b) => Math.max(a, b), 0) || 1;
  const ch = voicedChunks(x, rate, { ratio: 0.04, minSilence: 0.07, pad: 0, win: 0.01 }).map(([a, b]) => [a / rate, b / rate]);
  const pauses = ch.slice(1).map((c, i) => ({ at: c[0], len: c[0] - ch[i][1] }));
  const talk = ch.reduce((a, [s, e]) => a + e - s, 0) || dur;
  /** 말한 시간(쉼 빼고) → 소리 속 시각 */
  const place = (t: number) => {
    for (const [s, e] of ch) {
      if (t <= e - s) return s + t;
      t -= e - s;
    }
    return dur;
  };
  const w = lines.map(weight);
  const sum = w.reduce((a, b) => a + b, 0);
  const out = [0];
  let acc = 0;
  for (let k = 1; k < lines.length; k++) {
    acc += w[k - 1];
    const want = place((acc / sum) * talk);
    const lo = Math.max(out[k - 1] + 0.25, want - 0.4);
    const hi = Math.min(dur - 0.25 * (lines.length - k), want + 0.4);
    let best = Math.min(Math.max(want, lo), Math.max(lo, hi));
    let score = Infinity;
    for (const p of pauses) {
      if (p.at < lo || p.at > hi) continue;
      const s = Math.abs(p.at - want) * 1.2 - Math.min(0.3, p.len) * 2 - 0.2;
      if (s < score) [score, best] = [s, p.at];
    }
    for (let i = Math.ceil(lo * 100); i < Math.min(env.length - 1, hi * 100); i++) {
      const s = (env[i - 1] + env[i] + env[i + 1]) / 3 / peak + Math.abs(i / 100 - want) * 1.2;
      if (s < score) [score, best] = [s, i / 100];
    }
    out.push(best);
  }
  return out;
}

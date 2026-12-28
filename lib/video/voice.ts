/**
 * AI 목소리 다듬기 — 캡컷 자동컷(~/capcut-autocut)에서 검증한 규칙을 브라우저로.
 *  1) 줄마다 앞뒤 무음·숨소리를 자르고, 줄 안의 쉼(0.14초 넘는 무음)도 조여 붙인다 (말 조각만 남김)
 *  2) 말 빠르기 1.4배 (음 높이는 그대로 — WSOLA 시간 늘이기/줄이기)
 *  3) 줄과 줄 사이는 거의 붙여서(0.06초) 빈 곳 없이 이어 놓는다 → 자막 1줄 = 소리 1조각 = 화면 1컷
 *  4) 마지막 '댓글에 나도 남겨주세요'는 끝까지 다 읽고 0.4초 뒤에 영상이 끝난다
 * 모두 Float32Array(모노) 위에서 도는 순수 함수라 Node 에서도 시험할 수 있다.
 */

/** 무음 판단 기준 (캡컷 자동컷 audio_params.json 에서 배운 값) */
export const SILENCE = { ratio: 0.03, minSilence: 0.14, pad: 0.03, win: 0.01 };
/** 줄 사이 틈, 줄 안 조각 사이 틈, 끝 여유 */
export const GAP = { line: 0.06, inner: 0.03, ctaTail: 0.4 };

/**
 * 댓글 안내가 끝까지 나왔는지 — 마지막 목소리가 예정된 끝(전체 길이 − 끝 여유)까지 이어졌는지로 본다.
 * (영상 끝에 무음이 조금 있는지만 보면, 녹화가 멈춰 댓글 안내가 통째로 빠져도 통과해 버린다)
 */
export function ctaPlayedFull(lastVoiceEnd: number, total: number, tail = GAP.ctaTail): boolean {
  return lastVoiceEnd >= total - tail - 0.25;
}
/** 말 빠르기 기본 — 목소리마다 자연스러운 빠르기(shared.ts 의 base)를 1배로 보고 거기서 1.2배 */
export const DEFAULT_SPEED = 1.2;
/** 소스 영상 빠르기 (소리 없는 화면만 빨라진다) */
export const DEFAULT_VSPEED = 1.2;
export const VSPEEDS = [1.0, 1.1, 1.2, 1.3, 1.5];
export const SPEEDS = [0.8, 0.9, 1.0, 1.1, 1.2, 1.3, 1.4, 1.5, 1.6, 1.7, 1.8];

/** 10ms 창 RMS */
function envelope(x: Float32Array, rate: number, win = SILENCE.win): Float32Array {
  const n = Math.max(1, Math.round(rate * win));
  const out = new Float32Array(Math.ceil(x.length / n));
  for (let i = 0; i < out.length; i++) {
    let s = 0;
    const a = i * n;
    const b = Math.min(x.length, a + n);
    for (let j = a; j < b; j++) s += x[j] * x[j];
    out[i] = Math.sqrt(s / Math.max(1, b - a));
  }
  return out;
}

/** 말소리 조각 [시작 샘플, 끝 샘플] — 최대 소리의 3% 아래가 0.14초 넘게 이어지면 쉼으로 본다 */
export function voicedChunks(x: Float32Array, rate: number, opt = SILENCE): [number, number][] {
  const env = envelope(x, rate, opt.win);
  const peak = env.reduce((m, v) => Math.max(m, v), 0);
  if (!peak) return [];
  const th = peak * opt.ratio;
  const n = Math.round(rate * opt.win);
  const minGap = Math.round(opt.minSilence / opt.win);
  const out: [number, number][] = [];
  let start = -1;
  let quiet = 0;
  for (let i = 0; i < env.length; i++) {
    if (env[i] >= th) {
      if (start < 0) start = i;
      quiet = 0;
    } else if (start >= 0) {
      quiet++;
      if (quiet >= minGap) {
        out.push([start, i - quiet + 1]);
        start = -1;
        quiet = 0;
      }
    }
  }
  if (start >= 0) out.push([start, env.length - quiet]);
  const pad = Math.round(opt.pad * rate);
  return out
    .map(([a, b]) => [Math.max(0, a * n - pad), Math.min(x.length, b * n + pad)] as [number, number])
    .filter(([a, b]) => b - a > rate * 0.06); // 숨소리·딸깍 같은 아주 짧은 조각은 버린다
}

/** 말 조각만 남기고 조각 사이를 gap 초로 붙인다 (앞뒤 무음도 사라짐) */
export function tighten(x: Float32Array, rate: number, gap = GAP.inner): Float32Array {
  const ch = voicedChunks(x, rate);
  if (!ch.length) return x;
  const g = Math.round(gap * rate);
  const len = ch.reduce((a, [s, e]) => a + (e - s), 0) + g * (ch.length - 1);
  const out = new Float32Array(len);
  let o = 0;
  const fade = Math.round(rate * 0.004); // 이음매 딸깍 소리 방지
  ch.forEach(([s, e], k) => {
    for (let i = s; i < e; i++) {
      const p = i - s;
      const q = e - 1 - i;
      const f = Math.min(1, p / fade, q / fade);
      out[o++] = x[i] * f;
    }
    if (k < ch.length - 1) o += g;
  });
  return out;
}

/**
 * 말 빠르기 바꾸기 (음 높이 그대로) — WSOLA.
 * speed 1.2 = 1.2배 빠르게 = 길이는 1/1.2.
 */
export function stretch(x: Float32Array, rate: number, speed: number): Float32Array {
  if (Math.abs(speed - 1) < 0.01 || x.length < rate * 0.08) return x;
  const N = Math.round(rate * 0.02) * 2; // 40ms 창 (낮은 남자 목소리도 떨림이 3번 넘게 들어가게)
  const Hs = N / 2; // 합성 간격
  const tol = Math.round(rate * 0.011); // 이음 찾기 범위 ±11ms — 90Hz 목소리 한 떨림을 다 덮어야 지지직거리지 않는다
  const step = Math.max(1, Math.round(rate / 12000)); // 거칠게 찾은 뒤 한 샘플씩 다시
  const outLen = Math.floor(x.length / speed) + N;
  const out = new Float32Array(outLen);
  const norm = new Float32Array(outLen);
  const win = new Float32Array(N);
  for (let i = 0; i < N; i++) win[i] = 0.5 - 0.5 * Math.cos((2 * Math.PI * (i + 0.5)) / N);
  /** ref 자리에서 이어질 소리와 p 자리 소리가 닮은 정도 (크기에 끌려가지 않게 나눠 준다) */
  const like = (ref: number, p: number, st: number) => {
    let c = 0;
    let e = 1e-9;
    for (let i = 0; i < N; i += st) {
      c += x[ref + i] * x[p + i];
      e += x[p + i] * x[p + i];
    }
    return c / Math.sqrt(e);
  };
  let prev = 0; // 앞 조각의 입력 위치
  for (let k = 0, outPos = 0; outPos + N < outLen; k++, outPos += Hs) {
    const nominal = Math.round(k * Hs * speed);
    if (nominal + N >= x.length) break;
    let best = nominal;
    const ref = prev + Hs; // 앞 조각이 자연스럽게 이어졌을 자리
    if (k > 0 && ref + N < x.length) {
      const lo = Math.max(0, nominal - tol);
      const hi = Math.min(x.length - N, nominal + tol);
      let c0 = -Infinity;
      const scan = (a: number, b: number, d: number, st: number) => {
        c0 = -Infinity;
        for (let p = Math.max(lo, a); p <= Math.min(hi, b); p += d) {
          const c = like(ref, p, st);
          if (c > c0) [c0, best] = [c, p];
        }
      };
      scan(lo, hi, step, step);
      const m = best;
      scan(m - step, m + step, 1, step);
    }
    for (let i = 0; i < N; i++) {
      out[outPos + i] += x[best + i] * win[i];
      norm[outPos + i] += win[i];
    }
    prev = best;
  }
  let end = outLen;
  while (end > 0 && norm[end - 1] < 1e-7) end--;
  const res = new Float32Array(end);
  for (let i = 0; i < end; i++) res[i] = norm[i] > 1e-7 ? out[i] / norm[i] : 0;
  return res;
}

/** 다듬기 한 번에: 쉼 조이기 → 빠르기 → 다시 앞뒤 무음 정리 */
export function polish(x: Float32Array, rate: number, speed = DEFAULT_SPEED): Float32Array {
  return tighten(stretch(tighten(x, rate), rate, speed), rate);
}

/**
 * 문장 다듬기 값 — over 초 넘는 틈은 keep 초로 줄인다. between 은 문장과 문장 사이에 더 두는 시간.
 * quiet: 최대 소리의 5% 아래면 빈 곳. 틈에 낀 작고(10% 아래) 짧은(0.03초) 숨소리도 빈 곳으로 본다 — 안 그러면 틈이 둘로 나뉘어 안 잘린다.
 */
export const BREATH = { over: 0.1, keep: 0.06, between: 0.02, quiet: 0.05, puff: 0.1, puffLen: 0.03 };

/** 빈 곳 [시작, 끝) 샘플 — 앞뒤 끝도 넣어서 돌려준다 (숨소리는 빈 곳에 합친다) */
export function quietRuns(x: Float32Array, rate: number): [number, number][] {
  const env = envelope(x, rate);
  const peak = env.reduce((m, v) => Math.max(m, v), 0);
  const n = Math.round(rate * SILENCE.win);
  if (!peak) return [[0, x.length]];
  const loud = Array.from(env, (v) => v >= peak * BREATH.quiet);
  for (let i = 0; i < loud.length; ) {
    let j = i;
    let top = 0;
    while (j < loud.length && loud[j]) top = Math.max(top, env[j++]);
    if (j > i && (j - i) * SILENCE.win <= BREATH.puffLen + 1e-6 && top < peak * BREATH.puff) loud.fill(false, i, j);
    i = j + 1;
  }
  const out: [number, number][] = [];
  for (let i = 0; i < loud.length; ) {
    let j = i;
    while (j < loud.length && !loud[j]) j++;
    if (j > i) out.push([i * n, Math.min(x.length, j * n)]);
    i = j + 1;
  }
  return out;
}

/**
 * 문장 다듬기 — 앞뒤 빈 곳과 말 사이 틈을 아주 짧은 숨만큼만 남기고 자른다. 말소리는 건드리지 않는다.
 */
export function trimBreaths(x: Float32Array, rate: number, speed = 1): Float32Array {
  const y = stretch(x, rate, speed);
  const after = Math.round(rate * BREATH.keep * 0.5); // 말끝 여운
  const before = Math.round(rate * BREATH.keep) - after; // 다음 말 첫소리
  const parts: [number, number][] = [];
  let from = 0;
  for (const [s, e] of quietRuns(y, rate)) {
    const head = s === 0;
    const tail = e >= y.length;
    if (head && tail) return y;
    if (!head && !tail && e - s <= rate * BREATH.over) continue;
    if (!head) parts.push([from, Math.min(e, s + after)]);
    from = tail ? y.length : Math.max(s, e - before);
  }
  if (from < y.length) parts.push([from, y.length]);
  const fade = Math.round(rate * 0.008);
  const out = new Float32Array(parts.reduce((a, [s, e]) => a + e - s, 0));
  let o = 0;
  for (const [s, e] of parts) for (let i = s; i < e; i++) out[o++] = y[i] * Math.min(1, (i - s) / fade, (e - 1 - i) / fade);
  return out;
}

/** 완성 소리에서 threshold 초 넘게 말이 비는 곳 — 앞뒤 끝은 빼고, 숨소리도 빈 곳으로 */
export function voiceGaps(x: Float32Array, rate: number, threshold = 0.15): { start: number; end: number }[] {
  return quietRuns(x, rate)
    .filter(([s, e]) => s > 0 && e < x.length && (e - s) / rate > threshold)
    .map(([s, e]) => ({ start: s / rate, end: e / rate }));
}

/**
 * 줄마다 소리 크기를 릴스에 맞게 키운다 — 말하는 부분의 평균 크기를 같은 값(완성본 약 -15 LUFS)으로.
 * 큰 소리는 파형을 찌그러뜨리지 않고(지지직거림) 그 둘레의 크기를 천천히 낮춰 0.9 안에 넣는다.
 */
export function louder(x: Float32Array, target = 0.24, rate = 24000): Float32Array {
  // 큰 곳을 낮추면 전체가 작아지므로, 원하는 크기가 될 때까지 몇 번 더 맞춘다 (세게 눌리지 않게 처음의 1.8배까지만)
  let y = fit(x, target, rate);
  for (let k = 0, t = target; k < 3; k++) {
    const now = talkRms(y);
    if (!now || now > target * 0.96) break;
    t = Math.min(target * 1.8, (t * target) / now);
    y = fit(x, t, rate);
  }
  return y;
}
const talkRms = (x: Float32Array) => {
  let s = 0,
    n = 0;
  for (const v of x) if (Math.abs(v) > 0.01) ((s += v * v), n++);
  return n ? Math.sqrt(s / n) : 0;
};
function fit(x: Float32Array, target: number, rate: number): Float32Array {
  const now = talkRms(x);
  if (!now) return x;
  const g = Math.min(10, target / now);
  const top = 0.9;
  const B = Math.max(1, Math.round(rate * 0.005)); // 5ms 칸마다 필요한 만큼만 낮춘다
  const m = Math.ceil(x.length / B);
  const need = new Float32Array(m).fill(1);
  for (let k = 0; k < m; k++) {
    let p = 0;
    for (let i = k * B; i < Math.min(x.length, (k + 1) * B); i++) p = Math.max(p, Math.abs(x[i] * g));
    if (p > top) need[k] = top / p;
  }
  const R = 6; // 앞뒤 30ms 미리 낮추고 천천히 되돌린다
  const low = need.map((_, k) => Math.min(...need.subarray(Math.max(0, k - R), k + R + 1)));
  const soft = low.map((_, k) => {
    const a = low.subarray(Math.max(0, k - R + 1), k + R);
    return a.reduce((q, v) => q + v, 0) / a.length;
  });
  const y = new Float32Array(x.length);
  for (let i = 0; i < x.length; i++) {
    const f = i / B - 0.5;
    const k = Math.max(0, Math.floor(f));
    const a = soft[Math.min(m - 1, k)];
    const b = soft[Math.min(m - 1, k + 1)];
    y[i] = Math.max(-0.98, Math.min(0.98, x[i] * g * (a + (b - a) * Math.max(0, f - k))));
  }
  return y;
}

/**
 * 줄 소리 길이들 → 줄마다 시작·끝(초)과 전체 길이.
 * 마지막 항목은 CTA — 끝까지 다 읽고 ctaTail 뒤에 영상이 끝난다.
 */
export function layout(durs: number[], gap = GAP.line, tail = GAP.ctaTail): { start: number; end: number }[] & { total?: number } {
  const out: { start: number; end: number }[] & { total?: number } = [];
  let t = 0;
  durs.forEach((d, i) => {
    out.push({ start: t, end: t + d });
    t += d + (i < durs.length - 1 ? gap : 0);
  });
  out.total = t + tail;
  return out;
}

/** 완성 소리에서 말 사이 빈 곳(threshold 초 넘는 무음) 찾기 — 앞뒤 끝은 빼고 */
export function innerSilences(x: Float32Array, rate: number, threshold = 0.3): { start: number; end: number }[] {
  const ch = voicedChunks(x, rate, { ...SILENCE, minSilence: 0.05, pad: 0 });
  const out: { start: number; end: number }[] = [];
  for (let i = 1; i < ch.length; i++) {
    const s = ch[i - 1][1] / rate;
    const e = ch[i][0] / rate;
    if (e - s > threshold) out.push({ start: s, end: e });
  }
  return out;
}

/** 영어 낱말을 한국어 읽는 소리로 (TTS 가 바르게 읽게) — 자막은 그대로, 읽기만 */
const READ: [RegExp, string][] = [
  [/\bAI\b/g, "에이아이"], [/\bDM\b/g, "디엠"], [/\bTV\b/g, "티비"], [/\bPC\b/g, "피씨"], [/\bUSB\b/gi, "유에스비"],
  [/\bLED\b/g, "엘이디"], [/\bSNS\b/g, "에스엔에스"], [/\bOK\b/gi, "오케이"], [/\bC\s?타입/g, "씨타입"], [/\bmm\b/g, "밀리"],
  [/\bcm\b/g, "센치"], [/\bkg\b/gi, "킬로"], [/\bml\b/gi, "미리리터"], [/%/g, "퍼센트"],
];
export function forSpeech(text: string): string {
  let s = text.replace(/[.。]+$/g, "");
  for (const [re, to] of READ) s = s.replace(re, to);
  // 이모지는 읽지 않는다
  return s.replace(/[\u{1F300}-\u{1FAFF}\u{2600}-\u{27BF}\u{FE0F}]/gu, "").trim();
}

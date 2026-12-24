/**
 * 컷 나누기 — 자막 1줄 = 목소리 1조각 = 화면 1컷.
 * 줄마다 AI 가 뜻에 맞춰 고른 장면 시각(scene)에서 그 줄 목소리 길이만큼 보여 주고, 자막이 바뀌면 화면도 바뀐다.
 *  - 이미 쓴 구간과 겹치지 않게 (같은 장면 반복 금지)
 *  - 바로 앞 컷에서 그대로 이어지는 화면이면 조금 건너뛴다 (자막이 바뀌면 장면도 바뀌게)
 *  - 소스가 모자라면 가장 덜 쓴, 앞 컷과 먼 곳의 다른 순간을 쓴다
 * 마지막(CTA) 컷은 첫 줄(후킹) 장면 근처 — 제품이 가장 잘 보이는 곳(히어로).
 */
export type Cut = { at: number; from: number; dur: number };

export function planCuts(
  wants: number[],
  durs: number[],
  starts: number[],
  srcDur: number,
): Cut[] {
  const used: [number, number][] = [];
  const overlap = (a: number, b: number) => used.reduce((m, [s, e]) => m + Math.max(0, Math.min(b, e) - Math.max(a, s)), 0);
  const out: Cut[] = [];
  const maxFrom = (d: number) => Math.max(0, srcDur - d - 0.05);
  for (let i = 0; i < durs.length; i++) {
    const d = durs[i];
    const prev = out[i - 1];
    const want = Math.min(maxFrom(d), Math.max(0, wants[i] ?? 0));
    const contiguous = (f: number) => !!prev && Math.abs(f - (prev.from + prev.dur)) < 0.5;
    // 원하는 자리에서 0.1초씩 양쪽으로 넓혀 가며 겹치지 않고 앞 컷과 이어지지 않는 곳
    let best = -1;
    for (let r = 0; r <= srcDur && best < 0; r += 0.1) {
      for (const f of [want + r, want - r]) {
        if (f < 0 || f > maxFrom(d)) continue;
        if (overlap(f, f + d) > 0.05 || contiguous(f)) continue;
        best = f;
        break;
      }
    }
    if (best < 0) {
      // 소스가 모자람 — 가장 덜 겹치고 앞 컷과 먼 자리
      let score = Infinity;
      for (let f = 0; f <= maxFrom(d); f += 0.1) {
        const far = prev ? Math.abs(f - prev.from) : srcDur;
        const sc = overlap(f, f + d) * 3 - Math.min(far, 3) + (contiguous(f) ? 5 : 0);
        if (sc < score) {
          score = sc;
          best = f;
        }
      }
    }
    best = Math.round(Math.max(0, best) * 1000) / 1000;
    used.push([best, best + d]);
    out.push({ at: starts[i], from: best, dur: d });
  }
  return out;
}

/** 검사용 — 컷끼리 같은 구간을 다시 쓴 횟수 (0.3초 넘게 겹친 쌍) */
export function repeatedCuts(cuts: Cut[]): number {
  let n = 0;
  for (let i = 0; i < cuts.length; i++)
    for (let j = i + 1; j < cuts.length; j++) {
      const a = cuts[i];
      const b = cuts[j];
      if (Math.min(a.from + a.dur, b.from + b.dur) - Math.max(a.from, b.from) > 0.3) n++;
    }
  return n;
}

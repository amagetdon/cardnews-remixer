/**
 * 컷 나누기 — 자막 1줄 = 목소리 1조각 = 화면 1컷.
 * 줄마다 AI 가 뜻에 맞춰 고른 장면 시각(scene)에서 그 줄 목소리 길이만큼 보여 주고, 자막이 바뀌면 화면도 바뀐다.
 *  - 이미 쓴 구간과 겹치지 않게 (같은 장면 반복 금지)
 *  - 바로 앞 컷에서 그대로 이어지는 화면이면 조금 건너뛴다 (자막이 바뀌면 장면도 바뀌게)
 *  - 소스가 모자라면 가장 덜 쓴, 앞 컷과 먼 곳의 다른 순간을 쓴다
 * 마지막(CTA) 컷은 첫 줄(후킹) 장면 근처 — 제품이 가장 잘 보이는 곳(히어로).
 */
export type Cut = { at: number; from: number; dur: number };

/** 컷 안에 다른 장면이 이보다 짧게(소스 초) 끼면 실수처럼 번쩍 보인다 */
export const MIN_PIECE = 0.6;
/** 소스 f 초부터 d 초를 쓸 때 가장 짧은 장면 조각 (장면이 하나면 d). 재생이 한두 프레임 밀려도 안 걸리게 앞뒤를 조금 넓혀 본다 (바뀐 직후 0.1초는 손·물건이 아직 빠르게 지나가는 때라 시작으로 쓰지 않는다) */
export function shortestPiece(f: number, d: number, breaks: number[]): number {
  let at = f;
  let min = Infinity;
  for (const b of breaks) {
    if (b <= f - 0.1 || b >= f + d + 0.06) continue;
    min = Math.min(min, Math.max(0, b - at));
    at = b;
  }
  return min === Infinity ? d : Math.min(min, Math.max(0, f + d - at));
}

/**
 * allowed: 쓸 수 있는 소스 구간들 (AI 가 고른 '그 제품' 장면 근처). 주면 이 안에서만 컷을 고른다 —
 *   빈 곳을 찾느라 소스 끝의 다른 제품·다른 장면으로 밀려나지 않게. 이 안에 빈 곳이 없으면
 *   (같은 장면 반복이 될지라도) 이 안에서 가장 덜 겹치는 곳을 쓰고, 밖으로는 나가지 않는다.
 * breaks: 소스 안에서 장면이 바뀌는 시각들 — 주면 짧게 번쩍이는 조각이 없는 자리를 먼저 찾는다.
 * reuseLast: 마지막 컷(댓글 안내)은 빈 곳이 없으면 원하는 장면(후킹 = 제품이 가장 잘 보이는 곳)을 그대로 다시 쓴다.
 */
export function planCuts(
  wants: number[],
  durs: number[],
  starts: number[],
  srcDur: number,
  opts: { allowed?: [number, number][]; reuseLast?: boolean; near?: number; breaks?: number[] } = {},
): Cut[] {
  const allowed = (opts.allowed ?? []).map(([a, b]) => [Math.max(0, a), Math.min(srcDur, b)] as [number, number]).filter(([a, b]) => b - a > 0.2);
  const inside = (f: number, d: number) => !allowed.length || allowed.some(([a, b]) => f >= a - 0.05 && f + Math.min(d, b - a) <= b + 0.05);
  const used: [number, number][] = [];
  const overlap = (a: number, b: number) => used.reduce((m, [s, e]) => m + Math.max(0, Math.min(b, e) - Math.max(a, s)), 0);
  const out: Cut[] = [];
  const breaks = opts.breaks ?? [];
  const maxFrom = (d: number) => Math.max(0, srcDur - d - 0.05);
  for (let i = 0; i < durs.length; i++) {
    const d = durs[i];
    const prev = out[i - 1];
    const want = Math.min(maxFrom(d), Math.max(0, wants[i] ?? 0));
    const contiguous = (f: number) => !!prev && Math.abs(f - (prev.from + prev.dur)) < 0.5 && !breaks.some((b) => b > prev.from + prev.dur - 0.05 && b <= f + 0.02);
    const last = !!opts.reuseLast && i === durs.length - 1;
    // 원하는 자리에서 0.1초씩 양쪽으로 넓혀 가며 겹치지 않고 앞 컷과 이어지지 않는 곳
    // 마지막(댓글 안내) 컷은 늘 후킹 장면 그대로 — 빈 곳을 찾아 옮기면 다른 소스의 다른 제품이 걸린다 (운영 12/27)
    let best = -1;
    // 먼저 짧게 번쩍이는 조각이 없는 자리: 제품 장면 안 → 가까이(near 초) → 조금 짧은 조각까지 허용
    if (breaks.length) {
      const grid: number[] = [];
      for (let r = 0; r <= srcDur; r += 0.1) grid.push(want + r, want - r);
      for (const b of breaks) grid.push(b + 0.11, b - d - 0.07);
      const spots = grid.filter((f) => f >= 0 && f <= maxFrom(d)).sort((a, b) => Math.abs(a - want) - Math.abs(b - want));
      const near = opts.near ?? 10;
      for (const min of [Math.min(d, MIN_PIECE), Math.min(d, MIN_PIECE * 0.7)])
        for (const wide of [false, true]) {
          if (best >= 0) break;
          best =
            spots.find((f) => {
              if (shortestPiece(f, d, breaks) < min - 1e-6) return false;
              if (last) return Math.abs(f - want) <= 3;
              return overlap(f, f + d) <= 0.05 && !contiguous(f) && (wide ? Math.abs(f - want) <= near : inside(f, d));
            }) ?? -1;
        }
    }
    if (best < 0 && last) best = Math.min(Math.max(0, want), maxFrom(d));
    for (let r = 0; r <= srcDur && best < 0; r += 0.1) {
      for (const f of [want + r, want - r]) {
        if (f < 0 || f > maxFrom(d)) continue;
        if (overlap(f, f + d) > 0.05 || contiguous(f) || !inside(f, d)) continue;
        best = f;
        break;
      }
    }
    // 제품 장면 안에 빈 곳이 없으면 — 같은 장면을 또 쓰기보다 원하는 장면 가까이(같은 소스 안, 앞뒤 near 초)의 빈 곳.
    // (멀리 가면 소스 끝 다른 제품으로 밀려나므로 가까이만. 운영 12/27: 구간만 고집하니 13컷 중 겹친 장면 10)
    if (best < 0 && allowed.length && i < durs.length - 1) {
      const near = opts.near ?? 10;
      for (let r = 0; r <= near && best < 0; r += 0.1)
        for (const f of [want + r, want - r]) {
          if (f < 0 || f > maxFrom(d)) continue;
          if (overlap(f, f + d) > 0.05 || contiguous(f)) continue;
          best = f;
          break;
        }
    }
    if (best < 0 && opts.reuseLast && i === durs.length - 1) best = want;
    // 그래도 없으면 예전처럼 어디든 빈 곳 (같은 장면 반복이 더 눈에 띔 — 다른 제품 컷은 굽고 난 뒤 장면 심사가 바꾼다)
    if (best < 0 && allowed.length && i < durs.length - 1)
      for (let r = 0; r <= srcDur && best < 0; r += 0.1)
        for (const f of [want + r, want - r]) {
          if (f < 0 || f > maxFrom(d)) continue;
          if (overlap(f, f + d) > 0.05 || contiguous(f)) continue;
          best = f;
          break;
        }
    if (best < 0 && allowed.length) {
      // 제품 장면 안에 빈 곳이 없음 — 밖(다른 제품)으로 나가지 말고 안에서 가장 덜 겹치고 앞 컷과 먼 자리
      let score = Infinity;
      for (let f = 0; f <= maxFrom(d); f += 0.1) {
        if (!inside(f, d)) continue;
        const far = prev ? Math.abs(f - prev.from) : srcDur;
        const sc = overlap(f, f + d) * 3 - Math.min(far, 3) + (contiguous(f) ? 5 : 0);
        if (sc < score) {
          score = sc;
          best = f;
        }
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

/** 검사용 — 컷끼리 같은 구간을 다시 쓴 횟수 (0.3초 넘게 겹친 쌍). ctaHero: 마지막(댓글 안내) 컷이 후킹 장면을 다시 쓰는 건 일부러라 빼고 센다 */
export function repeatedCuts(cuts: Cut[], ctaHero = true): number {
  let n = 0;
  const m = ctaHero ? cuts.length - 1 : cuts.length;
  for (let i = 0; i < m; i++)
    for (let j = i + 1; j < m; j++) {
      const a = cuts[i];
      const b = cuts[j];
      if (Math.min(a.from + a.dur, b.from + b.dur) - Math.max(a.from, b.from) > 0.3) n++;
    }
  return n;
}

/** AI 가 고른 장면 시각들 → 쓸 수 있는 구간 (장면 앞 1초 ~ 뒤 3초, 겹치면 합침) */
export function sceneWindows(scenes: number[], srcDur: number, before = 1, after = 3): [number, number][] {
  const ws = scenes
    .filter((s) => Number.isFinite(s))
    .map((s) => [Math.max(0, s - before), Math.min(srcDur, s + after)] as [number, number])
    .sort((a, b) => a[0] - b[0]);
  const out: [number, number][] = [];
  for (const w of ws) {
    const last = out[out.length - 1];
    if (last && w[0] <= last[1]) last[1] = Math.max(last[1], w[1]);
    else out.push([...w]);
  }
  return out;
}

/** 검사용 — 다른 장면이 짧게 번쩍이는 컷 수 */
export const flashCuts = (cuts: Cut[], breaks: number[]): number => cuts.filter((c) => shortestPiece(c.from, c.dur, breaks) < Math.min(c.dur, MIN_PIECE * 0.7) - 1e-6).length;

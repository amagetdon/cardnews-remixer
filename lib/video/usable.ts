/**
 * 소스 영상에서 '쓸 수 있는 컷'만 고르는 규칙 (화면·AI 를 안 부르는 순수 계산 — 테스트: npm run test:scenes).
 * 영상 하나가 통째로 같은 제품이어도 중간에 검은 화면, 전환 효과, 사진 모음, 공장·창고, 큰 글자 컷이 섞여 있다.
 * 영상 단위로만 고르니 그런 컷이 완성본에 그대로 나왔다 (운영 12/29 라면 냄비 영상).
 */
export type Range = [number, number];
/** AI 가 컷마다 매긴 것 */
export type ShotJudge = { same: number; kind: string; clean: number };

/** 같은 제품으로 치는 점수 (0~5). 3점(쓰임새만 비슷한 다른 제품)은 쓰지 않는다 */
export const SAME_MIN = 4;
/** 이보다 짧은 컷은 번쩍이는 것처럼 보여 쓰지 않는다 */
export const SHOT_MIN = 0.8;
/** 컷에서 글자·스티커가 이보다 넓으면 지운 자리가 뭉개진다 */
export const SHOT_TEXT_MAX = 0.06;
/** 쓸 수 있는 컷이 모두 합쳐 이만큼(초)은 있어야 만들기 시작한다 */
export const FOOTAGE_MIN = 16;
/** 이만큼 모이면 더 찾지 않는다 */
export const FOOTAGE_ENOUGH = 30;

/** 장면이 바뀌는 시각들 → 컷 구간. 바뀌는 순간의 앞뒤는 조금 빼고, 긴 컷은 4초씩 나눠 따로 본다 */
export function shotRanges(breaks: number[], dur: number, maxLen = 4): Range[] {
  const at = [0, ...breaks.filter((b) => b > 0 && b < dur), dur];
  const out: Range[] = [];
  for (let i = 0; i + 1 < at.length; i++) {
    const a = at[i] + (i ? 0.1 : 0);
    const b = at[i + 1] - 0.07;
    if (b - a < SHOT_MIN) continue;
    const n = Math.ceil((b - a) / maxLen);
    for (let k = 0; k < n; k++) out.push([a + ((b - a) * k) / n, a + ((b - a) * (k + 1)) / n]);
  }
  return out.map(([a, b]) => [Math.round(a * 1000) / 1000, Math.round(b * 1000) / 1000]);
}

/** 작은 사진(RGBA) 석 장만 보고 바로 버릴 컷 — 검은(흰) 화면, 멈춘 사진 */
export function deadShot(px: Uint8ClampedArray[]): "dark" | "flat" | "still" | null {
  for (const d of px) {
    let s = 0;
    let q = 0;
    const n = d.length / 4;
    for (let i = 0; i < d.length; i += 4) {
      const l = (d[i] + d[i + 1] + d[i + 2]) / 3;
      s += l;
      q += l * l;
    }
    const m = s / n;
    const sd = Math.sqrt(Math.max(0, q / n - m * m));
    if (m < 22) return "dark";
    if (sd < 9) return "flat";
  }
  let most = 0;
  for (let k = 1; k < px.length; k++) {
    let s = 0;
    for (let i = 0; i < px[k].length; i += 4) s += Math.abs(px[k][i] - px[0][i]) + Math.abs(px[k][i + 1] - px[0][i + 1]) + Math.abs(px[k][i + 2] - px[0][i + 2]);
    most = Math.max(most, s / ((px[k].length / 4) * 3));
  }
  return px.length > 1 && most < 0.8 ? "still" : null;
}

/** AI 심사를 통과했나 — 같은 제품을 실제로 찍은 깨끗한 화면만 */
export const shotOk = (j: ShotJudge | undefined) => !!j && j.same >= SAME_MIN && j.kind === "demo" && j.clean >= 3;

/** 통과한 컷 → 쓸 구간. 바로 이어지는 것은 합치고, 모두 합쳐 maxSec 을 넘으면 점수 높은 컷부터 남긴다 (순서는 원래대로) */
export function keepRanges(shots: { range: Range; judge?: ShotJudge }[], maxSec = Infinity): Range[] {
  const ok = shots.filter((s) => shotOk(s.judge)).sort((a, b) => b.judge!.same + b.judge!.clean - a.judge!.same - a.judge!.clean || a.range[0] - b.range[0]);
  const pick: Range[] = [];
  let sum = 0;
  for (const s of ok) {
    if (sum >= maxSec) break;
    pick.push([...s.range]);
    sum += s.range[1] - s.range[0];
  }
  pick.sort((a, b) => a[0] - b[0]);
  const out: Range[] = [];
  for (const r of pick) {
    const last = out[out.length - 1];
    if (last && r[0] - last[1] < 0.02) last[1] = r[1];
    else out.push(r);
  }
  return out;
}

/** 다른 소스에서 이미 고른 화면과 거의 같은가 (같은 영상을 여러 계정이 다시 올린 것) */
export const samePic = (a: Uint8ClampedArray, seen: Uint8ClampedArray[]) =>
  seen.some((b) => {
    let s = 0;
    for (let i = 0; i < a.length; i += 4) s += Math.abs(a[i] - b[i]) + Math.abs(a[i + 1] - b[i + 1]) + Math.abs(a[i + 2] - b[i + 2]);
    return s / ((a.length / 4) * 3) < 12;
  });

/** 소스 화면이 넉넉하지 않으면 빠르게 돌리지 않는다 — 같은 장면이 되풀이되지 않게 */
export const footageSpeed = (sec: number, speed: number) => (sec < 30 ? Math.max(1, Math.min(speed, sec / 25)) : speed);

export const rangeSec = (rs: Range[]) => rs.reduce((n, [a, b]) => n + b - a, 0);
export const inRanges = (rs: Range[], t: number) => rs.some(([a, b]) => t >= a && t < b);

/** 이어 붙인 영상에서 AI 에게 보여 줄 시각 — 컷마다 한 장(긴 컷은 두 장), 많으면 고르게 솎는다 */
export function shotTimes(breaks: number[], dur: number, max = 24): number[] {
  const ts = shotRanges(breaks, dur, 3).map(([a, b]) => Math.round(((a + b) / 2) * 100) / 100);
  if (ts.length <= max) return ts;
  return Array.from({ length: max }, (_, i) => ts[Math.floor(((i + 0.5) * ts.length) / max)]);
}

/** 고른 장면 시각이 들어 있는 컷들 — 자막이 고른 장면을 벗어나 딴 화면으로 밀려나지 않게 */
export function shotWindows(scenes: number[], breaks: number[], dur: number): Range[] {
  const at = [0, ...breaks.filter((b) => b > 0 && b < dur), dur];
  const out: Range[] = [];
  for (let i = 0; i + 1 < at.length; i++) if (scenes.some((s) => s >= at[i] - 0.02 && s < at[i + 1])) out.push([at[i], at[i + 1]]);
  return out;
}

import type { Line } from "./shared";
import { CTA_SECONDS } from "./shared";

/**
 * 말 없는 영상 — 음악·현장 소리에 자막만 얹은 릴스. AI 목소리를 넣지 않고 원본 소리를 그대로 살려 자막만 입힌다.
 * (AI 를 부르지 않는 계산만. 듣기는 listen.ts, 소리 꺼내기는 original-sound.ts)
 */

/** 받아쓴 말이 1초에 몇 글자인지 — 내레이션은 보통 4~8자, "3, 2, 1, GO!" 같은 효과음은 1자 아래 */
export const speechRate = (text: string, seconds: number) => text.replace(/[^\p{L}\p{N}]/gu, "").length / Math.max(1, seconds);

/** 말이 거의 없음이 확실한지 (true), 아니면 노래 가사인지 내레이션인지 AI 가 한 번 더 봐야 하는지 (false) */
export const hardlySpoken = (text: string, seconds: number) => speechRate(text, seconds) < 0.8;

/** 자막만 있는 영상에 쓸 줄 수와 글자 범위 — 한 줄을 2.6초쯤 보여 준다 */
export function quietRange(total: number, maxChars: number): { lines: number; min: number; max: number } {
  const lines = Math.min(10, Math.max(3, Math.round((total - CTA_SECONDS) / 2.6)));
  return { lines, min: lines * 5, max: Math.max(lines * 5 + 12, Math.round(lines * maxChars * 0.85)) };
}

/** 적어도 이만큼은 있어야 자막이 휑하지 않은 줄 수 — 목표보다 한 줄까지만 적어도 된다 */
export const minQuietLines = (target: number) => Math.max(3, target - 1);

/** 군더더기로 고른 줄 중 실제로 빼도 되는 것만 — 줄 수가 최소 아래로 내려가지 않게 */
export const capOmit = (omit: number[], count: number, target: number) => omit.slice(0, Math.max(0, count - minQuietLines(target)));

/** 읽는 데 필요한 시간(초) */
const need = (t: string) => Math.max(1.1, 0.35 + t.replace(/\s/g, "").length * 0.11);

/**
 * 자막 시간 나누기 — 댓글 안내 자리(끝 2.5초) 앞까지 빈 곳 없이 채운다.
 * synced: 화면이 원본 그대로 흐르면 그 장면이 나올 때 자막이 뜨게(scene 순서). 다 못 넣으면 읽는 시간에 맞춰 고르게.
 */
export function quietTimes(lines: Line[], total: number, synced: boolean): Line[] {
  const end = Math.max(1, total - CTA_SECONDS);
  let list = synced ? [...lines].sort((a, b) => (a.scene ?? a.start) - (b.scene ?? b.start)) : lines;
  // 자리보다 많으면 뒤에서 두 번째부터 뺀다 (첫 줄과 마무리 줄은 남긴다)
  while (list.length > 1 && list.reduce((n, l) => n + need(l.text), 0) > end * 1.15) list = list.length > 2 ? [...list.slice(0, -2), list[list.length - 1]] : list.slice(0, 1);
  let starts: number[] | null = null;
  if (synced) {
    const at: number[] = [];
    let free = 0;
    list.forEach((l, i) => {
      const s = i ? Math.max(free, l.scene ?? l.start) : 0;
      at.push(s);
      free = s + need(l.text);
    });
    if (free <= end + 0.3) starts = at;
  }
  if (!starts) {
    const sum = list.reduce((n, l) => n + need(l.text), 0);
    let t = 0;
    starts = list.map((l) => {
      const s = t;
      t += (need(l.text) / sum) * end;
      return s;
    });
  }
  const st = starts;
  return list.map((l, i) => ({ ...l, start: st[i], end: st[i + 1] ?? end }));
}

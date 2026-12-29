"use client";

import { postJson } from "@/lib/shortform/client";
import { chars, repeatedLines } from "./quality";
import { grabFrames } from "./render";
import { planCuts, sceneWindows, type Cut } from "./shots";
import { shotWindows } from "./usable";
import type { SceneReview } from "./writer";

/** 말과 화면이 안 맞는 것으로 치는 점수 */
const LOW = 2;
type Cand = { t: number; dataUrl: string };
export type Fitted = { avg: number; low: number; /** 끝까지 안 맞은 줄 수 (댓글 안내 빼고) */ left: number; swapped: number };

/** 줄마다 고른 장면에서 컷 나누기 — 그 장면이 들어 있는 컷 안에서만 고르고, 멀리 떨어진 딴 화면으로 밀려나지 않게 */
export function lineCuts(wants: number[], durs: number[], starts: number[], dur: number, breaks: number[], vspeed: number): Cut[] {
  const allowed = breaks.length ? shotWindows(wants, breaks, dur) : sceneWindows(wants, dur, 1.5, 5 * vspeed);
  return planCuts(wants, durs, starts, dur, { allowed, reuseLast: true, breaks, near: breaks.length ? 2 : 10 });
}

async function look(src: string, cuts: Cut[], texts: string[], cands: Cand[], maxChars?: number): Promise<SceneReview> {
  const shots = await grabFrames(src, cuts.map((c) => c.from + c.dur / 2));
  const { scenes } = await postJson<{ scenes: SceneReview }>("/api/video/review", {
    cuts: shots.map((dataUrl, k) => ({ n: k + 1, text: texts[k] ?? "", dataUrl })),
    candidates: cands,
    maxChars,
  });
  return scenes.filter((x) => x.n >= 1 && x.n <= cuts.length);
}
const worst = (x: SceneReview[number]) => Math.min(x.match, x.quality, x.flow);
const score = (s: SceneReview, n: number): Omit<Fitted, "swapped"> => ({
  avg: s.length ? Math.round((s.reduce((m, x) => m + (x.match + x.quality + x.flow) / 3, 0) / s.length) * 10) / 10 : 0,
  low: s.filter((x) => worst(x) <= LOW).length,
  left: s.filter((x) => x.n < n && x.match <= LOW).length,
});

/**
 * 목소리를 만들기 전에 자막과 화면을 맞춘다 — 줄마다 실제로 나갈 화면을 AI 가 보고,
 * 더 맞는 장면이 있으면 바꾸고, 없으면 그 화면에 보이는 대로 말을 고친다. (최대 2번)
 * 대본을 다 읽힌 뒤에는 말을 못 고쳐서, 안 맞는 줄이 그대로 완성본에 남았다 (운영 12/29).
 */
export async function fitLines(p: { src: string; lines: { text: string; scene: number }[]; cta: string; dur: number; breaks: number[]; cands: Cand[]; speed: number; vspeed: number; maxChars: number; oneLine: (s: string) => boolean; tick: (note: string) => void }): Promise<{ text: string; scene: number }[]> {
  let lines = p.lines.map((l) => ({ ...l }));
  for (let round = 0; round < 2; round++) {
    p.tick(`자막과 화면이 맞는지 한 줄씩 보는 중 (${round + 1}번째)`);
    const secs = [...lines.map((l) => Math.max(0.7, chars(l.text) / (6.6 * p.speed))), 2.5];
    const starts = secs.reduce<number[]>((a, _, i) => [...a, i ? a[i - 1] + secs[i - 1] : 0], []);
    const cuts = lineCuts([...lines.map((l) => l.scene), lines[0].scene], secs.map((d) => d * p.vspeed), starts, p.dur, p.breaks, p.vspeed);
    const r = await look(p.src, cuts, [...lines.map((l) => l.text), p.cta], p.cands, p.maxChars);
    const next = lines.map((l, i) => ({ ...l, scene: cuts[i].from }));
    let changed = 0;
    for (const x of r) {
      const i = x.n - 1;
      if (i >= lines.length || worst(x) > LOW) continue;
      const fix = (x.rewrite ?? "").replace(/[.!?…~]+$/u, "").trim();
      const canFix = x.match <= LOW && fix && p.oneLine(fix) && !next.some((o, j) => j !== i && repeatedLines([o.text, fix]).length > 0);
      // 첫 번째는 더 맞는 장면 먼저, 두 번째는 보이는 화면에 말을 맞춘다
      if (x.swap >= 0 && (round === 0 || !canFix)) next[i].scene = Math.min(p.dur - 0.3, x.swap);
      else if (canFix) next[i].text = fix;
      else continue;
      changed++;
    }
    console.info("[자막 맞춤]", round + 1, JSON.stringify(r.map((x) => [x.n, x.match, x.quality])), JSON.stringify(next.map((l) => l.text)));
    lines = next;
    if (!changed) break;
  }
  return lines;
}

/** 굽기 전에 실제 컷을 한 번 더 심사 — 낮은 컷은 다른 장면으로 바꿔 보고, 나아졌을 때만 바꾼다 */
export async function reviewCuts(p: { src: string; cuts: Cut[]; texts: string[]; dur: number; breaks: number[]; cands: Cand[]; vspeed: number }): Promise<{ cuts: Cut[]; review: Fitted }> {
  const n = p.cuts.length;
  const r = await look(p.src, p.cuts, p.texts, p.cands);
  const first = score(r, n);
  const low = r.filter((x) => worst(x) <= LOW && x.swap >= 0);
  if (!low.length) return { cuts: p.cuts, review: { ...first, swapped: 0 } };
  const wants = p.cuts.map((c) => c.from);
  for (const x of low) wants[x.n - 1] = x.swap;
  const cuts = lineCuts(wants, p.cuts.map((c) => c.dur), p.cuts.map((c) => c.at), p.dur, p.breaks, p.vspeed);
  const second = score(await look(p.src, cuts, p.texts, p.cands), n);
  const better = second.left < first.left || (second.left === first.left && second.avg >= first.avg);
  return better ? { cuts, review: { ...second, swapped: low.length } } : { cuts: p.cuts, review: { ...first, swapped: 0 } };
}

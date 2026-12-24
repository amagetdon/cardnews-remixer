"use client";

import type { RefRhythm } from "./prefs";

/**
 * 예시 영상의 컷 리듬 재기 (브라우저에서, 소리 없이 2배속 재생하며 작은 화면 차이로 컷 경계 찾기).
 * 처음 3초 컷 수·평균 컷 길이·중간값. 60초까지만 본다.
 */
export async function measureRhythm(file: File, onProgress: (f: number) => void): Promise<RefRhythm> {
  const url = URL.createObjectURL(file);
  const v = document.createElement("video");
  v.src = url;
  v.muted = true;
  v.playsInline = true;
  await new Promise<void>((ok, no) => {
    v.onloadeddata = () => ok();
    v.onerror = () => no(new Error("예시 영상을 열지 못했어요."));
  });
  const end = Math.min(60, v.duration || 0);
  const c = document.createElement("canvas");
  c.width = 36;
  c.height = 64;
  const ctx = c.getContext("2d", { willReadFrequently: true })!;
  let prev: Uint8ClampedArray | null = null;
  let last = 0;
  const cuts: number[] = [0];
  v.playbackRate = 2;
  await v.play();
  await new Promise<void>((resolve) => {
    const tick = () => {
      const t = v.currentTime;
      if (v.ended || t >= end) return resolve();
      ctx.drawImage(v, 0, 0, c.width, c.height);
      const px = ctx.getImageData(0, 0, c.width, c.height).data;
      if (prev) {
        let d = 0;
        for (let i = 0; i < px.length; i += 4) d += Math.abs(px[i] - prev[i]) + Math.abs(px[i + 1] - prev[i + 1]) + Math.abs(px[i + 2] - prev[i + 2]);
        const mean = d / (px.length / 4) / 3;
        if (mean > 32 && t - last > 0.3) {
          cuts.push(t);
          last = t;
        }
      }
      prev = px;
      onProgress(t / end);
      requestAnimationFrame(tick);
    };
    requestAnimationFrame(tick);
  });
  v.pause();
  URL.revokeObjectURL(url);
  const bounds = [...cuts, end];
  const lens = bounds.slice(1).map((x, i) => x - bounds[i]).filter((x) => x > 0.05).sort((a, b) => a - b);
  const n = lens.length || 1;
  return {
    name: file.name.slice(0, 60),
    duration: Math.round(end * 10) / 10,
    cuts: lens.length,
    opening3s: cuts.filter((t) => t < 3).length,
    avgCut: lens.reduce((a, b) => a + b, 0) / n,
    medianCut: lens[Math.floor((n - 1) / 2)] ?? end,
  };
}

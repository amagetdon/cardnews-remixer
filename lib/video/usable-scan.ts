"use client";

import { loadVideo, postJson } from "@/lib/shortform/client";
import { textFrac } from "./clean";
import { sceneBreaks } from "./scenes";
import { SHOT_TEXT_MAX, deadShot, keepRanges, samePic, shotRanges, type Range, type ShotJudge } from "./usable";

/** 소스 하나에서 앞쪽 이만큼(초)만 살펴본다 */
const SCAN_SEC = 30;
const seek = (v: HTMLVideoElement, t: number) =>
  new Promise<void>((ok) => {
    const to = setTimeout(ok, 1500);
    v.onseeked = () => (clearTimeout(to), ok());
    v.currentTime = t;
  });

/**
 * 소스 영상 → 원본과 같은 제품을 깨끗하게 찍은 컷 구간들.
 * 검은 화면·멈춘 사진·큰 글자는 여기서 바로 버리고, 남은 컷은 석 장씩 나란히 놓아 AI 가 하나씩 본다 (이용자 본인 키).
 */
export async function usableRanges(src: string, p: { product: string; ref: string[]; detect: boolean; maxSec: number; /** 다른 소스에서 이미 고른 화면들 — 여기에 이번 것을 더한다 */ seen: Uint8ClampedArray[] }): Promise<Range[]> {
  const v = await loadVideo(src);
  try {
    const dur = Math.min(SCAN_SEC, v.duration || 0);
    const breaks = await sceneBreaks(src, SCAN_SEC);
    const small = document.createElement("canvas");
    small.width = 36;
    small.height = 64;
    const sx = small.getContext("2d", { willReadFrequently: true })!;
    const [W, H] = [200, 356];
    const sheets: { range: Range; url: string; px: Uint8ClampedArray[] }[] = [];
    const out: { why: string; n: number }[] = [];
    const drop = (why: string) => {
      const o = out.find((x) => x.why === why);
      if (o) o.n++;
      else out.push({ why, n: 1 });
    };
    for (const range of shotRanges(breaks, dur)) {
      const c = document.createElement("canvas");
      c.width = W * 3;
      c.height = H;
      const cx = c.getContext("2d")!;
      const px: Uint8ClampedArray[] = [];
      let text = 0;
      for (let k = 0; k < 3; k++) {
        await seek(v, range[0] + (range[1] - range[0]) * [0.08, 0.5, 0.92][k]);
        sx.drawImage(v, 0, 0, 36, 64);
        px.push(sx.getImageData(0, 0, 36, 64).data);
        // 완성본과 같이 가운데 9:16 만
        const s = Math.max(W / v.videoWidth, H / v.videoHeight);
        cx.save();
        cx.beginPath();
        cx.rect(k * W, 0, W, H);
        cx.clip();
        cx.drawImage(v, k * W + (W - v.videoWidth * s) / 2, (H - v.videoHeight * s) / 2, v.videoWidth * s, v.videoHeight * s);
        cx.restore();
        if (p.detect) text = Math.max(text, await textFrac(v).catch(() => 0));
      }
      const dead = deadShot(px);
      if (dead) drop(dead);
      else if (text > SHOT_TEXT_MAX * 0.8) drop("text"); // 지울 때는 앞뒤 글자 자리를 합쳐 더 넓어진다
      else if (px.some((x) => samePic(x, p.seen))) drop("같은 영상");
      else sheets.push({ range, url: c.toDataURL("image/jpeg", 0.8), px });
    }
    const judged: { range: Range; judge?: ShotJudge }[] = [];
    const SIZE = 16;
    const parts = Array.from({ length: Math.ceil(sheets.length / SIZE) }, (_, i) => sheets.slice(i * SIZE, (i + 1) * SIZE));
    const res = await Promise.all(parts.map((x) => postJson<{ shots: ShotJudge[] }>("/api/video/shots", { product: p.product, ref: p.ref, sheets: x.map((s) => s.url) })));
    parts.forEach((x, i) => x.forEach((s, k) => judged.push({ range: s.range, judge: res[i].shots[k] })));
    const keep = keepRanges(judged, p.maxSec);
    for (const s of sheets) if (keep.some(([a, b]) => s.range[0] >= a - 0.01 && s.range[1] <= b + 0.01)) p.seen.push(...s.px);
    console.info("[컷 고르기]", `${judged.length}컷 심사`, JSON.stringify(judged.map((j) => `${j.range[0].toFixed(1)}:${j.judge?.same}/${j.judge?.kind}/${j.judge?.clean}`)), "바로 버림", JSON.stringify(out), "쓸 구간", JSON.stringify(keep));
    return keep;
  } finally {
    v.removeAttribute("src");
    v.load();
  }
}

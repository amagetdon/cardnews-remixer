"use client";

import { H, W, loadVideo, pickMime } from "@/lib/shortform/client";
import { nextFrame } from "./render";
import { holdPlay, playOrWait, wasPaused } from "./tab-wait";
import type { Range } from "./usable";

/** 소스 카드에 쓸 첫 장면 그림 + 길이 */
export async function sourceThumb(src: string): Promise<{ thumb: string; duration: number }> {
  const v = await loadVideo(src);
  const duration = v.duration || 0;
  await new Promise<void>((r) => {
    v.onseeked = () => r();
    v.currentTime = Math.min(0.5, duration / 2);
    setTimeout(r, 3000);
  });
  const c = document.createElement("canvas");
  c.width = 270;
  c.height = 480;
  const ctx = c.getContext("2d")!;
  const sc = Math.max(c.width / v.videoWidth, c.height / v.videoHeight);
  ctx.drawImage(v, (c.width - v.videoWidth * sc) / 2, (c.height - v.videoHeight * sc) / 2, v.videoWidth * sc, v.videoHeight * sc);
  v.removeAttribute("src");
  v.load();
  return { thumb: c.toDataURL("image/jpeg", 0.7), duration };
}

/**
 * 고른 소스 여러 개를 순서대로 이어 붙여 세로 영상(1080×1920) 하나로 만든다 — 각 영상은 화면을 꽉 채워 자르고, 원본 소리도 이어 붙인다.
 * 이어 붙인 길이만큼 걸린다(실시간). onProgress 는 0~1.
 */
/** 영상 안에 박힌 위·아래 검은 띠(가로 영상을 세로 틀에 넣은 것) — 잘라 낼 줄 수 (원본 픽셀) */
async function blackBars(v: HTMLVideoElement): Promise<{ top: number; bottom: number }> {
  const sw = 90;
  const sh = Math.round((sw * v.videoHeight) / v.videoWidth);
  const c = document.createElement("canvas");
  c.width = sw;
  c.height = sh;
  const ctx = c.getContext("2d", { willReadFrequently: true })!;
  let top = sh, bottom = sh;
  for (const f of [0.3, 0.6]) {
    await new Promise<void>((r) => {
      v.onseeked = () => r();
      v.currentTime = (v.duration || 1) * f;
      setTimeout(r, 1500);
    });
    ctx.drawImage(v, 0, 0, sw, sh);
    const d = ctx.getImageData(0, 0, sw, sh).data;
    const dark = (y: number) => {
      let sum = 0, max = 0;
      for (let x = 0; x < sw; x++) {
        const i = (y * sw + x) * 4;
        const l = (d[i] + d[i + 1] + d[i + 2]) / 3;
        sum += l;
        max = Math.max(max, l);
      }
      return sum / sw < 14 && max < 40;
    };
    let t = 0;
    while (t < sh / 3 && dark(t)) t++;
    let b = 0;
    while (b < sh / 3 && dark(sh - 1 - b)) b++;
    top = Math.min(top, t);
    bottom = Math.min(bottom, b);
  }
  const k = v.videoHeight / sh;
  // 몇 줄 안 되는 건 무시 (진짜 띠만)
  return { top: top >= 4 ? Math.ceil(top * k) + 2 : 0, bottom: bottom >= 4 ? Math.ceil(bottom * k) + 2 : 0 };
}

/** keep: 소스마다 쓸 구간 (없으면 앞에서부터). perSec: 한 소스에서 쓰는 최대 초 (자동 고르기 때 여러 소스를 고르게 섞는다) */
export async function concatVideos(srcs: string[], maxSec: number, onProgress: (f: number) => void, perSec = Infinity, keep?: (Range[] | undefined)[]): Promise<string> {
  if (srcs.length === 1 && !keep?.[0]) {
    onProgress(1);
    return srcs[0];
  }
  const { mime } = pickMime(false);
  const vids = await Promise.all(srcs.map((s) => loadVideo(s)));
  const bars = new Map<HTMLVideoElement, { top: number; bottom: number }>();
  for (const v of vids) bars.set(v, await blackBars(v).catch(() => ({ top: 0, bottom: 0 })));
  const segs = vids.map((v, i): Range[] => keep?.[i] ?? [[0, Math.min(perSec, v.duration || 0)]]);
  const total = Math.min(maxSec, segs.flat().reduce((a, [s, e]) => a + e - s, 0)) || 1;
  const canvas = document.createElement("canvas");
  canvas.width = W;
  canvas.height = H;
  const ctx = canvas.getContext("2d")!;
  // 소스 소리는 쓰지 않는다 (완성 영상은 무음 + 원하면 AI 목소리만)
  const stream = canvas.captureStream(30);
  const rec = new MediaRecorder(stream, { mimeType: mime, videoBitsPerSecond: 16_000_000 });
  const chunks: Blob[] = [];
  rec.ondataavailable = (e) => e.data.size && chunks.push(e.data);
  const stopped = new Promise<void>((r) => (rec.onstop = () => r()));
  let done = 0;
  let from = 0;
  const draw = (v: HTMLVideoElement) => {
    // 검은 띠를 잘라 낸 실제 화면만 1080×1920 에 꽉 채운다
    const b = bars.get(v) ?? { top: 0, bottom: 0 };
    const sh = v.videoHeight - b.top - b.bottom;
    const sc = Math.max(W / v.videoWidth, H / sh);
    ctx.fillStyle = "#000";
    ctx.fillRect(0, 0, W, H);
    ctx.imageSmoothingEnabled = true;
    ctx.imageSmoothingQuality = "high";
    ctx.drawImage(v, 0, b.top, v.videoWidth, sh, (W - v.videoWidth * sc) / 2, (H - sh * sc) / 2, v.videoWidth * sc, sh * sc);
    onProgress(Math.min(1, (done + Math.max(0, v.currentTime - from)) / total));
  };
  let started = false;
  for (const [v, seg] of vids.flatMap((v, i) => segs[i].map((s) => [v, s] as const))) {
    if (total - done < 0.05) break;
    from = seg[0];
    const left = Math.min(seg[1], from + total - done);
    // 구간을 옮기는 동안은 녹화를 멈춘다 (앞 컷이 굳은 채로 남지 않게)
    if (started) rec.pause();
    v.onended = null;
    if (Math.abs(v.currentTime - from) > 0.01)
      await new Promise<void>((r) => {
        const to = setTimeout(r, 2000);
        v.onseeked = () => (clearTimeout(to), r());
        v.currentTime = from;
      });
    v.onseeked = null;
    draw(v);
    if (started) rec.resume();
    else rec.start(500);
    started = true;
    await playOrWait(v, rec);
    await new Promise<void>((resolve, reject) => {
      let over = false;
      const end = () => {
        over = true;
        resolve();
      };
      const tick = () => {
        if (over) return;
        draw(v);
        if (v.ended || v.currentTime >= left) return end();
        if (wasPaused(v)) return void holdPlay(v, rec).then(() => nextFrame(tick), reject);
        nextFrame(tick);
      };
      nextFrame(tick);
      v.onended = end;
    });
    v.pause();
    done += Math.max(0, Math.min(v.currentTime || v.duration, left) - from);
  }
  rec.stop();
  await stopped;
  onProgress(1);
  return URL.createObjectURL(new Blob(chunks, { type: mime.split(";")[0] }));
}

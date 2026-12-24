"use client";

import { H, W, loadVideo, pickMime } from "@/lib/shortform/client";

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
/** perSec: 한 소스에서 쓰는 최대 초 (자동 고르기 때 여러 소스를 고르게 섞는다) */
export async function concatVideos(srcs: string[], maxSec: number, onProgress: (f: number) => void, perSec = Infinity): Promise<string> {
  if (srcs.length === 1) {
    onProgress(1);
    return srcs[0];
  }
  const { mime } = pickMime();
  const vids = await Promise.all(srcs.map((s) => loadVideo(s)));
  const total = Math.min(maxSec, vids.reduce((a, v) => a + Math.min(perSec, v.duration || 0), 0)) || 1;
  const canvas = document.createElement("canvas");
  canvas.width = W;
  canvas.height = H;
  const ctx = canvas.getContext("2d")!;
  const stream = canvas.captureStream(30);
  const ac = new AudioContext();
  await ac.resume();
  const dest = ac.createMediaStreamDestination();
  for (const v of vids) {
    v.muted = false;
    ac.createMediaElementSource(v).connect(dest);
  }
  dest.stream.getAudioTracks().forEach((tr) => stream.addTrack(tr));
  const rec = new MediaRecorder(stream, { mimeType: mime, videoBitsPerSecond: 10_000_000 });
  const chunks: Blob[] = [];
  rec.ondataavailable = (e) => e.data.size && chunks.push(e.data);
  const stopped = new Promise<void>((r) => (rec.onstop = () => r()));
  let done = 0;
  const draw = (v: HTMLVideoElement) => {
    const sc = Math.max(W / v.videoWidth, H / v.videoHeight);
    ctx.fillStyle = "#000";
    ctx.fillRect(0, 0, W, H);
    ctx.drawImage(v, (W - v.videoWidth * sc) / 2, (H - v.videoHeight * sc) / 2, v.videoWidth * sc, v.videoHeight * sc);
    onProgress(Math.min(1, (done + v.currentTime) / total));
  };
  draw(vids[0]);
  rec.start(500);
  for (const v of vids) {
    if (done >= total) break;
    const left = Math.min(total - done, perSec);
    v.currentTime = 0;
    await v.play();
    await new Promise<void>((resolve) => {
      let over = false;
      const end = () => {
        over = true;
        resolve();
      };
      const tick = () => {
        if (over) return;
        draw(v);
        if (v.ended || v.currentTime >= left) return end();
        requestAnimationFrame(tick);
      };
      requestAnimationFrame(tick);
      v.onended = end;
    });
    v.pause();
    done += Math.min(v.currentTime || v.duration, left);
  }
  rec.stop();
  await stopped;
  await ac.close();
  onProgress(1);
  return URL.createObjectURL(new Blob(chunks, { type: mime.split(";")[0] }));
}

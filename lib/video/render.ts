"use client";

import { H, W, drawComposite, loadVideo, makeLayer, pickMime, type Overlay } from "@/lib/shortform/client";
import type { Line } from "./shared";

/** base64 mp3 들 → 오디오 버퍼 (길이 재기 + 녹화 때 섞기) */
export async function decodeClips(b64: string[]): Promise<AudioBuffer[]> {
  const ac = new OfflineAudioContext(1, 44100, 44100);
  return Promise.all(
    b64.map(async (s) => {
      const bin = Uint8Array.from(atob(s), (c) => c.charCodeAt(0));
      return ac.decodeAudioData(bin.buffer);
    }),
  );
}

/**
 * 목소리 길이에 맞춰 줄 시간을 다시 잡는다 — 앞 줄 목소리가 끝나기 전에 다음 줄이 시작하지 않게 밀고,
 * 자막은 다음 줄이 시작할 때까지 보인다.
 */
export function fitLines(lines: Line[], clips: AudioBuffer[], duration: number, ctaSec: number): Line[] {
  const out: Line[] = [];
  let free = 0;
  lines.forEach((l, i) => {
    const len = clips[i]?.duration ?? l.end - l.start;
    const start = Math.max(l.start, free);
    free = start + len + 0.08;
    out.push({ text: l.text, start, end: free });
  });
  const last = Math.max(1, duration - ctaSec);
  return out.map((l, i) => ({ ...l, end: Math.min(Math.max(l.end, out[i + 1]?.start ?? last), Math.max(l.end, last)) }));
}

/**
 * 완성 영상 굽기 — 원본 영상 위에 원본 글자 가리기 + 새 자막을 그리고,
 * 원본 소리(내레이션이 있으면 작게)와 AI 목소리를 섞어 녹화한다. 영상 길이만큼 걸린다(실시간).
 */
export async function renderVideo(
  src: string,
  o: Overlay,
  narration: { lines: Line[]; clips: AudioBuffer[] } | null,
  onProgress: (f: number) => void,
): Promise<{ blob: Blob; ext: string }> {
  const { mime, ext } = pickMime(!!narration);
  const v = await loadVideo(src);
  v.muted = true; // 원본 소리는 넣지 않는다 (인스타에 올릴 때 음악을 고르게) — 소리는 AI 목소리를 켰을 때 그 목소리만
  const canvas = document.createElement("canvas");
  canvas.width = W;
  canvas.height = H;
  const ctx = canvas.getContext("2d")!;
  const layer = makeLayer();

  const stream = canvas.captureStream(30);
  // 목소리를 켰을 때만 소리 트랙을 만든다. 끄면(기본) 소리 트랙이 아예 없는 무음 영상
  const ac = narration ? new AudioContext() : null;
  await ac?.resume();
  const dest = ac?.createMediaStreamDestination() ?? null;
  dest?.stream.getAudioTracks().forEach((tr) => stream.addTrack(tr));

  const rec = new MediaRecorder(stream, { mimeType: mime, videoBitsPerSecond: 16_000_000 });
  const chunks: Blob[] = [];
  rec.ondataavailable = (e) => e.data.size && chunks.push(e.data);
  const stopped = new Promise<void>((r) => (rec.onstop = () => r()));

  const draw = () => {
    drawComposite(ctx, layer, v, o);
    onProgress(Math.min(1, v.currentTime / (v.duration || 1)));
  };
  draw();
  rec.start(500);
  await v.play();
  if (narration && ac && dest) {
    const t0 = ac.currentTime - v.currentTime;
    narration.clips.forEach((buf, i) => {
      const l = narration.lines[i];
      if (!l || !buf) return;
      const s = ac.createBufferSource();
      s.buffer = buf;
      s.connect(dest);
      s.start(Math.max(ac.currentTime, t0 + l.start));
    });
  }
  await new Promise<void>((resolve) => {
    const tick = () => {
      draw();
      if (v.ended) return resolve();
      requestAnimationFrame(tick);
    };
    requestAnimationFrame(tick);
    v.onended = () => resolve();
  });
  draw();
  rec.stop();
  await stopped;
  await ac?.close();
  return { blob: new Blob(chunks, { type: mime.split(";")[0] }), ext };
}

"use client";

import { H, W, drawComposite, loadVideo, makeLayer, pickMime, type Overlay } from "@/lib/shortform/client";
import type { Line } from "./shared";
import { holdPlay, playOrWait, wasPaused } from "./tab-wait";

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
  if (ac) await unlockAudio(ac);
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
  await playOrWait(v, rec, ac);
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
  await new Promise<void>((resolve, reject) => {
    const tick = () => {
      draw();
      if (v.ended) return resolve();
      if (wasPaused(v)) return void holdPlay(v, rec, ac).then(() => nextFrame(tick), reject);
      nextFrame(tick);
    };
    nextFrame(tick);
    v.onended = () => resolve();
  });
  draw();
  rec.stop();
  await stopped;
  await ac?.close();
  return { blob: new Blob(chunks, { type: mime.split(";")[0] }), ext };
}

/** 한 영상 요소를 그 시각으로 옮기고 그 화면이 준비될 때까지 */
/**
 * 다음 화면 그리기 — 탭이 뒤로 가거나 화면이 꺼지면 requestAnimationFrame 이 멈춰 완성본 화면이 굳는다(소리만 흐름).
 * 그래서 워커 타이머(약 60번/초, 뒤 탭에서도 계속)로 돌리고, 워커를 못 만들면 requestAnimationFrame.
 */
/**
 * 소리 켜기 — 브라우저는 화면을 한 번도 누르지 않은 페이지(주소로 바로 열기·새로고침 후 자동 시작)에서
 * AudioContext 를 막아 둔다. 그대로 기다리면 '자막 입히기 0%'에서 끝없이 멈추므로,
 * 잠깐 기다려도 안 켜지면 화면에 안내를 띄우고 한 번 누르면 이어서 굽는다.
 */
export async function unlockAudio(ac: AudioContext): Promise<void> {
  const tryResume = () => ac.resume().catch(() => {});
  await Promise.race([tryResume(), new Promise((r) => setTimeout(r, 1500))]);
  if (ac.state === "running" || typeof document === "undefined") return;
  const note = document.createElement("div");
  note.textContent = "화면을 한 번 눌러 주세요 — 목소리를 넣으려면 브라우저가 한 번 눌러 주는 것이 필요해요";
  note.setAttribute("role", "alert");
  note.style.cssText =
    "position:fixed;left:50%;top:24px;transform:translateX(-50%);z-index:99999;background:#2563eb;color:#fff;padding:14px 22px;border-radius:12px;font-size:16px;font-weight:700;box-shadow:0 6px 24px rgba(0,0,0,.2);cursor:pointer";
  document.body.appendChild(note);
  await new Promise<void>((resolve) => {
    const go = async () => {
      await tryResume();
      if (ac.state !== "running") return;
      ["pointerdown", "keydown", "touchstart"].forEach((e) => window.removeEventListener(e, go, true));
      note.remove();
      resolve();
    };
    ["pointerdown", "keydown", "touchstart"].forEach((e) => window.addEventListener(e, go, true));
  });
}

let ticker: Worker | null | undefined;
const waiting: (() => void)[] = [];
export function nextFrame(cb: () => void) {
  if (ticker === undefined) {
    try {
      ticker = new Worker(URL.createObjectURL(new Blob(["setInterval(() => postMessage(0), 16)"], { type: "text/javascript" })));
      ticker.onmessage = () => waiting.splice(0).forEach((f) => f());
    } catch {
      ticker = null;
    }
  }
  if (ticker) waiting.push(cb);
  else requestAnimationFrame(() => cb());
}

/** 그리기 사이가 이만큼(초) 넘게 비면 화면이 멈춘 것으로 본다 (완성본에 굳은 화면이 들어감) */
export const STALL_SEC = 0.5;

function seekTo(v: HTMLVideoElement, t: number): Promise<void> {
  return new Promise((resolve) => {
    const target = Math.min(Math.max(0, t), Math.max(0, (v.duration || 0) - 0.05));
    if (Math.abs(v.currentTime - target) < 0.02 && v.readyState >= 2) return resolve();
    const done = () => {
      clearTimeout(to);
      resolve();
    };
    const to = setTimeout(done, 1500);
    v.addEventListener("seeked", done, { once: true });
    v.currentTime = target;
  });
}

/**
 * 컷 편집 굽기 — 자막 1줄 = 목소리 1조각 = 화면 1컷.
 * cuts[k] 시각(at)이 되면 원본의 from 지점 화면으로 바꾼다. 영상 요소 두 개를 번갈아 써서
 * 다음 컷 화면을 미리 맞춰 두므로 컷이 바뀔 때 멈칫하지 않는다. 길이는 total(목소리 끝 + 여유)로 딱 맞춘다.
 */
export async function renderEdited(
  src: string,
  o: Overlay,
  /** at: 소리 조각마다 시작 시각 (문장째 읽어 줄 수와 조각 수가 다를 때) */
  narration: { lines: Line[]; clips: AudioBuffer[]; at?: number[] },
  cuts: { at: number; from: number }[],
  total: number,
  onProgress: (f: number) => void,
  /** 소스 영상 빠르기 (화면만, 1.2배 기본) — 컷의 소스 길이는 이미 이만큼 길게 잡혀 있다 */
  vspeed = 1,
): Promise<{ blob: Blob; ext: string; /** 가장 길게 그리기가 멈췄던 시간(초) */ stall: number }> {
  const { mime, ext } = pickMime(true);
  const vids = [await loadVideo(src), await loadVideo(src)];
  vids.forEach((v) => {
    v.muted = true;
    v.defaultPlaybackRate = vspeed;
    v.playbackRate = vspeed;
  });
  const canvas = document.createElement("canvas");
  canvas.width = W;
  canvas.height = H;
  const ctx = canvas.getContext("2d")!;
  const layer = makeLayer();
  const stream = canvas.captureStream(30);
  const ac = new AudioContext();
  await unlockAudio(ac);
  const dest = ac.createMediaStreamDestination();
  dest.stream.getAudioTracks().forEach((tr) => stream.addTrack(tr));
  // 소리 길을 끝까지 열어 둔다 — 목소리가 없는 구간에 녹음이 멈춰 소리 트랙이 영상보다 짧아지고 댓글 안내 끝이 잘리는 것을 막음 (들리지 않는 아주 작은 값)
  const keep = ac.createConstantSource();
  keep.offset.value = 1e-4;
  keep.connect(dest);
  keep.start();
  const rec = new MediaRecorder(stream, { mimeType: mime, videoBitsPerSecond: 16_000_000 });
  const chunks: Blob[] = [];
  rec.ondataavailable = (e) => e.data.size && chunks.push(e.data);
  const stopped = new Promise<void>((r) => (rec.onstop = () => r()));

  let cur = 0;
  let active = vids[0];
  await seekTo(vids[0], cuts[0]?.from ?? 0);
  if (cuts[1]) await seekTo(vids[1], cuts[1].from);
  const draw = (t: number) => {
    drawComposite(ctx, layer, active, o, { t, dur: total });
    onProgress(Math.min(1, t / total));
  };
  draw(0);
  rec.start(500);
  await playOrWait(active, rec, ac);
  const t0 = ac.currentTime + 0.05;
  narration.clips.forEach((buf, i) => {
    const at = narration.at ? narration.at[i] : narration.lines[i]?.start;
    if (at === undefined || !buf) return;
    const s = ac.createBufferSource();
    s.buffer = buf;
    s.connect(dest);
    s.start(t0 + at);
  });
  let lastTick = performance.now();
  let stall = 0;
  await new Promise<void>((resolve, reject) => {
    const tick = () => {
      const now = performance.now();
      stall = Math.max(stall, (now - lastTick) / 1000);
      lastTick = now;
      const t = ac.currentTime - t0;
      if (t >= total) return resolve();
      let k = cur;
      while (k + 1 < cuts.length && t >= cuts[k + 1].at) k++;
      if (k !== cur) {
        // 미리 맞춰 둔 다른 영상 요소로 바꾸고, 쓰던 것은 그다음 컷 자리로 옮겨 둔다
        const next = active === vids[0] ? vids[1] : vids[0];
        const prev = active;
        if (Math.abs(next.currentTime - cuts[k].from) > 0.15) next.currentTime = cuts[k].from;
        next.play().catch(() => {});
        active = next;
        prev.pause();
        cur = k;
        if (cuts[k + 1]) void seekTo(prev, cuts[k + 1].from);
      }
      // 소스 끝에 닿으면 멈춘 화면 대신 처음부터 (보통은 컷이 먼저 바뀐다)
      if (active.ended) {
        active.currentTime = 0;
        active.play().catch(() => {});
      }
      draw(Math.max(0, t));
      if (wasPaused(active))
        return void holdPlay(active, rec, ac).then(() => {
          lastTick = performance.now();
          stall = Math.max(stall, 9); // 이어 붙은 자리에서 목소리가 0.2~0.5초 끊긴다 → '멈춤'으로 알려 돌아온 뒤 한 번 다시 굽게 한다
          nextFrame(tick);
        }, reject);
      nextFrame(tick);
    };
    nextFrame(tick);
  });
  // 녹화기는 소리를 조금 늦게 받아 쓴다 — 바로 멈추면 댓글 안내 끝 0.3~0.5초가 잘린다. 마지막 화면 그대로 잠깐 더 녹화
  vids.forEach((v) => v.pause());
  const hold = 0.1 + (ac.outputLatency || 0) + (ac.baseLatency || 0);
  const until = performance.now() + hold * 1000;
  await new Promise<void>((resolve) => {
    const tick = () => {
      draw(total);
      if (performance.now() >= until) return resolve();
      nextFrame(tick);
    };
    nextFrame(tick);
  });
  rec.stop();
  await stopped;
  await ac.close();
  return { blob: new Blob(chunks, { type: mime.split(";")[0] }), ext, stall };
}

/** 완성 영상의 소리에서 말 사이 빈 곳(0.15초 넘는 무음) 찾기 — 자동 검사 */
export async function checkSilence(blob: Blob): Promise<{ gaps: { start: number; end: number }[]; length: number; lastVoiceEnd: number } | null> {
  try {
    const { voiceGaps, voicedChunks } = await import("./voice");
    const ac = new OfflineAudioContext(1, 44100, 44100);
    const buf = await ac.decodeAudioData(await blob.arrayBuffer());
    const x = buf.getChannelData(0);
    const ch = voicedChunks(x, buf.sampleRate, { ratio: 0.03, minSilence: 0.05, pad: 0, win: 0.01 });
    return { gaps: voiceGaps(x, buf.sampleRate, 0.15), length: buf.duration, lastVoiceEnd: ch.length ? ch[ch.length - 1][1] / buf.sampleRate : 0 };
  } catch {
    return null;
  }
}

/** 완성 영상에서 그 시각들의 화면을 작은 사진으로 (장면 점수용) */
export async function grabFrames(from: Blob | string, times: number[], w = 270): Promise<string[]> {
  const url = typeof from === "string" ? from : URL.createObjectURL(from);
  try {
    const v = await loadVideo(url);
    v.muted = true;
    const c = document.createElement("canvas");
    c.width = w;
    c.height = Math.round((w * 16) / 9);
    const ctx = c.getContext("2d")!;
    const out: string[] = [];
    for (const t of times) {
      await seekTo(v, t);
      // 완성본처럼 화면을 꽉 채워 자른다
      const s = Math.max(c.width / v.videoWidth, c.height / v.videoHeight);
      ctx.drawImage(v, (c.width - v.videoWidth * s) / 2, (c.height - v.videoHeight * s) / 2, v.videoWidth * s, v.videoHeight * s);
      out.push(c.toDataURL("image/jpeg", 0.7));
    }
    return out;
  } finally {
    if (typeof from !== "string") URL.revokeObjectURL(url);
  }
}

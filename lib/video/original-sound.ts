"use client";

/** 원본 영상의 소리 꺼내기 — 소리가 없거나 거의 무음이면 null */
export async function originalSound(src: string): Promise<AudioBuffer | null> {
  try {
    const ac = new OfflineAudioContext(2, 44100, 44100);
    const buf = await ac.decodeAudioData(await (await fetch(src)).arrayBuffer());
    const x = buf.getChannelData(0);
    let sum = 0, n = 0;
    for (let i = 0; i < x.length; i += 16, n++) sum += x[i] * x[i];
    return n && Math.sqrt(sum / n) > 0.002 ? buf : null;
  } catch {
    return null;
  }
}

/** 듣기용으로 작게 — 16kHz 모노 16비트 wav (앞 90초) */
async function smallWav(buf: AudioBuffer): Promise<Blob> {
  const rate = 16000;
  const n = Math.floor(Math.min(90, buf.duration) * rate);
  const ac = new OfflineAudioContext(1, n, rate);
  const s = ac.createBufferSource();
  s.buffer = buf;
  s.connect(ac.destination);
  s.start();
  const x = (await ac.startRendering()).getChannelData(0);
  const v = new DataView(new ArrayBuffer(44 + n * 2));
  const str = (o: number, t: string) => [...t].forEach((c, i) => v.setUint8(o + i, c.charCodeAt(0)));
  str(0, "RIFF"); v.setUint32(4, 36 + n * 2, true); str(8, "WAVEfmt ");
  v.setUint32(16, 16, true); v.setUint16(20, 1, true); v.setUint16(22, 1, true);
  v.setUint32(24, rate, true); v.setUint32(28, rate * 2, true); v.setUint16(32, 2, true); v.setUint16(34, 16, true);
  str(36, "data"); v.setUint32(40, n * 2, true);
  for (let i = 0; i < n; i++) v.setInt16(44 + i * 2, Math.max(-1, Math.min(1, x[i])) * 32767, true);
  return new Blob([v.buffer], { type: "audio/wav" });
}

/** 말 없이 소리·자막만 있는 영상인지. 못 알아내면 false — 지금까지처럼 AI 목소리로 만든다 */
export async function isQuiet(buf: AudioBuffer, caption: string): Promise<boolean> {
  try {
    const f = new FormData();
    f.set("wav", await smallWav(buf), "sound.wav");
    f.set("seconds", String(Math.min(90, buf.duration)));
    f.set("caption", caption.slice(0, 800));
    const res = await fetch("/api/video/listen", { method: "POST", body: f });
    if (!res.ok) throw new Error(String(res.status));
    const r = (await res.json()) as { spoken: boolean; heard: string };
    console.info("[소리]", r.spoken ? "말 있음" : "말 없음", r.heard.slice(0, 60));
    return !r.spoken;
  } catch (e) {
    console.warn("[소리] 못 들음 → AI 목소리로", e);
    return false;
  }
}

/** 완성본 길이만큼 자르고 끝을 부드럽게 줄인다 */
export function cutSound(buf: AudioBuffer, total: number): AudioBuffer {
  const len = Math.max(1, Math.min(buf.length, Math.round(total * buf.sampleRate)));
  const out = new AudioBuffer({ length: len, sampleRate: buf.sampleRate, numberOfChannels: buf.numberOfChannels });
  const fade = len < buf.length ? Math.min(len, Math.round(0.5 * buf.sampleRate)) : 0;
  for (let c = 0; c < buf.numberOfChannels; c++) {
    const x = buf.getChannelData(c).slice(0, len);
    for (let i = 0; i < fade; i++) x[len - 1 - i] *= i / fade;
    out.copyToChannel(x, c);
  }
  return out;
}

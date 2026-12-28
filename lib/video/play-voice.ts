import { isOwnVoice, ownSample } from "@/lib/video/own-voice";
import { polish } from "@/lib/video/voice";

const SAMPLE = "안녕하세요 이 목소리로 쇼츠를 읽어 드릴게요";
let stopNow: (() => void) | null = null;
let turn = 0;

/** 미리 듣기 멈추기 */
export function stopVoice() {
  turn++;
  stopNow?.();
}

/** 목소리 미리 듣기 (듣던 것은 멈춘다). 다 들려주거나 멈추면 끝난다 */
export async function playVoice(voice: string, speed: number, onStart?: () => void): Promise<void> {
  stopVoice();
  const me = turn;
  const ac = new AudioContext(); // 아이폰은 누른 바로 그때 만들어야 소리가 난다
  try {
    let bytes: ArrayBuffer;
    if (isOwnVoice(voice)) {
      // 돈작가 목소리는 미리 만들어 둔 샘플을 바로 들려준다 (맥을 부르지 않음)
      const r = await fetch(ownSample(voice));
      if (!r.ok) throw new Error("미리 듣기를 못 했어요.");
      bytes = await r.arrayBuffer();
    } else {
      const r = await fetch("/api/video/tts", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ lines: [SAMPLE], voice }) });
      const j = await r.json();
      if (!r.ok || !j.audio?.[0]) throw new Error(j.error || "미리 듣기를 못 했어요.");
      bytes = Uint8Array.from(atob(j.audio[0]), (c) => c.charCodeAt(0)).buffer;
    }
    const buf = await ac.decodeAudioData(bytes);
    if (me !== turn) return;
    const y = polish(buf.getChannelData(0), buf.sampleRate, speed);
    const nb = new AudioBuffer({ length: Math.max(1, y.length), sampleRate: buf.sampleRate, numberOfChannels: 1 });
    nb.copyToChannel(y as Float32Array<ArrayBuffer>, 0);
    const s = ac.createBufferSource();
    s.buffer = nb;
    s.connect(ac.destination);
    await new Promise<void>((ok) => {
      s.onended = () => ok();
      stopNow = () => s.stop();
      s.start();
      onStart?.();
    });
  } finally {
    if (me === turn) stopNow = null;
    void ac.close();
  }
}

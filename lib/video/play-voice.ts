import { ownSample } from "@/lib/video/own-voice";
import { voiceBase } from "@/lib/video/shared";
import { louder, trimBreaths } from "@/lib/video/voice";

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
    // 미리 만들어 둔 샘플을 바로 들려준다 (맥을 부르지 않음)
    const r = await fetch(ownSample(voice));
    if (!r.ok) throw new Error("미리 듣기를 못 했어요.");
    const bytes = await r.arrayBuffer();
    const buf = await ac.decodeAudioData(bytes);
    if (me !== turn) return;
    const y = louder(trimBreaths(buf.getChannelData(0), buf.sampleRate, voiceBase(voice) * speed), undefined, buf.sampleRate);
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

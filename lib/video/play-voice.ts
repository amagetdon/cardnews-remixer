import { ownSample } from "@/lib/video/own-voice";
import { voiceBase } from "@/lib/video/shared";
import { louder, trimBreaths } from "@/lib/video/voice";

let stopNow: (() => void) | null = null;
let turn = 0;
/**
 * 재생기는 하나만 만들어 계속 쓴다.
 *  - 아이폰: AudioContext 소리는 무음 모드에서 안 들리지만 <audio> 소리는 들린다
 *  - 폰 브라우저는 '누른 바로 그때' 재생한 재생기만 나중에 소리를 내 준다 → 누르자마자 소리 없는 파일을 먼저 튼다
 */
let player: HTMLAudioElement | null = null;
let quiet = "";
const ready = new Map<string, string>(); // 목소리·빠르기마다 다 만든 소리 (다시 누르면 바로 나온다)

/** 소리 → wav 파일 (16비트, 한 채널) */
function wav(x: Float32Array, rate: number): Blob {
  const d = new DataView(new ArrayBuffer(44 + x.length * 2));
  const word = (at: number, s: string) => [...s].forEach((c, i) => d.setUint8(at + i, c.charCodeAt(0)));
  word(0, "RIFF");
  d.setUint32(4, 36 + x.length * 2, true);
  word(8, "WAVEfmt ");
  d.setUint32(16, 16, true);
  d.setUint16(20, 1, true);
  d.setUint16(22, 1, true);
  d.setUint32(24, rate, true);
  d.setUint32(28, rate * 2, true);
  d.setUint16(32, 2, true);
  d.setUint16(34, 16, true);
  word(36, "data");
  d.setUint32(40, x.length * 2, true);
  for (let i = 0; i < x.length; i++) d.setInt16(44 + i * 2, Math.round(Math.max(-1, Math.min(1, x[i])) * 32767), true);
  return new Blob([d.buffer], { type: "audio/wav" });
}

async function make(voice: string, speed: number): Promise<string> {
  // 미리 만들어 둔 샘플을 바로 들려준다 (맥을 부르지 않음)
  const r = await fetch(ownSample(voice)).catch(() => null);
  if (!r?.ok) throw new Error("미리 듣기를 못 했어요. 인터넷 연결을 확인하고 다시 눌러 주세요.");
  const rate = 48000;
  const buf = await new OfflineAudioContext(1, 1, rate).decodeAudioData(await r.arrayBuffer());
  return URL.createObjectURL(wav(louder(trimBreaths(buf.getChannelData(0), rate, voiceBase(voice) * speed), undefined, rate), rate));
}

/** 미리 듣기 멈추기 */
export function stopVoice() {
  turn++;
  stopNow?.();
}

/** 목소리 미리 듣기 (듣던 것은 멈춘다). 다 들려주거나 멈추면 끝난다 */
export async function playVoice(voice: string, speed: number, onStart?: () => void): Promise<void> {
  stopVoice();
  const me = turn;
  const key = `${voice}|${speed}`;
  const a = (player ??= new Audio());
  let url = ready.get(key);
  if (!url) {
    a.src = quiet ||= URL.createObjectURL(wav(new Float32Array(2400), 48000));
    void a.play().catch(() => {}); // 기다리지 않는다 (누른 바로 그때 불러야 함)
    url = await make(voice, speed);
    ready.set(key, url);
    if (me !== turn) return;
  }
  a.src = url;
  await new Promise<void>((ok, no) => {
    const end = (e?: Error) => {
      a.onended = a.onerror = null;
      if (me === turn) stopNow = null;
      if (e) no(e);
      else ok();
    };
    stopNow = () => {
      a.pause();
      end();
    };
    a.onended = () => end();
    a.onerror = () => end(new Error("이 기기에서 소리를 못 틀었어요. 새로고침한 뒤 다시 눌러 주세요."));
    a.play().then(
      () => me === turn && onStart?.(),
      () => me === turn && end(new Error("폰이 소리를 막았어요. 한 번 더 눌러 주세요.")),
    );
  });
}

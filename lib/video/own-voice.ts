import { OWN_VOICES } from "@/lib/video/shared";

/** 돈작가 목소리인지 (맥에서 읽는 무료 목소리). 아니면 OpenAI 목소리 */
export const isOwnVoice = (id: string) => OWN_VOICES.some((v) => v.id === id);
export const ownSample = (id: string) => `/voices/${id}.mp3`;

type JobState = { status: "wait" | "run" | "done" | "fail"; ahead: number; done: number; total: number; error?: string | null; audio?: string[] };
const OFF = "돈작가 목소리에 연결하지 못했어요. 잠시 뒤에 다시 하거나 'OpenAI 목소리'를 골라 주세요.";

async function call<T>(url: string, init?: RequestInit): Promise<T> {
  const r = await fetch(url, { ...init, signal: AbortSignal.timeout(25_000) }).catch(() => null);
  if (!r) throw new Error(OFF);
  const j = await r.json().catch(() => null);
  if (!r.ok || !j) throw Object.assign(new Error((typeof j?.detail === "string" && j.detail) || j?.error || OFF), { status: r.status });
  return j as T;
}
const post = (body?: unknown): RequestInit => ({ method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(body ?? {}) });

/** 줄들을 맥에 맡기고 차례를 기다려 받는다 → 줄마다 wav(base64). onState 로 대기 순서·진행을 알려 준다 */
export async function speakOwn(lines: string[], voice: string, onState: (ratio: number, text: string) => void): Promise<string[]> {
  const { url, ticket } = await call<{ url: string; ticket: string }>("/api/voice/session", post());
  const { id } = await call<{ id: string }>(`${url}/jobs`, post({ ticket, voice, lines }));
  const until = Date.now() + 15 * 60_000;
  let miss = 0;
  while (Date.now() < until) {
    await new Promise((r) => setTimeout(r, 1500));
    let s: JobState;
    try {
      s = await call<JobState>(`${url}/jobs/${id}`);
      miss = 0;
    } catch (e) {
      // 잠깐 끊긴 것은 넘어가고, 작업이 없어졌거나 계속 안 되면 멈춘다
      const status = (e as { status?: number }).status;
      if ((status && status < 500) || ++miss >= 6) throw e;
      continue;
    }
    if (s.status === "fail") throw new Error(s.error || OFF);
    if (s.status === "done") {
      if (s.audio?.length !== lines.length) throw new Error("목소리가 덜 만들어졌어요. 다시 눌러 주세요.");
      return s.audio;
    }
    if (s.status === "wait") onState(0, `앞에 ${s.ahead}명 있어요. 차례가 되면 바로 시작해요`);
    else onState(s.done / Math.max(1, s.total), `목소리 만드는 중 (${s.done}/${s.total}줄)`);
  }
  throw new Error("기다리는 분이 많아서 시간이 지났어요. 다시 눌러 주세요.");
}

"use client";

/**
 * 다른 탭을 보거나 화면이 가려지면 브라우저가 소리 없는 영상을 멈춘다("paused to save power").
 * 예전에는 그 순간 작업 전체가 오류로 끝났다. 이제는 녹화를 잠깐 멈추고, 탭으로 돌아오면 그 자리부터 이어서 한다.
 */
const isPause = (e: unknown) => e instanceof DOMException && e.name === "AbortError";

export function whenVisible(): Promise<void> {
  if (typeof document === "undefined" || !document.hidden) return Promise.resolve();
  const title = document.title;
  const waiting = "⏸ 이 탭으로 돌아오면 이어서 만들어요";
  document.title = waiting;
  return new Promise((resolve) => {
    const f = () => {
      if (document.hidden) return;
      document.removeEventListener("visibilitychange", f);
      if (document.title === waiting) document.title = title;
      resolve();
    };
    document.addEventListener("visibilitychange", f);
  });
}

/** 영상 틀기 — 뒤 탭이라 멈추면 녹화(와 소리)도 같이 멈춰 두었다가, 돌아오면 이어서 튼다 */
export async function playOrWait(v: HTMLVideoElement, rec?: MediaRecorder, ac?: AudioContext | null): Promise<void> {
  try {
    return await v.play();
  } catch (e) {
    if (!isPause(e)) throw e;
  }
  return holdPlay(v, rec, ac);
}

/** 이미 멈춘 영상: 녹화·소리를 바로 멈추고, 탭이 보이면 이어서 튼다 */
export async function holdPlay(v: HTMLVideoElement, rec?: MediaRecorder, ac?: AudioContext | null): Promise<void> {
  const paused = rec?.state === "recording";
  if (paused) rec!.pause();
  if (ac?.state === "running") await ac.suspend();
  for (let n = 0; ; n++) {
    await whenVisible();
    try {
      await v.play();
      break;
    } catch (e) {
      // 브라우저가 '보인다'고 하면서도 멈추는 때가 있다(창이 다른 창에 가려짐 등) — 10분까지 기다린다
      if (!isPause(e) || n >= 1200) throw e;
      await new Promise((r) => setTimeout(r, 500));
    }
  }
  if (ac?.state === "suspended") await ac.resume();
  if (paused && rec!.state === "paused") rec!.resume();
}

/** 틀어 둔 영상을 브라우저가 멈췄나 (끝까지 나온 것은 빼고) */
export const wasPaused = (v: HTMLVideoElement) => v.paused && !v.ended;

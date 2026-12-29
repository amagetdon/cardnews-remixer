/**
 * 소스 영상 안에서 장면이 바뀌는 때 찾기.
 * 가져온 영상에는 원래 편집된 컷이 들어 있다. 모르고 그 경계에 걸쳐 쓰면 다른 장면이 한두 프레임 번쩍 보인다 (운영 12/28).
 */
/** 작은 사진(RGB) */
type Px = Uint8Array | Uint8ClampedArray;
/** 이만큼(초)마다 보고, 앞뒤가 diff 넘게 다르면 바뀐 것으로 본다 */
export const SCENE = { step: 0.07, diff: 22, frame: 1 / 60 };

const apart = (a: Px, b: Px) => {
  let s = 0;
  for (let i = 0; i < a.length; i++) s += Math.abs(a[i] - b[i]);
  return s / a.length;
};

/** 시각 → 작은 사진 함수로 장면이 바뀌는 시각들(새 장면의 첫 시각)을 찾는다 */
export async function findBreaks(shot: (t: number) => Promise<Px>, dur: number): Promise<number[]> {
  const out: number[] = [];
  let t0 = 0;
  let a = await shot(0);
  for (let t = SCENE.step; t < dur - 0.03; t += SCENE.step) {
    const b = await shot(t);
    if (apart(a, b) > SCENE.diff) {
      // 반씩 좁혀 바뀌는 프레임을 찾는다
      let lo = t0;
      let hi = t;
      while (hi - lo > SCENE.frame) {
        const mid = (lo + hi) / 2;
        const m = await shot(mid);
        if (apart(a, m) > apart(m, b)) hi = mid;
        else lo = mid;
      }
      out.push(Math.round(hi * 1000) / 1000);
    }
    a = b;
    t0 = t;
  }
  return out;
}

const memo = new Map<string, Promise<number[]>>();
/** 영상 주소 → 장면이 바뀌는 시각들. 못 찾으면 빈 목록 (예전처럼 만든다) */
export function sceneBreaks(src: string, maxSec = Infinity): Promise<number[]> {
  const key = `${maxSec}|${src}`;
  let p = memo.get(key);
  if (!p) {
    p = scan(src, maxSec).catch((e) => {
      console.warn("[scenes]", e);
      memo.delete(key);
      return [];
    });
    memo.set(key, p);
  }
  return p;
}

async function scan(src: string, maxSec: number): Promise<number[]> {
  const v = document.createElement("video");
  v.muted = true;
  v.playsInline = true;
  v.preload = "auto";
  v.src = src;
  await new Promise<void>((ok, no) => {
    v.onloadeddata = () => ok();
    v.onerror = () => no(new Error("영상을 열지 못했어요"));
  });
  const [w, h] = [27, 48];
  const c = document.createElement("canvas");
  c.width = w;
  c.height = h;
  const ctx = c.getContext("2d", { willReadFrequently: true })!;
  const shot = async (t: number) => {
    if (Math.abs(v.currentTime - t) > 0.001)
      await new Promise<void>((ok) => {
        const done = () => {
          clearTimeout(to);
          v.onseeked = null;
          ok();
        };
        const to = setTimeout(done, 1500);
        v.onseeked = done;
        v.currentTime = t;
      });
    ctx.drawImage(v, 0, 0, w, h);
    const d = ctx.getImageData(0, 0, w, h).data;
    const out = new Uint8Array(w * h * 3);
    for (let i = 0, j = 0; i < d.length; i += 4) {
      out[j++] = d[i];
      out[j++] = d[i + 1];
      out[j++] = d[i + 2];
    }
    return out;
  };
  try {
    return await findBreaks(shot, Math.min(v.duration, maxSec));
  } finally {
    v.removeAttribute("src");
    v.load();
  }
}

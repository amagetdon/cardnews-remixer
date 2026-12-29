"use client";

import { ArrayBufferTarget, Muxer } from "mp4-muxer";
import { SHOT_MIN, SHOT_TEXT_MAX, inRanges, type Range } from "./usable";

/**
 * 원본 글자·워터마크 지우기 — 상용 '자막 지우개'처럼, 설치 없이 브라우저 안에서 무료로.
 *
 * 1) 글자 찾기: PaddleOCR 글자 위치 모델(PP-OCRv3 det, 2.4MB, Apache-2.0)로 0.25초마다 글자 자리를 찾는다.
 *    글자 뒤 단색 상자(검은 띠·색 박스)도 같이 찾아 지운다. 화면 대부분에 계속 떠 있는 아이디·로고 글자도 포함.
 * 2) 지우기: MI-GAN 인페인팅 모델(28MB, MIT)로 그 자리를 주변 화면으로 자연스럽게 채운다 (흐림·상자 X).
 *    프레임마다 지우되, 지우는 자리는 앞뒤 0.3초를 합쳐 고정해서 깜빡임을 줄인다.
 * 3) 굽기: WebCodecs 로 한 프레임씩 정확한 시각에 H.264 로 저장 (실시간 녹화가 아니라 끊김 없음).
 *
 * 모델·실행기는 무료 CDN(Hugging Face·jsDelivr)에서 처음 한 번 받아 브라우저 저장소에 넣어 두고 다시 쓴다.
 * WebGPU 가 있는 브라우저(크롬·엣지 PC)에서만 돌린다 — 없으면 너무 느려서(프레임당 1초+) 건너뛴다.
 */

const ORT_URL = "https://cdn.jsdelivr.net/npm/onnxruntime-web@1.22.0/dist/ort.all.min.js";
const DET_URL = "https://huggingface.co/monkt/paddleocr-onnx/resolve/main/detection/v3/det.onnx";
const MIGAN_URL = "https://huggingface.co/andraniksargsyan/migan/resolve/main/migan_pipeline_v2.onnx";
const CACHE = "donjakga-models-v1";
/** logSeverityLevel 3 = 오류만. 일부 계산을 CPU 가 맡는다는 정상 안내까지 콘솔 오류로 찍혀 문제처럼 보였다 */
const SESSION = { executionProviders: ["webgpu"], logSeverityLevel: 3 };

type Ort = {
  env: { wasm: { numThreads: number } };
  Tensor: new (type: string, data: Uint8Array | Float32Array, dims: number[]) => OrtTensor;
  InferenceSession: { create(model: Uint8Array, opts: { executionProviders: string[]; logSeverityLevel?: number }): Promise<OrtSession> };
};
type OrtTensor = { data: Uint8Array | Float32Array; dims: number[] };
type OrtSession = { run(feeds: Record<string, OrtTensor>): Promise<Record<string, OrtTensor>> };

let ortP: Promise<Ort> | null = null;
function loadOrt(): Promise<Ort> {
  const w = window as unknown as { ort?: Ort };
  if (w.ort) return Promise.resolve(w.ort);
  ortP ??= new Promise((resolve, reject) => {
    const s = document.createElement("script");
    s.src = ORT_URL;
    s.crossOrigin = "anonymous";
    s.onload = () => (w.ort ? resolve(w.ort) : reject(new Error("AI 실행기를 불러오지 못했어요.")));
    s.onerror = () => {
      ortP = null;
      reject(new Error("AI 실행기를 불러오지 못했어요. 인터넷 연결을 확인해 주세요."));
    };
    document.head.appendChild(s);
  });
  return ortP;
}

/** 모델 파일 받기 (브라우저 저장소에 있으면 거기서) — 받은 만큼 % */
async function modelBytes(url: string, onFrac: (f: number) => void): Promise<Uint8Array> {
  const cache = await caches.open(CACHE).catch(() => null);
  const hit = await cache?.match(url);
  if (hit) {
    onFrac(1);
    return new Uint8Array(await hit.arrayBuffer());
  }
  const res = await fetch(url);
  if (!res.ok || !res.body) throw new Error("글자 지우기 모델을 받지 못했어요.");
  const total = Number(res.headers.get("content-length") || 0);
  const reader = res.body.getReader();
  const parts: Uint8Array[] = [];
  let got = 0;
  for (;;) {
    const { done, value } = await reader.read();
    if (done) break;
    parts.push(value);
    got += value.length;
    if (total) onFrac(Math.min(1, got / total));
  }
  const buf = new Uint8Array(got);
  let o = 0;
  for (const p of parts) {
    buf.set(p, o);
    o += p.length;
  }
  await cache?.put(url, new Response(buf.slice(), { headers: { "content-type": "application/octet-stream" } })).catch(() => {});
  return buf;
}

/** 이 브라우저에서 글자 지우기를 쓸 수 있나 (WebGPU + WebCodecs) */
export async function canClean(): Promise<boolean> {
  try {
    const gpu = (navigator as unknown as { gpu?: { requestAdapter(): Promise<unknown> } }).gpu;
    if (!gpu || typeof VideoEncoder === "undefined" || typeof VideoFrame === "undefined") return false;
    return !!(await gpu.requestAdapter());
  } catch {
    return false;
  }
}

let detP: Promise<{ ort: Ort; det: OrtSession }> | null = null;
/** 글자 찾기 모델만 (2.4MB) — 소스 고를 때 */
function loadDet(onFrac: (f: number) => void = () => {}) {
  detP ??= (async () => {
    const ort = await loadOrt();
    ort.env.wasm.numThreads = 1;
    const det = await ort.InferenceSession.create(await modelBytes(DET_URL, onFrac), SESSION);
    return { ort, det };
  })().catch((e) => {
    detP = null;
    throw e;
  });
  return detP;
}
let modelsP: Promise<{ ort: Ort; det: OrtSession; mig: OrtSession }> | null = null;
function loadModels(onFrac: (f: number) => void) {
  modelsP ??= (async () => {
    let a = 0,
      b = 0;
    const tick = () => onFrac(a * 0.08 + b * 0.92);
    const { ort, det } = await loadDet((f) => ((a = f), tick()));
    const migB = await modelBytes(MIGAN_URL, (f) => ((b = f), tick()));
    const mig = await ort.InferenceSession.create(migB, SESSION);
    return { ort, det, mig };
  })().catch((e) => {
    modelsP = null;
    throw e;
  });
  return modelsP;
}

type Rect = { x: number; y: number; w: number; h: number };

/** 시점을 옮기고 그 장면이 실제로 그려질 때까지 기다린다 */
function seekTo(v: HTMLVideoElement, t: number): Promise<void> {
  return new Promise((resolve) => {
    let done = false;
    const finish = () => {
      if (done) return;
      done = true;
      clearTimeout(timer);
      resolve();
    };
    const timer = setTimeout(finish, 2000);
    v.onseeked = () => {
      v.onseeked = null;
      if ("requestVideoFrameCallback" in v) {
        v.requestVideoFrameCallback(() => finish());
        setTimeout(finish, 120);
      } else finish();
    };
    v.currentTime = t;
  });
}

/** 글자 위치 찾기 (DBNet) → 원본 픽셀 좌표 상자들 */
/** text = 넓힌 글자 상자(같은 자리 판단용), area = 실제로 지울 자리(단색 상자면 상자째) */
async function detectText(m: { ort: Ort; det: OrtSession }, img: ImageData): Promise<{ text: Rect; area: Rect; plate: boolean }[]> {
  const { width: w, height: h } = img;
  const DW = 544;
  const DH = Math.max(32, Math.round((h * DW) / w / 32) * 32);
  const c = new OffscreenCanvas(DW, DH);
  const cx = c.getContext("2d")!;
  cx.drawImage(await createImageBitmap(img), 0, 0, DW, DH);
  const d = cx.getImageData(0, 0, DW, DH).data;
  const n = DW * DH;
  const x = new Float32Array(3 * n);
  const mean = [0.485, 0.456, 0.406];
  const std = [0.229, 0.224, 0.225];
  // PaddleOCR 은 BGR 순서
  for (let i = 0; i < n; i++) {
    x[i] = (d[i * 4 + 2] / 255 - mean[0]) / std[0];
    x[i + n] = (d[i * 4 + 1] / 255 - mean[1]) / std[1];
    x[i + 2 * n] = (d[i * 4] / 255 - mean[2]) / std[2];
  }
  const out = await m.det.run({ x: new m.ort.Tensor("float32", x, [1, 3, DH, DW]) });
  const prob = Object.values(out)[0].data as Float32Array;
  // 연결된 덩어리 → 상자
  const seen = new Uint8Array(n);
  const boxes: Rect[] = [];
  const tight: Rect[] = [];
  const stack: number[] = [];
  for (let i = 0; i < n; i++) {
    if (seen[i] || prob[i] < 0.3) continue;
    let x0 = DW,
      y0 = DH,
      x1 = 0,
      y1 = 0,
      area = 0;
    stack.push(i);
    seen[i] = 1;
    while (stack.length) {
      const p = stack.pop()!;
      const px = p % DW;
      const py = (p - px) / DW;
      area++;
      if (px < x0) x0 = px;
      if (px > x1) x1 = px;
      if (py < y0) y0 = py;
      if (py > y1) y1 = py;
      for (const q of [p - 1, p + 1, p - DW, p + DW]) {
        if (q < 0 || q >= n || seen[q] || prob[q] < 0.3) continue;
        if ((q === p - 1 && px === 0) || (q === p + 1 && px === DW - 1)) continue;
        seen[q] = 1;
        stack.push(q);
      }
    }
    const bh = y1 - y0 + 1;
    if (area < 24 || bh < DH * 0.006) continue;
    const sx = w / DW,
      sy = h / DH;
    // DBNet 은 글자 안쪽으로 줄인 영역을 주므로 글자 높이만큼 넓힌다 (테두리·그림자까지)
    // 가로는 글자 한 자 넘게 더 넓힌다 — 문장 끝 이모지(🚨✨ 등)는 글자로 안 잡혀서 남기 쉬움
    const pad = bh * sy * 0.6 + 6;
    const padX = bh * sy * 2 + 6;
    const tp = bh * sy * 0.35 + 3; // 글자에 딱 붙은 상자 (단색 상자 찾기용)
    boxes.push({ x: x0 * sx - padX, y: y0 * sy - pad, w: (x1 - x0 + 1) * sx + padX * 2, h: bh * sy + pad * 2 });
    tight.push({ x: x0 * sx - tp, y: y0 * sy - tp, w: (x1 - x0 + 1) * sx + tp * 2, h: bh * sy + tp * 2 });
  }
  // 글자 뒤 단색 상자가 있으면 상자째로, 없으면 넓힌 글자 상자
  return boxes.map((b, i) => {
    const text = clampRect(b, w, h);
    const plate = growPlate(img, clampRect(tight[i], w, h)) ?? growPlate(img, text);
    return { text, area: plate ?? text, plate: !!plate };
  });
}

function clampRect(r: Rect, w: number, h: number): Rect {
  const x = Math.max(0, Math.floor(r.x));
  const y = Math.max(0, Math.floor(r.y));
  return { x, y, w: Math.max(1, Math.min(w, Math.ceil(r.x + r.w)) - x), h: Math.max(1, Math.min(h, Math.ceil(r.y + r.h)) - y) };
}

/** 글자 뒤 단색 상자(검은 띠·색 박스)가 있으면 그 상자 끝까지 넓힌다 — 글자만 지우면 빈 상자가 남으니까 */
function growPlate(img: ImageData, r: Rect): Rect | null {
  const { width: w, height: h, data } = img;
  const lum = (x: number, y: number) => {
    const i = (y * w + x) * 4;
    return [data[i], data[i + 1], data[i + 2]];
  };
  // 글자 상자 바로 위·아래 줄의 색 — 상자 안 여백이라면 고른 한 가지 색
  const ring: number[][] = [];
  for (let x = r.x; x < r.x + r.w; x += 2) {
    if (r.y - 2 >= 0) ring.push(lum(x, r.y - 2));
    if (r.y + r.h + 1 < h) ring.push(lum(x, r.y + r.h + 1));
  }
  if (ring.length < 8) return null;
  const avg = [0, 1, 2].map((k) => ring.reduce((a, p) => a + p[k], 0) / ring.length);
  const sd = Math.sqrt(ring.reduce((a, p) => a + (p[0] - avg[0]) ** 2 + (p[1] - avg[1]) ** 2 + (p[2] - avg[2]) ** 2, 0) / ring.length / 3);
  if (sd > 18) return null; // 단색 상자 아님
  const near = (p: number[]) => Math.abs(p[0] - avg[0]) + Math.abs(p[1] - avg[1]) + Math.abs(p[2] - avg[2]) < 54;
  const rowOk = (y: number) => {
    let ok = 0, all = 0;
    for (let x = r.x; x < r.x + r.w; x += 2) (all++, near(lum(x, y)) && ok++);
    return ok / all > 0.75;
  };
  const colOk = (x: number) => {
    let ok = 0, all = 0;
    for (let y = r.y; y < r.y + r.h; y += 2) (all++, near(lum(x, y)) && ok++);
    return ok / all > 0.75;
  };
  // 방향마다 따로, 글자 상자 폭·높이 그대로 바깥으로 훑는다 (옆 배경으로 번지지 않게)
  let y0 = r.y, y1 = r.y + r.h, x0 = r.x, x1 = r.x + r.w;
  const lim = Math.round(h * 0.2);
  while (y0 > 0 && r.y - y0 < lim && rowOk(y0 - 1)) y0--;
  while (y1 < h - 1 && y1 - (r.y + r.h) < lim && rowOk(y1)) y1++;
  while (x0 > 0 && r.x - x0 < w * 0.3 && colOk(x0 - 1)) x0--;
  while (x1 < w - 1 && x1 - (r.x + r.w) < w * 0.3 && colOk(x1)) x1++;
  // 상자라기엔 너무 크게 퍼졌으면(벽·하늘 같은 단색 배경) 상자가 아니다
  if (r.y - y0 >= lim || y1 - (r.y + r.h) >= lim || (x1 - x0) * (y1 - y0) > r.w * r.h * 8) return null;
  // 둥근 모서리·흐린 테두리까지 남지 않게 넉넉히
  const m = Math.max(10, Math.round((y1 - y0) * 0.15));
  return clampRect({ x: x0 - m, y: y0 - m, w: x1 - x0 + m * 2, h: y1 - y0 + m * 2 }, w, h);
}

/** 상자들이 화면(가운데 9:16, 실제로 쓰이는 부분)을 덮는 비율 0~1 — 겹친 곳은 한 번만 */
function coverFrac(rs: Rect[], W: number, H: number): number {
  const vw = Math.min(W, (H * 9) / 16),
    vh = Math.min(H, (W * 16) / 9);
  const x0 = (W - vw) / 2,
    y0 = (H - vh) / 2;
  const G = 48;
  let hit = 0;
  for (let j = 0; j < G; j++)
    for (let i = 0; i < G; i++) {
      const x = x0 + ((i + 0.5) * vw) / G,
        y = y0 + ((j + 0.5) * vh) / G;
      if (rs.some((r) => x >= r.x && x < r.x + r.w && y >= r.y && y < r.y + r.h)) hit++;
    }
  return hit / (G * G);
}

/** 지금 멈춰 있는 화면에서 글자가 덮은 넓이 0~1 (컷 고르기용) */
export async function textFrac(v: HTMLVideoElement): Promise<number> {
  const m = await loadDet();
  const W = 720;
  const H = Math.round((W * v.videoHeight) / v.videoWidth);
  const cx = new OffscreenCanvas(W, H).getContext("2d", { willReadFrequently: true })!;
  cx.drawImage(v, 0, 0, W, H);
  return coverFrac((await detectText(m, cx.getImageData(0, 0, W, H))).map((b) => b.text), W, H);
}

type Line = { from: number; to: number; at: (k: number) => { x: number; y: number }; w: number; h: number; hits: number };
const onLine = (l: Line, k: number, boxes: Rect[], W: number, H: number) => {
  const p = l.at(k);
  return boxes.some((b) => Math.abs(b.x + b.w / 2 - p.x) < W * 0.05 && Math.abs(b.y + b.h / 2 - p.y) < H * 0.02 && b.h < l.h * 1.5 && b.h > l.h * 0.65 && b.w < l.w * 2.8 && b.w > l.w * 0.35);
};
/**
 * 움직이는 워터마크 후보 — 흐릿한 계정 이름 같은 글자가 일정한 속도로 화면을 가로질러 떠다니는 것.
 * 프레임마다 자리가 달라 지워도 자국이 남으므로 이런 영상은 쓰지 않는다.
 * 두 장면의 글자 상자를 잇는 직선을 긋고, 다른 장면에서도 그 직선 위 제 시각 자리에 비슷한 글자가 있는지 센다. (장면 번호 k 는 소수도 됨)
 */
export function markLines(frames: Rect[][], W: number, H: number): Line[] {
  const small = frames.map((f) => f.filter((b) => b.h > H * 0.02 && b.h < H * 0.065 && b.w < W * 0.45 && b.w > b.h * 1.5));
  const lines: Line[] = [];
  for (let i = 0; i < small.length; i++)
    for (let j = i + 1; j < Math.min(small.length, i + 5); j++)
      for (const a of small[i])
        for (const b of small[j]) {
          const ax = a.x + a.w / 2,
            ay = a.y + a.h / 2;
          const vx = (b.x + b.w / 2 - ax) / (j - i),
            vy = (b.y + b.h / 2 - ay) / (j - i);
          if (Math.hypot(vx / W, vy / H) < 0.04) continue; // 거의 제자리 = 붙박이 자막
          const l: Line = { from: i, to: j, at: (k) => ({ x: ax + vx * (k - i), y: ay + vy * (k - i) }), w: Math.max(a.w, b.w), h: a.h, hits: 0 };
          for (let k = i; k < small.length; k++) {
            const p = l.at(k);
            if (p.x < 0 || p.x > W || p.y < 0 || p.y > H) break;
            if (onLine(l, k, small[k], W, H)) (l.hits++, (l.to = k));
          }
          if (l.hits >= 3) lines.push(l);
        }
  return lines.sort((a, b) => b.hits - a.hits || b.to - b.from - (a.to - a.from)).slice(0, 6);
}

export type SourceMess = { score: number; /** 떠다니는 워터마크 */ moving: boolean; text: number; stuck: number; blurBars: boolean; ratio: number; /** 장면 4개를 나란히 (같은 제품인지 볼 때) */ sheet: string };
/** 이 점수까지는 깨끗한 소스로 본다 */
export const MESS_OK = 0.06;
/** 이보다 지저분하면 지워도 뭉개져서 쓰지 않는다 */
export const MESS_MAX = 0.15;

/**
 * 소스가 얼마나 지저분한가 (0 = 깨끗) — 지우기보다 처음부터 깨끗한 영상을 고르려고 잰다.
 *  text: 글자가 덮은 넓이(가운뎃값), stuck: 장면이 바뀌어도 그대로 붙어 있는 스티커·테두리·로고 넓이,
 *  moving: 화면을 떠다니는 워터마크(있으면 무조건 탈락), blurBars: 위아래 흐린 띠, ratio: 세로/가로 (9:16 = 1.78 에서 멀면 짜깁기한 화면)
 */
export async function sourceMess(src: string): Promise<SourceMess> {
  const m = await loadDet();
  const v = document.createElement("video");
  v.muted = true;
  v.playsInline = true;
  v.preload = "auto";
  v.src = src;
  await new Promise<void>((resolve, reject) => {
    v.onloadeddata = () => resolve();
    v.onerror = () => reject(new Error("영상을 열지 못했어요."));
  });
  const N = 12;
  const W = 720;
  const H = Math.round((W * v.videoHeight) / v.videoWidth);
  const c = new OffscreenCanvas(W, H);
  const cx = c.getContext("2d", { willReadFrequently: true })!;
  const texts: number[] = [];
  const marks: Rect[][] = [];
  const bars: boolean[] = [];
  const grays: Float32Array[] = [];
  const SW = 200,
    SH = 356;
  const strip = new OffscreenCanvas(SW * 4, SH);
  const sx = strip.getContext("2d")!;
  const gw = 108,
    gh = Math.round((gw * H) / W);
  for (let i = 0; i < N; i++) {
    await seekTo(v, ((i + 0.5) * v.duration) / N);
    cx.drawImage(v, 0, 0, W, H);
    const img = cx.getImageData(0, 0, W, H);
    const found = (await detectText(m, img)).map((b) => b.text);
    marks.push(found);
    texts.push(coverFrac(found, W, H));
    bars.push(hasBlurBars(img));
    if (i % 3 === 1) {
      const k = Math.max(SW / W, SH / H);
      sx.save();
      sx.beginPath();
      sx.rect(((i - 1) / 3) * SW, 0, SW, SH);
      sx.clip();
      sx.drawImage(c, ((i - 1) / 3) * SW + (SW - W * k) / 2, (SH - H * k) / 2, W * k, H * k);
      sx.restore();
    }
    const g = new Float32Array(gw * gh);
    for (let y = 0; y < gh; y++)
      for (let x = 0; x < gw; x++) {
        const k = (Math.floor(((y + 0.5) * H) / gh) * W + Math.floor(((x + 0.5) * W) / gw)) * 4;
        g[y * gw + x] = (img.data[k] + img.data[k + 1] + img.data[k + 2]) / 3;
      }
    grays.push(g);
  }
  // 떠다니는 워터마크: 후보 직선마다 장면과 장면 사이도 들여다본다 — 진짜면 거기서도 직선 위에 있고, 우연히 맞은 상품 글자면 없다
  let moving = false;
  const mids = new Map<number, Rect[]>();
  for (const l of markLines(marks, W, H)) {
    let hit = l.hits,
      all = l.to - l.from + 1;
    for (let k = l.from + 0.5; k < l.to; k++) {
      if (!mids.has(k)) {
        await seekTo(v, ((k + 0.5) * v.duration) / N);
        cx.drawImage(v, 0, 0, W, H);
        mids.set(k, (await detectText(m, cx.getImageData(0, 0, W, H))).map((b) => b.text));
      }
      all++;
      if (onLine(l, k, mids.get(k)!, W, H)) hit++;
    }
    if (hit >= 5 && hit / all >= 0.6) moving = true;
    if (moving) break;
  }
  v.removeAttribute("src");
  v.load();
  // 붙어 있는 그래픽: 화면 대부분은 바뀌는데 이 점만 색도 테두리도 그대로
  const sd = new Float32Array(gw * gh);
  const mean = new Float32Array(gw * gh);
  for (let p = 0; p < sd.length; p++) {
    let a = 0,
      b = 0;
    for (const g of grays) {
      a += g[p];
      b += g[p] * g[p];
    }
    mean[p] = a / N;
    sd[p] = Math.sqrt(Math.max(0, b / N - mean[p] ** 2));
  }
  const mid = [...sd].sort((a, b) => a - b)[sd.length >> 1];
  let stuck = 0;
  if (mid > 18)
    for (let y = 1; y < gh - 1; y++)
      for (let x = 1; x < gw - 1; x++) {
        const p = y * gw + x;
        const edge = Math.abs(mean[p + 1] - mean[p - 1]) + Math.abs(mean[p + gw] - mean[p - gw]);
        if (sd[p] < mid * 0.35 && edge > 25) stuck++;
      }
  stuck /= gw * gh;
  const text = texts.sort((a, b) => a - b)[N >> 1];
  const blurBars = bars.filter(Boolean).length >= N * 0.6;
  const ratio = H / W;
  const odd = ratio > 1.95 ? 0.15 : ratio < 1.5 ? 0.05 : 0;
  const blob = await strip.convertToBlob({ type: "image/jpeg", quality: 0.8 });
  const sheet = await new Promise<string>((res) => {
    const fr = new FileReader();
    fr.onload = () => res(String(fr.result));
    fr.readAsDataURL(blob);
  });
  return { score: text + stuck * 3 + (blurBars ? 0.2 : 0) + odd + (moving ? 1 : 0), moving, text, stuck, blurBars, ratio, sheet };
}

/** 위아래에 원본을 흐리게 늘린 띠가 있나 — 가운데는 또렷한데 맨 위·아래만 흐림 */
function hasBlurBars(img: ImageData): boolean {
  const { width: w, height: h, data } = img;
  const sharp = (y0: number, y1: number) => {
    const d: number[] = [];
    for (let y = Math.round(y0 * h) + 1; y < Math.round(y1 * h) - 1; y += 3)
      for (let x = 1; x < w - 1; x += 3) {
        const k = (y * w + x) * 4 + 1;
        d.push(Math.abs(4 * data[k] - data[k - 4] - data[k + 4] - data[k - w * 4] - data[k + w * 4]));
      }
    d.sort((a, b) => a - b);
    return d[Math.floor(d.length * 0.85)] ?? 0; // 띠 위 작은 스티커에 속지 않게 가장 또렷한 15% 는 뺀다
  };
  const mid = sharp(0.35, 0.65);
  return mid > 6 && sharp(0.01, 0.1) < mid * 0.3 && sharp(0.9, 0.99) < mid * 0.3;
}

export type CleanResult = { src: string; frames: number; boxes: number; seconds: number };

/**
 * 영상 하나에서 박힌 글자·워터마크를 지운 새 영상(소리 없음, 원본 해상도) 만들기.
 * maxSec: 앞에서부터 이만큼만 (이어 붙일 때 쓰는 길이만)
 */
/** 원본 장면 사진들 → 편집으로 붙인 그래픽 자리 (0~1000 비율). 서버 AI(이용자 본인 키)로 찾는다 */
export type OverlayFinder = (frames: { t: number; dataUrl: string }[]) => Promise<{ t: number; boxes: { x: number; y: number; w: number; h: number }[] }[]>;

export async function cleanVideo(src: string, maxSec: number, onProgress: (f: number, note: string) => void, opts: { findOverlays?: OverlayFinder; /** 이 구간만 쓰고, 지울 자리가 넓은 곳은 버린다 (다 버려지면 frames 0) */ keep?: Range[] } = {}): Promise<CleanResult> {
  const t0 = performance.now();
  if (!modelsP) onProgress(0, "글자 지우기 AI 준비 중 (처음 한 번 30MB 받기)");
  const m = await loadModels((f) => onProgress(f * 0.05, "글자 지우기 AI 준비 중 (처음 한 번 30MB 받기)"));

  const v = document.createElement("video");
  v.muted = true;
  v.playsInline = true;
  v.preload = "auto";
  v.src = src;
  await new Promise<void>((resolve, reject) => {
    v.onloadeddata = () => resolve();
    v.onerror = () => reject(new Error("영상을 열지 못했어요."));
  });
  // 쓸 길이보다 넉넉히 훑어서(최대 30초) 깨끗한 구간을 골라 쓴다
  const dur = Math.min(opts.keep?.length ? Math.max(...opts.keep.map((r) => r[1])) : Math.max(maxSec, 30), v.duration || maxSec);
  // 너무 큰 영상은 가로 1080 으로 (짝수 크기)
  const sc = Math.min(1, 1080 / v.videoWidth);
  const W = Math.round((v.videoWidth * sc) / 2) * 2;
  const H = Math.round((v.videoHeight * sc) / 2) * 2;
  const canvas = new OffscreenCanvas(W, H);
  const ctx = canvas.getContext("2d", { willReadFrequently: true })!;

  // 1) 0.25초마다 글자 자리 찾기
  const STEP = 0.25;
  const marks: { t: number; boxes: { text: Rect; area: Rect; plate: boolean }[] }[] = [];
  const nS = Math.max(1, Math.ceil(dur / STEP));
  const thumbs: Thumb[] = []; // 작은 프레임 (컷 나누기·그래픽 따라가기용)
  for (let i = 0; i <= nS; i++) {
    const t = Math.min(dur - 0.02, i * STEP);
    await seekTo(v, Math.max(0, t));
    ctx.drawImage(v, 0, 0, W, H);
    marks.push({ t, boxes: await detectText(m, ctx.getImageData(0, 0, W, H)) });
    thumbs.push(thumbOf(v));
    onProgress(0.05 + (0.15 * (i + 1)) / (nS + 1), `원본 글자·워터마크 찾는 중 ${Math.round(((i + 1) / (nS + 1)) * 100)}%`);
  }
  // 자리 안정: 앞뒤 0.3초 안에 나온 상자를 모두 합친다 (글자가 깜빡이며 남지 않게)
  // 화면에 '붙어 있는' 글자만 지운다: 0.25초 뒤나 앞에도 거의 같은 자리(겹침 88%+)에 있어야 함.
  // 제품 상자·간판처럼 장면 속 글자는 카메라·손 따라 움직여서 빠진다 (그건 지우면 제품이 망가짐)
  const iou = (a: Rect, b: Rect) => {
    const ix = Math.max(0, Math.min(a.x + a.w, b.x + b.w) - Math.max(a.x, b.x));
    const iy = Math.max(0, Math.min(a.y + a.h, b.y + b.h) - Math.max(a.y, b.y));
    const i = ix * iy;
    return i / (a.w * a.h + b.w * b.h - i || 1);
  };
  const stays = (r: Rect, i: number) => [marks[i - 1], marks[i + 1]].some((o) => o?.boxes.some((c) => iou(r, c.text) >= 0.88));
  // 낱말이 휙휙 바뀌는 자막은 0.25초도 안 머문다 → 붙어 있던 자막과 같은 줄(높이·가운데가 같음)에 뜬 글자도 자막으로 본다 (앞뒤 6초 안에 두 번 이상)
  const rows = marks.flatMap((s, i) => s.boxes.filter((b) => stays(b.text, i)).map((b) => ({ t: s.t, r: b.text })));
  const capRow = (r: Rect, t: number) =>
    rows.filter((q) => Math.abs(q.t - t) <= 6 && Math.abs(q.r.y + q.r.h / 2 - r.y - r.h / 2) < H * 0.012 && Math.abs(q.r.x + q.r.w / 2 - r.x - r.w / 2) < W * 0.05 && q.r.h / r.h > 0.7 && q.r.h / r.h < 1.43).length >= 2;
  const stable = marks.map((s, i) => ({
    t: s.t,
    boxes: s.boxes.filter((b) => stays(b.text, i) || capRow(b.text, s.t)).map((b) => {
        // 이 장면에서 상자를 못 찾았어도, 2초 안 같은 자리 글자에서 상자를 찾았으면 그 상자로 (상자 조각이 남지 않게)
        if (b.plate) return b.area;
        const same = marks.filter((o) => Math.abs(o.t - s.t) <= 2).flatMap((o) => o.boxes.filter((c) => c.plate && iou(b.text, c.text) >= 0.8));
        return same.length ? same.reduce((a, c) => (c.area.w * c.area.h > a.area.w * a.area.h ? c : a)).area : b.area;
      }),
  }));
  // 1-2) 글자 말고 편집으로 붙인 그래픽(화살표·이모지·로고) — 컷마다 한 장씩 AI 에게 보여 주고, 찾은 자리를 앞뒤로 따라간다
  if (opts.findOverlays) {
    onProgress(0.2, "원본 화살표·이모지·로고 찾는 중");
    try {
      const segs = shotSamples(thumbs, 24);
      const frames: { t: number; dataUrl: string }[] = [];
      for (const sg of segs) {
        await seekTo(v, Math.max(0, marks[sg.k].t));
        frames.push({ t: marks[sg.k].t, dataUrl: await jpegOf(v, 512) });
      }
      const found = await opts.findOverlays(frames);
      let added = 0;
      for (const f of found) {
        const sg = segs.find((x) => Math.abs(marks[x.k].t - f.t) < 0.01);
        if (!sg) continue;
        for (const b of f.boxes) {
          // 통통 튀는 화살표까지 덮게 사방 12픽셀(1080 기준) 넉넉히
          const p = Math.round(W / 90);
          const r = clampRect({ x: (b.x / 1000) * W - p, y: (b.y / 1000) * H - p, w: (b.w / 1000) * W + p * 2, h: (b.h / 1000) * H + p * 2 }, W, H);
          for (let j = sg.from; j <= sg.to; j++) stable[j].boxes.push(r);
          added += sg.to - sg.from + 1;
        }
      }
      console.info(`[clean] 그래픽 ${found.reduce((a, f) => a + f.boxes.length, 0)}개 찾음 → ${added}칸에 지움`);
    } catch (e) {
      console.warn("[clean] 그래픽 찾기 실패 — 글자만 지움", e);
    }
  }
  // 자리 안정: 앞뒤 0.3초 안에 나온 상자를 모두 합친다 (글자가 깜빡이며 남지 않게)
  const rectsAt = (t: number) => stable.filter((s) => Math.abs(s.t - t) <= 0.3).flatMap((s) => s.boxes);

  // 2) 한 프레임씩 지우고 3) 굽기
  const FPS = 30;
  // 큰 자막·스티커가 덮은 구간은 지워도 뭉개져 보인다 → 그 구간은 빼고 깨끗한 구간만 (모자라면 기준을 조금씩 늦춘다)
  const frac = stable.map((s) => coverFrac(rectsAt(s.t), W, H));
  const nF = Math.max(1, Math.floor(dur * FPS));
  let times: number[] = [];
  const keep = opts.keep;
  for (const lim of keep ? [0.03, SHOT_TEXT_MAX] : [0.03, 0.06, 0.1, 1]) {
    times = [];
    let run: number[] = [];
    const flush = () => {
      if (run.length >= FPS * (keep ? SHOT_MIN * 0.9 : 1.5)) times.push(...run);
      run = [];
    };
    for (let i = 0; i < nF; i++) {
      if (frac[Math.min(frac.length - 1, Math.round(i / FPS / STEP))] <= lim && (!keep || inRanges(keep, i / FPS))) run.push(i / FPS);
      else flush();
    }
    flush();
    if (times.length >= Math.min(nF, FPS * Math.min(maxSec, 6))) break;
  }
  if (!times.length && keep) {
    v.removeAttribute("src");
    v.load();
    return { src: "", frames: 0, boxes: 0, seconds: (performance.now() - t0) / 1000 };
  }
  if (!times.length) times = Array.from({ length: nF }, (_, i) => i / FPS);
  times = times.slice(0, Math.max(1, Math.floor(maxSec * FPS)));
  const total = times.length;
  const target = new ArrayBufferTarget();
  const muxer = new Muxer({ target, video: { codec: "avc", width: W, height: H, frameRate: FPS }, fastStart: "in-memory" });
  let encErr: Error | null = null;
  const enc = new VideoEncoder({ output: (chunk, meta) => muxer.addVideoChunk(chunk, meta), error: (e) => (encErr = e as Error) });
  enc.configure({ codec: W * H > 1280 * 720 ? "avc1.640028" : "avc1.64001f", width: W, height: H, bitrate: 14_000_000, framerate: FPS });
  let boxCount = 0;
  for (let i = 0; i < total; i++) {
    if (encErr) throw encErr;
    const t = times[i];
    await seekTo(v, t);
    ctx.drawImage(v, 0, 0, W, H);
    const rs = rectsAt(t);
    if (rs.length) {
      boxCount += rs.length;
      await inpaint(m, ctx, rs, W, H);
    }
    const frame = new VideoFrame(canvas, { timestamp: Math.round((i * 1e6) / FPS), duration: Math.round(1e6 / FPS) });
    enc.encode(frame, { keyFrame: i % 60 === 0 });
    frame.close();
    while (enc.encodeQueueSize > 8) await new Promise((r) => setTimeout(r, 5));
    if (i % 3 === 0) onProgress(0.2 + (0.8 * (i + 1)) / total, `원본 글자·워터마크 지우는 중 ${Math.round(((i + 1) / total) * 100)}%`);
  }
  await enc.flush();
  enc.close();
  muxer.finalize();
  v.removeAttribute("src");
  v.load();
  onProgress(1, "원본 글자·워터마크 지우기 끝");
  return {
    src: URL.createObjectURL(new Blob([target.buffer], { type: "video/mp4" })),
    frames: total,
    boxes: boxCount,
    seconds: (performance.now() - t0) / 1000,
  };
}

/**
 * 지울 자리들 — 가까운 자리끼리 묶어서 묶음마다 따로 MI-GAN 에 넣는다.
 * (한 번에 넓게 넣으면 AI 가 작게 줄여서 채워 흐린 얼룩이 남았다)
 * 지울 곳은 몇 픽셀 넓히고(글자 테두리·그림자 찌꺼기), 경계는 몇 픽셀에 걸쳐 섞어 이음매가 안 보이게.
 */
async function inpaint(m: { ort: Ort; mig: OrtSession }, ctx: OffscreenCanvasRenderingContext2D, rs: Rect[], W: number, H: number) {
  const GROW = 4;
  const grown = rs.map((r) => clampRect({ x: r.x - GROW, y: r.y - GROW, w: r.w + GROW * 2, h: r.h + GROW * 2 }, W, H));
  for (const g of groupRects(grown, 64)) await inpaintGroup(m, ctx, g, W, H);
}

/** 서로 gap 픽셀 안으로 가까운 상자끼리 묶기 */
function groupRects(rs: Rect[], gap: number): Rect[][] {
  const near = (a: Rect, b: Rect) => a.x - gap < b.x + b.w && b.x - gap < a.x + a.w && a.y - gap < b.y + b.h && b.y - gap < a.y + a.h;
  const groups: Rect[][] = [];
  for (const r of rs) {
    const hit = groups.filter((g) => g.some((q) => near(q, r)));
    const merged = [r, ...hit.flat()];
    for (const h of hit) groups.splice(groups.indexOf(h), 1);
    groups.push(merged);
  }
  return groups;
}

async function inpaintGroup(m: { ort: Ort; mig: OrtSession }, ctx: OffscreenCanvasRenderingContext2D, rs: Rect[], W: number, H: number) {
  // 주변을 넉넉히 보여 줘야 자연스럽게 채운다 — 지울 곳 크기에 맞춰 (작은 이모지는 좁게, 긴 자막은 넓게)
  const ex = (k: (r: Rect) => number, f: (...v: number[]) => number) => f(...rs.map(k));
  const gx0 = ex((r) => r.x, Math.min),
    gy0 = ex((r) => r.y, Math.min);
  const gx1 = ex((r) => r.x + r.w, Math.max),
    gy1 = ex((r) => r.y + r.h, Math.max);
  const PAD = Math.round(Math.min(160, Math.max(48, Math.max(gx1 - gx0, gy1 - gy0) * 0.35)));
  const bx0 = Math.max(0, Math.floor(gx0 - PAD)),
    by0 = Math.max(0, Math.floor(gy0 - PAD));
  const bx1 = Math.min(W, Math.ceil(gx1 + PAD)),
    by1 = Math.min(H, Math.ceil(gy1 + PAD));
  const cw = bx1 - bx0,
    ch = by1 - by0;
  if (cw < 8 || ch < 8) return;
  const img = ctx.getImageData(bx0, by0, cw, ch);
  const d = img.data;
  const n = cw * ch;
  const planar = new Uint8Array(3 * n);
  const mask = new Uint8Array(n).fill(255); // 255 = 그대로, 0 = 지울 곳
  for (let i = 0; i < n; i++) {
    planar[i] = d[i * 4];
    planar[i + n] = d[i * 4 + 1];
    planar[i + 2 * n] = d[i * 4 + 2];
  }
  for (const r of rs) {
    const x0 = Math.max(0, Math.floor(r.x - bx0)),
      y0 = Math.max(0, Math.floor(r.y - by0));
    const x1 = Math.min(cw, Math.ceil(r.x + r.w - bx0)),
      y1 = Math.min(ch, Math.ceil(r.y + r.h - by0));
    for (let y = y0; y < y1; y++) mask.fill(0, y * cw + x0, y * cw + x1);
  }
  const out = await m.mig.run({ image: new m.ort.Tensor("uint8", planar, [1, 3, ch, cw]), mask: new m.ort.Tensor("uint8", mask, [1, 1, ch, cw]) });
  const res = Object.values(out)[0].data as Uint8Array;
  // 지울 곳까지의 거리(픽셀, 최대 FEATHER) — 바깥 FEATHER 픽셀은 원본과 섞는다
  const FEATHER = 3;
  const dist = new Uint8Array(n).fill(255);
  for (let i = 0; i < n; i++) if (!mask[i]) dist[i] = 0;
  for (let k = 1; k <= FEATHER; k++)
    for (let y = 0; y < ch; y++)
      for (let x = 0; x < cw; x++) {
        const i = y * cw + x;
        if (dist[i] !== 255) continue;
        if ((x > 0 && dist[i - 1] === k - 1) || (x < cw - 1 && dist[i + 1] === k - 1) || (y > 0 && dist[i - cw] === k - 1) || (y < ch - 1 && dist[i + cw] === k - 1)) dist[i] = k;
      }
  for (let i = 0; i < n; i++) {
    const dd = dist[i];
    if (dd === 255) continue;
    const a = dd === 0 ? 1 : 1 - dd / (FEATHER + 1);
    d[i * 4] = Math.round(res[i] * a + d[i * 4] * (1 - a));
    d[i * 4 + 1] = Math.round(res[i + n] * a + d[i * 4 + 1] * (1 - a));
    d[i * 4 + 2] = Math.round(res[i + 2 * n] * a + d[i * 4 + 2] * (1 - a));
  }
  ctx.putImageData(img, bx0, by0);
}

type Thumb = { data: Uint8ClampedArray; w: number; h: number };
const TW = 144;
let thumbCanvas: OffscreenCanvas | null = null;
function thumbOf(v: HTMLVideoElement): Thumb {
  const h = Math.max(2, Math.round((v.videoHeight * TW) / v.videoWidth));
  if (!thumbCanvas || thumbCanvas.height !== h) thumbCanvas = new OffscreenCanvas(TW, h);
  const c = thumbCanvas.getContext("2d", { willReadFrequently: true })!;
  c.drawImage(v, 0, 0, TW, h);
  return { data: c.getImageData(0, 0, TW, h).data, w: TW, h };
}
async function jpegOf(v: HTMLVideoElement, w: number): Promise<string> {
  const h = Math.round((v.videoHeight * w) / v.videoWidth);
  const c = new OffscreenCanvas(w, h);
  c.getContext("2d")!.drawImage(v, 0, 0, w, h);
  const blob = await c.convertToBlob({ type: "image/jpeg", quality: 0.85 });
  return await new Promise<string>((res) => {
    const fr = new FileReader();
    fr.onload = () => res(String(fr.result));
    fr.readAsDataURL(blob);
  });
}

/**
 * 작은 프레임들 → 컷마다 가운데 한 장씩 (긴 컷은 3초마다 한 장 더, 최대 max 장 — 넘으면 고르게).
 * 각 사진이 맡는 구간(프레임 번호 from~to)도 같이: 그 사진에서 찾은 그래픽은 그 구간 내내 지운다.
 */
export function shotSamples(th: Thumb[], max: number): { k: number; from: number; to: number }[] {
  if (!th.length) return [];
  const cut = (a: Thumb, b: Thumb) => {
    let s = 0;
    for (let i = 0; i < a.data.length; i += 8) s += Math.abs(a.data[i] - b.data[i]) + Math.abs(a.data[i + 1] - b.data[i + 1]) + Math.abs(a.data[i + 2] - b.data[i + 2]);
    return s / ((a.data.length / 8) * 3) > 28;
  };
  const shots: number[][] = [[0]];
  for (let i = 1; i < th.length; i++) (cut(th[i - 1], th[i]) ? shots.push([i]) : shots[shots.length - 1].push(i));
  let segs = shots.flatMap((sh) => {
    const per = Math.max(1, Math.round(sh.length / 12));
    return Array.from({ length: per }, (_, k) => {
      const from = sh[Math.floor((k * sh.length) / per)],
        to = sh[Math.floor(((k + 1) * sh.length) / per) - 1];
      return { k: sh[Math.floor(((k + 0.5) * sh.length) / per)], from, to };
    });
  });
  // 너무 많으면 이웃 구간끼리 합친다 (짧은 것부터)
  while (segs.length > max) {
    let best = 0;
    for (let i = 1; i < segs.length - 1; i++) if (segs[i].to - segs[i].from < segs[best].to - segs[best].from) best = i;
    const j = best === segs.length - 1 ? best - 1 : best;
    const a = segs[j],
      b = segs[j + 1];
    const keep = a.to - a.from >= b.to - b.from ? a.k : b.k;
    segs = [...segs.slice(0, j), { k: keep, from: a.from, to: b.to }, ...segs.slice(j + 2)];
  }
  return segs;
}

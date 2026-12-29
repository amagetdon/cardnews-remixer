import { fontStack } from "@/lib/webfonts";
import { layoutLines, type Measure } from "./oneline";
import { videoChanged } from "../video-sync";

/**
 * 영상(릴스) 디자인 템플릿 — 상단 카피·자막·댓글 안내·워터마크의 모양과 자리.
 *
 * 모든 글자는 인스타 릴스 화면에서 가려지지 않는 '안전 영역' 안에만 놓인다.
 *  - 위 14%: 프로필·오디오 표시   - 아래 20%: 캡션·버튼   - 오른쪽 12%: 좋아요·댓글·공유 버튼
 * 한 영상 안에서는 글자 크기·줄 간격·자리가 바뀌지 않는다 (긴 줄은 글자를 줄이지 않고 두 줄로).
 */

export const VW = 1080;
export const VH = 1920;
export const SAFE = { top: 0.14, bottom: 0.2, right: 0.12, left: 0.04 };
/** 글자가 놓일 수 있는 가로 범위 (왼쪽 여백 4% ~ 오른쪽 버튼 줄 전까지) */
const X0 = VW * SAFE.left;
const X1 = VW * (1 - SAFE.right);
/**
 * 가로 가운데 = 화면 가운데(폰에서 보이는 그대로 가운데). 넓이는 오른쪽 버튼 줄에 닿지 않게
 * 가운데에서 오른쪽 안전선까지 거리의 두 배로 묶는다 → 양쪽 여백이 같아 왼쪽으로 쏠려 보이지 않는다.
 * (안전 영역 가운데(0.46W)에 두면 같은 넓이인데도 화면에서 왼쪽으로 치우쳐 보여서 이 방식을 씀)
 */
export const TEXT_CX = VW / 2;
export const TEXT_MAX_W = Math.round(2 * (X1 - VW / 2) - 40);
const Y0 = VH * SAFE.top;
const Y1 = VH * (1 - SAFE.bottom);

export type TextMode = "outline" | "box" | "shadow";
export type TextStyle = {
  font: string;
  weight: number;
  size: number;
  color: string;
  /** 두 번째 줄 강조색 (상단 카피) */
  accent?: string;
  mode: TextMode;
  /** box 모드 배경 / outline 모드 테두리 색 */
  bg: string;
  /** 자리 (화면 높이 비율). 상단 카피는 글 덩어리의 위쪽, 자막·댓글 안내는 아래쪽 기준 */
  y: number;
  /** outline 모드 테두리 두께 (글자 크기 대비, 없으면 0.19) */
  stroke?: number;
  /** 부드러운 그림자 세기 0~1 (outline·shadow 모드). 없으면 예전 그림자 그대로 */
  soft?: number;
  /** 글자 기울이기 (0.16 = 살짝). 없으면 바로 섬 */
  slant?: number;
};
export type WatermarkStyle = {
  on: boolean;
  font: string;
  size: number;
  color: string;
  opacity: number;
  x: "left" | "center";
  y: number;
};
/** [광고] 표시 — 켜고 끄기·문구·크기·가로 자리 (세로는 안전 영역 맨 위) */
export type AdStyle = { on: boolean; text: string; size: number; x: "left" | "center" };
export const DEFAULT_AD: AdStyle = { on: true, text: "광고", size: 28, x: "left" };
export const AD_TEXTS = ["광고", "유료광고", "협찬"];
export const AD_OFF_NOTICE =
  "영상에 광고 표시를 끄면 인스타 '유료 파트너십' 표시를 켜 주세요 (쿠팡 파트너스 등 추천 링크는 광고 표시 의무 — 캡션 맨 끝 쿠팡 파트너스 고지는 항상 들어가요)";

export type VideoTemplate = {
  id: string;
  name: string;
  builtin?: boolean;
  /** 2 = 상단 카피 기본 크기를 80 으로 올린 뒤에 저장한 템플릿 */
  hookV?: number;
  hook: TextStyle;
  sub: TextStyle;
  cta: TextStyle;
  wm: WatermarkStyle;
  /** [광고] 표시 글꼴 (없으면 프리텐다드) */
  adFont?: string;
};

/** 상단 카피 기본 크기 — 모든 템플릿 공통 (px, 1080×1920 기준). 한 줄이 넘치면 그릴 때 알아서 조금 줄인다 */
export const HOOK_SIZE = 80;
/** 예전 기본 크기들 — 저장해 둔 내 템플릿이 이 값 그대로면(손대지 않음) 새 기본으로 올린다 */
const OLD_HOOK_SIZES = [56, 58, 60, 64, 68, 70, 72];

const WM: WatermarkStyle = { on: true, font: "pretendard", size: 30, color: "#ffffff", opacity: 0.6, x: "center", y: 0.775 };

export const VIDEO_TEMPLATES: VideoTemplate[] = [
  {
    // 흰 글씨 두 줄 + 부드러운 그림자 — 수집 영상에서 가장 많이 쓰는 모양
    id: "v-clean",
    name: "화이트 볼드",
    builtin: true,
    hook: { font: "Paperlogy", weight: 800, size: HOOK_SIZE, color: "#ffffff", accent: "#FFE873", mode: "outline", bg: "#000000", y: 0.178, stroke: 0.1, soft: 0.75 },
    sub: { font: "pretendard", weight: 700, size: 50, color: "#ffffff", mode: "outline", bg: "#000000", y: 0.74, stroke: 0.1, soft: 0.75 },
    cta: { font: "pretendard", weight: 700, size: 54, color: "#FFE873", mode: "outline", bg: "#000000", y: 0.74, stroke: 0.1, soft: 0.75 },
    wm: WM,
  },
  {
    // 둥근 고딕, 둘째 줄만 살구색
    id: "v-dohyeon",
    name: "살구 포인트",
    builtin: true,
    hook: { font: "Cafe24Ohsquare", weight: 400, size: HOOK_SIZE, color: "#ffffff", accent: "#FFB26B", mode: "outline", bg: "#000000", y: 0.178, stroke: 0.1, soft: 0.75 },
    sub: { font: "NanumSquareRound", weight: 800, size: 50, color: "#ffffff", mode: "outline", bg: "#000000", y: 0.74, stroke: 0.1, soft: 0.75 },
    cta: { font: "NanumSquareRound", weight: 800, size: 54, color: "#FFB26B", mode: "outline", bg: "#000000", y: 0.74, stroke: 0.1, soft: 0.75 },
    wm: WM,
  },
  {
    // 꽉 찬 제목 글씨, 둘째 줄만 하늘색
    id: "v-news",
    name: "하늘 포인트",
    builtin: true,
    hook: { font: "JalnanGothic", weight: 400, size: HOOK_SIZE, color: "#ffffff", accent: "#5CE9F5", mode: "outline", bg: "#000000", y: 0.178, stroke: 0.1, soft: 0.75 },
    sub: { font: "BMDOHYEON", weight: 400, size: 56, color: "#ffffff", mode: "outline", bg: "#000000", y: 0.74, stroke: 0.1, soft: 0.75 },
    cta: { font: "BMDOHYEON", weight: 400, size: 60, color: "#5CE9F5", mode: "outline", bg: "#000000", y: 0.74, stroke: 0.1, soft: 0.75 },
    wm: WM,
  },
  {
    // 단단한 고딕, 둘째 줄만 노랑
    id: "v-yellow",
    name: "노랑 포인트",
    builtin: true,
    hook: { font: "GmarketSans", weight: 700, size: HOOK_SIZE, color: "#ffffff", accent: "#FFD43B", mode: "outline", bg: "#000000", y: 0.178, stroke: 0.1, soft: 0.75 },
    sub: { font: "TmoneyRoundWind", weight: 800, size: 49, color: "#ffffff", mode: "outline", bg: "#000000", y: 0.74, stroke: 0.1, soft: 0.75 },
    cta: { font: "TmoneyRoundWind", weight: 800, size: 53, color: "#FFD43B", mode: "outline", bg: "#000000", y: 0.74, stroke: 0.1, soft: 0.75 },
    wm: WM,
  },
  {
    // 살짝 기울인 굵은 글씨 — 빠른 정보 영상
    id: "v-slant",
    name: "기울인 강조",
    builtin: true,
    hook: { font: "Aggro", weight: 700, size: HOOK_SIZE, color: "#5CE9F5", accent: "#ffffff", mode: "outline", bg: "#000000", y: 0.178, stroke: 0.1, soft: 0.75, slant: 0.16 },
    sub: { font: "NEXONLv2Gothic", weight: 700, size: 50, color: "#ffffff", mode: "outline", bg: "#000000", y: 0.74, stroke: 0.1, soft: 0.75 },
    cta: { font: "NEXONLv2Gothic", weight: 700, size: 54, color: "#5CE9F5", mode: "outline", bg: "#000000", y: 0.74, stroke: 0.1, soft: 0.75, slant: 0.16 },
    wm: WM,
  },
  {
    // 줄마다 검정 상자 + 노랑 안내
    id: "v-blackbox",
    name: "블랙 박스",
    builtin: true,
    hook: { font: "SpoqaHanSansNeo", weight: 700, size: HOOK_SIZE, color: "#ffffff", accent: "#ffffff", mode: "box", bg: "rgba(0,0,0,0.88)", y: 0.178 },
    sub: { font: "IBMPlexSansKR", weight: 700, size: 49, color: "#ffffff", mode: "outline", bg: "#000000", y: 0.74, stroke: 0.1, soft: 0.75 },
    cta: { font: "IBMPlexSansKR", weight: 700, size: 53, color: "#111111", mode: "box", bg: "#FFD43B", y: 0.74 },
    wm: { ...WM, opacity: 0.55 },
  },
  {
    // 얇고 둥근 글씨 + 은은한 그림자 — 귀여운 소품·네일·간식
    id: "v-jua",
    name: "동글동글",
    builtin: true,
    hook: { font: "Cafe24SsurroundAir", weight: 400, size: HOOK_SIZE, color: "#ffffff", accent: "#FFE9A8", mode: "shadow", bg: "#000000", y: 0.178, soft: 0.95 },
    sub: { font: "jua", weight: 400, size: 56, color: "#ffffff", mode: "shadow", bg: "#000000", y: 0.74, soft: 0.95 },
    cta: { font: "jua", weight: 400, size: 60, color: "#FFE9A8", mode: "shadow", bg: "#000000", y: 0.74, soft: 0.95 },
    wm: WM,
  },
  {
    // 단정한 명조 + 은은한 그림자
    id: "v-shadow",
    name: "감성 명조",
    builtin: true,
    hook: { font: "MaruBuri", weight: 700, size: HOOK_SIZE, color: "#ffffff", accent: "#ffffff", mode: "shadow", bg: "#000000", y: 0.178, soft: 0.9 },
    sub: { font: "RIDIBatang", weight: 400, size: 48, color: "#ffffff", mode: "shadow", bg: "#000000", y: 0.74, soft: 0.9 },
    cta: { font: "RIDIBatang", weight: 400, size: 52, color: "#ffffff", mode: "shadow", bg: "#000000", y: 0.74, soft: 0.9 },
    wm: { ...WM, font: "MaruBuri", size: 28, opacity: 0.55 },
  },
  {
    // 집콕(@zip.kok_) 쇼핑숏폼에서 검증한 스타일 (캡컷 레퍼런스 0922_2): 본문 KCC간판체 흰 글씨 + 검정 테두리, [광고]·워터마크는 배민 연성체.
    // 전환·애니메이션 없이 글꼴·싱크·속도로. KCC간판체(한국저작권위원회)·배민 연성체 모두 무료 상업 사용·웹 임베딩 가능 글꼴.
    id: "v-zipkok",
    name: "쇼핑 후기 스타일",
    builtin: true,
    hook: { font: "esamanru", weight: 700, size: HOOK_SIZE, color: "#ffffff", accent: "#ffffff", mode: "outline", bg: "#000000", y: 0.178, stroke: 0.14 },
    sub: { font: "KCCGanpan", weight: 400, size: 56, color: "#ffffff", mode: "outline", bg: "#000000", y: 0.74, stroke: 0.14 },
    cta: { font: "KCCGanpan", weight: 400, size: 60, color: "#ffffff", mode: "outline", bg: "#000000", y: 0.74, stroke: 0.14 },
    wm: { ...WM, font: "BMYEONSUNG", size: 32, opacity: 0.75 },
    adFont: "BMYEONSUNG",
  },
];

export const DEFAULT_VIDEO_TEMPLATE = VIDEO_TEMPLATES[0];

const KEY = "video.templates.v1";
const ACTIVE = "video.template.active";
const WM_TEXT = "video.watermark.text";
const WM_LOGO = "video.watermark.logo";
const AD_KEY = "video.ad.v1";

export function loadAd(): AdStyle {
  try {
    const a = JSON.parse(localStorage.getItem(AD_KEY) || "null");
    if (!a) return DEFAULT_AD;
    return { on: a.on !== false, text: AD_TEXTS.includes(a.text) ? a.text : DEFAULT_AD.text, size: Math.min(40, Math.max(22, Number(a.size) || 28)), x: a.x === "center" ? "center" : "left" };
  } catch {
    return DEFAULT_AD;
  }
}
export function saveAd(a: AdStyle) {
  try {
    localStorage.setItem(AD_KEY, JSON.stringify(a));
    videoChanged();
  } catch {}
}

export function loadUserVideoTemplates(): VideoTemplate[] {
  try {
    const list = JSON.parse(localStorage.getItem(KEY) || "[]");
    return Array.isArray(list) ? list.filter((t) => t && t.id && t.hook && t.sub && t.cta && t.wm).map((t) => clampTemplate(!t.hookV && OLD_HOOK_SIZES.includes(t.hook.size) ? { ...t, hook: { ...t.hook, size: HOOK_SIZE } } : t)) : [];
  } catch {
    return [];
  }
}
export function saveUserVideoTemplates(list: VideoTemplate[]) {
  try {
    localStorage.setItem(KEY, JSON.stringify(list.filter((t) => !t.builtin).map((t) => ({ ...t, hookV: 2 }))));
    videoChanged();
  } catch {}
}
export function allVideoTemplates(): VideoTemplate[] {
  return [...VIDEO_TEMPLATES, ...loadUserVideoTemplates()];
}
export function loadActiveVideoTemplate(): VideoTemplate {
  try {
    const id = localStorage.getItem(ACTIVE);
    return allVideoTemplates().find((t) => t.id === id) ?? DEFAULT_VIDEO_TEMPLATE;
  } catch {
    return DEFAULT_VIDEO_TEMPLATE;
  }
}
export function saveActiveVideoTemplate(id: string) {
  try {
    localStorage.setItem(ACTIVE, id);
    videoChanged();
  } catch {}
}
const FAV = "video.templates.fav";
/** 즐겨찾기한 영상 템플릿 id */
export function loadVideoFavs(): Set<string> {
  try {
    const l = JSON.parse(localStorage.getItem(FAV) || "[]");
    return new Set(Array.isArray(l) ? l.map(String) : []);
  } catch {
    return new Set();
  }
}
export function saveVideoFavs(s: Set<string>) {
  try {
    localStorage.setItem(FAV, JSON.stringify([...s]));
    videoChanged();
  } catch {}
}
export function loadWatermark(): { text: string; logo: string } {
  try {
    return { text: localStorage.getItem(WM_TEXT) ?? "", logo: localStorage.getItem(WM_LOGO) ?? "" };
  } catch {
    return { text: "", logo: "" };
  }
}
export function saveWatermark(w: { text?: string; logo?: string }) {
  try {
    if (w.text !== undefined) localStorage.setItem(WM_TEXT, w.text);
    if (w.logo !== undefined) (w.logo ? localStorage.setItem(WM_LOGO, w.logo) : localStorage.removeItem(WM_LOGO));
    videoChanged();
  } catch {}
}
/** 워터마크 글이 비어 있으면 내 페이지 아이디(@handle)로 채운다 (한 번만) */
export async function prefillWatermark(): Promise<string> {
  const cur = loadWatermark().text;
  if (cur) return cur;
  try {
    const r = await fetch("/api/bio");
    if (!r.ok) return "";
    const j = (await r.json()) as { page?: { handle?: string } | null };
    const h = j.page?.handle?.trim();
    if (!h) return "";
    saveWatermark({ text: `@${h}` });
    return `@${h}`;
  } catch {
    return "";
  }
}

/** 크기 범위 */
export const SIZE_RANGE = { hook: [40, 110], sub: [34, 68], cta: [36, 72], wm: [20, 48] } as const;

/** 자리·크기를 안전 영역 안으로 */
export function clampTemplate(t: VideoTemplate): VideoTemplate {
  const c = (v: number, a: number, b: number) => Math.min(b, Math.max(a, Number.isFinite(v) ? v : a));
  const fix = (s: TextStyle, k: "hook" | "sub" | "cta"): TextStyle => {
    const size = c(s.size, SIZE_RANGE[k][0], SIZE_RANGE[k][1]);
    const block = blockHeight(2, { ...s, size });
    // 상단 카피 y = 위쪽, 자막·안내 y = 아래쪽
    const y = k === "hook" ? c(s.y, SAFE.top + 0.034, (Y1 - block) / VH) : c(s.y, (Y0 + block) / VH, 1 - SAFE.bottom - 0.005);
    return { ...s, size, y };
  };
  const wsize = c(t.wm.size, SIZE_RANGE.wm[0], SIZE_RANGE.wm[1]);
  return {
    ...t,
    hook: fix(t.hook, "hook"),
    sub: fix(t.sub, "sub"),
    cta: fix(t.cta, "cta"),
    wm: { ...t.wm, size: wsize, opacity: c(t.wm.opacity, 0.15, 1), y: c(t.wm.y, SAFE.top + (wsize * 0.8) / VH, 1 - SAFE.bottom - (wsize * 0.8) / VH) },
  };
}

const padX = (s: TextStyle) => (s.mode === "box" ? Math.round(s.size * 0.42) : 0);
const padY = (s: TextStyle) => (s.mode === "box" ? Math.round(s.size * 0.2) : 0);
const lineH = (s: TextStyle) => Math.round(s.size * (s.mode === "box" ? 1.32 : 1.24));
/** 줄 수에 따른 글 덩어리 높이 (px) */
export function blockHeight(n: number, s: TextStyle) {
  return n * lineH(s) + (s.mode === "box" ? padY(s) * 2 : 0);
}

export function fontOf(s: { font: string; weight?: number; size: number }) {
  return `${s.weight ?? 400} ${s.size}px ${fontStack(s.font)}`;
}


/** 이 스타일로 한 줄에 쓸 수 있는 넓이 (상자 모드는 안쪽 여백 빼고) */
export const lineMaxW = (s: TextStyle) => TEXT_MAX_W - padX(s) * 2;


/** 브라우저에서 이 스타일 글꼴로 넓이 재기 */
let measureC: HTMLCanvasElement | null = null;
export function measurerFor(s: TextStyle): Measure {
  measureC ??= document.createElement("canvas");
  const ctx = measureC.getContext("2d")!;
  return (t) => {
    ctx.font = fontOf(s);
    return ctx.measureText(t).width;
  };
}

/** 상단 카피가 폭을 넘으면 들어갈 때까지 크기를 줄인다 — 첫 줄이 두 줄로 꺾이면 둘째 줄(강조 줄)이 사라지기 때문 */
function fitHook(ctx: CanvasRenderingContext2D, text: string | string[], s: TextStyle): TextStyle {
  const list = (Array.isArray(text) ? text : [text]).filter((x) => x && x.trim());
  const ok = (t: TextStyle) => {
    ctx.font = fontOf(t);
    const w = lineMaxW(t);
    if (list.length > 1) return list.slice(0, 2).every((l) => ctx.measureText(l).width <= w);
    return layoutLines((x) => ctx.measureText(x).width, list, w, "top").join("").replace(/\s/g, "") === list.join("").replace(/\s/g, "");
  };
  let size = s.size;
  while (size > 44 && !ok({ ...s, size })) size -= 2;
  return size === s.size ? s : { ...s, size };
}

/** 기울인 글씨 — 줄 가운데를 기준으로 기울여 가운데 정렬이 그대로 유지된다 */
function slantAt(ctx: CanvasRenderingContext2D, s: TextStyle, cy: number) {
  if (s.slant) ctx.transform(1, 0, -s.slant, 1, s.slant * cy, 0);
}

/**
 * 글 덩어리 그리기. anchor = "top"(y가 위쪽) | "bottom"(y가 아래쪽). 같은 스타일이면 줄 수만 같으면 크기·자리가 늘 같다.
 */
export function drawStyledText(ctx: CanvasRenderingContext2D, text: string | string[], s0: TextStyle, anchor: "top" | "bottom") {
  const s = anchor === "top" ? fitHook(ctx, text, s0) : s0;
  ctx.font = fontOf(s);
  const lines = layoutLines((t) => ctx.measureText(t).width, text, lineMaxW(s), anchor);
  if (!lines.length) return;
  const lh = lineH(s);
  const total = blockHeight(lines.length, s);
  const top = anchor === "top" ? s.y * VH : s.y * VH - total;
  ctx.textAlign = "center";
  ctx.textBaseline = "middle";
  ctx.lineJoin = "round";
  ctx.miterLimit = 2;
  lines.forEach((l, i) => {
    const cy = top + padY(s) + lh * (i + 0.5);
    const color = i === 1 && s.accent ? s.accent : s.color;
    if (s.mode === "box") {
      const w = Math.min(TEXT_MAX_W, ctx.measureText(l).width + padX(s) * 2);
      ctx.fillStyle = s.bg;
      ctx.beginPath();
      ctx.roundRect(TEXT_CX - w / 2, cy - lh / 2 - (i === 0 ? padY(s) : 0), w, lh + (i === 0 ? padY(s) : 0) + (i === lines.length - 1 ? padY(s) : 0), Math.round(s.size * 0.22));
      ctx.fill();
      ctx.fillStyle = color;
      ctx.fillText(l, TEXT_CX, cy);
    } else if (s.mode === "outline") {
      ctx.save();
      slantAt(ctx, s, cy);
      ctx.shadowColor = s.soft ? `rgba(0,0,0,${s.soft})` : "rgba(0,0,0,0.5)";
      ctx.shadowBlur = Math.round(s.size * (s.soft ? 0.36 : 0.22));
      ctx.shadowOffsetY = s.soft ? Math.round(s.size * 0.05) : 3;
      ctx.lineWidth = Math.max(6, Math.round(s.size * (s.stroke ?? 0.19)));
      ctx.strokeStyle = s.bg;
      ctx.strokeText(l, TEXT_CX, cy);
      ctx.shadowColor = "transparent";
      ctx.fillStyle = color;
      ctx.fillText(l, TEXT_CX, cy);
      ctx.restore();
    } else {
      ctx.save();
      slantAt(ctx, s, cy);
      ctx.shadowColor = `rgba(0,0,0,${s.soft ?? 0.85})`;
      ctx.shadowBlur = Math.round(s.size * (s.soft ? 0.26 : 0.35));
      ctx.shadowOffsetY = Math.round(s.size * 0.06);
      ctx.fillStyle = color;
      ctx.fillText(l, TEXT_CX, cy);
      ctx.fillText(l, TEXT_CX, cy);
      ctx.restore();
    }
  });
}

/** 워터마크 — 글(@아이디) 또는 로고 그림. 안전 영역 안에서만 */
export function drawWatermark(ctx: CanvasRenderingContext2D, wm: WatermarkStyle, text: string, logo?: HTMLImageElement | null) {
  if (!wm.on || (!text.trim() && !logo)) return;
  ctx.save();
  ctx.globalAlpha = wm.opacity;
  const cy = wm.y * VH;
  if (logo && logo.naturalWidth) {
    const h = wm.size * 1.6;
    const w = Math.min(TEXT_MAX_W * 0.6, (logo.naturalWidth / logo.naturalHeight) * h);
    const x = wm.x === "left" ? X0 + 8 : TEXT_CX - w / 2;
    ctx.drawImage(logo, x, cy - h / 2, w, h);
  } else {
    ctx.font = fontOf({ font: wm.font, weight: 700, size: wm.size });
    ctx.textAlign = wm.x === "left" ? "left" : "center";
    ctx.textBaseline = "middle";
    ctx.shadowColor = "rgba(0,0,0,0.6)";
    ctx.shadowBlur = 6;
    ctx.fillStyle = wm.color;
    ctx.fillText(text.trim(), wm.x === "left" ? X0 + 8 : TEXT_CX, cy);
  }
  ctx.restore();
}

/** [광고] 표시 — 안전 영역 안 왼쪽 위 (상단 카피 바로 위) */
export function drawAdBadge(ctx: CanvasRenderingContext2D, a: AdStyle = DEFAULT_AD, font = "pretendard") {
  if (!a.on) return;
  ctx.save();
  ctx.font = `${font === "pretendard" ? 700 : 400} ${a.size}px ${fontStack(font)}`;
  const w = ctx.measureText(a.text).width + a.size * 0.9;
  const h = Math.round(a.size * 1.45);
  const x = a.x === "center" ? TEXT_CX - w / 2 : X0 + 8;
  const y = Y0 + 4;
  ctx.fillStyle = "rgba(0,0,0,0.5)";
  ctx.beginPath();
  ctx.roundRect(x, y, w, h, Math.round(a.size * 0.35));
  ctx.fill();
  ctx.fillStyle = "#fff";
  ctx.textAlign = "center";
  ctx.textBaseline = "middle";
  ctx.fillText(a.text, x + w / 2, y + h / 2 + 1);
  ctx.restore();
}

/** 인스타 화면 가이드 (편집 미리보기 전용 — 영상에는 안 들어감) */
export function drawSafeGuide(ctx: CanvasRenderingContext2D) {
  ctx.save();
  ctx.fillStyle = "rgba(255,40,80,0.22)";
  ctx.fillRect(0, 0, VW, Y0);
  ctx.fillRect(0, Y1, VW, VH - Y1);
  ctx.fillRect(X1, Y0, VW - X1, Y1 - Y0);
  ctx.strokeStyle = "rgba(255,255,255,0.9)";
  ctx.setLineDash([16, 12]);
  ctx.lineWidth = 3;
  ctx.strokeRect(X0, Y0, X1 - X0, Y1 - Y0);
  ctx.setLineDash([]);
  ctx.fillStyle = "rgba(255,255,255,0.95)";
  ctx.font = `700 30px ${fontStack("pretendard")}`;
  ctx.textAlign = "left";
  ctx.textBaseline = "middle";
  // 흉내 낸 인스타 화면 요소
  ctx.fillText("● 내아이디 · 오디오", 40, Y0 - 90);
  ctx.fillText("캡션·음악·버튼 영역", 40, Y1 + 90);
  ctx.textAlign = "center";
  ["♡", "💬", "➤", "⋯"].forEach((g, i) => ctx.fillText(g, X1 + (VW - X1) / 2, VH * 0.52 + i * 120));
  ctx.font = `700 26px ${fontStack("pretendard")}`;
  ctx.fillText("글자 금지", X1 + (VW - X1) / 2, VH * 0.46);
  ctx.restore();
}

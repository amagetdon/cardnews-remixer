import { getFontEmbedCSS, toBlob, toCanvas } from "html-to-image";
import JSZip from "jszip";
import { SLIDE_W } from "@/lib/layout";

/** 슬라이드 요소들을 실제 크기(폭 1080) PNG로 만든다. 장마다 쓰는 글꼴이 달라서 글꼴은 장마다 심는다. */
export async function renderSlides(
  nodes: HTMLElement[],
  onProgress?: (done: number) => void,
): Promise<Blob[]> {
  await document.fonts.ready;
  const blobs: Blob[] = [];
  for (const node of nodes) {
    const fontEmbedCSS = await getFontEmbedCSS(node);
    const blob = await renderSlide(node, fontEmbedCSS);
    if (!blob) throw new Error("이미지를 만들지 못했어요.");
    blobs.push(blob);
    onProgress?.(blobs.length);
  }
  return blobs;
}

/**
 * 한 장 그리기.
 * 아이폰·맥 사파리는 html-to-image(SVG 속 HTML)로 그릴 때 <img> 사진이 다 풀리기 전에 찍어서 사진 칸이 비어 나온다.
 * 그래서 사진은 직접 캔버스에 그리고, 나머지만 html-to-image로 그려 순서대로 겹친다:
 *   ① 바탕(장 자체의 배경) → ② 사진(object-fit: cover) → ③ 글씨·그라데이션 등 나머지
 * (SlideCard 에서 사진 <img> 는 맨 아래에 깔리고 그 위로 나머지가 덮는다)
 */
async function renderSlide(node: HTMLElement, fontEmbedCSS: string): Promise<Blob | null> {
  const width = SLIDE_W;
  const height = node.offsetHeight;
  const base = { width, height, pixelRatio: 1, fontEmbedCSS, cacheBust: false };
  const photos = Array.from(node.querySelectorAll("img"));
  if (!photos.length) return toBlob(node, base);
  await Promise.all(photos.map((img) => img.decode().catch(() => undefined)));

  const bg = await toCanvas(node, { ...base, filter: () => false });
  const top = await toCanvas(node, {
    ...base,
    filter: (el) => !(el instanceof HTMLImageElement),
    style: { background: "transparent" },
  });
  const canvas = document.createElement("canvas");
  canvas.width = width;
  canvas.height = height;
  const ctx = canvas.getContext("2d");
  if (!ctx) return toBlob(node, base);
  ctx.drawImage(bg, 0, 0, width, height);
  for (const img of photos) drawCover(ctx, img, node);
  ctx.drawImage(top, 0, 0, width, height);
  const blob = await new Promise<Blob | null>((resolve) => canvas.toBlob(resolve, "image/png"));
  // 아이폰은 캔버스 메모리 한도가 빡빡해서 바로 비운다
  for (const c of [bg, top, canvas]) { c.width = 0; c.height = 0; }
  return blob;
}

/** <img> 한 장을 화면에 보이는 그 자리·크기대로(object-fit: cover, 가운데 기준) 그린다 */
function drawCover(ctx: CanvasRenderingContext2D, img: HTMLImageElement, root: HTMLElement) {
  if (!img.naturalWidth || !img.naturalHeight || getComputedStyle(img).visibility === "hidden") return;
  let x = 0;
  let y = 0;
  for (let el: HTMLElement | null = img; el && el !== root; el = el.offsetParent as HTMLElement | null) {
    x += el.offsetLeft;
    y += el.offsetTop;
  }
  const w = img.offsetWidth;
  const h = img.offsetHeight;
  if (!w || !h) return;
  const scale = Math.max(w / img.naturalWidth, h / img.naturalHeight);
  const sw = w / scale;
  const sh = h / scale;
  ctx.save();
  ctx.beginPath();
  ctx.rect(x, y, w, h);
  ctx.clip();
  ctx.drawImage(img, (img.naturalWidth - sw) / 2, (img.naturalHeight - sh) / 2, sw, sh, x, y, w, h);
  ctx.restore();
}

export async function downloadZip(
  blobs: Blob[],
  caption: string,
  pinnedComment: string,
  dm: string,
): Promise<void> {
  const zip = new JSZip();
  blobs.forEach((b, i) => zip.file(`slide_${String(i + 1).padStart(2, "0")}.png`, b));
  zip.file("caption.txt", caption);
  if (pinnedComment.trim()) zip.file("pinned_comment.txt", pinnedComment);
  if (dm.trim()) zip.file("dm.txt", dm);
  const file = await zip.generateAsync({ type: "blob" });
  const stamp = new Date().toISOString().slice(0, 10);
  triggerDownload(file, `cardnews_${stamp}.zip`);
}

export function triggerDownload(blob: Blob, name: string) {
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url;
  a.download = name;
  document.body.appendChild(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 60_000);
}

/** 어떤 기기인지 — 휴대폰은 압축 파일 대신 사진으로 바로 저장한다 */
export function deviceKind(): "ios" | "android" | "desktop" {
  if (typeof navigator === "undefined") return "desktop";
  const ua = navigator.userAgent;
  // 아이패드 OS는 맥처럼 보이므로 터치 여부로 가린다
  if (/iPhone|iPad|iPod/i.test(ua) || (/Macintosh/i.test(ua) && navigator.maxTouchPoints > 1)) return "ios";
  if (/Android/i.test(ua)) return "android";
  return "desktop";
}

const slideName = (i: number) => `slide_${String(i + 1).padStart(2, "0")}.png`;

/** 공유 창으로 넘길 수 있는지 (아이폰: '이미지 N개 저장' → 사진 앱) */
export function canShareImages(blobs: Blob[]): boolean {
  if (typeof navigator === "undefined" || !navigator.canShare) return false;
  const files = blobs.map((b, i) => new File([b], slideName(i), { type: "image/png" }));
  try {
    return navigator.canShare({ files });
  } catch {
    return false;
  }
}

/**
 * 휴대폰 사진 앱(갤러리)에 넣기.
 * - 아이폰: 공유 창을 열어 '이미지 N개 저장' 한 번으로 사진 앱에 전부 저장 (버튼을 누른 그 순간에 불러야 열린다)
 * - 갤럭시 등 안드로이드: 사진을 한 장씩 내려받기 → 갤러리 'Download' 앨범에 바로 보인다
 * 돌려주는 값: "shared"(공유 창 열림) / "downloaded" / "cancelled"
 */
export async function saveToGallery(blobs: Blob[]): Promise<"shared" | "downloaded" | "cancelled"> {
  const kind = deviceKind();
  if (kind === "ios" && canShareImages(blobs)) {
    const files = blobs.map((b, i) => new File([b], slideName(i), { type: "image/png" }));
    try {
      await navigator.share({ files });
      return "shared";
    } catch (e) {
      if ((e as Error).name === "AbortError") return "cancelled";
      throw e;
    }
  }
  // 안드로이드(또는 공유가 안 되는 기기): 한 장씩 저장. 한꺼번에 받으면 브라우저가 막을 수 있어 조금씩 띄운다
  for (let i = 0; i < blobs.length; i++) {
    triggerDownload(blobs[i], slideName(i));
    await new Promise((r) => setTimeout(r, 400));
  }
  return "downloaded";
}

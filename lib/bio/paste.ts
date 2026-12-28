import { cleanUrl } from "./types";

/**
 * 붙여 넣은 글에서 상품 정보 꺼내기.
 * 쿠팡은 서버가 상품 페이지를 못 읽게 막아서, 쿠팡 파트너스가 공식으로 주는 '이미지 포함 코드'
 * (<a href="https://link.coupang.com/…"><img src="…" alt="상품 이름"></a>)를 그대로 붙여 넣게 한다.
 * DOMParser 로 읽기만 하므로 코드 안의 스크립트는 실행되지 않는다.
 */
export function parseProductCode(text: string): { url?: string; image?: string; name?: string } | null {
  if (!/<(a|img)\s/i.test(text)) return null;
  const doc = new DOMParser().parseFromString(text, "text/html");
  const img = doc.querySelector("img[src]");
  const a = img?.closest("a[href]") ?? doc.querySelector("a[href]");
  const abs = (s: string | null | undefined) => {
    const v = (s ?? "").trim();
    return /^(https?:)?\/\//i.test(v) ? cleanUrl(v.startsWith("//") ? `https:${v}` : v) : "";
  };
  const url = abs(a?.getAttribute("href"));
  const image = abs(img?.getAttribute("src"));
  const name = (img?.getAttribute("alt") || a?.textContent || "").trim().slice(0, 100);
  return url || image ? { ...(url && { url }), ...(image && { image }), ...(name && { name }) } : null;
}

/** 사진 주소 하나만 붙여 넣었나 */
export const isImageUrl = (s: string) => /^https?:\/\/\S+$/i.test(s) && (/\.(jpe?g|png|webp|gif)(\?\S*)?$/i.test(s) || /^https?:\/\/[\w.-]*coupangcdn\.com\/\S*image/i.test(s));

export const isCoupang = (s: string) => /^(https?:\/\/)?([\w-]+\.)*(coupang\.com|coupa\.ng)(\/|$)/i.test(s.trim());

/**
 * 쿠팡 상품 화면을 통째로 복사(⌘A ⌘C)한 내용에서 상품 이름과 큰 사진 꺼내기.
 * 화면에는 추천 상품 사진도 많아서, 상품 제목(h1) 바로 앞에 있는 큰 사진을 고른다.
 */
export function parseCoupangPage(html: string): { image?: string; name?: string } | null {
  if (!html.includes("coupangcdn.com") || !/<h1[\s>]/i.test(html)) return null;
  const doc = new DOMParser().parseFromString(html, "text/html");
  const h1 = doc.querySelector("h1.product-title") ?? doc.querySelector("h1");
  if (!h1) return null;
  const size = (s: string) => Number(s.match(/\/thumbnails\/remote\/(\d+)x\d+/)?.[1] ?? 0);
  const imgs = [...doc.querySelectorAll("img[src]")]
    .filter((i) => i.compareDocumentPosition(h1) & Node.DOCUMENT_POSITION_FOLLOWING)
    .map((i) => ({ src: i.getAttribute("src")!, alt: i.getAttribute("alt") ?? "" }))
    .filter((i) => /coupangcdn\.com\/thumbnails\/remote\//.test(i.src));
  const pick = imgs.filter((i) => size(i.src) >= 230).pop() ?? imgs.filter((i) => size(i.src) && size(i.src) < 100)[0];
  const image = pick ? cleanUrl(pick.src.replace(/^\/\//, "https://").replace(/(\/thumbnails\/remote\/)\d+x\d+/, "$1640x640")) : "";
  const name = (h1.textContent ?? "").replace(/\s+/g, " ").trim().slice(0, 100);
  return image || name ? { ...(image && { image }), ...(name && { name }) } : null;
}

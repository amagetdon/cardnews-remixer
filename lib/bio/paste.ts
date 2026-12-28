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

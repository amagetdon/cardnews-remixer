/**
 * 카카오톡·인스타그램 같은 앱 안 브라우저 대응.
 * 구글은 앱 안 브라우저에서의 로그인을 막기 때문에(403 disallowed_useragent) 사파리·크롬으로 넘겨야 한다.
 */
export function isInAppBrowser(ua: string): boolean {
  return /KAKAOTALK|Instagram|FBAN|FBAV|FB_IAB|NAVER\(inapp|Line\/|Threads|Barcelona|DaumApps|; wv\)/i.test(ua);
}

/** 바깥 브라우저로 여는 주소. 그런 방법이 없는 앱(아이폰 인스타그램 등)이면 null */
export function externalBrowserUrl(ua: string, url: string): string | null {
  if (/KAKAOTALK/i.test(ua)) return `kakaotalk://web/openExternal?url=${encodeURIComponent(url)}`;
  if (/Line\//i.test(ua)) return `${url}${url.includes("?") ? "&" : "?"}openExternalBrowser=1`;
  if (/Android/i.test(ua) && isInAppBrowser(ua)) {
    return `intent://${url.replace(/^https?:\/\//, "")}#Intent;scheme=https;action=android.intent.action.VIEW;category=android.intent.category.BROWSABLE;S.browser_fallback_url=${encodeURIComponent(url)};end`;
  }
  return null;
}

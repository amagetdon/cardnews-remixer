"use client";

import { useSyncExternalStore } from "react";

/**
 * 화면 언어 (한국어 기본). 지금은 자동 DM 화면과 맨 위 메뉴만 영어를 지원한다.
 * 주소에 ?lang=en / ?lang=ko 를 붙이거나 자동 DM 화면의 'English' 버튼으로 바꾸면 이 브라우저에 기억된다.
 * (Meta 앱 검수용 영어 화면 녹화에 필요)
 */
export type Lang = "ko" | "en";
const KEY = "donjakga-lang";
const EVT = "donjakga-lang";

function read(): Lang {
  if (typeof window === "undefined") return "ko";
  const q = new URLSearchParams(window.location.search).get("lang");
  if (q === "en" || q === "ko") {
    try {
      localStorage.setItem(KEY, q);
    } catch {}
    return q;
  }
  try {
    return localStorage.getItem(KEY) === "en" ? "en" : "ko";
  } catch {
    return "ko";
  }
}

export function setLang(l: Lang) {
  try {
    localStorage.setItem(KEY, l);
  } catch {}
  window.dispatchEvent(new Event(EVT));
}

function subscribe(cb: () => void) {
  window.addEventListener(EVT, cb);
  window.addEventListener("storage", cb);
  return () => {
    window.removeEventListener(EVT, cb);
    window.removeEventListener("storage", cb);
  };
}

export function useLang(): Lang {
  return useSyncExternalStore(subscribe, read, () => "ko");
}

/** t("한국어", "English") — 고른 언어 쪽 글을 돌려준다 */
export function useT() {
  const lang = useLang();
  return (ko: string, en: string) => (lang === "en" ? en : ko);
}

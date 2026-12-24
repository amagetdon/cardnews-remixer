"use client";

import { useEffect } from "react";

/** 공개 페이지: 들어오면 방문 1, 링크·상품을 누르면 그 항목 클릭 1 (페이지를 떠나도 전송되게 sendBeacon) */
export default function BioTracker({ handle }: { handle: string }) {
  useEffect(() => {
    const send = (i: string) => {
      const body = JSON.stringify({ h: handle, i });
      try {
        if (navigator.sendBeacon?.("/api/bio/hit", new Blob([body], { type: "text/plain" }))) return;
      } catch {}
      void fetch("/api/bio/hit", { method: "POST", body, keepalive: true }).catch(() => {});
    };
    // 같은 사람이 새로고침을 여러 번 해도 30분에 한 번만 방문으로 센다
    const key = `bio-v-${handle}`;
    try {
      const last = Number(sessionStorage.getItem(key) ?? 0);
      if (Date.now() - last > 30 * 60 * 1000) {
        sessionStorage.setItem(key, String(Date.now()));
        send("");
      }
    } catch {
      send("");
    }
    const onClick = (e: MouseEvent) => {
      const a = (e.target as HTMLElement | null)?.closest<HTMLElement>("[data-bio-i]");
      if (a?.dataset.bioI) send(a.dataset.bioI);
    };
    document.addEventListener("click", onClick, true);
    return () => document.removeEventListener("click", onClick, true);
  }, [handle]);
  return null;
}

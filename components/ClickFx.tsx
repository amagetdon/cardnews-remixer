"use client";

import { useEffect } from "react";

const TARGETS = ".btn, .mode-btn, .account-btn, .theme-toggle, .hot-cat, .fav-btn, .fav-filter, .swatch, .layout-pick, .vp-item, .vp-card, .vt-steps button, .adm-switch, .bot-fab, .bot-links > *, .bot-chips > *, .bot-box form button, .seg button, .vv-tabs button";

/** 누르고 떼는 순간 파란 물결이 한 번 퍼진다 (모양은 app/motion.css 와 짝). 화면 요소는 건드리지 않고 애니메이션만 얹는다 */
export default function ClickFx() {
  useEffect(() => {
    const calm = window.matchMedia("(prefers-reduced-motion: reduce)");
    const on = (e: MouseEvent) => {
      if (calm.matches || !(e.target instanceof Element)) return;
      const el = e.target.closest<HTMLElement>(TARGETS);
      if (!el || el.closest(".bio-public") || (el as HTMLButtonElement).disabled) return;
      el.animate(
        [{ boxShadow: "0 0 0 0 rgba(43, 111, 255, 0.5)" }, { boxShadow: "0 0 0 12px rgba(43, 111, 255, 0)" }],
        { duration: 520, easing: "cubic-bezier(0.22, 1, 0.36, 1)" },
      );
    };
    document.addEventListener("click", on, true);
    return () => document.removeEventListener("click", on, true);
  }, []);
  return null;
}

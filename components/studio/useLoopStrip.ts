import { useEffect, type RefObject } from "react";

const SPEED = 45; // 저절로 흐르는 빠르기 (1초에 px)
const REST = 2500; // 손을 뗀 뒤 다시 흐르기까지 (ms)

/**
 * 끝없이 도는 가로 줄. 가만두면 왼쪽으로 흐르고, 손가락·터치패드로 밀거나 마우스로 끌거나 화살표로 넘길 수 있다.
 * 같은 묶음이 두 번 들어 있어야 한다: 한 묶음 길이만큼 건너뛰면 그림이 같아서 이음매가 안 보인다.
 */
export function useLoopStrip(ref: RefObject<HTMLDivElement | null>, ready: boolean) {
  useEffect(() => {
    const el = ref.current;
    if (!el || !ready) return;
    const calm = window.matchMedia("(prefers-reduced-motion: reduce)");
    const loop = () => el.scrollWidth / 2;
    let pos = el.scrollLeft; // iOS 는 scrollLeft 를 정수로 돌려줘서 소수 자리를 따로 들고 있는다
    let left = 0; // 화살표·끌기로 더 가야 할 거리
    let hover = false;
    let touching = false;
    let seen = true;
    let userAt = -REST;
    let drag: { x: number; t: number; v: number; moved: number } | null = null;
    let raf = 0;
    let last = performance.now();

    const put = (x: number) => {
      const h = loop();
      const max = el.scrollWidth - el.clientWidth;
      pos = x;
      if (h > el.clientWidth) {
        while (pos < 1) pos += h;
        while (pos > max - 1) pos -= h;
      }
      el.scrollLeft = pos;
    };
    const frame = (now: number) => {
      const dt = Math.min(now - last, 50);
      last = now;
      if (Math.abs(left) > 0.5) {
        const d = left * (1 - Math.exp(-dt / 110));
        left -= d;
        put(pos + d);
      } else if (!drag && !touching) {
        left = 0;
        const idle = now - userAt > REST;
        if (idle && !hover && seen && !calm.matches && !el.matches(":has(:focus-visible)")) put(pos + (SPEED * dt) / 1000);
        else pos = el.scrollLeft; // 터치패드·손가락으로 민 자리를 따라간다
      }
      raf = requestAnimationFrame(frame);
    };
    // 손가락으로 끝까지 밀어도 이어지게
    const onScroll = () => {
      if (Math.abs(el.scrollLeft - pos) < 2) return;
      userAt = performance.now();
      const max = el.scrollWidth - el.clientWidth;
      if (loop() > el.clientWidth && (el.scrollLeft < 1 || el.scrollLeft > max - 1)) put(el.scrollLeft);
      else pos = el.scrollLeft;
    };
    const step = (e: Event) => {
      const card = el.querySelector<HTMLElement>(".strip-card");
      const w = card ? card.offsetWidth + 14 : 226;
      const n = Math.max(1, Math.floor((el.clientWidth * 0.6) / w));
      userAt = performance.now();
      left += (e as CustomEvent<number>).detail * n * w;
      if (calm.matches) {
        put(pos + left);
        left = 0;
      }
    };
    const enter = (e: PointerEvent) => e.pointerType === "mouse" && (hover = true);
    const leave = () => (hover = false);
    const down = (e: PointerEvent) => {
      if (e.pointerType !== "mouse" || e.button !== 0 || !el.contains(e.target as Node)) return;
      left = 0;
      drag = { x: e.clientX, t: performance.now(), v: 0, moved: 0 };
    };
    const move = (e: PointerEvent) => {
      if (!drag) return;
      const now = performance.now();
      const dx = drag.x - e.clientX;
      drag.v = 0.7 * (dx / Math.max(1, now - drag.t)) + 0.3 * drag.v;
      drag.x = e.clientX;
      drag.t = now;
      drag.moved += Math.abs(dx);
      if (drag.moved > 5) el.classList.add("dragging");
      put(pos + dx);
    };
    const up = () => {
      if (!drag) return;
      if (drag.moved > 5) {
        const v = performance.now() - drag.t < 60 ? drag.v : 0;
        left = v * 260;
        // 끌고 나서 놓은 것은 '누르기'가 아니다
        const eat = (e: Event) => (e.preventDefault(), e.stopPropagation());
        el.addEventListener("click", eat, true);
        setTimeout(() => (el.removeEventListener("click", eat, true), el.classList.remove("dragging")), 30);
      }
      userAt = performance.now();
      drag = null;
    };
    const touch = (on: boolean) => () => {
      touching = on;
      left = 0;
      userAt = performance.now();
    };
    const t1 = touch(true);
    const t0 = touch(false);
    const wrap = el.parentElement!;
    const io = new IntersectionObserver(([x]) => (seen = x.isIntersecting));
    io.observe(el);
    wrap.addEventListener("pointerenter", enter);
    wrap.addEventListener("pointerleave", leave);
    wrap.addEventListener("strip-step", step);
    el.addEventListener("scroll", onScroll, { passive: true });
    el.addEventListener("pointerdown", down);
    window.addEventListener("pointermove", move);
    window.addEventListener("pointerup", up);
    el.addEventListener("touchstart", t1, { passive: true });
    el.addEventListener("touchend", t0);
    el.addEventListener("touchcancel", t0);
    raf = requestAnimationFrame(frame);
    return () => {
      cancelAnimationFrame(raf);
      io.disconnect();
      wrap.removeEventListener("pointerenter", enter);
      wrap.removeEventListener("pointerleave", leave);
      wrap.removeEventListener("strip-step", step);
      el.removeEventListener("scroll", onScroll);
      el.removeEventListener("pointerdown", down);
      window.removeEventListener("pointermove", move);
      window.removeEventListener("pointerup", up);
      el.removeEventListener("touchstart", t1);
      el.removeEventListener("touchend", t0);
      el.removeEventListener("touchcancel", t0);
    };
  }, [ref, ready]);
}

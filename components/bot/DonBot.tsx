"use client";

import { usePathname, useRouter } from "next/navigation";
import { useEffect, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { DIRTY_ATTR } from "@/components/SiteNav";
import { FAQS, PAGES, suggestFor, type Faq, type PageId } from "@/lib/bot/guide";
import { supabaseBrowser } from "@/lib/supabase/client";
import "./bot.css";

type Msg = { role: "user" | "bot"; text: string; note?: string; links?: PageId[]; more?: string[] };
const KEEP = "donbot.chat";
const FACE = "/bot/don.webp";

/** 돈어시 — 로그인한 사람에게만 화면 맨 위 메뉴 줄 오른쪽에 늘 보이는 도우미. 화면을 옮겨도 대화가 이어진다 (이 탭 안에서만 기억) */
export default function DonBot({ demo }: { demo: boolean }) {
  const sb = supabaseBrowser();
  const path = usePathname() || "/";
  const router = useRouter();
  const [user, setUser] = useState<string | null>(null);
  const [open, setOpen] = useState(false);
  const [msgs, setMsgs] = useState<Msg[]>([]);
  const [text, setText] = useState("");
  const [busy, setBusy] = useState(false);
  const log = useRef<HTMLDivElement>(null);
  const input = useRef<HTMLTextAreaElement>(null);
  const fab = useRef<HTMLButtonElement>(null);

  useEffect(() => {
    if (!sb) return setUser(demo ? "demo" : null);
    sb.auth.getUser().then(({ data }) => setUser(data.user?.id ?? null));
    const { data } = sb.auth.onAuthStateChange((_e, s) => setUser(s?.user?.id ?? null));
    return () => data.subscription.unsubscribe();
  }, [sb, demo]);

  // 대화는 이 탭에서만, 그 사람 것만 이어 간다
  useEffect(() => {
    if (!user) {
      setOpen(false);
      setMsgs([]);
      return;
    }
    try {
      const d = JSON.parse(sessionStorage.getItem(KEEP) || "null");
      setMsgs(d?.user === user && Array.isArray(d.msgs) ? d.msgs : []);
    } catch {
      setMsgs([]);
    }
  }, [user]);
  useEffect(() => {
    if (user && msgs.length) sessionStorage.setItem(KEEP, JSON.stringify({ user, msgs: msgs.slice(-30) }));
  }, [user, msgs]);
  useEffect(() => {
    log.current?.scrollTo({ top: log.current.scrollHeight });
  }, [msgs, busy, open]);
  useEffect(() => {
    if (open && window.matchMedia("(min-width: 641px)").matches) input.current?.focus();
  }, [open]);

  // 방문자에게 보이는 공개 페이지(/p/아이디)에는 안 띄운다
  if (!user || path.startsWith("/p/")) return null;

  const close = () => {
    setOpen(false);
    fab.current?.focus();
  };
  const pick = (f: Faq) => setMsgs((m) => [...m, { role: "user", text: f.q }, { role: "bot", text: f.a, links: f.links }]);
  const ask = async () => {
    const q = text.trim();
    if (!q || busy) return;
    const next: Msg[] = [...msgs, { role: "user", text: q }];
    setMsgs(next);
    setText("");
    setBusy(true);
    try {
      const res = await fetch("/api/bot", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ path, messages: next.slice(-8).map(({ role, text }) => ({ role, text })) }) });
      const d = await res.json().catch(() => ({}));
      setMsgs((m) => [...m, res.ok ? { role: "bot", text: d.answer, note: d.note, links: d.links, more: d.more } : { role: "bot", text: d.error || "잠시 문제가 생겼어요. 다시 보내 주세요." }]);
    } catch {
      setMsgs((m) => [...m, { role: "bot", text: "인터넷 연결이 끊긴 것 같아요. 잠시 뒤 다시 보내 주세요." }]);
    } finally {
      setBusy(false);
    }
  };
  const go = (href: string) => {
    if (href.split("#")[0] === path) {
      const el = href.includes("#") ? document.getElementById(href.split("#")[1]) : null;
      if (el) el.scrollIntoView({ behavior: "smooth" });
      else window.scrollTo({ top: 0, behavior: "smooth" });
    } else {
      if (document.body.hasAttribute(DIRTY_ATTR) && !window.confirm("다른 화면으로 가면 지금 만들던 콘텐츠가 사라져요. 이동할까요?")) return;
      router.push(href);
    }
    if (window.matchMedia("(max-width: 640px)").matches) setOpen(false); // 폰은 창이 화면을 가리므로 접는다
  };
  const chips = (list: Faq[]) => (
    <div className="bot-chips">
      {list.map((f) => (
        <button key={f.id} type="button" onClick={() => pick(f)}>{f.q}</button>
      ))}
    </div>
  );
  const face = (size: number) => (
    // eslint-disable-next-line @next/next/no-img-element
    <img src={FACE} alt="" width={size} height={size} />
  );

  return (
    <div className="bot" onKeyDown={(e) => e.key === "Escape" && open && close()}>
      {/* 메뉴 줄 안에 두면 폰에서 화면 아래로 못 펼쳐서, 창은 body 에 붙인다 */}
      {open && createPortal(
        <section className="bot-box" role="dialog" aria-label="돈어시">
          <header>
            {face(44)}
            <div>
              <b>돈어시</b>
              <small>막히는 게 있으면 뭐든 물어보세요</small>
            </div>
            {msgs.length > 0 && <button type="button" className="bot-new" onClick={() => { setMsgs([]); sessionStorage.removeItem(KEEP); }}>새 대화</button>}
            <button type="button" className="bot-x" aria-label="돈어시 닫기" onClick={close}>✕</button>
          </header>
          <div className="bot-log" ref={log} aria-live="polite">
            <div className="bot-msg">안녕하세요, 돈어시예요. 하는 법을 알려 드리고 필요한 화면으로 바로 보내 드릴게요.</div>
            {!msgs.length && chips(suggestFor(path))}
            {msgs.map((m, i) => (
              <div key={i} className={m.role === "user" ? "bot-turn me" : "bot-turn"}>
                <div className="bot-msg">{m.text}</div>
                {m.note && <p className="bot-note">{m.note}</p>}
                {!!m.links?.length && (
                  <div className="bot-links">
                    {m.links.filter((id) => PAGES[id]).map((id) =>
                      PAGES[id].href.startsWith("http") ? (
                        <a key={id} href={PAGES[id].href} target="_blank" rel="noopener noreferrer">{PAGES[id].label} ↗</a>
                      ) : (
                        <button key={id} type="button" onClick={() => go(PAGES[id].href)}>{PAGES[id].label} →</button>
                      ),
                    )}
                  </div>
                )}
                {i === msgs.length - 1 && !!m.more?.length && chips(FAQS.filter((f) => m.more!.includes(f.id)))}
              </div>
            ))}
            {busy && <div className="bot-msg bot-dots" aria-label="답을 쓰는 중"><i /><i /><i /></div>}
          </div>
          <form onSubmit={(e) => { e.preventDefault(); void ask(); }}>
            <textarea
              ref={input}
              rows={1}
              value={text}
              maxLength={500}
              placeholder="예: 영상이 안 만들어져요"
              aria-label="돈어시에게 물어보기"
              onChange={(e) => setText(e.target.value)}
              onKeyDown={(e) => {
                if (e.key === "Enter" && !e.shiftKey && !e.nativeEvent.isComposing) {
                  e.preventDefault();
                  void ask();
                }
              }}
            />
            <button type="submit" disabled={busy || !text.trim()}>보내기</button>
          </form>
        </section>,
        document.body,
      )}
      <button ref={fab} type="button" className="bot-fab" aria-label={open ? "돈어시 닫기" : "돈어시 열기"} aria-expanded={open} onClick={() => setOpen(!open)}>
        {face(34)}
        <span>돈어시</span>
      </button>
    </div>
  );
}

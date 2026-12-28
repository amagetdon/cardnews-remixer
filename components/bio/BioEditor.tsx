"use client";

/* eslint-disable @next/next/no-img-element */
import { useCallback, useEffect, useMemo, useRef, useState, type ReactNode } from "react";
import QRCode from "qrcode";
import BioView from "./BioView";
import {
  DISCLOSURES,
  FONTS,
  PLATFORMS,
  PRESETS,
  emptyContent,
  guessPlatform,
  handleProblem,
  newId,
  shareMeta,
  type BioPage,
  type Block,
  type Content,
  type Theme,
} from "@/lib/bio/types";
import { isCoupang, isImageUrl, parseCoupangPage, parseProductCode } from "@/lib/bio/paste";

type Load = { kind: "loading" } | { kind: "error"; status: number; message: string } | { kind: "new" } | { kind: "ready" };
type Section = "content" | "design" | "share" | "stats";
type SaveState = "saved" | "dirty" | "saving" | "error";
type Stats = { totalViews: number; days: { day: string; views: number; clicks: number }[]; clicks: Record<string, number> };

/** 사진을 폰에서 고르면 화면에서 먼저 줄여서(긴 변 900px) 올린다 */
async function shrink(file: File, max = 900): Promise<Blob> {
  if (file.type === "image/gif") return file;
  const bmp = await createImageBitmap(file);
  const scale = Math.min(1, max / Math.max(bmp.width, bmp.height));
  const cv = document.createElement("canvas");
  cv.width = Math.round(bmp.width * scale);
  cv.height = Math.round(bmp.height * scale);
  cv.getContext("2d")!.drawImage(bmp, 0, 0, cv.width, cv.height);
  return await new Promise<Blob>((ok, no) => cv.toBlob((b) => (b ? ok(b) : no(new Error("사진을 줄이지 못했어요."))), "image/jpeg", 0.86));
}

async function uploadFile(file: File): Promise<string> {
  const fd = new FormData();
  fd.append("file", await shrink(file), "photo.jpg");
  const res = await fetch("/api/bio/upload", { method: "POST", body: fd });
  const d = (await res.json().catch(() => ({}))) as { url?: string; error?: string };
  if (!res.ok || !d.url) throw new Error(d.error ?? "사진을 올리지 못했어요.");
  return d.url;
}

export default function BioEditor() {
  const [load, setLoad] = useState<Load>({ kind: "loading" });
  const [page, setPage] = useState<BioPage | null>(null);
  const [handle, setHandle] = useState("");
  const [content, setContent] = useState<Content>(emptyContent);
  const [published, setPublished] = useState(true);
  const [save, setSave] = useState<SaveState>("saved");
  const [saveError, setSaveError] = useState("");
  const [section, setSection] = useState<Section>("content");
  const [mobileView, setMobileView] = useState<"edit" | "preview">("edit");
  const [toast, setToast] = useState("");
  const [origin, setOrigin] = useState("");
  const timer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const latest = useRef({ handle, content, published });
  latest.current = { handle, content, published };

  useEffect(() => setOrigin(window.location.origin), []);

  useEffect(() => {
    fetch("/api/bio")
      .then(async (r) => {
        const d = (await r.json().catch(() => ({}))) as { page?: BioPage | null; error?: string };
        if (!r.ok) return setLoad({ kind: "error", status: r.status, message: d.error ?? "불러오지 못했어요." });
        if (!d.page) return setLoad({ kind: "new" });
        setPage(d.page);
        setHandle(d.page.handle);
        setContent(d.page.content);
        setPublished(d.page.published);
        setLoad({ kind: "ready" });
      })
      .catch(() => setLoad({ kind: "error", status: 0, message: "인터넷 연결을 확인해 주세요." }));
  }, []);

  const flash = (m: string) => {
    setToast(m);
    setTimeout(() => setToast(""), 2200);
  };

  const doSave = useCallback(async (): Promise<boolean> => {
    if (timer.current) clearTimeout(timer.current);
    setSave("saving");
    const res = await fetch("/api/bio", {
      method: "PUT",
      headers: { "content-type": "application/json" },
      body: JSON.stringify(latest.current),
    }).catch(() => null);
    const d = (await res?.json().catch(() => ({}))) as { page?: BioPage; error?: string } | undefined;
    if (!res?.ok || !d?.page) {
      setSave("error");
      setSaveError(d?.error ?? "저장하지 못했어요. 인터넷 연결을 확인해 주세요.");
      return false;
    }
    setPage(d.page);
    setSave((s) => (s === "saving" ? "saved" : s));
    setSaveError("");
    return true;
  }, []);

  // 고칠 때마다 1.2초 뒤 자동 저장
  const touch = useCallback(() => {
    setSave("dirty");
    if (timer.current) clearTimeout(timer.current);
    timer.current = setTimeout(() => void doSave(), 1200);
  }, [doSave]);

  // 저장 안 된 채로 나가려 하면 한 번 묻는다
  useEffect(() => {
    const warn = (e: BeforeUnloadEvent) => {
      if (save === "dirty" || save === "saving") e.preventDefault();
    };
    window.addEventListener("beforeunload", warn);
    return () => window.removeEventListener("beforeunload", warn);
  }, [save]);

  const update = (fn: (c: Content) => Content) => {
    setContent((c) => fn(structuredClone(c)));
    touch();
  };
  const setTheme = (patch: Partial<Theme>) => update((c) => ({ ...c, theme: { ...c.theme, ...patch } }));

  const publicUrl = page ? `${origin}/@${page.handle}` : "";

  if (load.kind === "loading")
    return (
      <div className="loading">
        <div className="spinner" />
        <p className="muted">내 페이지를 불러오는 중…</p>
      </div>
    );
  if (load.kind === "error")
    return (
      <div className="card bio-gate">
        <h1>내 페이지</h1>
        <p className="notice notice-error">{load.message}</p>
        {load.status === 401 && (
          <a className="btn btn-primary btn-huge" href="/login?next=/bio">
            로그인하러 가기
          </a>
        )}
        {load.status === 403 && (
          <a className="btn btn-primary btn-huge" href="/mypage">
            마이페이지에서 코드 넣기
          </a>
        )}
      </div>
    );
  if (load.kind === "new")
    return (
      <Onboarding
        onCreate={async (h, name) => {
          const c = emptyContent();
          c.profile.name = name;
          const res = await fetch("/api/bio", { method: "PUT", headers: { "content-type": "application/json" }, body: JSON.stringify({ handle: h, content: c, published: true }) });
          const d = (await res.json().catch(() => ({}))) as { page?: BioPage; error?: string };
          if (!res.ok || !d.page) throw new Error(d.error ?? "만들지 못했어요.");
          setPage(d.page);
          setHandle(d.page.handle);
          setContent(d.page.content);
          setLoad({ kind: "ready" });
        }}
      />
    );

  return (
    <div className="bio-editor">
      <div className="bio-topbar card">
        <div className="bio-url">
          <span className="field-label">내 페이지 주소 (인스타 프로필·자동 DM에 넣으세요)</span>
          <div className="bio-url-row">
            <code>{publicUrl || "…"}</code>
            <button
              type="button"
              className="btn btn-primary btn-sm"
              onClick={() => {
                void navigator.clipboard.writeText(publicUrl).then(() => flash("주소를 복사했어요! 인스타 프로필에 붙여 넣으세요."));
              }}
            >
              주소 복사
            </button>
            <button
              type="button"
              className="btn btn-secondary btn-sm"
              onClick={async () => {
                if (save !== "saved" && !(await doSave())) return;
                window.open(`/@${page!.handle}`, "_blank", "noopener");
              }}
            >
              방문자 화면으로 보기
            </button>
          </div>
        </div>
        <SaveBadge state={save} error={saveError} onRetry={() => void doSave()} />
      </div>

      <div className="seg seg-big bio-mobile-switch" role="tablist">
        <button className={mobileView === "edit" ? "on" : ""} onClick={() => setMobileView("edit")}>
          ✏️ 편집하기
        </button>
        <button className={mobileView === "preview" ? "on" : ""} onClick={() => setMobileView("preview")}>
          👀 미리보기
        </button>
      </div>

      <div className={`bio-split show-${mobileView}`}>
        <div className="bio-edit-col">
          <nav className="tabs bio-tabs" aria-label="편집 메뉴">
            {(
              [
                ["content", "내용"],
                ["design", "꾸미기"],
                ["share", "공유"],
                ["stats", "통계"],
              ] as const
            ).map(([k, l]) => (
              <button key={k} className={`tab${section === k ? " on" : ""}`} onClick={() => setSection(k)}>
                {l}
              </button>
            ))}
          </nav>

          {section === "content" && <ContentPanel content={content} update={update} flash={flash} />}
          {section === "design" && <DesignPanel content={content} setTheme={setTheme} flash={flash} />}
          {section === "share" && (
            <SharePanel
              page={page!}
              content={content}
              saveHandle={async (h) => {
                const before = latest.current.handle;
                latest.current = { ...latest.current, handle: h };
                const ok = await doSave();
                if (ok) {
                  setHandle(h);
                  flash("주소를 바꿨어요. 인스타 프로필 링크도 꼭 새 주소로 바꿔 주세요!");
                } else latest.current = { ...latest.current, handle: before };
                return ok;
              }}
              published={published}
              setPublished={(v) => {
                setPublished(v);
                touch();
              }}
              publicUrl={publicUrl}
              origin={origin}
              dirty={save !== "saved"}
              flash={flash}
            />
          )}
          {section === "stats" && <StatsPanel content={content} />}
        </div>

        <div className="bio-preview-col">
          <PhoneFrame>
            <BioView content={content} handle={handle || "my.page"} preview />
          </PhoneFrame>
          <p className="muted small center">수정하면 바로 여기 보여요 · 실제 방문자 화면과 같아요</p>
        </div>
      </div>

      {toast && <div className="bio-toast" role="status">{toast}</div>}
    </div>
  );
}

/* ───────────── 처음: 아이디 정하기 ───────────── */

function Onboarding({ onCreate }: { onCreate: (handle: string, name: string) => Promise<void> }) {
  const [h, setH] = useState("");
  const [name, setName] = useState("");
  const [check, setCheck] = useState<{ ok: boolean; message: string } | null>(null);
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState("");

  useEffect(() => {
    if (!h) return setCheck(null);
    const local = handleProblem(h);
    if (local) return setCheck({ ok: false, message: local });
    setCheck(null);
    const t = setTimeout(() => {
      fetch(`/api/bio/handle?h=${encodeURIComponent(h)}`)
        .then((r) => r.json())
        .then((d: { ok: boolean; message: string }) => setCheck(d))
        .catch(() => {});
    }, 400);
    return () => clearTimeout(t);
  }, [h]);

  return (
    <div className="card bio-gate">
      <span className="eyebrow">내 페이지 만들기 · 1분이면 끝나요</span>
      <h1>나만의 링크 페이지를 만들어요</h1>
      <p className="lead">인스타 프로필에 주소 하나만 걸어 두면, 내 추천 상품과 링크를 한 번에 보여 줄 수 있어요.</p>
      <div className="stack">
        <div>
          <label className="field-label" htmlFor="bio-h">
            ① 페이지 주소에 쓸 아이디 (영어 소문자·숫자·점·밑줄)
          </label>
          <div className="bio-handle-input">
            <span>@</span>
            <input
              id="bio-h"
              type="text"
              inputMode="url"
              autoCapitalize="none"
              autoCorrect="off"
              spellCheck={false}
              placeholder="예: zipkok_mom"
              value={h}
              maxLength={30}
              onChange={(e) => setH(e.target.value.toLowerCase().replace(/\s/g, ""))}
            />
          </div>
          {check && <p className={`small ${check.ok ? "bio-ok" : "bio-bad"}`}>{check.ok ? "✓ " : "✗ "}{check.message}</p>}
          <p className="muted small">인스타 아이디와 똑같이 하면 기억하기 쉬워요.</p>
        </div>
        <div>
          <label className="field-label" htmlFor="bio-n">
            ② 페이지에 보일 이름
          </label>
          <input id="bio-n" type="text" placeholder="예: 집콕맘의 육아템" value={name} maxLength={40} onChange={(e) => setName(e.target.value)} />
        </div>
        {err && <p className="notice notice-error">{err}</p>}
        <button
          className="btn btn-primary btn-huge"
          disabled={!check?.ok || busy}
          onClick={async () => {
            setBusy(true);
            setErr("");
            try {
              await onCreate(h, name.trim());
            } catch (e) {
              setErr((e as Error).message);
            } finally {
              setBusy(false);
            }
          }}
        >
          {busy ? "만드는 중…" : "내 페이지 만들기"}
        </button>
      </div>
    </div>
  );
}

/* ───────────── 내용: 프로필·광고 표시·링크·상품 ───────────── */

function ContentPanel({ content: c, update, flash }: { content: Content; update: (fn: (c: Content) => Content) => void; flash: (m: string) => void }) {
  const [open, setOpen] = useState<string | null>(null);

  const add = (b: Block) => {
    // 가장 최근에 넣은 것이 위로: 같은 종류(상품·링크)가 있으면 그 맨 앞, 없으면 맨 위 (위쪽 소제목·구분선과 떨어지지 않게)
    update((c) => {
      const first = b.type === "product" || b.type === "link" ? c.blocks.findIndex((x) => x.type === b.type) : -1;
      const at = Math.max(0, first);
      return { ...c, blocks: [...c.blocks.slice(0, at), b, ...c.blocks.slice(at)] };
    });
    setOpen(b.id);
    setTimeout(() => document.getElementById(`blk-${b.id}`)?.scrollIntoView({ behavior: "smooth", block: "center" }), 50);
  };
  const patch = (id: string, p: Partial<Block>) => update((c) => ({ ...c, blocks: c.blocks.map((b) => (b.id === id ? ({ ...b, ...p } as Block) : b)) }));
  const move = (i: number, d: -1 | 1) =>
    update((c) => {
      const j = i + d;
      if (j < 0 || j >= c.blocks.length) return c;
      const arr = [...c.blocks];
      [arr[i], arr[j]] = [arr[j], arr[i]];
      return { ...c, blocks: arr };
    });
  // 확인 창 대신 바로 지우고 '되돌리기'를 보여 준다 (확인 창은 떠 있는 동안 화면 전체가 멈춘다)
  const [undo, setUndo] = useState<{ b: Block; i: number } | null>(null);
  const undoTimer = useRef<ReturnType<typeof setTimeout> | null>(null);
  useEffect(() => () => void (undoTimer.current && clearTimeout(undoTimer.current)), []);
  const remove = (id: string) => {
    const i = c.blocks.findIndex((b) => b.id === id);
    if (i < 0) return;
    setUndo({ b: c.blocks[i], i });
    if (undoTimer.current) clearTimeout(undoTimer.current);
    undoTimer.current = setTimeout(() => setUndo(null), 10_000);
    update((c) => ({ ...c, blocks: c.blocks.filter((b) => b.id !== id) }));
  };
  const restore = () => {
    if (!undo) return;
    if (undoTimer.current) clearTimeout(undoTimer.current);
    update((c) => (c.blocks.some((b) => b.id === undo.b.id) ? c : { ...c, blocks: [...c.blocks.slice(0, undo.i), undo.b, ...c.blocks.slice(undo.i)] }));
    setUndo(null);
  };

  return (
    <div className="stack">
      {undo && (
        <div className="bio-toast bio-undo" role="status">
          <span>‘{summary(undo.b).slice(0, 20)}’ 지웠어요</span>
          <button type="button" onClick={restore}>
            되돌리기
          </button>
        </div>
      )}
      <section className="card bio-section">
        <h2>👤 프로필</h2>
        <div className="bio-profile-edit">
          <ImageField
            value={c.profile.avatar}
            round
            label="프로필 사진"
            onChange={(v) => update((c) => ({ ...c, profile: { ...c.profile, avatar: v } }))}
            flash={flash}
          />
          <div className="stack" style={{ flex: 1, gap: 10 }}>
            <div>
              <label className="field-label">이름</label>
              <input type="text" value={c.profile.name} maxLength={40} placeholder="예: 집콕맘의 육아템" onChange={(e) => update((c) => ({ ...c, profile: { ...c.profile, name: e.target.value } }))} />
            </div>
            <div>
              <label className="field-label">한 줄 소개</label>
              <textarea rows={2} style={{ minHeight: 70 }} value={c.profile.bio} maxLength={160} placeholder="예: 두 아이 엄마가 직접 써 본 육아템만 모았어요" onChange={(e) => update((c) => ({ ...c, profile: { ...c.profile, bio: e.target.value } }))} />
            </div>
          </div>
        </div>
      </section>

      <section className="card bio-section">
        <h2>📢 광고 표시 문구</h2>
        <p className="muted small">제휴 링크(쿠팡 파트너스 등)를 올리면 페이지 맨 위에 꼭 알려야 해요. 켜 두는 걸 권해요.</p>
        <label className="toggle">
          <input type="checkbox" checked={c.disclosure.on} onChange={(e) => update((c) => ({ ...c, disclosure: { ...c.disclosure, on: e.target.checked } }))} />
          페이지 맨 위에 광고 문구 보이기
        </label>
        {c.disclosure.on && (
          <>
            <div className="seg seg-wrap" style={{ marginTop: 12 }}>
              {DISCLOSURES.map((d) => (
                <button key={d.id} className={c.disclosure.kind === d.id ? "on" : ""} onClick={() => update((c) => ({ ...c, disclosure: { ...c.disclosure, kind: d.id, text: d.id === "custom" && !c.disclosure.text ? DISCLOSURES[0].text : c.disclosure.text } }))}>
                  {d.label}
                </button>
              ))}
            </div>
            {c.disclosure.kind === "custom" ? (
              <textarea rows={3} style={{ marginTop: 10, minHeight: 80 }} maxLength={200} value={c.disclosure.text} onChange={(e) => update((c) => ({ ...c, disclosure: { ...c.disclosure, text: e.target.value } }))} />
            ) : (
              <p className="bio-disc-preview">{DISCLOSURES.find((d) => d.id === c.disclosure.kind)?.text}</p>
            )}
          </>
        )}
      </section>

      <section className="card bio-section">
        <h2>🔗 링크 · 🛍️ 상품</h2>
        <p className="muted small">새로 넣은 상품·링크가 앞에 보여요. 위아래 화살표로 순서를 바꿀 수 있어요. 붙어 있는 상품끼리는 한 묶음으로 보여요.</p>
        <div className="bio-add-row">
          <button className="btn btn-primary" onClick={() => add({ id: newId(), type: "product", hidden: false, name: "", image: "", price: "", url: "", platform: "coupang", desc: "" })}>
            + 상품 넣기
          </button>
          <button className="btn btn-primary" onClick={() => add({ id: newId(), type: "link", hidden: false, title: "", url: "", thumb: "" })}>
            + 링크 넣기
          </button>
        </div>
        <div className="bio-add-row small-row">
          <button className="btn btn-secondary btn-sm" onClick={() => add({ id: newId(), type: "header", hidden: false, text: "" })}>
            + 소제목
          </button>
          <button className="btn btn-secondary btn-sm" onClick={() => add({ id: newId(), type: "text", hidden: false, text: "", align: "center" })}>
            + 글
          </button>
          <button className="btn btn-secondary btn-sm" onClick={() => add({ id: newId(), type: "divider", hidden: false, style: "line" })}>
            + 구분선
          </button>
        </div>

        {c.blocks.length === 0 && <p className="bio-empty-hint">아직 아무것도 없어요. 위의 <b>+ 상품 넣기</b>를 눌러 보세요!</p>}

        <ol className="bio-items">
          {c.blocks.map((b, i) => (
            <li key={b.id} id={`blk-${b.id}`} className={`bio-item${b.hidden ? " is-hidden" : ""}${open === b.id ? " is-open" : ""}`}>
              <div className="bio-item-head">
                <div className="bio-move">
                  <button aria-label="위로" disabled={i === 0} onClick={() => move(i, -1)}>
                    ▲
                  </button>
                  <button aria-label="아래로" disabled={i === c.blocks.length - 1} onClick={() => move(i, 1)}>
                    ▼
                  </button>
                </div>
                <button className="bio-item-title" onClick={() => setOpen(open === b.id ? null : b.id)}>
                  <span className="bio-kind">{KIND[b.type]}</span>
                  <span className="bio-item-name">{summary(b)}</span>
                  {b.hidden && <span className="bio-hidden-tag">숨김</span>}
                </button>
                <button className="btn btn-secondary btn-sm" onClick={() => patch(b.id, { hidden: !b.hidden })}>
                  {b.hidden ? "보이기" : "숨기기"}
                </button>
                <button className="btn btn-secondary btn-sm bio-del" onClick={() => remove(b.id)} aria-label="지우기">
                  지우기
                </button>
              </div>
              {open === b.id && (
                <div className="bio-item-body">
                  <BlockFields b={b} patch={(p) => patch(b.id, p)} flash={flash} />
                  <button className="btn btn-ok btn-block" onClick={() => setOpen(null)}>
                    다 했어요
                  </button>
                </div>
              )}
            </li>
          ))}
        </ol>
      </section>
    </div>
  );
}

const modKey = () => (typeof navigator !== "undefined" && /Mac/i.test(navigator.platform) ? "⌘" : "Ctrl");

const KIND: Record<Block["type"], string> = { link: "링크", product: "상품", text: "글", divider: "구분선", header: "소제목" };

function summary(b: Block): string {
  if (b.type === "link") return b.title || b.url || "(제목·주소를 넣어 주세요)";
  if (b.type === "product") return b.name || b.url || "(상품 링크를 넣어 주세요)";
  if (b.type === "text" || b.type === "header") return b.text || "(내용을 적어 주세요)";
  return b.style === "dots" ? "점선" : b.style === "space" ? "빈 칸" : "실선";
}

function BlockFields({ b, patch, flash }: { b: Block; patch: (p: Partial<Block>) => void; flash: (m: string) => void }) {
  const [busy, setBusy] = useState(false);
  const [hint, setHint] = useState("");

  const autofill = async (link: string, quiet = false) => {
    if (!link.trim()) return quiet ? undefined : setHint("먼저 상품 링크를 붙여 넣어 주세요.");
    // 쿠팡은 상품 정보를 읽지 못하게 막아 둔다 — 헛걸음하지 않고 되는 방법을 바로 알려 준다
    if (isCoupang(link)) {
      if (b.type === "product") return patch({ platform: "coupang" }); // 아래 '쿠팡 사진 넣기' 상자가 안내한다
      return setHint("쿠팡은 정보를 자동으로 못 가져와요. 직접 적어 주세요.");
    }
    setBusy(true);
    setHint("");
    try {
      const res = await fetch("/api/bio/fetch-link", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ url: link }) });
      const d = (await res.json()) as { found?: boolean; title?: string; image?: string; price?: string; desc?: string; platform?: string; error?: string };
      if (!res.ok) throw new Error(d.error);
      if (b.type === "product") {
        const p: Partial<Block> = { platform: (d.platform as "etc") ?? guessPlatform(link) };
        if (d.title && !b.name) Object.assign(p, { name: d.title });
        if (d.image && !b.image) Object.assign(p, { image: d.image });
        if (d.price && !b.price) Object.assign(p, { price: d.price });
        patch(p);
      } else if (b.type === "link") {
        const p: Partial<Block> = {};
        if (d.title && !b.title) Object.assign(p, { title: d.title.slice(0, 80) });
        if (d.image && !b.thumb) Object.assign(p, { thumb: d.image });
        patch(p);
      }
      if (d.found) flash("링크에서 정보를 가져왔어요. 맞는지 한 번 봐 주세요.");
      else setHint("이 쇼핑몰은 정보를 자동으로 못 가져와요. 이름과 사진을 직접 넣어 주세요. (쿠팡은 자주 막혀요)");
    } catch (e) {
      setHint((e as Error).message || "정보를 가져오지 못했어요. 직접 넣어 주세요.");
    } finally {
      setBusy(false);
    }
  };

  // 복사한 것(쿠팡 화면 통째 · 파트너스 이미지 코드 · 사진 · 사진 주소)을 알아보고 채운다. 넣었으면 true
  const take = async ({ html, text, file }: { html: string; text: string; file: Blob | null }): Promise<boolean> => {
    if (b.type !== "product") return false;
    const page = parseCoupangPage(html);
    const code = page ? null : parseProductCode(text);
    if (page) {
      patch({ platform: "coupang", ...(page.image && { image: page.image }), ...(page.name && !b.name && { name: page.name }) } as Partial<Block>);
      flash(page.image ? "사진과 이름을 넣었어요." : "이름을 넣었어요. 사진은 못 찾았어요.");
    } else if (code) {
      patch({ ...(code.url && { url: code.url, platform: guessPlatform(code.url) }), ...(code.image && { image: code.image }), ...(code.name && !b.name && { name: code.name }) } as Partial<Block>);
      flash(code.image ? "링크와 사진을 넣었어요." : "링크를 넣었어요.");
    } else if (file) {
      setBusy(true);
      try {
        patch({ image: await uploadFile(new File([file], "photo.png", { type: file.type })) });
        flash("복사한 사진을 넣었어요.");
      } catch (err) {
        flash((err as Error).message);
      } finally {
        setBusy(false);
      }
    } else if (isImageUrl(text)) {
      patch({ image: text });
      flash("사진을 넣었어요.");
    } else return false;
    setHint("");
    return true;
  };
  const pasteProduct = (e: Pick<ClipboardEvent, "clipboardData" | "preventDefault">) => {
    const d = e.clipboardData;
    if (b.type !== "product" || !d) return;
    const html = d.getData("text/html");
    const text = d.getData("text/plain").trim();
    const file = [...d.files].find((f) => f.type.startsWith("image/")) ?? null;
    if (!parseCoupangPage(html) && !parseProductCode(text) && !file && !isImageUrl(text)) {
      // 보통 글은 칸에 그대로 붙여 넣는다. 다만 쿠팡 사진을 기다리는 중이면 왜 안 들어갔는지 알려 준다
      const el = document.activeElement;
      const typing = el instanceof HTMLInputElement || el instanceof HTMLTextAreaElement;
      if (!typing && isCoupang(b.url) && !b.image)
        setHint(`지금 복사된 것은 쿠팡 상품 화면이 아니에요. 쿠팡 화면의 빈 곳을 한 번 누르고 ${modKey()}+A, ${modKey()}+C 를 누른 다음 다시 붙여 넣어 주세요.`);
      return;
    }
    e.preventDefault();
    void take({ html, text, file });
  };
  // 쿠팡에 다녀온 뒤 아무 칸도 누르지 않고 바로 붙여 넣어도 이 상품에 들어가게
  const pasteRef = useRef(pasteProduct);
  pasteRef.current = pasteProduct;
  useEffect(() => {
    const f = (e: ClipboardEvent) => {
      if (e.target === document.body || e.target === document.documentElement) pasteRef.current(e);
    };
    document.addEventListener("paste", f);
    return () => document.removeEventListener("paste", f);
  }, []);

  if (b.type === "product")
    return (
      <div className="stack bio-fields" onPaste={pasteProduct}>
        <div>
          <label className="field-label">① 상품 링크 (쿠팡 파트너스 링크 등) *</label>
          <div className="bio-inline">
            <input
              type="url"
              inputMode="url"
              placeholder="상품 링크 또는 쿠팡 파트너스 이미지 코드"
              value={b.url}
              onChange={(e) => patch({ url: e.target.value, platform: guessPlatform(e.target.value.startsWith("http") ? e.target.value : `https://${e.target.value}`) })}
              onPaste={(e) => {
                const v = e.clipboardData.getData("text").trim();
                if (v && !v.includes("<") && !isImageUrl(v) && (!b.name || (isCoupang(v) && !b.image))) setTimeout(() => void autofill(v, true), 0);
              }}
            />
            <button className="btn btn-secondary btn-sm" disabled={busy} onClick={() => void autofill(b.url)}>
              {busy ? "가져오는 중…" : "자동 채우기"}
            </button>
          </div>
          {isCoupang(b.url) && !b.image && (
            <div className="bio-grab">
              <strong>쿠팡 사진·이름 넣기</strong>
              <div className="bio-grab-pc">
                <a className="btn btn-secondary btn-block" href={b.url.startsWith("http") ? b.url : `https://${b.url}`} target="_blank" rel="noopener noreferrer">
                  1. 쿠팡 상품 열기
                </a>
                <p>
                  2. 쿠팡 화면의 <strong>빈 곳을 한 번 누르고</strong> <kbd>{modKey()}</kbd> + <kbd>A</kbd>, 이어서 <kbd>{modKey()}</kbd> + <kbd>C</kbd>
                </p>
                <p>
                  3. 여기로 돌아와서 <kbd>{modKey()}</kbd> + <kbd>V</kbd> 누르면 끝
                </p>
              </div>
              <p className="small bio-grab-phone">폰에서는 쿠팡 상품 화면을 캡처한 다음, 아래 &lsquo;내 폰에서 고르기&rsquo;로 넣어 주세요.</p>
            </div>
          )}
          {hint && <p className="small bio-bad">{hint}</p>}
        </div>
        <div>
          <label className="field-label">② 상품 이름 *</label>
          <input type="text" maxLength={100} placeholder="예: 아기 실리콘 턱받이" value={b.name} onChange={(e) => patch({ name: e.target.value })} />
        </div>
        <ImageField value={b.image} label="③ 상품 사진" onChange={(v) => patch({ image: v })} flash={flash} />
        <div className="bio-two">
          <div>
            <label className="field-label">가격 (안 적어도 돼요)</label>
            <input type="text" maxLength={30} placeholder="예: 12,900원" value={b.price} onChange={(e) => patch({ price: e.target.value })} />
          </div>
          <div>
            <label className="field-label">어디 상품인가요?</label>
            <div className="seg seg-wrap">
              {PLATFORMS.map((p) => (
                <button key={p.id} className={b.platform === p.id ? "on" : ""} onClick={() => patch({ platform: p.id })}>
                  {p.label}
                </button>
              ))}
            </div>
          </div>
        </div>
        <div>
          <label className="field-label">한 줄 설명 (안 적어도 돼요)</label>
          <input type="text" maxLength={80} placeholder="예: 밥 먹을 때 옷 안 버려요" value={b.desc} onChange={(e) => patch({ desc: e.target.value })} />
        </div>
      </div>
    );

  if (b.type === "link")
    return (
      <div className="stack bio-fields">
        <div>
          <label className="field-label">버튼에 보일 글자 *</label>
          <input type="text" maxLength={80} placeholder="예: 🎁 육아템 할인 모음 보러 가기" value={b.title} onChange={(e) => patch({ title: e.target.value })} />
        </div>
        <div>
          <label className="field-label">눌렀을 때 갈 주소 *</label>
          <div className="bio-inline">
            <input type="url" inputMode="url" placeholder="https://…" value={b.url} onChange={(e) => patch({ url: e.target.value })} />
            <button className="btn btn-secondary btn-sm" disabled={busy} onClick={() => void autofill(b.url)}>
              {busy ? "가져오는 중…" : "자동 채우기"}
            </button>
          </div>
          {hint && <p className="small bio-bad">{hint}</p>}
        </div>
        <ImageField value={b.thumb} label="작은 사진 (안 넣어도 돼요)" small onChange={(v) => patch({ thumb: v })} flash={flash} />
      </div>
    );

  if (b.type === "header")
    return (
      <div className="bio-fields">
        <label className="field-label">소제목</label>
        <input type="text" maxLength={60} placeholder="예: 🔥 이번 주 추천템" value={b.text} onChange={(e) => patch({ text: e.target.value })} />
      </div>
    );

  if (b.type === "text")
    return (
      <div className="stack bio-fields">
        <div>
          <label className="field-label">글</label>
          <textarea rows={3} maxLength={500} placeholder="하고 싶은 말을 적어 주세요" value={b.text} onChange={(e) => patch({ text: e.target.value })} />
        </div>
        <div className="seg">
          <button className={b.align === "center" ? "on" : ""} onClick={() => patch({ align: "center" })}>
            가운데 정렬
          </button>
          <button className={b.align === "left" ? "on" : ""} onClick={() => patch({ align: "left" })}>
            왼쪽 정렬
          </button>
        </div>
      </div>
    );

  return (
    <div className="seg bio-fields">
      {(
        [
          ["line", "실선"],
          ["dots", "점선"],
          ["space", "빈 칸"],
        ] as const
      ).map(([k, l]) => (
        <button key={k} className={b.style === k ? "on" : ""} onClick={() => patch({ style: k })}>
          {l}
        </button>
      ))}
    </div>
  );
}

function ImageField({ value, onChange, label, round, small, flash }: { value: string; onChange: (v: string) => void; label: string; round?: boolean; small?: boolean; flash: (m: string) => void }) {
  const input = useRef<HTMLInputElement>(null);
  const [busy, setBusy] = useState(false);
  const [showUrl, setShowUrl] = useState(false);
  return (
    <div className={`bio-image-field${round ? " round" : ""}${small ? " small" : ""}`}>
      <span className="field-label">{label}</span>
      <div className="bio-image-row">
        <button type="button" className="bio-image-box" onClick={() => input.current?.click()} aria-label={`${label} 고르기`}>
          {value ? <img src={value} alt="" referrerPolicy="no-referrer" /> : <span>{busy ? "올리는 중…" : "📷\n사진 고르기"}</span>}
        </button>
        <div className="bio-image-actions">
          <button type="button" className="btn btn-secondary btn-sm" disabled={busy} onClick={() => input.current?.click()}>
            {busy ? "올리는 중…" : value ? "사진 바꾸기" : "내 폰에서 고르기"}
          </button>
          <button type="button" className="link-btn small" onClick={() => setShowUrl((v) => !v)}>
            사진 주소로 넣기
          </button>
          {value && (
            <button type="button" className="link-btn small" onClick={() => onChange("")}>
              사진 빼기
            </button>
          )}
        </div>
      </div>
      {showUrl && <input type="url" placeholder="https://…jpg" value={value.startsWith("/api/") ? "" : value} onChange={(e) => onChange(e.target.value.trim())} style={{ marginTop: 8 }} />}
      <input
        ref={input}
        type="file"
        accept="image/*"
        hidden
        onChange={async (e) => {
          const f = e.target.files?.[0];
          e.target.value = "";
          if (!f) return;
          setBusy(true);
          try {
            onChange(await uploadFile(f));
          } catch (err) {
            flash((err as Error).message);
          } finally {
            setBusy(false);
          }
        }}
      />
    </div>
  );
}

/* ───────────── 꾸미기 ───────────── */

function DesignPanel({ content: c, setTheme, flash }: { content: Content; setTheme: (p: Partial<Theme>) => void; flash: (m: string) => void }) {
  const t = c.theme;
  return (
    <div className="stack">
      <section className="card bio-section">
        <h2>🎨 테마 (누르면 한 번에 바뀌어요)</h2>
        <div className="bio-presets">
          {PRESETS.map((p) => {
            const full = { ...c, theme: { ...t, ...p.theme, preset: p.id } };
            return (
              <button key={p.id} className={`bio-preset${t.preset === p.id ? " on" : ""}`} onClick={() => setTheme({ ...p.theme, preset: p.id })}>
                <PresetThumb content={full} />
                <span>{p.label}</span>
              </button>
            );
          })}
        </div>
      </section>

      <section className="card bio-section">
        <h2>🖼️ 배경</h2>
        <div className="seg seg-big">
          {(
            [
              ["solid", "한 가지 색"],
              ["gradient", "그라데이션"],
              ["image", "사진"],
            ] as const
          ).map(([k, l]) => (
            <button key={k} className={t.bgType === k ? "on" : ""} onClick={() => setTheme({ bgType: k, preset: "custom" })}>
              {l}
            </button>
          ))}
        </div>
        {t.bgType !== "image" && <ColorRow label={t.bgType === "gradient" ? "위쪽 색" : "배경색"} value={t.bg} onChange={(v) => setTheme({ bg: v, preset: "custom" })} />}
        {t.bgType === "gradient" && (
          <>
            <ColorRow label="아래쪽 색" value={t.bg2} onChange={(v) => setTheme({ bg2: v, preset: "custom" })} />
            <label className="field-label">방향</label>
            <input type="range" min={0} max={360} step={15} value={t.bgAngle} onChange={(e) => setTheme({ bgAngle: Number(e.target.value), preset: "custom" })} />
          </>
        )}
        {t.bgType === "image" && (
          <>
            <ImageField value={t.bgImage} label="배경 사진" onChange={(v) => setTheme({ bgImage: v, preset: "custom" })} flash={flash} />
            <label className="field-label" style={{ marginTop: 12 }}>
              사진 어둡게 ({t.bgDim}%) — 글씨가 잘 안 보이면 올려 주세요
            </label>
            <input type="range" min={0} max={70} step={5} value={t.bgDim} onChange={(e) => setTheme({ bgDim: Number(e.target.value) })} />
          </>
        )}
        <ColorRow label="글자색" value={t.text} onChange={(v) => setTheme({ text: v, preset: "custom" })} />
      </section>

      <section className="card bio-section">
        <h2>🔘 버튼</h2>
        <span className="field-label">모양</span>
        <div className="seg seg-big">
          {(
            [
              ["square", "네모"],
              ["rounded", "둥근 네모"],
              ["pill", "알약"],
            ] as const
          ).map(([k, l]) => (
            <button key={k} className={t.btnShape === k ? "on" : ""} onClick={() => setTheme({ btnShape: k })}>
              {l}
            </button>
          ))}
        </div>
        <span className="field-label">스타일</span>
        <div className="seg seg-big seg-wrap">
          {(
            [
              ["fill", "꽉 채우기"],
              ["outline", "테두리만"],
              ["soft", "연하게"],
              ["shadow", "그림자"],
            ] as const
          ).map(([k, l]) => (
            <button key={k} className={t.btnStyle === k ? "on" : ""} onClick={() => setTheme({ btnStyle: k })}>
              {l}
            </button>
          ))}
        </div>
        <ColorRow label="버튼 색" value={t.btnColor} onChange={(v) => setTheme({ btnColor: v, preset: "custom" })} />
        <ColorRow label="버튼 글자색" value={t.btnText} onChange={(v) => setTheme({ btnText: v, preset: "custom" })} />
      </section>

      <section className="card bio-section">
        <h2>🔤 글꼴</h2>
        <div className="bio-fonts">
          {FONTS.map((f) => (
            <button key={f.id} className={`bio-font${t.font === f.id ? " on" : ""}`} onClick={() => setTheme({ font: f.id })} style={{ fontFamily: f.id === "pretendard" ? "var(--font-pretendard)" : f.id === "jua" ? "var(--font-jua)" : `"${f.family}"` }}>
              {f.url && <style>{`@font-face{font-family:"${f.family}";src:url("${f.url}") format("woff2");font-display:swap;}`}</style>}
              <b>가나다 Abc</b>
              <small>{f.label}</small>
            </button>
          ))}
        </div>
      </section>

      <section className="card bio-section">
        <h2>📐 배치</h2>
        <span className="field-label">프로필 모양</span>
        <div className="seg seg-big">
          {(
            [
              ["center", "가운데"],
              ["left", "왼쪽 정렬"],
              ["cover", "큰 사진"],
            ] as const
          ).map(([k, l]) => (
            <button key={k} className={t.profileLayout === k ? "on" : ""} onClick={() => setTheme({ profileLayout: k })}>
              {l}
            </button>
          ))}
        </div>
        <span className="field-label">상품 보기</span>
        <div className="seg seg-big">
          <button className={t.productLayout === "grid" ? "on" : ""} onClick={() => setTheme({ productLayout: "grid" })}>
            두 줄 카드
          </button>
          <button className={t.productLayout === "list" ? "on" : ""} onClick={() => setTheme({ productLayout: "list" })}>
            한 줄 목록
          </button>
        </div>
      </section>
    </div>
  );
}

const PALETTE = ["#ffffff", "#11161f", "#2b6fff", "#e52528", "#03c75a", "#ff8a3d", "#ffd84d", "#d2456b", "#8b5cf6", "#10a37f", "#fbf6ee", "#1f3a2c"];

function ColorRow({ label, value, onChange }: { label: string; value: string; onChange: (v: string) => void }) {
  return (
    <div className="bio-color-row">
      <span className="field-label">{label}</span>
      <div className="swatches">
        {PALETTE.map((c) => (
          <button key={c} className={`swatch${value.toLowerCase() === c ? " on" : ""}`} style={{ background: c }} onClick={() => onChange(c)} aria-label={c} />
        ))}
        <label className="swatch swatch-pick" title="다른 색 고르기">
          <input type="color" value={value} onChange={(e) => onChange(e.target.value)} style={{ opacity: 0, width: "100%", height: "100%", cursor: "pointer" }} />
        </label>
      </div>
    </div>
  );
}

function PresetThumb({ content }: { content: Content }) {
  const t = content.theme;
  const bg = t.bgType === "gradient" ? `linear-gradient(${t.bgAngle}deg, ${t.bg}, ${t.bg2})` : t.bg;
  const r = t.btnShape === "pill" ? 99 : t.btnShape === "square" ? 2 : 6;
  const btn = (k: number) => (
    <i
      key={k}
      style={{
        borderRadius: r,
        background: t.btnStyle === "outline" ? "transparent" : t.btnStyle === "soft" ? `${t.btnColor}33` : t.btnColor,
        border: `1.5px solid ${t.btnStyle === "outline" ? t.btnColor : t.btnStyle === "shadow" ? t.text : "transparent"}`,
        boxShadow: t.btnStyle === "shadow" ? `2px 2px 0 ${t.text}` : undefined,
      }}
    />
  );
  return (
    <span className="bio-preset-thumb" style={{ background: bg, color: t.text }}>
      <em style={{ background: t.text, opacity: 0.25 }} />
      {[0, 1, 2].map(btn)}
    </span>
  );
}

/* ───────────── 공유 ───────────── */

function SharePanel(props: {
  page: BioPage;
  content: Content;
  saveHandle: (h: string) => Promise<boolean>;
  published: boolean;
  setPublished: (v: boolean) => void;
  publicUrl: string;
  origin: string;
  dirty: boolean;
  flash: (m: string) => void;
}) {
  const { page, publicUrl, origin } = props;
  const [qr, setQr] = useState("");
  const [editHandle, setEditHandle] = useState(false);
  const [draft, setDraft] = useState(page.handle);
  const meta = shareMeta(page.content, page.handle);
  const og = `/api/bio/og/${page.handle}?v=${new Date(page.updatedAt).getTime().toString(36)}`;
  const host = origin.replace(/^https?:\/\//, "");
  const problem = draft !== page.handle ? handleProblem(draft) : null;

  useEffect(() => {
    if (!publicUrl) return;
    QRCode.toDataURL(publicUrl, { width: 480, margin: 2, errorCorrectionLevel: "M" }).then(setQr).catch(() => setQr(""));
  }, [publicUrl]);

  return (
    <div className="stack">
      <section className="card bio-section">
        <h2>📋 내 페이지 주소</h2>
        <div className="bio-url-big">{publicUrl}</div>
        <div className="row">
          <button className="btn btn-primary" onClick={() => void navigator.clipboard.writeText(publicUrl).then(() => props.flash("주소를 복사했어요!"))}>
            주소 복사하기
          </button>
          <a className="btn btn-secondary" href={`/@${page.handle}`} target="_blank" rel="noopener">
            방문자 화면으로 보기
          </a>
        </div>
        <details className="bio-howto">
          <summary>인스타 프로필에 넣는 방법</summary>
          <ol>
            <li>위의 <b>주소 복사하기</b>를 눌러요.</li>
            <li>인스타그램 앱 → 내 프로필 → <b>프로필 편집</b>을 눌러요.</li>
            <li><b>링크</b> → <b>외부 링크 추가</b>를 누르고, 주소 칸을 꾹 눌러 <b>붙여넣기</b> 해요.</li>
            <li>오른쪽 위 <b>완료(✓)</b>를 누르면 끝!</li>
          </ol>
          <p className="muted small">자동 DM에도 이 주소를 넣으면, 받은 사람이 눌렀을 때 내 페이지가 열려요.</p>
        </details>
      </section>

      <section className="card bio-section">
        <h2>📱 QR 코드</h2>
        <p className="muted small">폰 카메라로 찍으면 내 페이지가 열려요. 오프라인 행사·명함에 쓰세요.</p>
        {qr && (
          <div className="bio-qr">
            <img src={qr} alt="내 페이지 QR 코드" width={200} height={200} />
            <a className="btn btn-secondary" href={qr} download={`내페이지-${page.handle}-QR.png`}>
              QR 사진 저장하기
            </a>
          </div>
        )}
      </section>

      <section className="card bio-section">
        <h2>💬 친구에게 보냈을 때 이렇게 보여요</h2>
        <p className="muted small">카카오톡·인스타 DM·문자에 주소를 붙이면 아래처럼 카드가 떠요. (저장된 내용 기준{props.dirty ? " · 지금 수정한 내용은 저장되면 바뀌어요" : ""})</p>
        <div className="bio-share-previews">
          <div>
            <span className="field-label">카카오톡</span>
            <div className="share-kakao">
              <div className="share-kakao-bubble">
                <p className="share-kakao-link">{publicUrl}</p>
                <div className="share-kakao-card">
                  <img src={og} alt="" />
                  <div>
                    <b>{meta.title}</b>
                    <p>{meta.description}</p>
                    <small>{host}</small>
                  </div>
                </div>
              </div>
            </div>
          </div>
          <div>
            <span className="field-label">인스타그램 DM</span>
            <div className="share-ig">
              <div className="share-ig-bubble">
                <img src={og} alt="" />
                <div>
                  <b>{meta.title}</b>
                  <small>{host}</small>
                </div>
              </div>
            </div>
          </div>
        </div>
        <p className="muted small">※ 카카오톡은 한 번 본 주소의 카드를 한동안 기억해요. 바꾼 뒤에도 예전 카드가 보이면 조금 기다리면 바뀌어요.</p>
      </section>

      <section className="card bio-section">
        <h2>⚙️ 페이지 설정</h2>
        <label className="toggle">
          <input type="checkbox" checked={props.published} onChange={(e) => props.setPublished(e.target.checked)} />
          다른 사람에게 페이지 보이기 (끄면 아무도 못 봐요)
        </label>
        <div style={{ marginTop: 16 }}>
          {!editHandle ? (
            <button className="link-btn" onClick={() => setEditHandle(true)}>
              주소 아이디 바꾸기 (@{page.handle})
            </button>
          ) : (
            <div className="stack" style={{ gap: 8 }}>
              <label className="field-label">새 아이디</label>
              <div className="bio-handle-input">
                <span>@</span>
                <input type="text" autoCapitalize="none" spellCheck={false} maxLength={30} value={draft} onChange={(e) => setDraft(e.target.value.toLowerCase().replace(/\s/g, ""))} />
              </div>
              {problem && <p className="small bio-bad">✗ {problem}</p>}
              <p className="muted small">⚠️ 주소를 바꾸면 예전 주소는 안 열려요. 인스타 프로필 링크도 꼭 바꿔 주세요.</p>
              <div className="row">
                <button
                  className="btn btn-primary"
                  disabled={!!problem || draft === page.handle}
                  onClick={async () => {
                    if (await props.saveHandle(draft)) setEditHandle(false);
                  }}
                >
                  이 아이디로 바꾸기
                </button>
                <button
                  className="btn btn-secondary"
                  onClick={() => {
                    setDraft(page.handle);
                    setEditHandle(false);
                  }}
                >
                  취소
                </button>
              </div>
            </div>
          )}
        </div>
      </section>
    </div>
  );
}

/* ───────────── 통계 ───────────── */

function StatsPanel({ content }: { content: Content }) {
  const [stats, setStats] = useState<Stats | null>(null);
  const [err, setErr] = useState("");
  const reload = useCallback(() => {
    setErr("");
    fetch("/api/bio/stats")
      .then(async (r) => {
        const d = (await r.json()) as { stats?: Stats | null; error?: string };
        if (!r.ok) throw new Error(d.error);
        setStats(d.stats ?? { totalViews: 0, days: [], clicks: {} });
      })
      .catch((e: Error) => setErr(e.message || "불러오지 못했어요."));
  }, []);
  useEffect(reload, [reload]);

  const items = useMemo(() => content.blocks.filter((b) => b.type === "link" || b.type === "product"), [content.blocks]);
  if (err) return <p className="notice notice-error">{err}</p>;
  if (!stats)
    return (
      <div className="loading">
        <div className="spinner" />
      </div>
    );
  const week = stats.days.slice(-7);
  const weekViews = week.reduce((s, d) => s + d.views, 0);
  const weekClicks = week.reduce((s, d) => s + d.clicks, 0);
  const totalClicks = Object.values(stats.clicks).reduce((s, n) => s + n, 0);
  const max = Math.max(1, ...stats.days.map((d) => d.views));
  const ranked = [...items].sort((a, b) => (stats.clicks[b.id] ?? 0) - (stats.clicks[a.id] ?? 0));
  const maxClick = Math.max(1, ...ranked.map((b) => stats.clicks[b.id] ?? 0));

  return (
    <div className="stack">
      <section className="card bio-section">
        <div className="bio-stat-head">
          <h2>📊 방문·클릭</h2>
          <button className="btn btn-secondary btn-sm" onClick={reload}>
            새로고침
          </button>
        </div>
        <div className="bio-kpis">
          <Kpi label="최근 7일 방문" value={weekViews} />
          <Kpi label="최근 7일 클릭" value={weekClicks} />
          <Kpi label="전체 방문" value={stats.totalViews} />
          <Kpi label="전체 클릭" value={totalClicks} />
        </div>
        <span className="field-label" style={{ marginTop: 16 }}>
          최근 14일 방문 수
        </span>
        <div className="bio-bars" role="img" aria-label="최근 14일 방문 수 막대그래프">
          {stats.days.map((d) => (
            <div key={d.day} className="bio-bar" title={`${d.day} 방문 ${d.views} · 클릭 ${d.clicks}`}>
              <span style={{ height: `${(d.views / max) * 100}%` }} />
              <small>{Number(d.day.slice(8))}</small>
            </div>
          ))}
        </div>
        <p className="muted small">같은 사람이 30분 안에 다시 들어오면 한 번으로 세요.</p>
      </section>

      <section className="card bio-section">
        <h2>🏆 많이 눌린 순서</h2>
        {ranked.length === 0 && <p className="muted">아직 링크·상품이 없어요.</p>}
        <ol className="bio-rank">
          {ranked.map((b) => {
            const n = stats.clicks[b.id] ?? 0;
            return (
              <li key={b.id}>
                <div className="bio-rank-top">
                  <span className="bio-kind">{KIND[b.type]}</span>
                  <span className="bio-item-name">{summary(b)}</span>
                  <b>{n.toLocaleString()}번</b>
                </div>
                <div className="bio-rank-bar">
                  <span style={{ width: `${(n / maxClick) * 100}%` }} />
                </div>
              </li>
            );
          })}
        </ol>
      </section>
    </div>
  );
}

function Kpi({ label, value }: { label: string; value: number }) {
  return (
    <div className="bio-kpi">
      <small>{label}</small>
      <b>{value.toLocaleString()}</b>
    </div>
  );
}

/* ───────────── 공통 ───────────── */

function PhoneFrame({ children }: { children: ReactNode }) {
  return (
    <div className="bio-phone">
      <div className="bio-phone-notch" />
      <div className="bio-phone-screen">{children}</div>
    </div>
  );
}

function SaveBadge({ state, error, onRetry }: { state: SaveState; error: string; onRetry: () => void }) {
  if (state === "error")
    return (
      <div className="bio-save err">
        <span>⚠️ {error}</span>
        <button className="btn btn-primary btn-sm" onClick={onRetry}>
          다시 저장
        </button>
      </div>
    );
  return (
    <div className={`bio-save ${state}`}>
      {state === "saved" ? "✓ 자동 저장됐어요" : state === "saving" ? "저장하는 중…" : "수정한 내용 저장 대기…"}
      {state === "dirty" && (
        <button className="btn btn-primary btn-sm" onClick={onRetry}>
          지금 저장
        </button>
      )}
    </div>
  );
}

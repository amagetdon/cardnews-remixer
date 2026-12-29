"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import FontPicker from "@/components/FontPicker";
import Heart from "@/components/Heart";
import { VIDEO_EVENT } from "@/lib/video-sync";
import { loadFonts, snapWeight } from "@/lib/webfonts";
import {
  AD_OFF_NOTICE,
  AD_TEXTS,
  DEFAULT_AD,
  SIZE_RANGE,
  loadAd,
  saveAd,
  type AdStyle,
  SAFE,
  VH,
  VW,
  allVideoTemplates,
  clampTemplate,
  drawAdBadge,
  drawSafeGuide,
  drawStyledText,
  drawWatermark,
  loadActiveVideoTemplate,
  loadUserVideoTemplates,
  loadVideoFavs,
  loadWatermark,
  prefillWatermark,
  saveActiveVideoTemplate,
  saveUserVideoTemplates,
  saveVideoFavs,
  saveWatermark,
  type TextMode,
  type TextStyle,
  type VideoTemplate,
} from "@/lib/video/style";

type Part = "hook" | "sub" | "cta" | "wm";
const PART_LABEL: Record<Part, string> = { hook: "상단 카피", sub: "자막", cta: "댓글 안내", wm: "아이디·광고" };
const NAME_MAX = 20;
const MODE_LABEL: Record<TextMode, string> = { outline: "테두리 글씨", box: "상자", shadow: "그림자만" };
const SAMPLE = { hook: ["이거 하나로", "살림 끝났어요"], sub: "벽에 쭉 붙여주면 돼요", cta: "댓글에 '나도' 남겨주세요" };

/** 미리보기 배경 (제품 영상 느낌의 그라데이션 — 실제 영상 없이도 글자 자리를 볼 수 있게) */
function paintBackdrop(ctx: CanvasRenderingContext2D) {
  const g = ctx.createLinearGradient(0, 0, VW, VH);
  g.addColorStop(0, "#c9b8a6");
  g.addColorStop(0.5, "#8d7f72");
  g.addColorStop(1, "#4a423c");
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, VW, VH);
  ctx.fillStyle = "rgba(255,255,255,0.18)";
  ctx.beginPath();
  ctx.roundRect(VW * 0.2, VH * 0.36, VW * 0.5, VH * 0.26, 40);
  ctx.fill();
}

function paint(c: HTMLCanvasElement, t: VideoTemplate, show: "sub" | "cta", guide: boolean, wmText: string, logo: HTMLImageElement | null, ad: AdStyle) {
  const ctx = c.getContext("2d")!;
  ctx.setTransform(c.width / VW, 0, 0, c.height / VH, 0, 0);
  paintBackdrop(ctx);
  drawStyledText(ctx, SAMPLE.hook, t.hook, "top");
  drawAdBadge(ctx, ad);
  if (show === "sub") drawStyledText(ctx, SAMPLE.sub, t.sub, "bottom");
  else drawStyledText(ctx, SAMPLE.cta, t.cta, "bottom");
  drawWatermark(ctx, t.wm, wmText || "@내아이디", logo);
  if (guide) drawSafeGuide(ctx);
}

export default function VideoTemplates() {
  const [list, setList] = useState<VideoTemplate[]>([]);
  const [activeId, setActiveId] = useState("");
  /** 꾸미는 중인 템플릿 (없으면 목록 화면) */
  const [draft, setDraft] = useState<VideoTemplate | null>(null);
  const [part, setPart] = useState<Part>("hook");
  const [guide, setGuide] = useState(true);
  const [fav, setFav] = useState<Set<string>>(new Set());
  const [favOnly, setFavOnly] = useState(false);
  const [askDelete, setAskDelete] = useState<string | null>(null);
  const [toast, setToast] = useState<string | null>(null);
  const [wmText, setWmText] = useState("");
  const [logo, setLogo] = useState("");
  const [logoImg, setLogoImg] = useState<HTMLImageElement | null>(null);
  const [fontTick, setFontTick] = useState(0);
  const [ad, setAdState] = useState<AdStyle>(DEFAULT_AD);
  const setAd = (p: Partial<AdStyle>) =>
    setAdState((a) => {
      const n = { ...a, ...p };
      saveAd(n);
      return n;
    });
  const big = useRef<HTMLCanvasElement>(null);
  const shots = useRef<Record<string, HTMLCanvasElement | null>>({});

  useEffect(() => {
    const load = () => {
      setList(allVideoTemplates());
      setActiveId(loadActiveVideoTemplate().id);
      setFav(loadVideoFavs());
      setAdState(loadAd());
      const w = loadWatermark();
      setWmText(w.text);
      setLogo(w.logo);
    };
    load();
    prefillWatermark().then((t) => t && setWmText(t));
    // 로그인 계정에서 받아 오면 다시 읽는다
    window.addEventListener(VIDEO_EVENT, load);
    return () => window.removeEventListener(VIDEO_EVENT, load);
  }, []);

  useEffect(() => {
    if (!toast) return;
    const t = setTimeout(() => setToast(null), 3500);
    return () => clearTimeout(t);
  }, [toast]);

  useEffect(() => {
    if (!logo) return setLogoImg(null);
    const i = new Image();
    i.onload = () => setLogoImg(i);
    i.src = logo;
  }, [logo]);

  // 쓰는 글꼴을 받아 두고 다시 그린다
  const fontKey = useMemo(
    () => JSON.stringify([...list, ...(draft ? [draft] : [])].flatMap((t) => [t.hook, t.sub, t.cta].map((s) => [s.font, s.weight]).concat([[t.wm.font, 700]]))),
    [list, draft],
  );
  useEffect(() => {
    const needs = (JSON.parse(fontKey) as [string, number][]).map(([id, w]) => ({ id, w }));
    loadFonts(needs, "이거 하나로 살림 끝났어요 댓글 나도 @").then(() => setFontTick((x) => x + 1)).catch(() => {});
  }, [fontKey]);

  useEffect(() => {
    if (draft) {
      if (big.current) paint(big.current, draft, part === "cta" ? "cta" : "sub", guide, wmText, logoImg, ad);
      return;
    }
    for (const t of list)
      for (const k of ["sub", "cta"] as const) {
        const c = shots.current[`${t.id}:${k}`];
        if (c) paint(c, t, k, false, wmText, logoImg, ad);
      }
  }, [draft, part, guide, wmText, logoImg, list, fontTick, ad, favOnly, fav]);

  const use = (t: VideoTemplate) => {
    saveActiveVideoTemplate(t.id);
    setActiveId(t.id);
    setToast(`이제 영상이 '${t.name}' 모양으로 나와요.`);
  };
  const toggleFav = (id: string) => {
    const n = new Set(fav);
    if (!n.delete(id)) n.add(id);
    setFav(n);
    saveVideoFavs(n);
  };
  const open = (t: VideoTemplate) => {
    setDraft(clampTemplate(structuredClone(t)));
    setPart("hook");
    setAskDelete(null);
    setToast(null);
    window.scrollTo({ top: 0 });
  };
  /** 이미 있는 이름이면 뒤에 숫자를 붙인다 */
  const freeName = (want: string) => {
    const base = want.slice(0, NAME_MAX - 3);
    let n = base;
    for (let k = 2; list.some((t) => t.name === n); k++) n = `${base} ${k}`;
    return n;
  };
  const copy = (t: VideoTemplate, name = `내 ${t.name.replace(/^내 | \(내 것\)/g, "")}`) =>
    open({ ...t, id: `vu-${Date.now().toString(36)}`, name: freeName(name), builtin: false });
  const save = () => {
    if (!draft) return;
    const t: VideoTemplate = { ...clampTemplate(draft), name: draft.name.trim() || freeName("내 템플릿"), builtin: false };
    const users = loadUserVideoTemplates();
    saveUserVideoTemplates(users.some((x) => x.id === t.id) ? users.map((x) => (x.id === t.id ? t : x)) : [t, ...users]);
    if (!loadUserVideoTemplates().some((x) => x.id === t.id)) return setToast("저장하지 못했어요. 브라우저 저장 공간을 비우고 다시 눌러 주세요.");
    setList(allVideoTemplates());
    setDraft(null);
    use(t);
    window.scrollTo({ top: 0 });
  };
  const remove = (t: VideoTemplate) => {
    saveUserVideoTemplates(loadUserVideoTemplates().filter((x) => x.id !== t.id));
    const all = allVideoTemplates();
    setList(all);
    setAskDelete(null);
    if (activeId === t.id) {
      saveActiveVideoTemplate(all[0].id);
      setActiveId(all[0].id);
    }
    setToast(`'${t.name}' 템플릿을 지웠어요.`);
  };
  const edit = (p: Partial<VideoTemplate>) => setDraft((d) => (d ? clampTemplate({ ...d, ...p }) : d));
  const editText = (k: "hook" | "sub" | "cta", p: Partial<TextStyle>) => setDraft((d) => (d ? clampTemplate({ ...d, [k]: { ...d[k], ...p } }) : d));

  const textControls = (d: VideoTemplate, k: "hook" | "sub" | "cta") => {
    const s = d[k];
    const [lo, hi] = SIZE_RANGE[k];
    // 상단 카피는 위쪽 기준, 자막·안내는 아래쪽 기준 — 슬라이더는 화면 % 로
    return (
      <div className="vt-section">
        <div className="vt-row">
          <span>글꼴</span>
          <FontPicker id={`vt-font-${k}`} value={s.font} sample={k === "hook" ? SAMPLE.hook.join(" ") : SAMPLE.sub} onChange={(font) => editText(k, { font, weight: snapWeight(font, s.weight) })} />
        </div>
        <div className="vt-row">
          <span>크기 {s.size}px</span>
          <input type="range" min={lo} max={hi} value={s.size} onChange={(e) => editText(k, { size: +e.target.value })} />
        </div>
        <div className="vt-row">
          <span>모양</span>
          <div className="vt-tabs">
            {(Object.keys(MODE_LABEL) as TextMode[]).map((m) => (
              <button key={m} type="button" className={`btn btn-sm ${s.mode === m ? "btn-primary" : "btn-secondary"}`} onClick={() => editText(k, { mode: m })}>
                {MODE_LABEL[m]}
              </button>
            ))}
          </div>
        </div>
        <div className="vt-row">
          <span>글자색</span>
          <input type="color" value={toHex(s.color)} onChange={(e) => editText(k, { color: e.target.value })} />
        </div>
        {k === "hook" && (
          <div className="vt-row">
            <span>둘째 줄 색</span>
            <input type="color" value={toHex(s.accent ?? s.color)} onChange={(e) => editText(k, { accent: e.target.value })} />
          </div>
        )}
        {s.mode !== "shadow" && (
          <div className="vt-row">
            <span>{s.mode === "box" ? "상자색" : "테두리색"}</span>
            <input type="color" value={toHex(s.bg)} onChange={(e) => editText(k, { bg: e.target.value })} />
          </div>
        )}
        <div className="vt-row">
          <span>자리 {Math.round(s.y * 100)}%</span>
          <input type="range" min={Math.round(SAFE.top * 100)} max={Math.round((1 - SAFE.bottom) * 100)} step={0.5} value={s.y * 100} onChange={(e) => editText(k, { y: +e.target.value / 100 })} />
        </div>
      </div>
    );
  };

  /** 아이디·로고·광고 표시 — 템플릿과 상관없이 모든 영상에 똑같이 들어간다 (바꾸면 바로 저장) */
  const common = (
    <div className="vt-section">
              <div className="vt-row">
                <span>글 (아이디)</span>
                <input
                  type="text"
                  value={wmText}
                  maxLength={30}
                  placeholder="@내아이디"
                  onChange={(e) => {
                    setWmText(e.target.value);
                    saveWatermark({ text: e.target.value });
                  }}
                />
              </div>
              <div className="vt-row">
                <span>로고 그림</span>
                <div className="row">
                  <input
                    type="file"
                    accept="image/png,image/jpeg,image/webp"
                    onChange={async (e) => {
                      const f = e.target.files?.[0];
                      if (!f) return;
                      if (f.size > 400_000) return window.alert("로고는 400KB 이하 그림으로 올려 주세요.");
                      const url = await new Promise<string>((r) => {
                        const fr = new FileReader();
                        fr.onload = () => r(String(fr.result));
                        fr.readAsDataURL(f);
                      });
                      setLogo(url);
                      saveWatermark({ logo: url });
                    }}
                  />
                  {logo && (
                    <button type="button" className="btn btn-secondary btn-sm" onClick={() => { setLogo(""); saveWatermark({ logo: "" }); }}>
                      로고 빼고 글로
                    </button>
                  )}
                </div>
              </div>
              <label className="vd-check">
                <input type="checkbox" checked={ad.on} onChange={(e) => setAd({ on: e.target.checked })} /> 영상에 광고 표시 (기본 켬)
              </label>
              {!ad.on && <p className="notice small" style={{ margin: 0 }}>⚠️ {AD_OFF_NOTICE}</p>}
              <div className="vt-row">
                <span>문구</span>
                <div className="vt-tabs">
                  {AD_TEXTS.map((t) => (
                    <button key={t} type="button" className={`btn btn-sm ${ad.text === t ? "btn-primary" : "btn-secondary"}`} onClick={() => setAd({ text: t })}>
                      {t}
                    </button>
                  ))}
                </div>
              </div>
              <div className="vt-row">
                <span>크기 {ad.size}px</span>
                <input type="range" min={22} max={40} value={ad.size} onChange={(e) => setAd({ size: +e.target.value })} />
              </div>
              <div className="vt-row">
                <span>가로</span>
                <div className="vt-tabs">
                  {(["left", "center"] as const).map((x) => (
                    <button key={x} type="button" className={`btn btn-sm ${ad.x === x ? "btn-primary" : "btn-secondary"}`} onClick={() => setAd({ x })}>
                      {x === "left" ? "왼쪽" : "가운데"}
                    </button>
                  ))}
                </div>
              </div>
              <p className="hint" style={{ margin: 0 }}>광고 표시는 인스타 화면에 가리지 않는 안전 영역 맨 위에 들어가요. 바꾸면 모든 템플릿에 바로 적용돼요.</p>
    </div>
  );

  // ── 만들기·고치기 화면 ─────────────────────
  if (draft) {
    return (
      <div>
        <h1>{list.some((t) => t.id === draft.id) ? "내 템플릿 수정" : "내 템플릿 만들기"}</h1>
        <p className="lead">미리보기를 보면서 글꼴 · 크기 · 색 · 자리를 바꿔 보세요.</p>
        <div className="vt-edit">
          <div className="vt-preview">
            <canvas ref={big} width={540} height={960} aria-label="템플릿 미리보기" />
            <label className="vd-check">
              <input type="checkbox" checked={guide} onChange={(e) => setGuide(e.target.checked)} /> 가려지는 자리 보기
            </label>
          </div>
          <section className="card vt-panel">
            <div>
              <label className="field-label" htmlFor="vt-name">템플릿 이름</label>
              <input id="vt-name" type="text" value={draft.name} maxLength={NAME_MAX} placeholder="내 템플릿" onChange={(e) => setDraft({ ...draft, name: e.target.value })} />
            </div>
            <div className="vt-steps" role="group" aria-label="꾸밀 곳">
              {(Object.keys(PART_LABEL) as Part[]).map((p) => (
                <button key={p} type="button" className={part === p ? "on" : ""} aria-pressed={part === p} onClick={() => setPart(p)}>
                  {PART_LABEL[p]}
                </button>
              ))}
            </div>
            {part !== "wm" ? (
              textControls(draft, part)
            ) : (
              <>
                <div className="vt-section">
              <label className="vd-check">
                <input type="checkbox" checked={draft.wm.on} onChange={(e) => edit({ wm: { ...draft.wm, on: e.target.checked } })} /> 워터마크 넣기
              </label>
              <div className="vt-row">
                <span>글꼴</span>
                <FontPicker id="vt-font-wm" value={draft.wm.font} sample={wmText || "@내아이디"} onChange={(font) => edit({ wm: { ...draft.wm, font } })} />
              </div>
              <div className="vt-row">
                <span>크기 {draft.wm.size}px</span>
                <input type="range" min={SIZE_RANGE.wm[0]} max={SIZE_RANGE.wm[1]} value={draft.wm.size} onChange={(e) => edit({ wm: { ...draft.wm, size: +e.target.value } })} />
              </div>
              <div className="vt-row">
                <span>진하기 {Math.round(draft.wm.opacity * 100)}%</span>
                <input type="range" min={15} max={100} value={Math.round(draft.wm.opacity * 100)} onChange={(e) => edit({ wm: { ...draft.wm, opacity: +e.target.value / 100 } })} />
              </div>
              <div className="vt-row">
                <span>색</span>
                <input type="color" value={toHex(draft.wm.color)} onChange={(e) => edit({ wm: { ...draft.wm, color: e.target.value } })} />
              </div>
              <div className="vt-row">
                <span>가로</span>
                <div className="vt-tabs">
                  {(["left", "center"] as const).map((x) => (
                    <button key={x} type="button" className={`btn btn-sm ${draft.wm.x === x ? "btn-primary" : "btn-secondary"}`} onClick={() => edit({ wm: { ...draft.wm, x } })}>
                      {x === "left" ? "왼쪽" : "가운데"}
                    </button>
                  ))}
                </div>
              </div>
              <div className="vt-row">
                <span>세로 {Math.round(draft.wm.y * 100)}%</span>
                <input type="range" min={Math.round(SAFE.top * 100)} max={Math.round((1 - SAFE.bottom) * 100)} step={0.5} value={draft.wm.y * 100} onChange={(e) => edit({ wm: { ...draft.wm, y: +e.target.value / 100 } })} />
              </div>
                </div>
                <p className="vt-note">아래는 모든 템플릿에 똑같이 들어가요</p>
                {common}
              </>
            )}
            {toast && <div className="notice notice-error" role="alert">{toast}</div>}
            <div className="vt-save">
              <button type="button" className="btn btn-secondary" onClick={() => setDraft(null)}>취소</button>
              <button type="button" className="btn btn-primary" onClick={save}>저장하고 이 템플릿 쓰기</button>
            </div>
          </section>
        </div>
      </div>
    );
  }

  // ── 목록 화면 (사진 템플릿과 같은 구조) ─────────────────────
  const card = (t: VideoTemplate) => {
    const on = activeId === t.id;
    return (
      <section className={`card tpl-card${on ? " on" : ""}`} key={t.id}>
        <Heart on={fav.has(t.id)} onClick={() => toggleFav(t.id)} />
        <div className="tpl-head">
          <h2 className="vt-name">{t.name}</h2>
          {on && <span className="badge">지금 쓰는 중</span>}
        </div>
        <div className="tpl-shots vt-shots">
          {(["sub", "cta"] as const).map((k) => (
            <figure key={k}>
              <canvas ref={(el) => { shots.current[`${t.id}:${k}`] = el; }} width={360} height={640} role="img" aria-label={`${t.name} ${k === "sub" ? "말하는 장면" : "마지막 장면"}`} />
              <figcaption>{k === "sub" ? "말하는 장면" : "마지막 장면"}</figcaption>
            </figure>
          ))}
        </div>
        <div className="row" style={{ marginTop: 16 }}>
          <button type="button" className="btn btn-primary" onClick={() => use(t)} disabled={on}>
            {on ? "✓ 쓰는 중" : "이 템플릿 쓰기"}
          </button>
          {t.builtin ? (
            <button type="button" className="btn btn-secondary" onClick={() => copy(t)}>복제해서 수정</button>
          ) : (
            <div className="tpl-actions">
              <button type="button" className="btn btn-secondary" onClick={() => open(t)}>수정</button>
              <button type="button" className="btn btn-secondary" onClick={() => copy(t)}>복제</button>
              <button type="button" className="btn btn-secondary" onClick={() => setAskDelete(t.id)}>지우기</button>
            </div>
          )}
        </div>
        {askDelete === t.id && (
          <div className="notice notice-error" style={{ marginTop: 16, marginBottom: 0 }}>
            <p style={{ margin: "0 0 12px" }}><b>{t.name}</b> 템플릿을 지울까요?</p>
            <div className="row">
              <button type="button" className="btn btn-secondary" onClick={() => setAskDelete(null)}>아니요</button>
              <button type="button" className="btn btn-primary" onClick={() => remove(t)}>네, 지울래요</button>
            </div>
          </div>
        )}
      </section>
    );
  };
  const keep = (l: VideoTemplate[]) => [...l.filter((t) => fav.has(t.id)), ...(favOnly ? [] : l.filter((t) => !fav.has(t.id)))];
  const mine = keep(list.filter((t) => !t.builtin));
  const base = keep(list.filter((t) => t.builtin));

  return (
    <div>
      <h1>영상 디자인 템플릿</h1>
      <p className="lead">마음에 드는 모양을 고르면 영상이 그대로 나와요. 복제해서 내 스타일로 고칠 수도 있어요.</p>

      {toast && <div className="notice notice-info" role="status">{toast}</div>}

      <div className="tpl-toolbar">
        <button type="button" className={`fav-filter${favOnly ? " on" : ""}`} onClick={() => setFavOnly(!favOnly)} aria-pressed={favOnly}>
          ♥ 즐겨찾기만 보기
        </button>
        <button type="button" className="btn btn-primary" onClick={() => copy(list.find((t) => t.id === activeId) ?? list[0], "내 템플릿")} disabled={!list.length}>
          ➕ 내 템플릿 만들기
        </button>
      </div>

      <h2 className="tpl-section">내 템플릿 <span className="muted small">{mine.length}개</span></h2>
      {mine.length ? (
        <div className="tpl-grid vt-grid">{mine.map(card)}</div>
      ) : (
        <div className="card empty-mine">
          {favOnly ? "즐겨찾기한 내 템플릿이 없어요." : "아직 내 템플릿이 없어요. '내 템플릿 만들기'를 눌러 글꼴과 색을 골라 보세요."}
        </div>
      )}

      <h2 className="tpl-section">기본 제공</h2>
      {base.length ? (
        <div className="tpl-grid vt-grid">{base.map(card)}</div>
      ) : (
        <div className="card empty-mine">즐겨찾기한 기본 제공 템플릿이 없어요. 카드 왼쪽 위 하트를 눌러 보세요.</div>
      )}

      <h2 className="tpl-section">아이디 · 광고 표시</h2>
      <section className="card">
        <p className="muted small" style={{ margin: "0 0 14px" }}>모든 템플릿에 똑같이 들어가요. 바꾸면 바로 저장돼요.</p>
        {common}
      </section>
    </div>
  );
}

/** rgba()·짧은 색도 색 고르기 칸이 받는 #rrggbb 로 */
function toHex(c: string): string {
  if (/^#[0-9a-f]{6}$/i.test(c)) return c;
  if (/^#[0-9a-f]{3}$/i.test(c)) return "#" + [...c.slice(1)].map((x) => x + x).join("");
  const m = c.match(/rgba?\((\d+),\s*(\d+),\s*(\d+)/);
  if (m) return "#" + m.slice(1, 4).map((x) => (+x).toString(16).padStart(2, "0")).join("");
  return "#000000";
}

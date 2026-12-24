"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import FontPicker from "@/components/FontPicker";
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
  loadWatermark,
  prefillWatermark,
  saveActiveVideoTemplate,
  saveUserVideoTemplates,
  saveWatermark,
  type TextMode,
  type TextStyle,
  type VideoTemplate,
} from "@/lib/video/style";

type Part = "hook" | "sub" | "cta" | "wm" | "ad";
const PART_LABEL: Record<Part, string> = { hook: "상단 카피", sub: "자막", cta: "댓글 안내", wm: "워터마크", ad: "광고 표시" };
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
  const [draft, setDraft] = useState<VideoTemplate | null>(null);
  const [part, setPart] = useState<Part>("hook");
  const [guide, setGuide] = useState(true);
  const [wmText, setWmText] = useState("");
  const [logo, setLogo] = useState("");
  const [logoImg, setLogoImg] = useState<HTMLImageElement | null>(null);
  const [fontTick, setFontTick] = useState(0);
  const [saved, setSaved] = useState<string | null>(null);
  const [ad, setAdState] = useState<AdStyle>(DEFAULT_AD);
  const setAd = (p: Partial<AdStyle>) =>
    setAdState((a) => {
      const n = { ...a, ...p };
      saveAd(n);
      return n;
    });
  const big = useRef<HTMLCanvasElement>(null);
  const thumbs = useRef<Record<string, HTMLCanvasElement | null>>({});

  useEffect(() => {
    setList(allVideoTemplates());
    setDraft(loadActiveVideoTemplate());
    setAdState(loadAd());
    const w = loadWatermark();
    setWmText(w.text);
    setLogo(w.logo);
    prefillWatermark().then((t) => t && setWmText(t));
  }, []);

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
    if (draft && big.current) paint(big.current, draft, part === "cta" ? "cta" : "sub", guide, wmText, logoImg, ad);
    for (const t of list) {
      const c = thumbs.current[t.id];
      if (c) paint(c, t, "sub", false, wmText, logoImg, ad);
    }
  }, [draft, part, guide, wmText, logoImg, list, fontTick, ad]);

  if (!draft) return null;

  const pick = (t: VideoTemplate) => {
    setDraft(t);
    saveActiveVideoTemplate(t.id);
    setSaved(null);
  };
  const edit = (p: Partial<VideoTemplate>) => setDraft((d) => (d ? clampTemplate({ ...d, ...p }) : d));
  const editText = (k: "hook" | "sub" | "cta", p: Partial<TextStyle>) => edit({ [k]: { ...draft[k], ...p } } as Partial<VideoTemplate>);
  const mine = !draft.builtin && loadUserVideoTemplates().some((t) => t.id === draft.id);

  const saveMine = (asNew: boolean) => {
    const name = asNew ? window.prompt("템플릿 이름", `${draft.name} (내 것)`)?.trim() : draft.name;
    if (!name) return;
    const t: VideoTemplate = { ...clampTemplate(draft), id: asNew ? `vu-${Date.now().toString(36)}` : draft.id, name, builtin: false };
    const users = loadUserVideoTemplates().filter((x) => x.id !== t.id);
    saveUserVideoTemplates([...users, t]);
    saveActiveVideoTemplate(t.id);
    setList(allVideoTemplates());
    setDraft(t);
    setSaved(`'${name}' 저장했어요. 영상 만들 때 이 템플릿으로 나와요.`);
  };
  const remove = () => {
    if (!mine || !window.confirm(`'${draft.name}' 템플릿을 지울까요?`)) return;
    saveUserVideoTemplates(loadUserVideoTemplates().filter((x) => x.id !== draft.id));
    const all = allVideoTemplates();
    setList(all);
    pick(all[0]);
  };

  const textControls = (k: "hook" | "sub" | "cta") => {
    const s = draft[k];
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

  return (
    <>
      <h1>영상 디자인 템플릿</h1>
      <p className="lead">템플릿을 고르고 글꼴·크기·색·자리를 바꾸면 영상이 이 모양으로 나와요. 빨간 곳은 인스타 화면에 가려지는 자리라 글자가 들어가지 않아요.</p>

      <div className="vt-presets">
        {list.map((t) => (
          <button key={t.id} type="button" className={`vt-preset ${t.id === draft.id ? "on" : ""}`} onClick={() => pick(t)}>
            <canvas ref={(el) => { thumbs.current[t.id] = el; }} width={180} height={320} />
            {t.builtin ? t.name : `⭐ ${t.name}`}
          </button>
        ))}
      </div>

      <div className="vt-wrap">
        <div className="vt-preview">
          <canvas ref={big} width={540} height={960} aria-label="템플릿 미리보기" />
          <label className="vd-check">
            <input type="checkbox" checked={guide} onChange={(e) => setGuide(e.target.checked)} /> 인스타 화면 가이드 보기
          </label>
        </div>

        <div>
          <div className="vt-tabs" style={{ marginBottom: 12 }}>
            {(Object.keys(PART_LABEL) as Part[]).map((p) => (
              <button key={p} type="button" className={`btn btn-sm ${part === p ? "btn-primary" : "btn-secondary"}`} onClick={() => setPart(p)}>
                {PART_LABEL[p]}
              </button>
            ))}
          </div>

          {part !== "wm" && part !== "ad" && textControls(part)}
          {part === "ad" && (
            <div className="vt-section">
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
          )}
          {part === "wm" && (
            <div className="vt-section">
              <label className="vd-check">
                <input type="checkbox" checked={draft.wm.on} onChange={(e) => edit({ wm: { ...draft.wm, on: e.target.checked } })} /> 워터마크 넣기
              </label>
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
          )}

          {saved && <div className="notice">{saved}</div>}
          <div className="row" style={{ marginTop: 8 }}>
            <button type="button" className="btn btn-primary" onClick={() => saveMine(true)}>
              💾 내 템플릿으로 저장
            </button>
            {mine && (
              <>
                <button type="button" className="btn btn-secondary" onClick={() => saveMine(false)}>
                  이 템플릿에 덮어쓰기
                </button>
                <button type="button" className="btn btn-secondary" onClick={remove}>
                  지우기
                </button>
              </>
            )}
          </div>
          <p className="hint" style={{ marginTop: 8 }}>
            기본 템플릿은 고르기만 해도 바로 영상에 쓰여요. 바꾼 모양을 계속 쓰려면 &apos;내 템플릿으로 저장&apos;을 누르세요.
          </p>
        </div>
      </div>
    </>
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

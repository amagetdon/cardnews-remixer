"use client";

import { useEffect, useRef, useState } from "react";
import { OWN_VOICES, VOICES } from "@/lib/video/shared";
import { isOwnVoice, ownSample } from "@/lib/video/own-voice";
import { DEFAULT_SPEED, SPEEDS, polish } from "@/lib/video/voice";
import { EDIT_STYLES, loadFavVoices, loadRefRhythm, saveFavVoices, saveRefRhythm, type RefRhythm } from "@/lib/video/prefs";
import { measureRhythm } from "@/lib/video/rhythm";
import { VH, VW, drawStyledText, loadActiveVideoTemplate, loadWatermark } from "@/lib/video/style";
import { drawComposite, makeLayer, type Box } from "@/lib/shortform/client";
import { loadFonts } from "@/lib/webfonts";

const SAMPLE = "안녕하세요 이 목소리로 쇼츠를 읽어 드릴게요";

/** 목소리 고르기 — 즐겨찾기(★)가 위로, 미리 듣기(내 키로 한 줄), 빠르기 0.7~1.5 */
export function VoicePick({ voice, speed, disabled, onChange }: { voice: string; speed: number; disabled?: boolean; onChange: (v: { voice?: string; speed?: number }) => void }) {
  const [fav, setFav] = useState<string[]>([]);
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState<string | null>(null);
  useEffect(() => setFav(loadFavVoices()), []);
  const byFav = <T extends { id: string }>(l: readonly T[]) => [...l].sort((a, b) => Number(fav.includes(b.id)) - Number(fav.includes(a.id)));
  const groups = [
    { name: "돈작가 목소리 (무료)", list: byFav(OWN_VOICES) },
    { name: "OpenAI 목소리 (내 키 사용)", list: byFav(VOICES) },
  ];
  const star = () => {
    const next = fav.includes(voice) ? fav.filter((x) => x !== voice) : [...fav, voice];
    setFav(next);
    saveFavVoices(next);
  };
  const preview = async () => {
    setBusy(true);
    setErr(null);
    try {
      let bytes: ArrayBuffer;
      if (isOwnVoice(voice)) {
        // 돈작가 목소리는 미리 만들어 둔 샘플을 바로 들려준다 (맥을 부르지 않음)
        const r = await fetch(ownSample(voice));
        if (!r.ok) throw new Error("미리 듣기를 못 했어요.");
        bytes = await r.arrayBuffer();
      } else {
        const r = await fetch("/api/video/tts", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ lines: [SAMPLE], voice }) });
        const j = await r.json();
        if (!r.ok || !j.audio?.[0]) throw new Error(j.error || "미리 듣기를 못 했어요.");
        bytes = Uint8Array.from(atob(j.audio[0]), (c) => c.charCodeAt(0)).buffer;
      }
      const ac = new AudioContext();
      const buf = await ac.decodeAudioData(bytes);
      const y = polish(buf.getChannelData(0), buf.sampleRate, speed);
      const nb = new AudioBuffer({ length: Math.max(1, y.length), sampleRate: buf.sampleRate, numberOfChannels: 1 });
      nb.copyToChannel(y as Float32Array<ArrayBuffer>, 0);
      const s = ac.createBufferSource();
      s.buffer = nb;
      s.connect(ac.destination);
      s.onended = () => void ac.close();
      s.start();
    } catch (e) {
      setErr((e as Error).message);
    } finally {
      setBusy(false);
    }
  };
  return (
    <>
      <div className="vd-field">
        <span id="vd-voice-l">AI 목소리</span>
        <div className="row" style={{ gap: 6, flexWrap: "nowrap" }}>
          <select aria-labelledby="vd-voice-l" value={voice} onChange={(e) => onChange({ voice: e.target.value })} disabled={disabled} style={{ flex: 1 }}>
            {groups.map((g) => (
              <optgroup key={g.name} label={g.name}>
                {g.list.map((v) => (
                  <option key={v.id} value={v.id}>
                    {fav.includes(v.id) ? "★ " : ""}
                    {v.label}
                  </option>
                ))}
              </optgroup>
            ))}
          </select>
          <button type="button" className="btn btn-secondary btn-sm" onClick={star} disabled={disabled} aria-pressed={fav.includes(voice)} title="즐겨찾기">
            {fav.includes(voice) ? "★" : "☆"}
          </button>
          <button type="button" className="btn btn-secondary btn-sm" onClick={preview} disabled={disabled || busy}>
            {busy ? "…" : "▶ 듣기"}
          </button>
        </div>
        {err && <small className="notice-error" style={{ display: "block" }}>{err}</small>}
      </div>
      <label>
        <span>말 빠르기</span>
        <select value={speed} onChange={(e) => onChange({ speed: Number(e.target.value) })} disabled={disabled}>
          {SPEEDS.map((x) => (
            <option key={x} value={x}>
              {x.toFixed(1)}배{x === DEFAULT_SPEED ? " (기본)" : ""}
            </option>
          ))}
        </select>
      </label>
    </>
  );
}

/** 편집 스타일 1~3 */
export function StylePick({ value, onChange }: { value: string; onChange: (id: string) => void }) {
  const cur = EDIT_STYLES.find((s) => s.id === value) ?? EDIT_STYLES[0];
  return (
    <label>
      <span>편집 스타일</span>
      <select value={cur.id} onChange={(e) => onChange(e.target.value)}>
        {EDIT_STYLES.map((s) => (
          <option key={s.id} value={s.id}>
            {s.name}
          </option>
        ))}
      </select>
      <small className="hint">{cur.desc}</small>
    </label>
  );
}

/** 예시 영상 — 올리면 컷 리듬(처음 3초 컷 수·평균 컷 길이)을 재서 대본 줄 길이·컷 속도를 따라 한다 */
export function RefPick() {
  const [ref, setRef] = useState<RefRhythm | null>(null);
  const [busy, setBusy] = useState<number | null>(null);
  const [err, setErr] = useState<string | null>(null);
  useEffect(() => setRef(loadRefRhythm()), []);
  const pick = async (f: File | undefined) => {
    if (!f) return;
    setErr(null);
    setBusy(0);
    try {
      const r = await measureRhythm(f, (x) => setBusy(x));
      setRef(r);
      saveRefRhythm(r);
    } catch (e) {
      setErr((e as Error).message);
    } finally {
      setBusy(null);
    }
  };
  return (
    <div className="vd-personas">
      <span>예시 영상 리듬 따라 하기 (선택)</span>
      {ref ? (
        <div className="key-status ok">
          <span>✓ {ref.name}</span>
          <b>
            컷 {ref.cuts}개 · 처음 3초 {ref.opening3s}컷 · 평균 {ref.avgCut.toFixed(1)}초
          </b>
        </div>
      ) : (
        <p className="hint" style={{ margin: 0 }}>잘 된 릴스 하나를 올리면 컷 속도를 재서 그 리듬으로 대본 줄 길이와 컷을 맞춰요. 영상은 이 브라우저에서만 재고 저장하지 않아요.</p>
      )}
      <div className="row" style={{ gap: 6 }}>
        <label className="btn btn-secondary btn-sm">
          {busy !== null ? `재는 중 ${Math.round(busy * 100)}%` : ref ? "다른 예시 영상" : "🎞 예시 영상 올리기"}
          <input type="file" accept="video/*" hidden onChange={(e) => { void pick(e.target.files?.[0]); e.target.value = ""; }} disabled={busy !== null} />
        </label>
        {ref && (
          <button type="button" className="btn btn-secondary btn-sm" onClick={() => { setRef(null); saveRefRhythm(null); }}>
            빼기
          </button>
        )}
      </div>
      {err && <small className="notice-error">{err}</small>}
    </div>
  );
}

/** 표지(커버) 만들기 — 후킹 장면 한 장 + 상단 카피를 크게, 워터마크. 1080×1920 PNG */
export function CoverMaker({ src, hook, at, boxes }: { src: string; hook: string[]; at: number; boxes: Box[] }) {
  const [url, setUrl] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const last = useRef<string | null>(null);
  useEffect(() => () => { if (last.current) URL.revokeObjectURL(last.current); }, []);
  const make = async () => {
    setBusy(true);
    try {
      const tpl = loadActiveVideoTemplate();
      await loadFonts([{ id: tpl.hook.font, w: tpl.hook.weight }, { id: tpl.wm.font, w: 700 }], hook.join(" ")).catch(() => {});
      const v = document.createElement("video");
      v.src = src;
      v.muted = true;
      v.playsInline = true;
      await new Promise<void>((ok) => { v.onloadeddata = () => ok(); });
      await new Promise<void>((ok) => { v.onseeked = () => ok(); v.currentTime = Math.min(Math.max(0, at), Math.max(0, v.duration - 0.1)); });
      const c = document.createElement("canvas");
      c.width = VW;
      c.height = VH;
      const ctx = c.getContext("2d")!;
      // 영상과 똑같이 그린다 (원본 글자 자리 가리기 포함, 자막·안내는 빼고)
      const wm = loadWatermark();
      drawComposite(ctx, makeLayer(), v, { hook: [], subtitles: [], cta: "", ad: false, boxes, tpl, wmText: wm.text, wmLogo: null, ctaAt: Infinity });
      const g = ctx.createLinearGradient(0, VH * 0.2, 0, VH * 0.6);
      g.addColorStop(0, "rgba(0,0,0,0.35)");
      g.addColorStop(1, "rgba(0,0,0,0)");
      ctx.fillStyle = g;
      ctx.fillRect(0, 0, VW, VH);
      drawStyledText(ctx, hook, { ...tpl.hook, size: Math.round(tpl.hook.size * 1.45), y: 0.3 }, "top");
      const blob = await new Promise<Blob | null>((ok) => c.toBlob(ok, "image/png"));
      if (!blob) throw new Error("표지를 만들지 못했어요.");
      if (last.current) URL.revokeObjectURL(last.current);
      last.current = URL.createObjectURL(blob);
      setUrl(last.current);
    } finally {
      setBusy(false);
    }
  };
  return (
    <div className="vd-cover">
      <button type="button" className="btn btn-secondary" onClick={make} disabled={busy}>
        {busy ? "표지 만드는 중…" : url ? "🖼 표지 다시 만들기" : "🖼 릴스 표지(커버) 만들기"}
      </button>
      {url && (
        <div className="row" style={{ gap: 10, alignItems: "flex-end", marginTop: 8 }}>
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img src={url} alt="릴스 표지" style={{ width: 120, aspectRatio: "9/16", borderRadius: 10, objectFit: "cover" }} />
          <a className="btn btn-primary btn-sm" href={url} download="cover.png">표지 내려받기</a>
        </div>
      )}
    </div>
  );
}

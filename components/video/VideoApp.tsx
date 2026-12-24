"use client";

import Link from "next/link";
import { useEffect, useRef, useState } from "react";
import { useSearchParams } from "next/navigation";
import { DIRTY_ATTR } from "@/components/SiteNav";
import { analyzeVideo, loadVideo, postJson, type Box, type Overlay } from "@/lib/shortform/client";
import { decodeClips, fitLines, renderVideo } from "@/lib/video/render";
import { CTA_SECONDS, VOICES, type Line, type VideoPlan } from "@/lib/video/shared";
import HotReels from "./HotReels";

type StepKey = "fetch" | "script" | "voice" | "render";
type StepState = "wait" | "run" | "done" | "fail";
const STEP_LABEL: Record<StepKey, string> = {
  fetch: "영상 가져오기",
  script: "대본·자막 새로 쓰기",
  voice: "AI 목소리 입히기",
  render: "완성 영상 만들기",
};
const OPT_KEY = "video.options.v1";
type Options = { keyword: string; voice: string; narration: boolean; ad: boolean };
const DEFAULT_OPT: Options = { keyword: "", voice: "coral", narration: true, ad: true };

type Made = {
  src: string;
  plan: VideoPlan;
  boxes: Box[];
  duration: number;
  url: string;
  ext: string;
};

/**
 * 영상 만들기 — 릴스 링크 하나(또는 인기 영상에서 고르기) → 버튼 한 번 → 완성 영상.
 * 안에서 하는 일 (타임투쇼핑 STUDIO 흐름을 한 번에): 영상 받기 → 원본 글자 자리 찾기 → 대본(자막) 쓰기 → AI 목소리 → 굽기.
 * 전부 이 웹에서 끝난다 (설치할 프로그램·확장 없음). 굽기는 브라우저에서 한다.
 */
export default function VideoApp() {
  const params = useSearchParams();
  const [url, setUrl] = useState("");
  const [file, setFile] = useState<File | null>(null);
  const [fileOpen, setFileOpen] = useState(false);
  const [opt, setOpt] = useState<Options>(DEFAULT_OPT);
  const [steps, setSteps] = useState<Record<StepKey, StepState> | null>(null);
  const [pct, setPct] = useState(0);
  const [error, setError] = useState<string | null>(null);
  const [made, setMade] = useState<Made | null>(null);
  const [running, setRunning] = useState(false);
  const [copied, setCopied] = useState(false);
  const started = useRef(false);

  useEffect(() => {
    try {
      const s = JSON.parse(localStorage.getItem(OPT_KEY) || "null");
      if (s) setOpt({ ...DEFAULT_OPT, ...s });
    } catch {}
  }, []);
  const setO = (p: Partial<Options>) =>
    setOpt((o) => {
      const n = { ...o, ...p };
      try {
        localStorage.setItem(OPT_KEY, JSON.stringify(n));
      } catch {}
      return n;
    });

  useEffect(() => {
    if (running || made) document.body.setAttribute(DIRTY_ATTR, "");
    else document.body.removeAttribute(DIRTY_ATTR);
    return () => document.body.removeAttribute(DIRTY_ATTR);
  }, [running, made]);

  // 인기 영상에서 '이 영상으로 만들기'를 누르고 왔으면 바로 시작
  useEffect(() => {
    const code = params.get("reel");
    if (code && !started.current && /^[A-Za-z0-9_-]{5,40}$/.test(code)) {
      started.current = true;
      const u = `https://www.instagram.com/reel/${code}/`;
      setUrl(u);
      void make(u);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [params]);

  const make = async (link = url, again?: { src: string; plan: VideoPlan; boxes: Box[]; duration: number }) => {
    setError(null);
    setRunning(true);
    const st: Record<StepKey, StepState> = again
      ? { fetch: "done", script: "done", voice: "wait", render: "wait" }
      : { fetch: "run", script: "wait", voice: "wait", render: "wait" };
    const set = (k: StepKey, v: StepState) => {
      st[k] = v;
      setSteps({ ...st });
    };
    setSteps({ ...st });
    setPct(0);
    let at: StepKey = again ? "voice" : "fetch";
    try {
      let src: string, plan: VideoPlan, boxes: Box[], duration: number;
      if (again) {
        ({ src, plan, boxes, duration } = again);
      } else {
        if (made) URL.revokeObjectURL(made.url);
        setMade(null);
        let caption = "";
        if (file) src = URL.createObjectURL(file);
        else {
          const r = await postJson<{ proxyUrl: string; caption: string }>("/api/video/source", { url: link });
          const res = await fetch(r.proxyUrl);
          if (!res.ok) throw new Error("원본 영상을 받지 못했어요. 잠시 뒤 다시 눌러 주세요.");
          src = URL.createObjectURL(await res.blob());
          caption = r.caption;
        }
        const v = await loadVideo(src);
        duration = v.duration;
        if (duration > 90) throw new Error("90초가 넘는 영상은 못 만들어요. 짧은 릴스로 시도해 주세요.");
        const a = await analyzeVideo(v);
        boxes = a.boxes;
        set("fetch", "done");

        at = "script";
        set("script", "run");
        plan = await postJson<VideoPlan>("/api/video/plan", {
          frames: a.frames.map((f) => ({ t: f.t, dataUrl: f.small })),
          caption,
          keyword: opt.keyword.trim(),
          duration,
          slots: boxes.filter((b) => b.kind === "subtitle").map((b) => ({ start: b.start, end: b.end, y: b.y + b.h / 2 })),
        });
        set("script", "done");
      }

      at = "voice";
      let narration: { lines: Line[]; clips: AudioBuffer[] } | null = null;
      let lines = plan.lines;
      if (opt.narration) {
        set("voice", "run");
        const { audio } = await postJson<{ audio: string[] }>("/api/video/tts", { lines: lines.map((l) => l.text), voice: opt.voice });
        const clips = audio.every(Boolean) ? await decodeClips(audio) : [];
        if (clips.length) {
          lines = fitLines(lines, clips, duration, CTA_SECONDS);
          narration = { lines, clips };
        }
        set("voice", "done");
      } else set("voice", "done");

      at = "render";
      set("render", "run");
      const overlay: Overlay = { hook: plan.hook, subtitles: lines, cta: plan.cta, ad: opt.ad, boxes };
      const { blob, ext } = await renderVideo(src, overlay, narration, setPct);
      set("render", "done");
      setMade({ src, plan: { ...plan, lines }, boxes, duration, url: URL.createObjectURL(blob), ext });
    } catch (e) {
      set(at, "fail");
      const msg = (e as Error).message;
      setError(msg);
      if (/직접 올리기/.test(msg)) setFileOpen(true);
    } finally {
      setRunning(false);
    }
  };

  const save = () => {
    if (!made) return;
    const a = document.createElement("a");
    a.href = made.url;
    a.download = `donjakga_${new Date().toISOString().slice(0, 10)}.${made.ext}`;
    a.click();
  };

  const canStart = !running && (!!file || !!url.trim());
  const needKey = error && /API 연결|마이페이지/.test(error);

  return (
    <div className="vd">
      <section className="card">
        <h1>영상 콘텐츠 만들기</h1>
        <p className="lead">쇼핑 릴스 링크를 넣고 버튼만 누르세요. 새 대본·자막·AI 목소리를 입힌 영상이 바로 나와요.</p>
        <div className="vd-row">
          <input
            className="vd-url"
            type="url"
            placeholder="https://www.instagram.com/reel/..."
            value={url}
            onChange={(e) => setUrl(e.target.value)}
            onKeyDown={(e) => e.key === "Enter" && canStart && make()}
            disabled={running || !!file}
            aria-label="릴스 링크"
          />
          <button className="btn btn-primary btn-huge" disabled={!canStart} onClick={() => make()}>
            {running ? "만드는 중…" : "영상 만들기"}
          </button>
        </div>
        <details className="vd-more" open={fileOpen || undefined}>
          <summary>링크가 안 되면 · 영상 파일 직접 올리기</summary>
          <input type="file" accept="video/mp4,video/quicktime,video/webm" onChange={(e) => setFile(e.target.files?.[0] ?? null)} disabled={running} />
          {file && (
            <button className="btn btn-secondary btn-sm" onClick={() => setFile(null)}>
              파일 빼기
            </button>
          )}
        </details>
        <details className="vd-more">
          <summary>설정 (한 번 정하면 계속 그대로)</summary>
          <div className="vd-opts">
            <label>
              <span>댓글 키워드 (선택)</span>
              <input value={opt.keyword} maxLength={20} placeholder="예: 정보" onChange={(e) => setO({ keyword: e.target.value })} />
            </label>
            <label>
              <span>AI 목소리</span>
              <select value={opt.voice} onChange={(e) => setO({ voice: e.target.value })} disabled={!opt.narration}>
                {VOICES.map((v) => (
                  <option key={v.id} value={v.id}>
                    {v.label}
                  </option>
                ))}
              </select>
            </label>
            <label className="vd-check">
              <input type="checkbox" checked={opt.narration} onChange={(e) => setO({ narration: e.target.checked })} /> AI 목소리 넣기 (끄면 원본 소리 + 새 자막만)
            </label>
            <label className="vd-check">
              <input type="checkbox" checked={opt.ad} onChange={(e) => setO({ ad: e.target.checked })} /> 영상에 [광고] 표시
            </label>
          </div>
        </details>
      </section>

      {steps && !made && (
        <section className="card">
          <ol className="sf-steps">
            {(Object.keys(STEP_LABEL) as StepKey[]).map((k) => (
              <li key={k} className={`sf-step ${steps[k]}`}>
                <span className="sf-dot">{steps[k] === "done" ? "✓" : steps[k] === "fail" ? "!" : steps[k] === "run" ? "…" : ""}</span>
                {STEP_LABEL[k]}
                {k === "render" && steps.render === "run" && <em> {Math.round(pct * 100)}% (영상 길이만큼 걸려요 · 이 탭을 켜 두세요)</em>}
              </li>
            ))}
          </ol>
          {error && (
            <div className="sf-error">
              {error} {needKey && <Link href="/connect">API 연결로 가기 →</Link>}
            </div>
          )}
        </section>
      )}

      {made && (
        <section className="card vd-result" style={{ borderColor: "var(--ok)" }}>
          <h2>완성됐어요!</h2>
          <div className="vd-result-grid">
            <video className="vd-player" src={made.url} controls playsInline />
            <div className="vd-side">
              <button className="btn btn-ok btn-huge btn-block" onClick={save}>
                영상 저장
              </button>
              <div className="sf-caption-head">
                <b>캡션</b>
                <button
                  className="btn btn-secondary btn-sm"
                  onClick={async () => {
                    await navigator.clipboard.writeText(made.plan.caption);
                    setCopied(true);
                    setTimeout(() => setCopied(false), 1500);
                  }}
                >
                  {copied ? "복사됨" : "복사"}
                </button>
              </div>
              <textarea className="vd-caption" rows={7} value={made.plan.caption} onChange={(e) => setMade({ ...made, plan: { ...made.plan, caption: e.target.value } })} />
              <details className="vd-more">
                <summary>자막·대본 고치고 다시 만들기</summary>
                <ScriptEditor plan={made.plan} onChange={(plan) => setMade({ ...made, plan })} />
                <button
                  className="btn btn-primary btn-block"
                  disabled={running}
                  onClick={() => make(url, { src: made.src, plan: made.plan, boxes: made.boxes, duration: made.duration })}
                >
                  {running ? `다시 만드는 중… ${Math.round(pct * 100)}%` : "고친 대로 다시 만들기"}
                </button>
              </details>
              {error && <div className="sf-error">{error}</div>}
              <button className="btn btn-secondary btn-block" disabled={running} onClick={() => { setMade(null); setSteps(null); setUrl(""); setFile(null); }}>
                새 영상 만들기
              </button>
            </div>
          </div>
        </section>
      )}

      {!running && !made && (
        <HotReels
          limit={12}
          onPick={(code) => {
            const u = `https://www.instagram.com/reel/${code}/`;
            setUrl(u);
            setFile(null);
            window.scrollTo({ top: 0, behavior: "smooth" });
            void make(u);
          }}
        />
      )}
    </div>
  );
}

function ScriptEditor({ plan, onChange }: { plan: VideoPlan; onChange: (p: VideoPlan) => void }) {
  const setLine = (i: number, text: string) => onChange({ ...plan, lines: plan.lines.map((l, j) => (j === i ? { ...l, text } : l)) });
  return (
    <div className="vd-editor">
      <label className="sf-field">
        <span>상단 제목</span>
        {[0, 1].map((i) => (
          <input
            key={i}
            value={plan.hook[i] ?? ""}
            onChange={(e) => {
              const hook = [plan.hook[0] ?? "", plan.hook[1] ?? ""];
              hook[i] = e.target.value;
              onChange({ ...plan, hook: hook[1] ? hook : [hook[0]] });
            }}
          />
        ))}
      </label>
      <div className="sf-field">
        <span>내레이션 · 자막 (AI 목소리가 이대로 읽어요)</span>
        {plan.lines.map((l, i) => (
          <div key={i} className="vd-line">
            <em>{l.start.toFixed(1)}초</em>
            <input value={l.text} onChange={(e) => setLine(i, e.target.value)} />
          </div>
        ))}
      </div>
    </div>
  );
}

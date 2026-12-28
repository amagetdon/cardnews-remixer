"use client";

import { useEffect, useState } from "react";
import PersonaFace from "./PersonaFace";
import { BUILTIN_PERSONAS, PERSONA_COMMON, allPersonas, lengthRange, loadPicked, loadUserPersonas, savePicked, saveUserPersonas, type Persona } from "@/lib/video/persona";

const newId = () => `p-my-${Date.now().toString(36)}${Math.random().toString(36).slice(2, 6)}`;
const BLANK: Persona = {
  id: "",
  name: "내 페르소나",
  desc: "",
  steps: ["후킹", "제품 소개", "장점 2~3개", "댓글 안내"],
  tone: "직접 써 본 사람의 친근한 존댓말. 첫 줄은 궁금증이 생기게.",
  length: "150~260자",
  example: "",
  cta: "",
  banned: [],
};

/**
 * 영상 > 페르소나 설정 — 대본 짜임(구성 단계)·말투·금지어·길이·예시·댓글 안내.
 * 기본 6개는 그대로 두고 '복사해서 수정'로 내 페르소나를 만든다. 저장은 내 디자인 템플릿처럼 이 브라우저에.
 */
export default function VideoPersonas() {
  const [list, setList] = useState<Persona[]>(BUILTIN_PERSONAS);
  const [pick, setPick] = useState<string[]>(BUILTIN_PERSONAS.map((p) => p.id));
  const [sel, setSel] = useState<string>(BUILTIN_PERSONAS[1].id);
  const [draft, setDraft] = useState<Persona>(BUILTIN_PERSONAS[1]);
  const [note, setNote] = useState<string | null>(null);

  useEffect(() => {
    setList(allPersonas());
    setPick(loadPicked());
  }, []);

  const choose = (p: Persona) => {
    setSel(p.id);
    setDraft(p);
    setNote(null);
  };
  const mine = !draft.builtin;
  const stored = mine ? loadUserPersonas().find((x) => x.id === draft.id) : undefined;
  const dirty = mine && JSON.stringify(stored) !== JSON.stringify(draft);
  const edit = (d: Partial<Persona>) => setDraft((x) => ({ ...x, ...d }));
  const refresh = (focus?: Persona) => {
    const all = allPersonas();
    setList(all);
    setPick(loadPicked());
    if (focus) choose(all.find((x) => x.id === focus.id) ?? all[0]);
  };

  const addMine = (base: Persona, name: string) => {
    const p: Persona = { ...base, id: newId(), name: name.slice(0, 20), builtin: false, from: base.builtin ? base.id : base.from };
    saveUserPersonas([...loadUserPersonas(), p]);
    refresh(p);
    setNote(`'${p.name}'을(를) 내 페르소나에 만들었어요. 수정한 뒤 저장을 누르세요.`);
  };
  const save = () => {
    if (!mine) return;
    const name = draft.name.trim() || "내 페르소나";
    const p = { ...draft, name, steps: draft.steps.map((x) => x.trim()).filter(Boolean) };
    saveUserPersonas(loadUserPersonas().map((x) => (x.id === p.id ? p : x)));
    refresh(p);
    setNote(`'${name}' 저장했어요.`);
  };
  const remove = () => {
    if (!mine || !window.confirm(`'${draft.name}' 페르소나를 지울까요?`)) return;
    saveUserPersonas(loadUserPersonas().filter((x) => x.id !== draft.id));
    const left = loadPicked().filter((x) => x !== draft.id);
    if (left.length) savePicked(left);
    refresh(BUILTIN_PERSONAS[1]);
  };
  const resetToBase = () => {
    const base = BUILTIN_PERSONAS.find((b) => b.id === draft.from);
    if (!base) return;
    setDraft({ ...base, id: draft.id, name: draft.name, builtin: false, from: base.id });
    setNote("기본 내용으로 되돌렸어요. 저장을 눌러야 반영돼요.");
  };
  const togglePick = (id: string) => {
    const next = pick.includes(id) ? pick.filter((x) => x !== id) : [...pick, id];
    if (!next.length) return setNote("하나는 골라 둬야 해요.");
    setPick(next);
    savePicked(next);
  };
  const onlyThis = () => {
    setPick([draft.id]);
    savePicked([draft.id]);
    setNote(`이제 각색하기는 '${draft.name}' 하나로만 대본을 써요.`);
  };
  const resetPicks = () => {
    const ids = BUILTIN_PERSONAS.map((p) => p.id);
    setPick(ids);
    savePicked(ids);
    setNote("기본 6개를 모두 쓰도록 되돌렸어요.");
  };

  const steps = draft.steps;
  const setStep = (i: number, v: string) => edit({ steps: steps.map((x, j) => (j === i ? v : x)) });
  const moveStep = (i: number, d: -1 | 1) => {
    const j = i + d;
    if (j < 0 || j >= steps.length) return;
    const a = [...steps];
    [a[i], a[j]] = [a[j], a[i]];
    edit({ steps: a });
  };
  const r = lengthRange(draft.length);
  const exLen = draft.example.replace(/\s/g, "").length;
  const ro = !mine;

  const item = (p: Persona) => (
    <button key={p.id} type="button" className={`vp-item ${p.id === sel ? "on" : ""}`} onClick={() => choose(p)}>
      <PersonaFace p={p} size={56} />
      <b>
        {pick.includes(p.id) ? "✓ " : ""}
        {p.builtin ? p.name : `⭐ ${p.name}`}
      </b>
      <small>{p.desc || "설명 없음"}</small>
    </button>
  );

  return (
    <>
      <h1>영상 페르소나 설정</h1>
      <p className="lead">
        대본을 어떤 짜임과 말투로 쓸지 정해요. 각색하기를 누르면 ✓ 표시한 페르소나마다 대본을 동시에 쓰고, 장면과 가장 잘 맞는 걸로 영상을 만들어요. 나머지는 완성 화면의 &apos;다른 페르소나로 보기&apos;에서 바꿔 볼 수 있어요.
      </p>

      <div className="vp-wrap">
        <div className="vp-list">
          <p className="vp-group">기본 페르소나</p>
          {list.filter((p) => p.builtin).map(item)}
          <p className="vp-group">내 페르소나</p>
          {list.filter((p) => !p.builtin).map(item)}
          <button type="button" className="btn btn-secondary btn-sm" onClick={() => addMine(BLANK, "내 페르소나")}>
            ＋ 새 페르소나
          </button>
          <button type="button" className="link-btn" onClick={resetPicks}>
            각색하기 기본값(기본 6개 모두)으로
          </button>
        </div>

        <div className="vp-form">
          <div className="vp-hero">
            <PersonaFace p={draft} size={132} />
            <div>
              <h2>{draft.name}</h2>
              <p>{draft.desc}</p>
            </div>
          </div>
          {note && <div className="notice">{note}</div>}
          <div className="row" style={{ gap: 8, flexWrap: "wrap", alignItems: "center" }}>
            <label className="vd-check" style={{ fontWeight: 600, display: "flex" }}>
              <input type="checkbox" checked={pick.includes(draft.id)} onChange={() => togglePick(draft.id)} /> 각색하기에 쓰기
            </label>
            <button type="button" className="btn btn-secondary btn-sm" onClick={onlyThis}>이것만 쓰기</button>
          </div>
          {ro && (
            <div className="notice small">
              기본 페르소나는 그대로 두고, 수정하고 싶으면 복사해서 내 페르소나로 만드세요.{" "}
              <button type="button" className="btn btn-primary btn-sm" onClick={() => addMine(draft, `${draft.name} 내 버전`)}>
                복사해서 수정
              </button>
            </div>
          )}

          <fieldset disabled={ro} className={ro ? "vp-ro" : ""} style={{ border: 0, padding: 0, margin: 0, display: "grid", gap: 12 }}>
            <label>
              이름
              <input type="text" value={draft.name} maxLength={20} onChange={(e) => edit({ name: e.target.value })} />
            </label>
            <label>
              한 줄 설명
              <input type="text" value={draft.desc} maxLength={80} onChange={(e) => edit({ desc: e.target.value })} />
            </label>
            <div className="vp-form">
              <span style={{ fontSize: "0.9rem", fontWeight: 600 }}>구성 단계 (이 순서로 대본을 써요)</span>
              <div className="vp-steps">
                {steps.map((x, i) => (
                  <div key={i} className="vp-step">
                    <em>{i + 1}</em>
                    <input type="text" value={x} maxLength={80} onChange={(e) => setStep(i, e.target.value)} aria-label={`${i + 1}단계`} />
                    <button type="button" className="btn btn-secondary btn-sm" onClick={() => moveStep(i, -1)} aria-label="위로">↑</button>
                    <button type="button" className="btn btn-secondary btn-sm" onClick={() => moveStep(i, 1)} aria-label="아래로">↓</button>
                    <button type="button" className="btn btn-secondary btn-sm" onClick={() => edit({ steps: steps.filter((_, j) => j !== i) })} aria-label="빼기">✕</button>
                  </div>
                ))}
              </div>
              {steps.length < 10 && (
                <button type="button" className="btn btn-secondary btn-sm" style={{ justifySelf: "start" }} onClick={() => edit({ steps: [...steps, ""] })}>
                  ＋ 단계 더하기
                </button>
              )}
            </div>
            <label>
              말투·지시 (말끝, 첫 줄 쓰는 법)
              <textarea rows={4} value={draft.tone} maxLength={600} onChange={(e) => edit({ tone: e.target.value })} />
            </label>
            <label>
              쓰면 안 되는 말 (쉼표로 구분 — 대본에 나오면 다시 써요)
              <input type="text" value={(draft.banned ?? []).join(", ")} onChange={(e) => edit({ banned: e.target.value.split(",").map((x) => x.trim()) })} />
            </label>
            <label>
              길이 (글자 또는 초 — 예: 150~260자, 20~30초)
              <input type="text" value={draft.length} maxLength={20} onChange={(e) => edit({ length: e.target.value })} />
              <span className="hint" style={{ fontWeight: 400 }}>
                댓글 안내 빼고 {r.min}~{r.max}자로 써요 (1.4배 빠르기로 약 {Math.round(r.min / 9.2)}~{Math.round(r.max / 9.2)}초). 소스가 짧으면 그만큼 줄여요.
              </span>
            </label>
            <label>
              예시 대본 (한 줄 = 자막 한 줄)
              <textarea rows={9} value={draft.example} maxLength={800} onChange={(e) => edit({ example: e.target.value })} />
              <span className="hint" style={{ fontWeight: 400 }}>지금 {exLen}자 — 짜임·말투만 참고하고 내용은 영상 속 제품으로 새로 써요</span>
            </label>
            <label>
              댓글 안내 (비우면 설정의 키워드로 &quot;댓글에 &apos;나도&apos; 남겨주세요&quot;)
              <input type="text" value={draft.cta} maxLength={40} placeholder="댓글에 '나도' 남겨주세요" onChange={(e) => edit({ cta: e.target.value })} />
            </label>
          </fieldset>
          <p className="hint" style={{ margin: 0 }}>모든 페르소나 공통: {PERSONA_COMMON} 자막은 한 줄씩, 댓글 안내는 마지막에 따로 한 줄.</p>

          {mine && (
            <div className="row" style={{ gap: 8, flexWrap: "wrap" }}>
              <button type="button" className="btn btn-primary" onClick={save} disabled={!dirty}>💾 저장</button>
              <button type="button" className="btn btn-secondary" onClick={() => addMine(draft, `${draft.name} 복사본`)}>복제</button>
              {draft.from && <button type="button" className="btn btn-secondary" onClick={resetToBase}>기본값으로 되돌리기</button>}
              <button type="button" className="btn btn-secondary" onClick={remove}>지우기</button>
            </div>
          )}
        </div>
      </div>
    </>
  );
}

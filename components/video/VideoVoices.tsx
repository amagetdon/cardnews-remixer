"use client";

import Link from "next/link";
import { useEffect, useState } from "react";
import { loadVoiceChoice, saveVoiceChoice } from "@/lib/video/prefs";
import { playVoice, stopVoice } from "@/lib/video/play-voice";
import { OWN_VOICES, VOICE_GROUPS, voiceLabel } from "@/lib/video/shared";
import { DEFAULT_SPEED } from "@/lib/video/voice";

/** 목소리 선택 — 듣고 누르면 영상 만들기 설정에 바로 저장된다 */
export default function VideoVoices() {
  const [cur, setCur] = useState("");
  const [speed, setSpeed] = useState(DEFAULT_SPEED);
  const [now, setNow] = useState("");
  const [sex, setSex] = useState<"all" | "f" | "m">("all");
  const [err, setErr] = useState<string | null>(null);
  useEffect(() => {
    const c = loadVoiceChoice();
    setCur(c.voice);
    setSpeed(c.speed);
    return stopVoice;
  }, []);

  const choose = (id: string) => {
    saveVoiceChoice(id);
    setCur(id);
  };
  const play = async (id: string) => {
    if (now === id) return stopVoice();
    setErr(null);
    setNow(id);
    try {
      await playVoice(id, speed);
    } catch (e) {
      setErr((e as Error).message);
    } finally {
      setNow((n) => (n === id ? "" : n));
    }
  };
  const card = (v: { id: string; label: string }) => {
    const [name, desc] = v.label.split(" · ");
    const on = cur === v.id;
    return (
      <div key={v.id} className={`vv-card${on ? " on" : ""}${now === v.id ? " playing" : ""}`}>
        <button type="button" className="vv-face" onClick={() => play(v.id)} aria-label={now === v.id ? `${name} 목소리 멈추기` : `${name} 목소리 듣기`}>
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img src={`/voices/face/${v.id}.webp`} alt="" width={420} height={420} loading="lazy" />
          <span className="vv-play" aria-hidden>
            {now === v.id ? <i className="vv-wave"><i /><i /><i /><i /></i> : "▶"}
          </span>
          {on && <span className="vv-using">✓ 쓰는 중</span>}
        </button>
        <div className="vv-info">
          <b>{name}</b>
          <small>{desc}</small>
          <button type="button" className={`btn btn-sm ${on ? "btn-primary" : "btn-secondary"}`} aria-pressed={on} onClick={() => choose(v.id)}>
            {on ? "✓ 쓰는 중" : "이 목소리 쓰기"}
          </button>
        </div>
      </div>
    );
  };

  return (
    <>
      <h1>목소리 선택</h1>
      <p className="lead">영상에서 대본을 읽어 줄 목소리예요. 모두 무료예요. 얼굴을 누르면 목소리가 나와요. 마음에 들 때 &apos;이 목소리 쓰기&apos;를 누르면 다음 영상부터 바로 써요.</p>
      {cur && (
        <div className="notice">
          지금 쓰는 목소리: <b>{voiceLabel(cur)}</b> · <Link href="/video">영상 만들러 가기 →</Link>
        </div>
      )}
      {err && <div className="notice-error">{err}</div>}
      <div className="vv-tabs" role="group" aria-label="목소리 나눠 보기">
        {[{ sex: "all", name: "전체" } as const, ...VOICE_GROUPS].map((g) => (
          <button key={g.sex} type="button" aria-pressed={sex === g.sex} className={sex === g.sex ? "on" : ""} onClick={() => setSex(g.sex)}>
            {g.name} <small>{g.sex === "all" ? OWN_VOICES.length : OWN_VOICES.filter((v) => v.sex === g.sex).length}</small>
          </button>
        ))}
      </div>
      {VOICE_GROUPS.filter((g) => sex === "all" || sex === g.sex).map((g) => (
        <section key={g.sex} className={`vv-sec ${g.sex}`}>
          <h2 className="vv-h">{g.name} 목소리</h2>
          <div className="vv-grid">{OWN_VOICES.filter((v) => v.sex === g.sex).map(card)}</div>
        </section>
      ))}
    </>
  );
}

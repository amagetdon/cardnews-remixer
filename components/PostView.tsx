"use client";

import { useEffect, useRef, useState, type MouseEvent } from "react";
import { createPortal } from "react-dom";

/**
 * 게시물 보기 — 새 탭으로 인스타를 여는 대신 스튜디오 안에서 인스타 공식 퍼가기 화면으로 띄운다.
 * (인스타는 게시물을 많이 열면 로그인한 계정의 게시물 페이지를 한동안 429 로 막는다. 퍼가기 화면은 그때도 열린다)
 */
type Post = { code: string; account: string; caption?: string; thumb?: boolean };

export default function PostView({ post, kind }: { post: Post; kind: "p" | "reel" }) {
  const { code } = post;
  const [open, setOpen] = useState(false);
  const url = `https://www.instagram.com/${kind}/${code}/`;
  const click = (e: MouseEvent) => {
    if (e.metaKey || e.ctrlKey || e.shiftKey || e.button) return; // 새 탭으로 열려는 것은 그대로
    e.preventDefault();
    setOpen(true);
  };
  return (
    <>
      <a className="btn btn-secondary" href={url} target="_blank" rel="noopener noreferrer" onClick={click}>
        게시물 보기
      </a>
      {open && createPortal(<Viewer post={post} thumb={`/api/${kind === "p" ? "hot" : "video"}/thumb/${code}`} url={url} onClose={() => setOpen(false)} />, document.body)}
    </>
  );
}

function Viewer({ post, thumb, url, onClose }: { post: Post; thumb: string; url: string; onClose: () => void }) {
  const box = useRef<HTMLDialogElement>(null);
  const frame = useRef<HTMLIFrameElement>(null);
  const [height, setHeight] = useState(0);
  const [late, setLate] = useState(false); // 퍼가기를 막은 게시물은 높이를 안 알려 준다 → 모아 둔 사진·글로 대신 보여 준다
  const blocked = late && !height;
  useEffect(() => {
    box.current?.showModal();
    const before = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    // 퍼가기 화면이 알려 주는 제 높이에 맞춘다
    const on = (e: MessageEvent) => {
      if (e.origin !== "https://www.instagram.com" || e.source !== frame.current?.contentWindow) return;
      try {
        const m = typeof e.data === "string" ? JSON.parse(e.data) : e.data;
        const h = Number(m?.details?.height);
        if (m?.type === "MEASURE" && h > 100) setHeight(Math.min(h, 4000));
      } catch {}
    };
    window.addEventListener("message", on);
    const t = setTimeout(() => setLate(true), 5000);
    return () => {
      window.removeEventListener("message", on);
      clearTimeout(t);
      document.body.style.overflow = before;
    };
  }, []);
  return (
    <dialog ref={box} className="post-view" aria-label="게시물 보기" onClose={onClose} onClick={(e) => e.target === box.current && box.current?.close()}>
      <div className="post-view-in">
        <div className="post-view-head">
          <b>게시물 보기</b>
          <button type="button" className="btn btn-secondary btn-sm" onClick={() => box.current?.close()}>닫기</button>
        </div>
        <div className="post-view-body">
          {blocked ? (
            <div className="post-view-own">
              {/* eslint-disable-next-line @next/next/no-img-element */}
              {post.thumb && <img src={thumb} alt="" />}
              <p><b>@{post.account}</b></p>
              {post.caption && <p>{post.caption}</p>}
            </div>
          ) : (
            <iframe ref={frame} src={`https://www.instagram.com/p/${post.code}/embed/captioned/`} title="인스타그램 게시물" style={height ? { height } : undefined} allow="autoplay; encrypted-media; fullscreen" allowFullScreen />
          )}
        </div>
        <p className="post-view-foot">
          {blocked && "올린 사람이 밖에서 보기를 막아서 첫 화면만 보여요. "}
          <a href={url} target="_blank" rel="noopener noreferrer">인스타그램에서 열기</a>
        </p>
      </div>
    </dialog>
  );
}

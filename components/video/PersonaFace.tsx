import { BUILTIN_PERSONAS, type Persona } from "@/lib/video/persona";

/** 페르소나 캐릭터 그림 (public/personas) — 내 페르소나는 복사해 온 원래 캐릭터, 새로 만든 건 '글 쓰는 사람' */
export const personaFace = (p: Pick<Persona, "id" | "from">): string => {
  const base = [p.id, p.from].find((x) => BUILTIN_PERSONAS.some((b) => b.id === x));
  return `/personas/${base ? base.replace("p-", "") : "my"}.webp`;
};

/** 'AI가 알아서 고르기' 그림 */
export const AUTO_FACE = "/personas/auto.webp";

export default function PersonaFace({ p, size }: { p: Pick<Persona, "id" | "from">; size: number }) {
  // eslint-disable-next-line @next/next/no-img-element
  return <img className="vp-face" src={personaFace(p)} alt="" width={size} height={size} loading="lazy" />;
}

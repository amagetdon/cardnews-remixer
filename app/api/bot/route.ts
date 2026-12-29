import { NextResponse } from "next/server";
import { zodTextFormat } from "openai/helpers/zod";
import { z } from "zod";
import { FAQS, PAGES, PAGE_IDS, searchFaq, type PageId } from "@/lib/bot/guide";
import { TEXT_MODEL, friendlyError, isMockMode, isQuotaError, openai, withApiKey } from "@/lib/openai";
import { AUTH_ENABLED } from "@/lib/supabase/env";
import { currentUser } from "@/lib/supabase/server";
import { requestApiKey } from "@/lib/user-key";
import { OWN_VOICES } from "@/lib/video/shared";
import { BUILTIN_PERSONAS } from "@/lib/video/persona";

export const runtime = "nodejs";
export const maxDuration = 60;

type Msg = { role: "user" | "bot"; text: string };
const Out = z.object({
  answer: z.string().describe("답. 해요체, 짧고 쉽게. 하는 순서가 있으면 줄마다 '1. '처럼 번호. 마크다운·주소·이모지 금지"),
  links: z.array(z.enum(PAGE_IDS)).describe("답을 보고 바로 가면 되는 화면 0~3개. 가장 먼저 갈 곳부터"),
});

const SYSTEM = [
  "당신은 '돈작가 스튜디오'의 도우미 '돈어시'입니다. 컴퓨터가 서툰 사람도 바로 따라 할 수 있게 한국어 해요체로 답합니다.",
  "아래 <안내>에 있는 사실만으로 답하세요. 안내에 없는 기능·가격·일정·주소는 지어내지 말고, 모르면 모른다고 말한 뒤 운영자에게 물어보라고 하세요.",
  "돈작가 스튜디오와 관련 없는 부탁(숙제, 코드, 투자 조언 등)은 정중히 거절하고 스튜디오에서 도울 수 있는 것을 알려 주세요.",
  "이용자가 API 키나 비밀번호를 적으면 그 값을 되풀이하지 말고, 채팅에 적지 말고 API 연결 화면에 넣으라고 하세요.",
  "주소는 글에 쓰지 말고 links 로만 고르세요.",
  `<갈 수 있는 화면>\n${PAGE_IDS.map((id) => `${id}: ${PAGES[id].label}`).join("\n")}\n</갈 수 있는 화면>`,
  `<안내>\n${FAQS.map((f) => `Q. ${f.q}\nA. ${f.a}\n화면: ${f.links.join(", ")}`).join("\n\n")}\n</안내>`,
  `<고를 수 있는 목소리>\n${OWN_VOICES.map((v) => v.label).join("\n")}\n</고를 수 있는 목소리>`,
  `<기본 페르소나>\n${BUILTIN_PERSONAS.map((p) => `${p.name}: ${p.desc}`).join("\n")}\n</기본 페르소나>`,
].join("\n\n");

/** 키가 없거나 AI 가 막혔을 때 — 미리 써 둔 답으로 */
function fromFaq(text: string, note?: string, first?: PageId) {
  const [best, ...rest] = searchFaq(text);
  const links = [...new Set([...(first ? [first] : []), ...(best?.links ?? (["connect"] as PageId[]))])].slice(0, 3);
  return {
    mode: "faq" as const,
    answer: best ? best.a : "그 질문은 미리 준비한 답이 없어요. 아래에서 비슷한 질문을 골라 보세요.",
    note,
    links,
    more: (best ? rest : FAQS.slice(0, 4)).map((f) => f.id),
  };
}

/** 돈어시 — 로그인한 사람만. 본인 OpenAI 키가 있으면 AI 답, 없으면 준비한 답 (운영자 키 대납 없음) */
export async function POST(req: Request) {
  if (AUTH_ENABLED ? !(await currentUser()) : !isMockMode()) return NextResponse.json({ error: "로그인하면 돈어시를 쓸 수 있어요." }, { status: 401 });
  const b = (await req.json().catch(() => null)) as { messages?: Msg[]; path?: string } | null;
  const msgs = (Array.isArray(b?.messages) ? b.messages : []).filter((m) => (m?.role === "user" || m?.role === "bot") && typeof m.text === "string").slice(-8);
  const last = msgs.at(-1);
  const text = last?.role === "user" ? last.text.trim().slice(0, 500) : "";
  if (!text) return NextResponse.json({ error: "궁금한 것을 적어 주세요." }, { status: 400 });

  let key = "";
  try {
    key = await requestApiKey();
  } catch {
    /* 키나 이용 코드가 아직 없음 → 준비한 답으로 */
  }
  if (!key) return NextResponse.json(fromFaq(text, AUTH_ENABLED ? "API 키를 연결하면 더 자세히 대화할 수 있어요." : undefined));

  try {
    const res = await withApiKey(key, () =>
      openai({ maxRetries: 1, timeout: 25_000 }).responses.parse({
        model: TEXT_MODEL,
        instructions: SYSTEM,
        input: [
          ...msgs.slice(0, -1).map((m) => ({ role: m.role === "user" ? ("user" as const) : ("assistant" as const), content: m.text.slice(0, 1200) })),
          { role: "user" as const, content: `${text}\n\n(지금 보고 있는 화면: ${String(b?.path ?? "").slice(0, 60)})` },
        ],
        text: { format: zodTextFormat(Out, "don_bot") },
        reasoning: { effort: "low" },
        max_output_tokens: 2000,
        store: false,
      }),
    );
    const out = res.output_parsed;
    if (!out?.answer.trim()) return NextResponse.json(fromFaq(text));
    return NextResponse.json({ mode: "ai", answer: out.answer.replace(/\*\*/g, "").trim(), links: [...new Set(out.links)].slice(0, 3), more: [] });
  } catch (e) {
    console.error("[bot]", e instanceof Error ? e.name : "오류");
    return NextResponse.json(fromFaq(text, friendlyError(e), isQuotaError(e) ? "openaiBilling" : undefined));
  }
}

// 대본 품질 규칙 테스트 — node scripts/test-script.mjs
import assert from "node:assert/strict";
import { BUILTIN_PERSONAS, lengthRange, copiedRun } from "../lib/video/persona.ts";
import { PLAN_BUDGET, badness, callTimeout, retryDelay, checkScript, chars, lineLimit, paceBudget, repeatedLines, splitLongLines, targetRange, tidyCaption, tidyLine } from "../lib/video/quality.ts";
import { DISCLOSURE } from "../lib/caption.ts";
import { CAPTION_END, captionCta, dmFor, pinnedFor } from "../lib/video/post.ts";

let n = 0;
const test = (name, fn) => { fn(); n++; console.log("ok", name); };
const CTA = "댓글에 '나도' 남겨주세요";

test("기본 페르소나 6개, 이름이 타임투와 같은 6종", () => {
  assert.deepEqual(BUILTIN_PERSONAS.map((p) => p.name), ["고수비법형", "지인추천형", "오해반전형", "목격충격형", "가족반응형", "일반형"]);
});

test("기본 페르소나 예시 대본은 자기 검사를 통과 (길이·후킹·이모지·과장·금지어)", () => {
  for (const p of BUILTIN_PERSONAS) {
    const lines = p.example.split("\n");
    const r = lengthRange(p.length);
    const issues = checkScript(lines, { persona: p, source: "", cta: CTA, range: r });
    assert.equal(issues.length, 0, `${p.name}: ${issues.map((x) => x.msg).join(" / ")} (${chars(lines.join(""))}자)`);
    console.log(`    ${p.name} ${chars(lines.join(""))}자 (${r.min}~${r.max})`);
  }
});

test("걸러야 할 대본은 걸린다", () => {
  const p = BUILTIN_PERSONAS[1];
  const r = { min: 150, max: 260 };
  const codes = (t) => checkScript(t, { persona: p, source: "THIS SHIMMERING EYESHADOW IS THE BEST PRODUCT EVER MADE FOR EVERYONE", cta: CTA, range: r }).map((x) => x.code);
  assert.ok(codes(["안녕하세요 오늘은 소개해 드릴게요"]).includes("hook"));
  assert.ok(codes(["이거 써 보세요 ✨"]).includes("emoji"));
  assert.ok(codes(["피부가 90% 좋아져요"]).includes("hype"));
  assert.ok(codes(["역대급 인생템이에요"]).includes("banned"));
  assert.ok(codes(["짧아요"]).includes("short"));
  assert.ok(codes(["이거 꼭 보세요", "타일 틈새까지 신경 쓰인다면"]).includes("end"), "끊긴 마지막 줄");
  assert.ok(!codes(["이거 꼭 보세요", "매일 쓰게 돼요"]).includes("end"));
  assert.ok(codes(["가".repeat(300)]).includes("long"));
  assert.ok(copiedRun("this shimmering eyeshadow is the best product ever made for everyone wow", "THIS SHIMMERING EYESHADOW IS THE BEST PRODUCT EVER MADE FOR EVERYONE"));
});

test("소스 길이 예산 — 1.2배, 초당 6.6자, 여유 10%", () => {
  assert.equal(paceBudget(30, 1.2), Math.floor(30 * 0.9 * 6.6 * 1.2));
  const r = targetRange(BUILTIN_PERSONAS[1], 20, 1.2); // 짧은 소스면 위쪽을 줄인다
  assert.ok(r.max <= lengthRange("150~260자").max && r.max >= r.min + 20, JSON.stringify(r));
});

test("줄 정리·캡션 정리 — 마침표·이모지 빼기, 해시태그 빼기, 첫 줄 이모지 하나", () => {
  assert.equal(tidyLine("진짜 편해요!! ✨"), "진짜 편해요");
  const c = tidyCaption("이거 하나로 끝 ✨🔥\n\n본문이에요 #살림템 #쿠팡\n\n" + CTA, CTA);
assert.equal(c, "이거 하나로 끝 ✨\n댓글에 💙나도💙 남겨주세요!\n\n본문이에요\n\n" + CAPTION_END + "\n\n" + DISCLOSURE);
});

test("캡션 구조 — [광고] 줄·잘못된 고지는 빼고, 후킹 → 댓글 안내 → 본문 → 마지막 안내 → 쿠팡 파트너스 고지(맨 끝, 정확한 문구)", () => {
  assert.equal(DISCLOSURE, "이 포스팅은 쿠팡 파트너스 활동의 일환으로, 이에 따른 일정액의 수수료를 제공받습니다.");
  const c = tidyCaption("[광고] 쿠팡 파트너스 활동으로 수수료를 받을 수 있어요\n\n폰에 렌즈를 끼워 봤어요 📸\n\n멀리 있는 등대도 담겨요.\n\n" + CTA + "\n\n*쿠팡파트너스 활동의 일환으로 일정액의 수수료를 제공받습니다*", CTA);
  assert.equal(c, "폰에 렌즈를 끼워 봤어요 📸\n댓글에 💙나도💙 남겨주세요!\n\n멀리 있는 등대도 담겨요.\n\n" + CAPTION_END + "\n\n" + DISCLOSURE);
  assert.ok(!c.includes("[광고]"));
  assert.ok(c.endsWith(DISCLOSURE));
  assert.equal(c.split(DISCLOSURE).length, 2, "고지는 한 번만");
});


test("고정 댓글·자동 DM — 키워드와 검색 단어가 들어가고, AI 가 붙인 안내 줄은 두 번 나오지 않는다", () => {
  assert.equal(captionCta("댓글에 '링크' 남겨주세요"), "댓글에 💙링크💙 남겨주세요!");
  assert.equal(captionCta("프로필에서 확인하세요"), "프로필에서 확인하세요");
  assert.ok(pinnedFor("댓글에 '링크' 남겨주세요", "자석젤").startsWith("💬 댓글에 💙링크💙 남겨주시면"));
  assert.match(pinnedFor(CTA, "자석젤"), /< 0 or 자석젤 >/);
  assert.match(dmFor("자석젤"), /< 0 or 자석젤 > 검색해주세요/);
  assert.match(dmFor(), /쿠팡 파트너스/);
  const c = tidyCaption("🍼 필수템!\n댓글에 💙나도💙 남겨주세요!\n\n본문이에요\n\n💬 궁금하신 분들은 댓글 남겨주세요 👉", CTA);
  assert.equal(c.split("남겨주세요").length, 3, c);
  assert.ok(tidyCaption("이모지 없는 첫 줄\n본문", CTA).startsWith("✨ 이모지 없는 첫 줄\n댓글에"));
});

const R = { min: 40, max: 200 };
test("① 빈 대본 — 다시 쓴 결과가 비면 원래 대본보다 무조건 나쁨", () => {
  assert.equal(badness(1, 0, 1), Infinity);
  assert.ok(badness(3, 6, 0.5) < badness(0, 0, 0), "문제 3개짜리 대본이 빈 대본보다 낫다");
  assert.equal(badness(2, 6, 0.25), 2.25);
  assert.deepEqual(checkScript([], { source: "", cta: CTA, range: R }).map((q) => q.code), ["empty"]);
});

test("② 시간 예산 — 쓰기 1번 + 다시 쓰기 2번 + 심사가 함수 한도(300초) 안에", () => {
  const b = PLAN_BUDGET;
  assert.ok(b.total <= 290_000, "함수 한도 300초보다 여유");
  // 최악: 호출마다 시간 한도를 다 써도 쓰기 3번 + 심사 ≤ total
  let now = 0, calls = 0;
  for (;;) { const t = callTimeout(0, now); if (!t || calls === 3) break; now += t; calls++; }
  assert.ok(calls >= 2, `쓰기 + 다시 쓰기 최소 1번은 들어감 (${calls}번)`);
  assert.ok(now + b.judge <= b.total, `쓰기 ${now / 1000}초 + 심사 ${b.judge / 1000}초 ≤ ${b.total / 1000}초`);
  assert.equal(callTimeout(0, b.total - b.judge - 10_000), 0, "남은 시간이 모자라면 호출 안 함");
  assert.equal(callTimeout(0, 0), b.perCall, "호출 하나는 perCall 까지");
});

test("③ 한 줄 길이 — 한도를 넘는 줄은 검사에 걸리고, 남으면 자막 규칙으로 쪼갠다", () => {
  const long = "직접 써 보니 손잡이를 잡은 채로 폰 카메라 화면을 볼 수 있어요";
  assert.equal(lineLimit(16), 21);
  const q = checkScript(["폰에 이걸 붙인다고요", long, "이렇게 들고 다녀요"], { source: "", cta: CTA, range: R, maxChars: 16 });
  assert.ok(q.some((x) => x.code === "linelen"), JSON.stringify(q));
  assert.ok(!checkScript(["폰에 이걸 붙인다고요", "손잡이를 잡고 찍어요"], { source: "", cta: CTA, range: R, maxChars: 16 }).some((x) => x.code === "linelen"));
  const out = splitLongLines([{ text: long, scene: 3 }, { text: "짧은 줄이에요", scene: 5 }], 16);
  assert.ok(out.length >= 3, JSON.stringify(out));
  assert.equal(out.map((l) => l.text).join(" ").replace(/\s/g, ""), (long + "짧은 줄이에요").replace(/\s/g, ""), "글자는 그대로");
  assert.ok(out.every((l) => chars(l.text) <= lineLimit(16)), JSON.stringify(out));
  assert.ok(out.slice(0, -1).every((l) => l.scene === 3));
});

test("④ 여러 제품 영상 — 하나만 골라 쓰라는 지시가 대본 작가 지시에 들어감", async () => {
  const src = (await import("node:fs")).readFileSync(new URL("../lib/video/writer.ts", import.meta.url), "utf8");
  assert.ok(/MULTI_PRODUCT_RULE =\s*\n?\s*"영상에 여러 제품이 나오면[^"]*하나만 골라/.test(src), "규칙 문구");
  assert.ok(/MULTI_PRODUCT_RULE,/.test(src), "instructions 에 들어감");
  assert.ok(/product: z\.string\(\)\.describe\("이 대본이 소개할 제품 딱 하나/.test(src), "facts.product 는 하나");
});

test("⑤ 되풀이 — 같은 말·겹치는 줄은 걸린다", () => {
  const t = ["남편이 이 렌즈 보고 한 말", "바다 쪽을 비춰 보니까", "멀리 있던 등대도 보이네요", "꼭 작은 카메라 같죠", "멀리 등대도 보이네요"];
  assert.deepEqual(repeatedLines(t), [[3, 5]]);
  const q = checkScript(t, { source: "", cta: CTA, range: R });
  assert.ok(q.some((x) => x.code === "repeat" && x.msg.includes("5번째")), JSON.stringify(q));
  assert.deepEqual(repeatedLines(["손잡이를 잡고 찍어요", "끈으로 들고 다녀요", "등대도 보이네요"]), []);
});

test("기본 페르소나 예시 대본은 한 줄 길이·되풀이 검사도 통과", () => {
  for (const p of BUILTIN_PERSONAS) {
    const lines = p.example.split("\n").map((x) => tidyLine(x)).filter(Boolean);
    const q = checkScript(lines, { persona: p, source: "", cta: CTA, range: lengthRange(p.length), maxChars: 16 }).filter((x) => x.code === "linelen" || x.code === "repeat");
    assert.deepEqual(q, [], p.name + " " + JSON.stringify(q));
  }
});


test("운영 재검증 ① 1분당 한도·서버 오류·연결 끊김만 기다렸다 다시, 잔액·키 문제는 바로 알림", () => {
  assert.equal(retryDelay({ status: 429 }, 0), 2000);
  assert.equal(retryDelay({ status: 429, retryAfterSec: 3 }, 0), 3000);
  assert.equal(retryDelay({ status: 429, retryAfterSec: 120 }, 0), 15000, "최대 15초");
  assert.equal(retryDelay({ status: 500 }, 1), 4000);
  assert.equal(retryDelay({}, 0), 2000, "연결 끊김");
  assert.equal(retryDelay({ status: 429, quota: true }, 0), null, "잔액 부족은 기다려도 소용없음");
  assert.equal(retryDelay({ status: 401 }, 0), null);
  assert.equal(retryDelay({ status: 400 }, 0), null);
});

test("운영 재검증 ② 긴 영상에서 출력이 잘리지 않게 — 한도 16000, 잘리면 짧게 생각해서 다시, 전부 실패면 첫 이유 그대로", async () => {
  const fs = await import("node:fs");
  const w = fs.readFileSync(new URL("../lib/video/writer.ts", import.meta.url), "utf8");
  assert.ok(/WRITE_MAX_TOKENS = 16000/.test(w));
  assert.ok(/max_output_tokens: WRITE_MAX_TOKENS/.test(w));
  assert.ok(/req\(extra, "low"\)/.test(w), "low 로 한 번 더");
  const r = fs.readFileSync(new URL("../app/api/video/plan/route.ts", import.meta.url), "utf8");
  assert.ok(/throw failed\[0\]/.test(r), "전부 실패하면 첫 실패 이유");
});

test("운영 재검증 ③ 되풀이 — 운영에서 놓친 겹침(55%)도 걸리고, 심사가 고친 줄이 되풀이를 만들지 않음", async () => {
  assert.deepEqual(repeatedLines(["손잡이를 이렇게 쥐고서", "멀리 있는 풍경도 겨눠 보고", "멀리 있는 풍경도 보이네요"]), [[2, 3]]);
  assert.deepEqual(repeatedLines(["손에 들고 다니다가", "화면으로 풍경을 살펴보니까", "이렇게 손에 들고 다녀요"]), [[1, 3]]);
  assert.deepEqual(repeatedLines(["폰에 끼우는 렌즈를", "카메라 쪽에 맞춰", "손으로 돌려 끼워요", "그립도 함께 잡고"]), []);
  const w = (await import("node:fs")).readFileSync(new URL("../lib/video/writer.ts", import.meta.url), "utf8");
  assert.ok(/repeatedLines\(\[o\.text, fix\]\)/.test(w) && /!dup\)/.test(w), "심사 고침 줄 되풀이 막기");
});

console.log(`\n${n}개 통과`);

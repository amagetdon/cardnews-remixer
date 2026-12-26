// 대본 품질 규칙 테스트 — node scripts/test-script.mjs
import assert from "node:assert/strict";
import { BUILTIN_PERSONAS, lengthRange, copiedRun } from "../lib/video/persona.ts";
import { checkScript, chars, paceBudget, targetRange, tidyCaption, tidyLine } from "../lib/video/quality.ts";
import { DISCLOSURE } from "../lib/caption.ts";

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
  assert.equal(c, "이거 하나로 끝 ✨\n\n본문이에요\n\n" + CTA + "\n\n" + DISCLOSURE);
});

test("캡션 구조 — [광고] 줄·잘못된 고지는 빼고, 후킹 → 본문 → 댓글 안내 → 쿠팡 파트너스 고지(맨 끝, 정확한 문구)", () => {
  assert.equal(DISCLOSURE, "이 포스팅은 쿠팡 파트너스 활동의 일환으로, 이에 따른 일정액의 수수료를 제공받습니다.");
  const c = tidyCaption("[광고] 쿠팡 파트너스 활동으로 수수료를 받을 수 있어요\n\n폰에 렌즈를 끼워 봤어요 📸\n\n멀리 있는 등대도 담겨요.\n\n" + CTA + "\n\n*쿠팡파트너스 활동의 일환으로 일정액의 수수료를 제공받습니다*", CTA);
  assert.equal(c, "폰에 렌즈를 끼워 봤어요 📸\n\n멀리 있는 등대도 담겨요.\n\n" + CTA + "\n\n" + DISCLOSURE);
  assert.ok(!c.includes("[광고]"));
  assert.ok(c.endsWith(DISCLOSURE));
  assert.equal(c.split(DISCLOSURE).length, 2, "고지는 한 번만");
});

console.log(`\n${n}개 통과`);

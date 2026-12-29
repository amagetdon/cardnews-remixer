// 영상 템플릿 계정 저장: 합치기 규칙 + 사진 템플릿과 섞이지 않는지 + 두 기기 흉내
import assert from "node:assert/strict";
import { joinTemplates, okVideo, splitTemplates } from "../lib/me-data.ts";

let n = 0;
const ok = (name, f) => Promise.resolve(f()).then(() => (n++, console.log("✓", name)));
const V = (ids, x = {}) => ({ at: 1, templates: ids.map((id) => ({ id })), favs: [], active: null, wmText: "", wmLogo: "", ad: null, ...x });
const ids = (d) => d.templates.map((t) => t.id).join();

// 서버 흉내 (칸 하나에 사진·영상을 같이 넣는 진짜 함수 사용)
let row = null;
let down = false;
globalThis.fetch = async (_u, init) => {
  if (down) throw new Error("offline");
  const was = splitTemplates(row);
  if (init?.method === "PUT") {
    const b = JSON.parse(init.body);
    if (b.video) assert.ok(okVideo(b.video));
    row = joinTemplates(b.templates ?? was.templates, b.video ?? was.video);
    return { ok: true, json: async () => ({ ok: true }) };
  }
  return { ok: true, json: async () => ({ uid: "me", ...was }) };
};
globalThis.window = new EventTarget();
let q = 0;
const device = async () => {
  const m = new Map();
  const store = { getItem: (k) => m.get(k) ?? null, setItem: (k, v) => void m.set(k, String(v)), removeItem: (k) => void m.delete(k) };
  const lib = await import(`../lib/video-sync.ts?d=${++q}`);
  const on = () => (globalThis.localStorage = store);
  const wait = (ms) => new Promise((r) => setTimeout(r, ms));
  return {
    save: async (list, ms = 1100) => (on(), store.setItem("video.templates.v1", JSON.stringify(list.map((id) => ({ id })))), lib.videoChanged(), await wait(ms)),
    login: async (uid = "me") => (on(), lib.pullVideo(uid, splitTemplates(row).video), await wait(20)),
    out: () => (on(), lib.videoSignedOut()),
    has: () => JSON.parse(m.get("video.templates.v1") || "[]").map((t) => t.id).join(),
  };
};
const { settle } = await import("../lib/video-sync.ts");

await ok("사진 목록에 영상 묶음이 섞여 나오지 않는다", () => {
  const s = splitTemplates(joinTemplates([{ id: "p1" }], V(["a"])));
  assert.deepEqual(s.templates, [{ id: "p1" }]);
  assert.equal(ids(s.video), "a");
  assert.equal(splitTemplates(null).video, null);
  assert.equal(joinTemplates(joinTemplates([], V(["a"])), V(["b"])).length, 1);
});
await ok("처음 맞추는 기기는 양쪽을 합친다", () => {
  const r = settle(V(["pc"]), V(["phone"], { active: "phone" }), {}, "me");
  assert.equal(ids(r.data), "pc,phone");
  assert.equal(r.data.active, "phone");
  assert.ok(r.push);
});
await ok("맞춘 뒤에는 다른 기기에서 지운 것도 지워진다", () => assert.equal(ids(settle(V(["a", "b"]), V(["a"], { at: 5 }), { uid: "me", at: 1 }, "me").data), "a"));
await ok("다른 계정 것과 섞이지 않는다", () => assert.equal(ids(settle(V(["남의것"]), null, { uid: "other", at: 1 }, "me").data), ""));
await ok("두 기기: 합치기 → 추가 → 지우기 → 인터넷 끊김", async () => {
  row = [{ id: "photo" }];
  const pc = await device(), phone = await device();
  await pc.save(["pc"], 10);
  await phone.save(["phone"], 10);
  await pc.login();
  await phone.login();
  await pc.login();
  assert.equal(pc.has().split(",").sort().join(), "pc,phone");
  await phone.save(["phone", "pc", "new"]);
  await pc.login();
  assert.equal(pc.has(), "phone,pc,new");
  await pc.save(["new"]);
  await phone.login();
  assert.equal(phone.has(), "new");
  down = true;
  await pc.save(["new", "offline"]);
  down = false;
  await pc.login();
  await phone.login();
  assert.equal(phone.has(), "new,offline");
  assert.deepEqual(splitTemplates(row).templates, [{ id: "photo" }]);
});
console.log(`${n}개 통과`);

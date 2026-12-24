const test = require("node:test");
const assert = require("node:assert/strict");
const lib = require("../lib");

const family = {
  members: [{ id: "member1", name: "パパ" }, { id: "member2", name: "ママ" }],
  intervalHours: 3, dutyOrder: ["member1", "member2"], dutyIndex: 1,
  notify: { dutyLeadMinutes: 10, overdueMinutes: 30 }
};
const T0 = lib.jstToMs("2026-12-24", "12:00");
const milk = { kind: "milk", amount: 120, timestamp: T0, createdAt: T0 };
const min = 60000;

function run(now, state) { return lib.decideNotifications({ now, lastMilk: milk, family, state }); }

test("記録直後は20秒待ってから次の担当（ママ）に予告", () => {
  assert.equal(run(T0 + 5000, null).sends.length, 0);
  const r = run(T0 + 30000, null);
  assert.deepEqual(r.sends.map(s => [s.type, s.memberId]), [["announce", "member2"]]);
  assert.match(r.sends[0].url, /alarm=/);
  assert.equal(run(T0 + 60000, r.state).sends.length, 0, "2回目は送らない");
});

test("1.1 予定の10分前に担当の人だけ・1回だけ", () => {
  let s = run(T0 + 30000, null).state;
  assert.equal(run(T0 + 169 * min, s).sends.length, 0);
  const r = run(T0 + 170 * min, s);
  assert.deepEqual(r.sends.map(x => [x.type, x.memberId]), [["duty", "member2"]]);
  assert.equal(run(T0 + 171 * min, r.state).sends.length, 0);
});

test("1.2 目安から30分すぎたら全員に（memberId なし）", () => {
  let s = run(T0 + 30000, null).state;
  s = run(T0 + 170 * min, s).state;
  const r = run(T0 + 210 * min, s);
  assert.deepEqual(r.sends.map(x => [x.type, x.memberId]), [["overdue", undefined]]);
});

test("担当未設定なら 1.1 は送らず、1.2 は送る", () => {
  const f = { ...family, dutyOrder: [], schedule: {} };
  const r1 = lib.decideNotifications({ now: T0 + 170 * min, lastMilk: milk, family: f, state: null });
  assert.equal(r1.sends.filter(s => s.type !== "overdue").length, 0);
  const r2 = lib.decideNotifications({ now: T0 + 210 * min, lastMilk: milk, family: f, state: r1.state });
  assert.equal(r2.sends[0].type, "overdue");
});

test("新しいミルクで状態がリセットされる", () => {
  const s = run(T0 + 210 * min, null).state;
  const milk2 = { ...milk, timestamp: T0 + 200 * min, createdAt: T0 + 200 * min };
  const r = lib.decideNotifications({ now: T0 + 201 * min, lastMilk: milk2, family, state: s });
  assert.equal(r.state.milkTs, milk2.timestamp);
  assert.equal(r.sends[0].type, "announce");
});

test("古すぎる予定（デプロイ直後など）は送らない", () => {
  assert.equal(run(T0 + 600 * min, null).sends.filter(s => s.type !== "announce").length, 0);
});

test("音声の解析", () => {
  const now = lib.jstToMs("2026-12-24", "13:00");
  const p = t => lib.parseVoiceText(t, { now, defaultMilk: 100 });
  assert.deepEqual(p("ミルク120").items, [{ kind: "milk", amount: 120 }]);
  assert.deepEqual(p("ミルク百二十ミリと授乳").items, [{ kind: "milk", amount: 120 }, { kind: "nursing" }]);
  assert.deepEqual(p("ミルク").items, [{ kind: "milk", amount: 100 }]);
  assert.deepEqual(p("おしっことうんち").items, [{ kind: "diaper", urine: "＋", stool: "＋" }]);
  assert.deepEqual(p("うんち").items, [{ kind: "diaper", urine: "－", stool: "＋" }]);
  assert.deepEqual(p("沐浴").items, [{ kind: "bath" }]);
  assert.deepEqual(p("搾乳60").items, [{ kind: "pumping", amount: 60 }]);
  assert.equal(p("こんにちは").items.length, 0);

  const r = p("10時半にミルク120");
  assert.deepEqual(r.items, [{ kind: "milk", amount: 120 }]);
  assert.equal(lib.jstParts(r.when).time, "10:30");
  assert.equal(lib.jstParts(p("ミルク120を12時に").when).time, "12:00");

  const late = p("23時にミルク80"); // 13時より未来 → 前日
  assert.equal(lib.jstParts(late.when).date, "2026-12-23");
});

test("保存データは画面側と同じ形", () => {
  const when = lib.jstToMs("2026-12-24", "09:05");
  const rec = lib.buildRecord({ kind: "milk", amount: 120 }, when);
  assert.equal(rec.date, "2026-12-24");
  assert.equal(rec.time, "09:05");
  assert.equal(rec.text, "ミルク 120ml");
  assert.equal(rec.timestamp, when);
});

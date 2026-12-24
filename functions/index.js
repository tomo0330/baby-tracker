// ささら記録のサーバー処理（Firebase Cloud Functions 第2世代）
//  - milkNotifier : 1分ごとに、担当の人・目安超過の通知を送る
//  - voice        : Siriショートカットからの音声記録を受け取る（画面を開かずに記録）
//  - testPush     : 画面の「テスト通知を送る」用

const { onSchedule } = require("firebase-functions/v2/scheduler");
const { onRequest } = require("firebase-functions/v2/https");
const { setGlobalOptions } = require("firebase-functions/v2");
const { defineSecret } = require("firebase-functions/params");
const logger = require("firebase-functions/logger");
const admin = require("firebase-admin");
const lib = require("./lib");

admin.initializeApp();
setGlobalOptions({ region: "asia-northeast1", maxInstances: 2 });

const db = admin.firestore();
const VOICE_KEY = defineSecret("VOICE_KEY");

const familyRef = db.doc("settings/family");
const stateRef = db.doc("settings/notifyState");

async function getLastMilk() {
  const snap = await db.collection("records").orderBy("timestamp", "desc").limit(50).get();
  const doc = snap.docs.find(d => lib.typeOf(d.data()) === "milk");
  return doc ? { id: doc.id, ...doc.data() } : null;
}

/** 条件に合う端末へ送る。無効になった端末は自動で削除する */
async function sendToDevices(send) {
  let query = db.collection("pushTokens").where(send.type, "==", true);
  if (send.memberId) query = query.where("memberId", "==", send.memberId);

  const snap = await query.get();
  const tokens = snap.docs.map(d => d.id);
  if (!tokens.length) {
    logger.info("送信先なし", { type: send.type, memberId: send.memberId || "" });
    return;
  }

  const res = await admin.messaging().sendEachForMulticast({
    tokens,
    data: { title: send.title, body: send.body, url: send.url || "./", tag: `sasara-${send.type}` },
    webpush: { headers: { Urgency: "high", TTL: "3600" } }
  });

  const dead = [];
  res.responses.forEach((r, i) => {
    const code = r.error?.code || "";
    if (code.includes("registration-token-not-registered") || code.includes("invalid-registration-token") || code.includes("invalid-argument")) {
      dead.push(tokens[i]);
    }
  });
  await Promise.all(dead.map(t => db.collection("pushTokens").doc(t).delete()));
  logger.info("通知送信", { type: send.type, success: res.successCount, failure: res.failureCount, removed: dead.length });
}

exports.milkNotifier = onSchedule(
  { schedule: "every 1 minutes", timeZone: "Asia/Tokyo", retryCount: 0 },
  async () => {
    const [familySnap, stateSnap, lastMilk] = await Promise.all([familyRef.get(), stateRef.get(), getLastMilk()]);
    const family = familySnap.exists ? familySnap.data() : {};
    const state = stateSnap.exists ? stateSnap.data() : null;

    const { state: nextState, sends } = lib.decideNotifications({ now: Date.now(), lastMilk, family, state });

    // 先に状態を保存して二重送信を防ぐ
    if (JSON.stringify(nextState) !== JSON.stringify(state)) await stateRef.set(nextState);
    for (const send of sends) await sendToDevices(send);
  }
);

exports.voice = onRequest({ secrets: [VOICE_KEY], cors: false }, async (req, res) => {
  const p = { ...(req.query || {}), ...(typeof req.body === "object" ? req.body : {}) };
  const text = String(p.text || "");
  const asJson = String(p.format || "json") !== "text";

  const reply = (status, body) => {
    if (asJson) res.status(status).json(body);
    else res.status(status).type("text/plain; charset=utf-8").send(body.message);
  };

  if (!p.key || String(p.key) !== VOICE_KEY.value()) {
    return reply(403, { ok: false, message: "合言葉が違います。ショートカットの key を確認してください。" });
  }

  const familySnap = await familyRef.get();
  const family = familySnap.exists ? familySnap.data() : {};
  const lastMilk = await getLastMilk();
  const defaultMilk = (lastMilk && lib.milkAmount(lastMilk)) || family.initialMilkAmount || 100;

  const { items, when } = lib.parseVoiceText(text, { defaultMilk });
  if (!items.length) {
    return reply(400, { ok: false, message: `「${text}」は記録できませんでした。ミルク120、おしっこ、うんち、沐浴のように話してください。` });
  }

  const batch = db.batch();
  for (const item of items) {
    const record = { ...lib.buildRecord(item, when), recordedBy: String(p.member || "") };
    let ref = db.collection("records").doc();
    // 体温は同じ日・同じ時間帯（朝/夜）を上書きする（画面側と同じ）
    if (record.kind === "temp") {
      const same = await db.collection("records").where("date", "==", record.date).get();
      const hit = same.docs.find(d => lib.typeOf(d.data()) === "temp" && d.data().period === record.period);
      if (hit) ref = hit.ref;
      item.period = record.period;
    }
    batch.set(ref, record);
  }
  await batch.commit();

  // ミルクを記録したら担当順を1つ進める（画面側の saveNew と同じ）
  let fam = family;
  if (items.some(i => i.kind === "milk")) {
    fam = await db.runTransaction(async tx => {
      const snap = await tx.get(familyRef);
      const f = snap.exists ? snap.data() : {};
      const order = lib.getDutyOrder(f);
      if (!order.length) return f;
      const dutyIndex = ((Number(f.dutyIndex) || 0) + 1) % order.length;
      tx.set(familyRef, { dutyOrder: order, dutyIndex }, { merge: true });
      return { ...f, dutyOrder: order, dutyIndex };
    });
  }

  const latestMilk = items.some(i => i.kind === "milk") ? { timestamp: lib.jstToMs(lib.jstParts(when).date, lib.jstParts(when).time) } : lastMilk;
  const interval = Number(fam.intervalHours) || 3;
  const next = latestMilk ? lib.recordTimestamp(latestMilk) + interval * 3600000 : null;
  const nextP = next ? lib.jstParts(next) : null;
  const dutyId = lib.currentDutyId(fam);
  const dutyName = lib.memberName(fam, dutyId);

  let message = `${items.map(lib.spokenLabel).join("、")}を記録しました。`;
  if (nextP) message += `次のミルクは${nextP.hour}時${nextP.minute}分${dutyName ? `、担当は${dutyName}さん` : ""}です。`;

  reply(200, {
    ok: true,
    message,
    nextTime: nextP ? nextP.time : "",
    dutyMemberId: dutyId,
    dutyName,
    isMine: !!(p.member && dutyId && String(p.member) === dutyId)
  });
});

exports.testPush = onRequest({ cors: ["https://tomo0330.github.io"] }, async (req, res) => {
  const token = String(req.body?.token || "");
  if (!token) return res.status(400).send("token がありません");

  const doc = await db.collection("pushTokens").doc(token).get();
  if (!doc.exists) return res.status(404).send("このスマホは登録されていません");

  try {
    await admin.messaging().send({
      token,
      data: { title: "🍼 テスト通知", body: "ささら記録からの通知は届いています", url: "./", tag: "sasara-test" },
      webpush: { headers: { Urgency: "high" } }
    });
    res.send("ok");
  } catch (error) {
    logger.error(error);
    res.status(500).send(error.code || "送信に失敗しました");
  }
});

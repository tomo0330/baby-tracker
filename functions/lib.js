// サーバー側の共通処理（音声テキストの解析・日時・担当の計算）
// 画面側 script.js の parseVoiceText と同じ考え方。

const JST_OFFSET = 9 * 60 * 60 * 1000;

/** ミリ秒 → 日本時間の { date: "YYYY-MM-DD", time: "HH:MM" } */
function jstParts(ms) {
  const d = new Date(ms + JST_OFFSET);
  const p = n => String(n).padStart(2, "0");
  return {
    date: `${d.getUTCFullYear()}-${p(d.getUTCMonth() + 1)}-${p(d.getUTCDate())}`,
    time: `${p(d.getUTCHours())}:${p(d.getUTCMinutes())}`,
    hour: d.getUTCHours(),
    minute: d.getUTCMinutes()
  };
}

/** 日本時間の date/time 文字列 → ミリ秒（画面側の new Date(`${date}T${time}:00`) と同じ値） */
function jstToMs(date, time) {
  const [y, m, d] = date.split("-").map(Number);
  const [h, mi] = (time || "00:00").split(":").map(Number);
  return Date.UTC(y, m - 1, d, h, mi) - JST_OFFSET;
}

function recordTimestamp(r) {
  if (typeof r.timestamp === "number") return r.timestamp;
  if (r.date) return jstToMs(r.date, r.time);
  return 0;
}

function typeOf(r) {
  if (r.kind) return r.kind;
  const t = String(r.text || "");
  if (t.includes("ミルク")) return "milk";
  if (t.includes("おしっこ") || t.includes("うんち")) return "diaper-legacy";
  if (t.includes("授乳")) return "nursing";
  if (t.includes("搾乳")) return "pumping";
  if (t.includes("沐浴")) return "bath";
  if (t.includes("体温")) return "temp";
  return "other";
}

function milkAmount(r) {
  if (r.amount !== undefined && r.amount !== null && r.amount !== "") return Number(r.amount);
  const m = String(r.text || "").match(/(\d+(?:\.\d+)?)\s*ml/i);
  return m ? Number(m[1]) : 0;
}

function getDutyOrder(family) {
  if (Array.isArray(family.dutyOrder) && family.dutyOrder.length) return family.dutyOrder;
  return Object.keys(family.schedule || {}).sort().map(k => family.schedule[k] || "");
}

function currentDutyId(family) {
  const order = getDutyOrder(family);
  if (!order.length) return "";
  return order[(Number(family.dutyIndex) || 0) % order.length] || "";
}

function memberName(family, id) {
  const members = family.members || [{ id: "member1", name: "パパ" }, { id: "member2", name: "ママ" }];
  return members.find(m => m.id === id)?.name || "";
}

function normalizeVoiceText(text) {
  let t = String(text || "")
    .replace(/[０-９]/g, c => String.fromCharCode(c.charCodeAt(0) - 0xFEE0))
    .replace(/[：]/g, ":")
    .replace(/ミリリットル|ミリ|㎖|ｍｌ|ＭＬ/gi, "ml");

  t = t.replace(/[一二三四五六七八九十百]+/g, k => {
    const d = { 一: 1, 二: 2, 三: 3, 四: 4, 五: 5, 六: 6, 七: 7, 八: 8, 九: 9 };
    let total = 0, num = 0;
    for (const c of k) {
      if (d[c]) num = d[c];
      else if (c === "十") { total += (num || 1) * 10; num = 0; }
      else if (c === "百") { total += (num || 1) * 100; num = 0; }
    }
    return String(total + num);
  });
  return t;
}

/**
 * 「ミルク120とおしっこ」などを記録の配列にする
 * @returns {{ items: object[], when: number }} when はミリ秒
 */
function parseVoiceText(rawText, { now = Date.now(), defaultMilk = 100 } = {}) {
  const text = normalizeVoiceText(rawText);
  const items = [];

  // 時刻の部分（「10時半」「10:30」）は量と取り違えないよう先に取り除く
  let when = now;
  const tm = text.match(/(\d{1,2})\s*(?:時|:)\s*(半|\d{1,2})?\s*分?/);
  let body = text;
  if (tm && Number(tm[1]) < 24) {
    const today = jstParts(now);
    const minutes = tm[2] === "半" ? 30 : Number(tm[2] || 0);
    let ms = jstToMs(today.date, `${String(tm[1]).padStart(2, "0")}:${String(minutes).padStart(2, "0")}`);
    if (ms > now + 5 * 60000) ms -= 24 * 60 * 60000; // 未来の時刻なら前日
    when = ms;
    body = text.replace(tm[0], " ");
  }

  const amountAfter = re => {
    const m = body.match(new RegExp(`(?:${re})[^0-9]{0,6}?(\\d{1,4})`));
    return m ? Number(m[1]) : null;
  };

  if (/ミルク|みるく/.test(body)) {
    items.push({ kind: "milk", amount: amountAfter("ミルク|みるく") ?? Number(defaultMilk) });
  }
  if (/搾乳|さく乳|さくにゅう/.test(body)) {
    const amount = amountAfter("搾乳|さく乳|さくにゅう");
    if (amount !== null) items.push({ kind: "pumping", amount });
  }
  if (/授乳|じゅにゅう|おっぱい|母乳/.test(body)) items.push({ kind: "nursing" });

  const pee = /おしっこ|オシッコ|尿|しっこ/.test(body);
  const poo = /うんち|ウンチ|うんこ|ウンコ|便/.test(body);
  const diaperOnly = /排泄|はいせつ|オムツ|おむつ/.test(body);
  if (pee || poo || diaperOnly) {
    items.push({ kind: "diaper", urine: pee || (diaperOnly && !poo) ? "＋" : "－", stool: poo ? "＋" : "－" });
  }
  if (/沐浴|もくよく|お風呂|おふろ|風呂/.test(body)) items.push({ kind: "bath" });

  // 体温：「体温36.8」「朝の体温36度8分」「熱37.2」
  if (/体温|たいおん|熱/.test(body)) {
    const m = body.match(/(3[4-9]|4[0-2])\s*(?:\.\s*(\d)|度\s*(\d)\s*分?|度)?/);
    if (m) {
      const value = Number(`${m[1]}.${m[2] || m[3] || 0}`);
      const period = /朝|あさ/.test(body) ? "morning" : /夜|よる|晩/.test(body) ? "evening" : null;
      items.push({ kind: "temp", value, period });
    }
  }

  return { items, when };
}

/** 解析結果 → Firestore に保存する形（画面側の saveNew と同じ項目） */
function buildRecord(item, when) {
  const { date, time } = jstParts(when);
  const base = { date, time, timestamp: jstToMs(date, time), createdAt: Date.now(), source: "siri" };
  switch (item.kind) {
    case "milk": return { ...base, kind: "milk", amount: item.amount, text: `ミルク ${item.amount}ml` };
    case "pumping": return { ...base, kind: "pumping", amount: item.amount, text: `搾乳 ${item.amount}ml` };
    case "nursing": return { ...base, kind: "nursing", text: "授乳" };
    case "diaper": return { ...base, kind: "diaper", urine: item.urine, stool: item.stool, text: `排泄 尿${item.urine} 便${item.stool}` };
    case "temp": {
      const period = item.period || (Number(time.slice(0, 2)) < 12 ? "morning" : "evening");
      const value = Math.round(item.value * 10) / 10;
      return { ...base, kind: "temp", period, value, text: `体温（${period === "morning" ? "朝" : "夜"}）${value.toFixed(1)}℃` };
    }
    default: return { ...base, kind: "bath", text: "沐浴" };
  }
}

function spokenLabel(item) {
  switch (item.kind) {
    case "milk": return `ミルク${item.amount}ミリ`;
    case "pumping": return `搾乳${item.amount}ミリ`;
    case "nursing": return "授乳";
    case "diaper":
      if (item.urine === "＋" && item.stool === "＋") return "おしっことうんち";
      return item.stool === "＋" ? "うんち" : "おしっこ";
    case "temp": return `${item.period === "evening" ? "夜の" : item.period === "morning" ? "朝の" : ""}体温${Math.floor(item.value)}度${Math.round(item.value * 10) % 10}分`;
    default: return "沐浴";
  }
}

/**
 * いま送るべき通知を判定する（副作用なし。テストしやすいよう分けている）
 * @returns {{ state: object, sends: {type:string, title:string, body:string, url:string, memberId?:string}[] }}
 */
function decideNotifications({ now, lastMilk, family, state }) {
  const sends = [];
  if (!lastMilk) return { state, sends };

  const milkTs = recordTimestamp(lastMilk);
  const interval = Number(family.intervalHours) || 3;
  const next = milkTs + interval * 3600000;
  const notify = family.notify || {};
  const lead = Number(notify.dutyLeadMinutes) || 0;
  const overdue = notify.overdueMinutes === undefined ? 30 : Number(notify.overdueMinutes) || 0;

  // 新しいミルクが記録されたら状態をリセット
  let s = state && state.milkTs === milkTs
    ? { ...state }
    : { milkTs, announced: false, dutySent: false, overdueSent: false };

  const dutyId = currentDutyId(family);
  const dutyName = memberName(family, dutyId);
  const nextHM = jstParts(next);
  const nextLabel = `${nextHM.hour}:${String(nextHM.minute).padStart(2, "0")}`;
  const alarmUrl = `./?alarm=${next}`;

  // 0. 予告：ミルクが記録されたら、次の担当の人に「次はあなた」と知らせる
  //    （担当順の更新を待つため、記録から20秒以上たってから）
  const createdAt = Number(lastMilk.createdAt) || milkTs;
  if (!s.announced && now - createdAt >= 20000) {
    s.announced = true;
    if (dutyId && now < next) {
      sends.push({
        type: "announce", memberId: dutyId,
        title: `🍼 次回 ${nextLabel} のミルクは${dutyName}さんの担当です`,
        body: "タップするとiPhoneのアラームをセットできます",
        url: alarmUrl
      });
    }
  }

  // 1.1 担当の時間：担当の人だけに
  const dutyAt = next - lead * 60000;
  if (!s.dutySent && now >= dutyAt) {
    s.dutySent = true;
    if (dutyId && now - dutyAt < 30 * 60000) {
      sends.push({
        type: "duty", memberId: dutyId,
        title: lead ? `🍼 あと${lead}分でミルクの時間です` : "🍼 ミルクの時間です",
        body: `${nextLabel} の担当は${dutyName}さんです`,
        url: "./"
      });
    }
  }

  // 1.2 目安を過ぎた：通知をオンにしている全員に
  const overdueAt = next + overdue * 60000;
  if (overdue > 0 && !s.overdueSent && now >= overdueAt) {
    s.overdueSent = true;
    if (now - overdueAt < 60 * 60000) {
      const last = jstParts(milkTs);
      sends.push({
        type: "overdue",
        title: `⏰ ミルクの目安を${overdue}分すぎています`,
        body: `前回のミルクは ${last.hour}:${String(last.minute).padStart(2, "0")}（予定 ${nextLabel}）。まだなら準備をお願いします`,
        url: "./"
      });
    }
  }

  return { state: s, sends };
}

module.exports = {
  jstParts, jstToMs, recordTimestamp, typeOf, milkAmount, getDutyOrder, currentDutyId,
  memberName, normalizeVoiceText, parseVoiceText, buildRecord, spokenLabel, decideNotifications
};

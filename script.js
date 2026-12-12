
import { initializeApp } from "https://www.gstatic.com/firebasejs/12.6.0/firebase-app.js";
import {
  getFirestore, collection, addDoc, updateDoc, deleteDoc, doc, onSnapshot
} from "https://www.gstatic.com/firebasejs/12.6.0/firebase-firestore.js";

const firebaseConfig = {
  apiKey: "AIzaSyAnI1td7RGrqVBKmGNXyFKc3o1sAu3zFpo",
  authDomain: "sasara-baby-tracker.firebaseapp.com",
  projectId: "sasara-baby-tracker",
  storageBucket: "sasara-baby-tracker.firebasestorage.app",
  messagingSenderId: "793144132852",
  appId: "1:793144132852:web:84e75f019dc435bf900aa1"
};

const app = initializeApp(firebaseConfig);
const db = getFirestore(app);
const recordsRef = collection(db, "records");

let recordsData = [];
let calendarMonth = new Date();
let viewDate = getTodayKey();
let currentFilter = "all";
let editingId = null;
let modalKind = "";

function dateKey(d) {
  return `${d.getFullYear()}-${String(d.getMonth()+1).padStart(2,"0")}-${String(d.getDate()).padStart(2,"0")}`;
}
function getTodayKey() {
  return dateKey(new Date());
}
function currentTime() {
  const d = new Date();
  return `${String(d.getHours()).padStart(2,"0")}:${String(d.getMinutes()).padStart(2,"0")}`;
}
function formatDate(s) {
  const [y,m,d] = s.split("-").map(Number);
  return `${y}年${m}月${d}日`;
}
function recordDate(r) {
  if (r.date) return r.date;
  if (r.timestamp) return dateKey(new Date(r.timestamp));
  return getTodayKey();
}
function timestamp(r) {
  if (typeof r.timestamp === "number") return r.timestamp;
  return new Date(`${recordDate(r)}T${r.time || "00:00"}:00`).getTime();
}
function typeOf(r) {
  if (r.kind) return r.kind;
  const t = String(r.text || "");
  if (t.includes("ミルク")) return "milk";
  if (t.includes("おしっこ") || t.includes("うんち")) return "diaper-legacy";
  if (t.includes("授乳")) return "nursing";
  if (t.includes("搾乳")) return "pumping";
  if (t.includes("沐浴")) return "bath";
  return "other";
}
function milkAmount(r) {
  if (r.amount !== undefined && r.amount !== null && r.amount !== "") return Number(r.amount);
  const m = String(r.text || "").match(/(\d+(?:\.\d+)?)\s*ml/i);
  return m ? Number(m[1]) : 0;
}
function sortedForDate(date) {
  return recordsData
    .filter(r => recordDate(r) === date)
    .sort((a,b) => timestamp(a)-timestamp(b));
}
function escapeHtml(s) {
  return String(s ?? "").replace(/[&<>"']/g, c => ({
    "&":"&amp;", "<":"&lt;", ">":"&gt;", '"':"&quot;", "'":"&#39;"
  }[c]));
}
function el(id) {
  return document.getElementById(id);
}

function updateScreen() {
  renderCalendar();
  renderSummary();
  renderLastMilk();
  renderRecords();
}

// カレンダー
function renderCalendar() {
  const title = el("calendar-title");
  const grid = el("calendar-days");
  if (!title || !grid) return;

  const y = calendarMonth.getFullYear();
  const m = calendarMonth.getMonth();

  title.textContent = `${y}年${m+1}月`;
  grid.innerHTML = "";

  const offset = new Date(y,m,1).getDay();
  const last = new Date(y,m+1,0).getDate();

  for (let i=0; i<offset; i++) {
    const blank = document.createElement("div");
    blank.className = "calendar-blank";
    grid.appendChild(blank);
  }

  for (let day=1; day<=last; day++) {
    const date = `${y}-${String(m+1).padStart(2,"0")}-${String(day).padStart(2,"0")}`;
    const b = document.createElement("button");
    b.type = "button";
    b.className = "calendar-day";

    if (date === getTodayKey()) b.classList.add("today");
    if (date === viewDate) b.classList.add("selected");

    b.textContent = day;

    if (sortedForDate(date).length) {
      const dot = document.createElement("span");
      dot.className = "calendar-dot";
      b.appendChild(dot);
    }

    b.addEventListener("click", () => selectDate(date));
    grid.appendChild(b);
  }
}

function selectDate(date) {
  viewDate = date;
  el("view-date").value = date;
  updateScreen();
}
function changeMonth(n) {
  calendarMonth = new Date(
    calendarMonth.getFullYear(),
    calendarMonth.getMonth()+n,
    1
  );
  renderCalendar();
}
function showToday() {
  viewDate = getTodayKey();
  calendarMonth = new Date();
  calendarMonth.setDate(1);
  el("view-date").value = viewDate;
  updateScreen();
}
function changeViewDate() {
  if (!el("view-date").value) return;
  viewDate = el("view-date").value;
  const [y,m] = viewDate.split("-").map(Number);
  calendarMonth = new Date(y,m-1,1);
  updateScreen();
}

// 日別集計
function renderSummary() {
  const list = sortedForDate(viewDate);
  const milk = list.filter(r => typeOf(r) === "milk");
  const total = milk.reduce((s,r) => s + milkAmount(r), 0);

  const diaper = list.filter(r => typeOf(r) === "diaper").length;
  const legacyPee = list.filter(r =>
    typeOf(r) === "diaper-legacy" && String(r.text||"").includes("おしっこ")
  ).length;
  const legacyPoop = list.filter(r =>
    typeOf(r) === "diaper-legacy" && String(r.text||"").includes("うんち")
  ).length;

  const nursing = list.filter(r => typeOf(r) === "nursing").length;
  const pumping = list.filter(r => typeOf(r) === "pumping").length;
  const bath = list.filter(r => typeOf(r) === "bath").length;

  el("summary-title").textContent =
    viewDate === getTodayKey() ? "今日の集計" : `${formatDate(viewDate)}の集計`;

  el("daily-summary").innerHTML = `
    <div class="summary-item">
      <span>🍼 ミルク</span>
      <strong>${total} ml</strong>
      <small>${milk.length}回</small>
    </div>
    <div class="summary-item">
      <span>💧 排泄</span>
      <strong>${diaper+legacyPee+legacyPoop}回</strong>
      <small>尿・便の記録</small>
    </div>
    <div class="summary-item">
      <span>🤱 授乳</span>
      <strong>${nursing}回</strong>
    </div>
    <div class="summary-item">
      <span>🥛 搾乳</span>
      <strong>${pumping}回</strong>
    </div>
    <div class="summary-item">
      <span>🛁 沐浴</span>
      <strong>${bath}回</strong>
    </div>
  `;
}

// 前回のミルク
function renderLastMilk() {
  const milk = recordsData
    .filter(r => typeOf(r) === "milk")
    .sort((a,b) => timestamp(a)-timestamp(b));

  const last = milk[milk.length-1];

  if (!last) {
    el("last-milk-time").textContent = "記録はありません";
    el("milk-elapsed").textContent = "--";
    return;
  }

  el("last-milk-time").textContent =
    `${formatDate(recordDate(last))} ${last.time || "--:--"}`;

  const mins = Math.max(0,Math.floor((Date.now()-timestamp(last))/60000));
  const days = Math.floor(mins/1440);
  const hours = Math.floor(mins%1440/60);
  const rest = mins%60;

  el("milk-elapsed").textContent = days
    ? `${days}日 ${hours}時間 ${rest}分`
    : `${hours}時間 ${rest}分`;
}

// 記録一覧
function recordLabel(r) {
  const type = typeOf(r);

  if (type === "milk") return `M${milkAmount(r)}ml`;
  if (type === "diaper") return `尿${r.urine||"－"}　便${r.stool||"－"}`;
  if (type === "diaper-legacy") return String(r.text||"");
  if (type === "nursing") return "🤱 授乳";
  if (type === "pumping") return `● 搾乳 ${r.amount??""}ml`;
  if (type === "bath") return "🛁 沐浴";

  return String(r.text||"記録");
}

function renderRecords() {
  const box = el("records");
  box.innerHTML = "";
  el("records-title").textContent = `${formatDate(viewDate)}の記録一覧`;

  let list = sortedForDate(viewDate);

  if (currentFilter !== "all") {
    list = list.filter(r =>
      typeOf(r) === currentFilter ||
      (currentFilter === "diaper" && typeOf(r) === "diaper-legacy")
    );
  }

  list.reverse();

  if (!list.length) {
    box.innerHTML = '<p class="empty-message">この日の記録はありません</p>';
    return;
  }

  for (const r of list) {
    const item = document.createElement("div");
    item.className = "record-item";

    const info = document.createElement("div");
    info.className = "record-info";

    const time = document.createElement("strong");
    time.textContent = r.time || "--:--";

    const desc = document.createElement("span");
    desc.textContent = recordLabel(r);

    info.append(time,desc);

    const actions = document.createElement("div");
    actions.className = "record-actions";

    const edit = document.createElement("button");
    edit.className = "edit-button";
    edit.textContent = "編集";
    edit.onclick = () => openEdit(r);

    const del = document.createElement("button");
    del.className = "delete-button";
    del.textContent = "削除";
    del.onclick = () => removeRecord(r.id);

    actions.append(edit,del);
    item.append(info,actions);
    box.append(item);
  }
}

function setFilter(f) {
  currentFilter = f;
  renderRecords();
}

// モーダル
function openModal(id) {
  el(id).style.display = "flex";
}
function closeModal(id) {
  el(id).style.display = "none";
  if (id === "edit-modal") editingId = null;
}

function prepareTimeModal(kind) {
  modalKind = kind;
  el("time-date").value = viewDate;
  el("time-value").value = currentTime();

  const names = {
    nursing: "授乳を記録",
    pumping: "搾乳を記録",
    bath: "沐浴を記録"
  };

  el("time-modal-title").textContent = names[kind];
  el("pumping-amount-area").style.display = kind === "pumping" ? "block" : "none";
  el("pumping-amount").value = "";
  openModal("time-modal");
}

function addMilk() {
  el("milk-date").value = viewDate;
  el("milk-time").value = currentTime();
  el("milk-amount").value = getLastMilkAmount();
  openModal("milk-modal");
}

function getLastMilkAmount() {
  const a = recordsData
    .filter(r => typeOf(r) === "milk")
    .sort((x,y) => timestamp(y)-timestamp(x));
  return a.length ? milkAmount(a[0]) || "" : "";
}

function setDiaperStatus(kind,status,edit=false) {
  const prefix = edit ? "edit-" : "";
  const field = el(`${prefix}${kind}-status`);
  if (field) field.value = status;

  document.querySelectorAll(`[data-status-group="${prefix}${kind}"] button`)
    .forEach(b => b.classList.toggle("selected",b.dataset.status === status));
}

function addDiaper() {
  el("diaper-date").value = viewDate;
  el("diaper-time").value = currentTime();
  setDiaperStatus("urine","＋");
  setDiaperStatus("stool","－");
  openModal("diaper-modal");
}

function addBath() {
  prepareTimeModal("bath");
}

// 保存
async function saveMilk() {
  const amount = el("milk-amount").value;
  const date = el("milk-date").value;
  const time = el("milk-time").value;

  if (amount === "" || Number(amount) < 0 || !date || !time) {
    alert("ミルク量・日付・時間を入力してください");
    return;
  }

  await saveNew({
    kind:"milk",
    amount:Number(amount),
    text:`ミルク ${amount}ml`,
    date,
    time
  });

  closeModal("milk-modal");
}

async function saveDiaper() {
  const date = el("diaper-date").value;
  const time = el("diaper-time").value;
  const urine = el("urine-status").value;
  const stool = el("stool-status").value;

  if (!date || !time || !urine || !stool) {
    alert("尿と便の両方を選んでください");
    return;
  }

  await saveNew({
    kind:"diaper",
    urine,
    stool,
    text:`排泄 尿${urine} 便${stool}`,
    date,
    time
  });

  closeModal("diaper-modal");
}

async function saveTimeRecord() {
  const date = el("time-date").value;
  const time = el("time-value").value;

  if (!date || !time) {
    alert("日付と時間を入力してください");
    return;
  }

  const kind = modalKind;

  if (kind === "pumping") {
    const amount = el("pumping-amount").value;

    if (amount === "" || Number(amount) < 0) {
      alert("搾乳量を入力してください");
      return;
    }

    await saveNew({
      kind,
      amount:Number(amount),
      text:`搾乳 ${amount}ml`,
      date,
      time
    });
  } else {
    const text = kind === "nursing" ? "授乳" : "沐浴";
    await saveNew({kind,text,date,time});
  }

  closeModal("time-modal");
}

async function saveNew(data) {
  try {
    await addDoc(recordsRef,{
      ...data,
      timestamp:new Date(`${data.date}T${data.time}:00`).getTime(),
      createdAt:Date.now()
    });
  } catch(e) {
    console.error(e);
    alert("保存できませんでした。通信状態を確認してください。");
  }
}

// 編集
function ensureEditModal() {
  if (el("edit-modal")) return;

  const m = document.createElement("div");
  m.id = "edit-modal";
  m.className = "modal";

  m.innerHTML = `
    <div class="modal-content">
      <h2>記録を編集</h2>

      <label>種類</label>
      <select id="edit-kind">
        <option value="milk">ミルク</option>
        <option value="diaper">排泄</option>
        <option value="nursing">授乳</option>
        <option value="pumping">搾乳</option>
        <option value="bath">沐浴</option>
      </select>

      <div id="edit-milk-fields">
        <label>ミルク量（ml）</label>
        <input id="edit-amount" type="number" min="0">
      </div>

      <div id="edit-pumping-fields">
        <label>搾乳量（ml）</label>
        <input id="edit-pumping-amount" type="number" min="0">
      </div>

      <div id="edit-diaper-fields">
        <label>尿</label>
        <div class="choice-grid" data-status-group="edit-urine">
          <button type="button" data-status="＋" onclick="setDiaperStatus('urine','＋',true)">＋ した</button>
          <button type="button" data-status="－" onclick="setDiaperStatus('urine','－',true)">－ していない</button>
        </div>
        <input id="edit-urine-status" type="hidden">

        <label>便</label>
        <div class="choice-grid" data-status-group="edit-stool">
          <button type="button" data-status="＋" onclick="setDiaperStatus('stool','＋',true)">＋ した</button>
          <button type="button" data-status="－" onclick="setDiaperStatus('stool','－',true)">－ していない</button>
        </div>
        <input id="edit-stool-status" type="hidden">
      </div>

      <label>日付</label>
      <input id="edit-date" type="date">

      <label>時間</label>
      <input id="edit-time" type="time">

      <div class="modal-buttons">
        <button onclick="closeModal('edit-modal')">キャンセル</button>
        <button class="save-button" onclick="saveEdit()">変更を保存</button>
      </div>
    </div>
  `;

  document.body.append(m);
  el("edit-kind").addEventListener("change",toggleEditFields);
}

function toggleEditFields() {
  const k = el("edit-kind").value;
  el("edit-milk-fields").style.display = k === "milk" ? "block" : "none";
  el("edit-pumping-fields").style.display = k === "pumping" ? "block" : "none";
  el("edit-diaper-fields").style.display = k === "diaper" ? "block" : "none";
}

function openEdit(r) {
  ensureEditModal();
  editingId = r.id;

  let k = typeOf(r);
  if (k === "diaper-legacy") k = "diaper";
  if (!["milk","diaper","nursing","pumping","bath"].includes(k)) k = "milk";

  el("edit-kind").value = k;
  el("edit-amount").value = milkAmount(r) || "";
  el("edit-pumping-amount").value = r.amount ?? "";

  const oldText = String(r.text || "");

  setDiaperStatus(
    "urine",
    r.urine || (typeOf(r) === "diaper-legacy" && oldText.includes("おしっこ") ? "＋" : "－"),
    true
  );
  setDiaperStatus(
    "stool",
    r.stool || (typeOf(r) === "diaper-legacy" && oldText.includes("うんち") ? "＋" : "－"),
    true
  );

  el("edit-date").value = recordDate(r);
  el("edit-time").value = r.time || "00:00";

  toggleEditFields();
  openModal("edit-modal");
}

async function saveEdit() {
  if (!editingId) return;

  const kind = el("edit-kind").value;
  const date = el("edit-date").value;
  const time = el("edit-time").value;
  const amount = el("edit-amount").value;
  const pumpAmount = el("edit-pumping-amount").value;

  if (
    !date || !time ||
    (kind === "milk" && (amount === "" || Number(amount) < 0)) ||
    (kind === "pumping" && (pumpAmount === "" || Number(pumpAmount) < 0)) ||
    (kind === "diaper" && (!el("edit-urine-status").value || !el("edit-stool-status").value))
  ) {
    alert("必要な項目を入力してください");
    return;
  }

  const data = {
    kind,
    date,
    time,
    timestamp:new Date(`${date}T${time}:00`).getTime()
  };

  if (kind === "milk") {
    data.amount = Number(amount);
    data.text = `ミルク ${amount}ml`;
  } else if (kind === "pumping") {
    data.amount = Number(pumpAmount);
    data.text = `搾乳 ${pumpAmount}ml`;
  } else if (kind === "diaper") {
    data.urine = el("edit-urine-status").value;
    data.stool = el("edit-stool-status").value;
    data.text = `排泄 尿${data.urine} 便${data.stool}`;
  } else if (kind === "nursing") {
    data.text = "授乳";
  } else {
    data.text = "沐浴";
  }

  try {
    await updateDoc(doc(db,"records",editingId),data);
    closeModal("edit-modal");
  } catch(e) {
    console.error(e);
    alert("変更できませんでした。");
  }
}

async function removeRecord(id) {
  if (!confirm("この記録を削除しますか？")) return;

  try {
    await deleteDoc(doc(db,"records",id));
  } catch(e) {
    console.error(e);
    alert("削除できませんでした。");
  }
}

// 週間記録表
function weekDates(base) {
  const [y,m,d] = base.split("-").map(Number);
  const date = new Date(y,m-1,d);
  date.setDate(date.getDate()-((date.getDay()+6)%7));

  return Array.from({length:7},(_,i)=>{
    const x = new Date(date);
    x.setDate(date.getDate()+i);
    return dateKey(x);
  });
}

function weeklyPrint() {
  const dates = weekDates(viewDate);
  const dayNames = ["月","火","水","木","金","土","日"];

  const byDay = dates.map(date =>
    recordsData
      .filter(r => recordDate(r) === date)
      .sort((a,b) => timestamp(a)-timestamp(b))
  );

  const rows = Array.from({length:24},(_,hour)=>{
    const slotLabel = `${String(hour).padStart(2,"0")}:00`;

    const cells = byDay.map(list=>{
      const inHour = list.filter(r=>{
        const hh = Number(String(r.time || "00:00").split(":")[0]);
        return hh === hour;
      });

      // 左側：ミルク・搾乳・授乳・沐浴
      const milkLines = [
        ...new Set(
          inHour
            .filter(r => typeOf(r) === "milk")
            .map(r => `M${milkAmount(r)}`)
        )
      ];

      const pumpingLines = [
        ...new Set(
          inHour
            .filter(r => typeOf(r) === "pumping")
            .map(r => `●${r.amount ?? ""}`)
        )
      ];

      const nursingLines =
        inHour.some(r => typeOf(r) === "nursing") ? ["〇"] : [];

      const bathLines =
        inHour.some(r => typeOf(r) === "bath") ? ["🛁"] : [];

      const feedingLines = [
        ...milkLines,
        ...pumpingLines,
        ...nursingLines,
        ...bathLines
      ];

      // 右側：尿・便
      const diapers = inHour.filter(r => typeOf(r) === "diaper");
      const legacy = inHour.filter(r => typeOf(r) === "diaper-legacy");

      let urine = "";
      let stool = "";

      if (diapers.length) {
        urine = diapers.some(r => r.urine === "＋") ? "＋" : "－";
        stool = diapers.some(r => r.stool === "＋") ? "＋" : "－";
      }

      if (legacy.some(r => String(r.text||"").includes("おしっこ"))) {
        urine = "＋";
      }
      if (legacy.some(r => String(r.text||"").includes("うんち"))) {
        stool = "＋";
      }

      const feedingHtml = feedingLines
        .map(x => `<div class="feeding-line">${escapeHtml(x)}</div>`)
        .join("");

      const diaperHtml = [
        urine ? `<div>尿${urine}</div>` : "",
        stool ? `<div>便${stool}</div>` : ""
      ].join("");

      return `
        <td>
          <div class="record-layout">
            <div class="feeding">${feedingHtml}</div>
            <div class="diaper">${diaperHtml}</div>
          </div>
        </td>
      `;
    }).join("");

    return `<tr><th class="time">${slotLabel}</th>${cells}</tr>`;
  }).join("");

  const foot = byDay.map(list=>{
    const milk = list.filter(r => typeOf(r) === "milk");
    const total = milk.reduce((sum,r) => sum+milkAmount(r),0);

    const diapers = list.filter(r => typeOf(r) === "diaper");
    const legacy = list.filter(r => typeOf(r) === "diaper-legacy");

    const urine =
      diapers.filter(r => r.urine === "＋").length +
      legacy.filter(r => String(r.text||"").includes("おしっこ")).length;

    const stool =
      diapers.filter(r => r.stool === "＋").length +
      legacy.filter(r => String(r.text||"").includes("うんち")).length;

    return `
      <td class="totals">
        ミルク合計 ${total}ml<br>
        尿＋ ${urine}回<br>
        便＋ ${stool}回
      </td>
    `;
  }).join("");

  const win = window.open("","_blank");
  if (!win) {
    alert("ポップアップを許可してください。");
    return;
  }

  win.document.write(`<!doctype html>
<html lang="ja">
<head>
<meta charset="utf-8">
<title>週間記録表</title>
<style>
  @page{size:A4 portrait;margin:7mm}
  *{box-sizing:border-box}
  body{font-family:Arial,'Meiryo',sans-serif;color:#222;margin:0}
  h1{text-align:center;font-size:14pt;margin:0 0 1mm}
  .period{text-align:center;font-size:8pt;margin-bottom:2mm}
  table{width:100%;border-collapse:collapse;table-layout:fixed;font-size:6pt}
  th,td{border:1px solid #888;padding:.4mm;text-align:center;vertical-align:middle;height:8.5mm;line-height:1.1;overflow:hidden}
  thead th{background:#e8eddf;height:7mm;font-size:6.5pt}
  .time{width:11mm;background:#f2f2f2;font-size:6pt;font-weight:normal}
  .record-layout{display:grid;grid-template-columns:1fr 1fr;width:100%;height:100%;align-items:center;gap:1mm}
  .feeding{font-size:6.2pt;font-weight:bold;line-height:1.2;text-align:center}
  .feeding-line{white-space:nowrap}
  .diaper{font-size:5.8pt;line-height:1.3;text-align:center;white-space:nowrap}
  .totals{height:16mm;text-align:left;padding:1mm;font-size:5.7pt;line-height:1.5;background:#fafafa}
  .footnote{font-size:5.5pt;margin-top:1.5mm;color:#555}
</style>
</head>
<body>
<h1>ささら記録　週間記録表</h1>
<div class="period">${formatDate(dates[0])} 〜 ${formatDate(dates[6])}</div>
<table>
  <thead>
    <tr>
      <th class="time">時間</th>
      ${dates.map((d,i)=>
        `<th>${Number(d.slice(5,7))}/${Number(d.slice(8,10))}（${dayNames[i]}）</th>`
      ).join("")}
    </tr>
  </thead>
  <tbody>
    ${rows}
    <tr>
      <th>1日合計</th>
      ${foot}
    </tr>
  </tbody>
</table>
<div class="footnote">
  M＝ミルク量（ml）／●＝搾乳量（ml）／〇＝授乳／🛁＝沐浴
</div>
<script>
window.onload=()=>setTimeout(()=>window.print(),300);
<\/script>
</body>
</html>`);

  win.document.close();
}

// HTMLから呼び出す関数
window.addMilk = addMilk;
window.addDiaper = addDiaper;
window.setDiaperStatus = setDiaperStatus;
window.addNursing = () => prepareTimeModal("nursing");
window.addPumping = () => prepareTimeModal("pumping");
window.addBath = addBath;
window.saveMilk = saveMilk;
window.saveDiaper = saveDiaper;
window.saveTimeRecord = saveTimeRecord;
window.closeModal = closeModal;
window.changeMonth = changeMonth;
window.showToday = showToday;
window.changeViewDate = changeViewDate;
window.setFilter = setFilter;
window.saveEdit = saveEdit;

// 初期表示
el("view-date").value = viewDate;
calendarMonth = new Date();
calendarMonth.setDate(1);

el("weekly-report-button").addEventListener("click",weeklyPrint);
updateScreen();

// Firestoreから記録を読み込む
onSnapshot(
  recordsRef,
  snapshot => {
    recordsData = snapshot.docs.map(d => ({
      id:d.id,
      ...d.data()
    }));
    updateScreen();
  },
  error => {
    console.error(error);
    alert("記録を読み込めませんでした。");
  }
);

setInterval(renderLastMilk,60000);

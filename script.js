
import { initializeApp } from "https://www.gstatic.com/firebasejs/12.6.0/firebase-app.js";

import {
  getFirestore,
  collection,
  addDoc,
  updateDoc,
  deleteDoc,
  doc,
  onSnapshot
} from "https://www.gstatic.com/firebasejs/12.6.0/firebase-firestore.js";

// =====================================
// Firebase
// =====================================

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

// =====================================
// 状態
// =====================================

let recordsData = [];
let currentFilter = "all";
let viewDate = getTodayKey();
let calendarMonth = new Date();
let editingRecordId = null;

// =====================================
// 日付・時間
// =====================================

function getTodayKey() {
  return dateKey(new Date());
}

function dateKey(date) {
  const y = date.getFullYear();
  const m = String(date.getMonth() + 1).padStart(2, "0");
  const d = String(date.getDate()).padStart(2, "0");

  return `${y}-${m}-${d}`;
}

function getCurrentTime() {
  const now = new Date();

  return (
    String(now.getHours()).padStart(2, "0") +
    ":" +
    String(now.getMinutes()).padStart(2, "0")
  );
}

function getRecordDate(record) {
  if (record.date) return record.date;

  if (record.timestamp) {
    return dateKey(new Date(record.timestamp));
  }

  return getTodayKey();
}

function getRecordTimestamp(record) {
  if (typeof record.timestamp === "number") {
    return record.timestamp;
  }

  return new Date(
    `${getRecordDate(record)}T${record.time || "00:00"}:00`
  ).getTime();
}

function getRecordsForDate(date) {
  return recordsData
    .filter(record => getRecordDate(record) === date)
    .sort((a, b) => getRecordTimestamp(a) - getRecordTimestamp(b));
}

function formatDate(date) {
  const [y, m, d] = date.split("-").map(Number);
  return `${y}年${m}月${d}日`;
}

// =====================================
// 記録種類の判定
// 古い記録にも対応
// =====================================

function getRecordType(record) {
  if (record.kind) return record.kind;

  const text = record.text || "";

  if (text.includes("ミルク")) return "milk";
  if (text.includes("おしっこ") || text.includes("うんち")) {
    return "legacy-diaper";
  }
  if (text.includes("授乳")) return "nursing";
  if (text.includes("搾乳")) return "pumping";

  return "other";
}

function getMilkAmount(recordOrText) {
  const text =
    typeof recordOrText === "string"
      ? recordOrText
      : recordOrText.text || "";

  if (
    typeof recordOrText === "object" &&
    recordOrText.amount !== undefined
  ) {
    return String(recordOrText.amount);
  }

  const match = text.match(/(\d+(?:\.\d+)?)\s*ml/i);

  return match ? match[1] : "";
}

function getUrine(record) {
  if (record.urine) return record.urine;

  const text = record.text || "";

  if (text.includes("おしっこ")) return "＋";

  return "";
}

function getStool(record) {
  if (record.stool) return record.stool;

  const text = record.text || "";

  if (text.includes("うんち")) return "＋";

  return "";
}

// =====================================
// 画面更新
// =====================================

function updateScreen() {
  renderCalendar();
  updateDailySummary();
  updateLastMilk();
  renderRecords();
}

// =====================================
// カレンダー
// =====================================

function renderCalendar() {
  const title = document.getElementById("calendar-title");
  const container = document.getElementById("calendar-days");

  if (!title || !container) return;

  const year = calendarMonth.getFullYear();
  const month = calendarMonth.getMonth();

  title.textContent = `${year}年${month + 1}月`;
  container.innerHTML = "";

  const firstDay = new Date(year, month, 1).getDay();
  const lastDate = new Date(year, month + 1, 0).getDate();

  for (let i = 0; i < firstDay; i++) {
    const blank = document.createElement("div");
    blank.className = "calendar-blank";
    container.appendChild(blank);
  }

  for (let day = 1; day <= lastDate; day++) {
    const date =
      `${year}-${String(month + 1).padStart(2, "0")}-${String(day).padStart(2, "0")}`;

    const button = document.createElement("button");
    button.className = "calendar-day";
    button.textContent = day;

    if (date === getTodayKey()) {
      button.classList.add("today");
    }

    if (date === viewDate) {
      button.classList.add("selected");
    }

    const dayRecords = getRecordsForDate(date);

    if (dayRecords.length > 0) {
      const markers = document.createElement("span");
      markers.className = "calendar-markers";

      if (dayRecords.some(r => getRecordType(r) === "milk")) {
        markers.appendChild(makeDot("milk-dot"));
      }

      if (
        dayRecords.some(r =>
          ["legacy-diaper", "diaper"].includes(getRecordType(r))
        )
      ) {
        markers.appendChild(makeDot("pee-dot"));
      }

      if (
        dayRecords.some(r =>
          ["nursing", "pumping"].includes(getRecordType(r))
        )
      ) {
        markers.appendChild(makeDot("poop-dot"));
      }

      button.appendChild(markers);
    }

    button.addEventListener("click", () => {
      selectDate(date);
    });

    container.appendChild(button);
  }
}

function makeDot(className) {
  const dot = document.createElement("span");
  dot.className = `calendar-dot ${className}`;
  return dot;
}

function changeMonth(amount) {
  calendarMonth = new Date(
    calendarMonth.getFullYear(),
    calendarMonth.getMonth() + amount,
    1
  );

  renderCalendar();
}

function selectDate(date) {
  viewDate = date;

  document.getElementById("view-date").value = date;

  updateScreen();
}

function showToday() {
  viewDate = getTodayKey();

  calendarMonth = new Date();
  calendarMonth.setDate(1);

  document.getElementById("view-date").value = viewDate;

  updateScreen();
}

function changeViewDate() {
  const selected = document.getElementById("view-date").value;

  if (!selected) return;

  viewDate = selected;

  const [year, month] = selected.split("-").map(Number);

  calendarMonth = new Date(year, month - 1, 1);

  updateScreen();
}

// =====================================
// 日別集計
// =====================================

function updateDailySummary() {
  const dayRecords = getRecordsForDate(viewDate);

  let milkTotal = 0;
  let milkCount = 0;
  let urineCount = 0;
  let stoolCount = 0;
  let nursingCount = 0;
  let pumpingCount = 0;

  dayRecords.forEach(record => {
    const type = getRecordType(record);

    if (type === "milk") {
      milkCount++;
      milkTotal += Number(getMilkAmount(record)) || 0;
    }

    if (type === "diaper") {
      if (record.urine === "＋") urineCount++;
      if (record.stool === "＋") stoolCount++;
    }

    if (type === "legacy-diaper") {
      if (getUrine(record) === "＋") urineCount++;
      if (getStool(record) === "＋") stoolCount++;
    }

    if (type === "nursing") nursingCount++;
    if (type === "pumping") pumpingCount++;
  });

  document.getElementById("summary-title").textContent =
    viewDate === getTodayKey()
      ? "今日の集計"
      : `${formatDate(viewDate)}の集計`;

  document.getElementById("daily-summary").innerHTML = `
    <div class="summary-item">
      <span>🍼 ミルク</span>
      <strong>${milkTotal} ml</strong>
      <small>${milkCount}回</small>
    </div>

    <div class="summary-item">
      <span>💧 尿</span>
      <strong>${urineCount}回</strong>
    </div>

    <div class="summary-item">
      <span>💩 便</span>
      <strong>${stoolCount}回</strong>
    </div>

    <div class="summary-item">
      <span>🤱 授乳</span>
      <strong>${nursingCount}回</strong>
    </div>

    <div class="summary-item">
      <span>🥛 搾乳</span>
      <strong>${pumpingCount}回</strong>
    </div>
  `;
}

// =====================================
// 前回のミルク
// =====================================

function updateLastMilk() {
  const milkRecords = recordsData
    .filter(record => getRecordType(record) === "milk")
    .sort((a, b) => getRecordTimestamp(a) - getRecordTimestamp(b));

  const lastMilk = milkRecords[milkRecords.length - 1];

  const timeElement = document.getElementById("last-milk-time");
  const elapsedElement = document.getElementById("milk-elapsed");

  if (!timeElement || !elapsedElement) return;

  if (!lastMilk) {
    timeElement.textContent = "まだミルクの記録がありません";
    elapsedElement.textContent = "--";
    return;
  }

  timeElement.textContent =
    `${formatDate(getRecordDate(lastMilk))} ${lastMilk.time || "00:00"}`;

  const elapsed = Math.max(
    0,
    Date.now() - getRecordTimestamp(lastMilk)
  );

  const totalMinutes = Math.floor(elapsed / 60000);

  const days = Math.floor(totalMinutes / 1440);
  const hours = Math.floor((totalMinutes % 1440) / 60);
  const minutes = totalMinutes % 60;

  elapsedElement.textContent =
    days > 0
      ? `${days}日 ${hours}時間 ${minutes}分`
      : `${hours}時間 ${minutes}分`;
}

// =====================================
// 記録一覧
// =====================================

function renderRecords() {
  const container = document.getElementById("records");
  const title = document.getElementById("records-title");

  if (!container || !title) return;

  container.innerHTML = "";

  title.textContent = `${formatDate(viewDate)}の記録一覧`;

  let list = getRecordsForDate(viewDate);

  if (currentFilter !== "all") {
    list = list.filter(record => {
      const type = getRecordType(record);

      if (currentFilter === "diaper") {
        return type === "diaper" || type === "legacy-diaper";
      }

      return type === currentFilter;
    });
  }

  list.reverse();

  if (list.length === 0) {
    container.innerHTML =
      `<p class="empty-message">この日の記録はありません</p>`;
    return;
  }

  list.forEach(record => {
    const item = document.createElement("div");
    item.className = "record-item";

    const info = document.createElement("div");
    info.className = "record-info";

    const time = document.createElement("strong");
    time.textContent = record.time || "--:--";

    const description = document.createElement("span");
    description.textContent = getDisplayText(record);

    info.append(time, description);

    const actions = document.createElement("div");
    actions.className = "record-actions";

    const editButton = document.createElement("button");
    editButton.className = "edit-button";
    editButton.textContent = "編集";
    editButton.addEventListener("click", () => openEditModal(record));

    const deleteButton = document.createElement("button");
    deleteButton.className = "delete-button";
    deleteButton.textContent = "削除";
    deleteButton.addEventListener("click", () => deleteRecord(record.id));

    actions.append(editButton, deleteButton);

    item.append(info, actions);

    container.appendChild(item);
  });
}

function getDisplayText(record) {
  const type = getRecordType(record);

  if (type === "milk") {
    return `🍼 ミルク ${getMilkAmount(record)}ml`;
  }

  if (type === "diaper") {
    return `排泄　尿${record.urine}　便${record.stool}`;
  }

  if (type === "legacy-diaper") {
    const parts = [];

    if (record.text.includes("おしっこ")) parts.push("尿＋");
    if (record.text.includes("うんち")) parts.push("便＋");

    return parts.join("　") || record.text;
  }

  if (type === "nursing") return "🤱 授乳";
  if (type === "pumping") return "🥛 搾乳";

  return record.text || "記録";
}

function setFilter(filter) {
  currentFilter = filter;
  renderRecords();
}

// =====================================
// モーダル共通
// =====================================

function openModal(id) {
  const modal = document.getElementById(id);
  if (modal) modal.style.display = "flex";
}

function closeModal(id) {
  const modal = document.getElementById(id);
  if (modal) modal.style.display = "none";

  if (id === "edit-modal") {
    editingRecordId = null;
  }
}

// =====================================
// ミルク記録
// =====================================

function getLastMilkAmount() {
  const milkRecords = recordsData
    .filter(record => getRecordType(record) === "milk")
    .sort((a, b) => getRecordTimestamp(b) - getRecordTimestamp(a));

  for (const record of milkRecords) {
    const amount = getMilkAmount(record);
    if (amount !== "") return amount;
  }

  return "";
}

function addMilk() {
  document.getElementById("milk-date").value = viewDate;
  document.getElementById("milk-time").value = getCurrentTime();
  document.getElementById("milk-amount").value = getLastMilkAmount();

  openModal("milk-modal");
}

async function saveMilk() {
  const amount = document.getElementById("milk-amount").value;
  const date = document.getElementById("milk-date").value;
  const time = document.getElementById("milk-time").value;

  if (
    amount === "" ||
    Number(amount) < 0 ||
    !date ||
    !time
  ) {
    alert("ミルク量・日付・時間を入力してください");
    return;
  }

  await saveNewRecord({
    kind: "milk",
    amount: Number(amount),
    date,
    time,
    text: `🍼 ミルク ${amount}ml`
  });

  closeModal("milk-modal");
}

// =====================================
// 排泄記録
// =====================================

function addDiaper() {
  document.getElementById("urine-status").value = "＋";
  document.getElementById("stool-status").value = "－";

  document.getElementById("diaper-date").value = viewDate;
  document.getElementById("diaper-time").value = getCurrentTime();

  openModal("diaper-modal");
}

async function saveDiaper() {
  const urine = document.getElementById("urine-status").value;
  const stool = document.getElementById("stool-status").value;
  const date = document.getElementById("diaper-date").value;
  const time = document.getElementById("diaper-time").value;

  if (
    !date ||
    !time ||
    !["＋", "－"].includes(urine) ||
    !["＋", "－"].includes(stool)
  ) {
    alert("尿・便・日付・時間を確認してください");
    return;
  }

  await saveNewRecord({
    kind: "diaper",
    urine,
    stool,
    date,
    time,
    text: `排泄 尿${urine} 便${stool}`
  });

  closeModal("diaper-modal");
}

// =====================================
// 授乳・搾乳
// =====================================

function addNursing() {
  openTimeModal("nursing");
}

function addPumping() {
  openTimeModal("pumping");
}

function openTimeModal(type) {
  document.getElementById("time-modal-title").textContent =
    type === "nursing" ? "🤱 授乳を記録" : "🥛 搾乳を記録";

  document.getElementById("time-date").value = viewDate;
  document.getElementById("time-value").value = getCurrentTime();

  document.getElementById("time-modal").dataset.kind = type;

  openModal("time-modal");
}

async function saveTimeRecord() {
  const modal = document.getElementById("time-modal");
  const type = modal.dataset.kind;

  const date = document.getElementById("time-date").value;
  const time = document.getElementById("time-value").value;

  if (!date || !time) {
    alert("日付と時間を入力してください");
    return;
  }

  const text =
    type === "nursing"
      ? "🤱 授乳"
      : "🥛 搾乳";

  await saveNewRecord({
    kind: type,
    date,
    time,
    text
  });

  closeModal("time-modal");
}

// =====================================
// Firestore保存
// =====================================

async function saveNewRecord(data) {
  try {
    const timestamp = new Date(
      `${data.date}T${data.time}:00`
    ).getTime();

    await addDoc(recordsRef, {
      ...data,
      timestamp,
      createdAt: Date.now()
    });

  } catch (error) {
    console.error("保存エラー:", error);
    alert("記録を保存できませんでした。通信状態を確認してください。");
  }
}

// =====================================
// 編集機能
// =====================================

function ensureEditModal() {
  if (document.getElementById("edit-modal")) return;

  const modal = document.createElement("div");

  modal.id = "edit-modal";
  modal.className = "modal";

  modal.innerHTML = `
    <div class="modal-content">
      <h2>記録を編集</h2>

      <label for="edit-type">記録の種類</label>
      <select id="edit-type">
        <option value="milk">ミルク</option>
        <option value="diaper">排泄</option>
        <option value="nursing">授乳</option>
        <option value="pumping">搾乳</option>
      </select>

      <div id="edit-amount-wrap">
        <label for="edit-amount">ミルク量（ml）</label>
        <input type="number" id="edit-amount" min="0">
      </div>

      <div id="edit-diaper-wrap">
        <label for="edit-urine">尿</label>
        <select id="edit-urine">
          <option value="＋">＋ した</option>
          <option value="－">－ していない</option>
        </select>

        <label for="edit-stool">便</label>
        <select id="edit-stool">
          <option value="＋">＋ した</option>
          <option value="－">－ していない</option>
        </select>
      </div>

      <label for="edit-date">日付</label>
      <input type="date" id="edit-date">

      <label for="edit-time">時間</label>
      <input type="time" id="edit-time">

      <div class="modal-buttons">
        <button type="button" onclick="closeModal('edit-modal')">
          キャンセル
        </button>

        <button type="button" class="save-button" onclick="saveEditedRecord()">
          変更を保存
        </button>
      </div>
    </div>
  `;

  document.body.appendChild(modal);

  document.getElementById("edit-type")
    .addEventListener("change", updateEditVisibility);
}

function updateEditVisibility() {
  const type = document.getElementById("edit-type").value;

  document.getElementById("edit-amount-wrap").style.display =
    type === "milk" ? "block" : "none";

  document.getElementById("edit-diaper-wrap").style.display =
    type === "diaper" ? "block" : "none";
}

function openEditModal(record) {
  ensureEditModal();

  editingRecordId = record.id;

  let type = getRecordType(record);

  if (type === "legacy-diaper") {
    type = "diaper";
  }

  if (!["milk", "diaper", "nursing", "pumping"].includes(type)) {
    type = "milk";
  }

  document.getElementById("edit-type").value = type;

  document.getElementById("edit-amount").value =
    getMilkAmount(record);

  document.getElementById("edit-urine").value =
    getUrine(record) || "－";

  document.getElementById("edit-stool").value =
    getStool(record) || "－";

  document.getElementById("edit-date").value =
    getRecordDate(record);

  document.getElementById("edit-time").value =
    record.time || "00:00";

  updateEditVisibility();

  openModal("edit-modal");
}

async function saveEditedRecord() {
  if (!editingRecordId) return;

  const type = document.getElementById("edit-type").value;
  const date = document.getElementById("edit-date").value;
  const time = document.getElementById("edit-time").value;

  if (!date || !time) {
    alert("日付と時間を入力してください");
    return;
  }

  const data = {
    kind: type,
    date,
    time,
    timestamp: new Date(`${date}T${time}:00`).getTime()
  };

  if (type === "milk") {
    const amount = document.getElementById("edit-amount").value;

    if (amount === "" || Number(amount) < 0) {
      alert("ミルク量を入力してください");
      return;
    }

    data.amount = Number(amount);
    data.text = `🍼 ミルク ${amount}ml`;
  }

  if (type === "diaper") {
    data.urine = document.getElementById("edit-urine").value;
    data.stool = document.getElementById("edit-stool").value;
    data.text = `排泄 尿${data.urine} 便${data.stool}`;
  }

  if (type === "nursing") {
    data.text = "🤱 授乳";
  }

  if (type === "pumping") {
    data.text = "🥛 搾乳";
  }

  try {
    await updateDoc(
      doc(db, "records", editingRecordId),
      data
    );

    closeModal("edit-modal");

  } catch (error) {
    console.error("編集エラー:", error);
    alert("変更できませんでした。通信状態を確認してください。");
  }
}

// =====================================
// 削除
// =====================================

async function deleteRecord(id) {
  if (!confirm("この記録を削除しますか？")) return;

  try {
    await deleteDoc(doc(db, "records", id));

  } catch (error) {
    console.error("削除エラー:", error);
    alert("削除できませんでした。");
  }
}

// =====================================
// 週間記録表
// =====================================

function getWeekDates(baseDateString) {
  const [year, month, day] =
    baseDateString.split("-").map(Number);

  const base = new Date(year, month - 1, day);

  const offset = (base.getDay() + 6) % 7;

  const monday = new Date(
    year,
    month - 1,
    day - offset
  );

  return Array.from({ length: 7 }, (_, index) => {
    const date = new Date(monday);
    date.setDate(monday.getDate() + index);

    return dateKey(date);
  });
}

function escapeHtml(value) {
  return String(value).replace(/[&<>"']/g, char => ({
    "&": "&amp;",
    "<": "&lt;",
    ">": "&gt;",
    '"': "&quot;",
    "'": "&#39;"
  })[char]);
}

function getPrintRecordText(record) {
  const type = getRecordType(record);

  if (type === "milk") {
    return `M${escapeHtml(getMilkAmount(record))}`;
  }

  if (type === "diaper") {
    return `尿${record.urine} 便${record.stool}`;
  }

  if (type === "legacy-diaper") {
    const parts = [];

    if (record.text.includes("おしっこ")) {
      parts.push("尿＋");
    }

    if (record.text.includes("うんち")) {
      parts.push("便＋");
    }

    return parts.join(" ");
  }

  if (type === "nursing") return "授乳";
  if (type === "pumping") return "搾乳";

  return escapeHtml(record.text || "");
}

function printWeeklyReport() {
  const dates = getWeekDates(viewDate);

  const weekRecords = recordsData
    .filter(record => dates.includes(getRecordDate(record)))
    .sort((a, b) => getRecordTimestamp(a) - getRecordTimestamp(b));

  const dayTotals = {};

  dates.forEach(date => {
    const dayRecords = weekRecords.filter(
      record => getRecordDate(record) === date
    );

    dayTotals[date] = {
      milk: 0,
      urine: 0,
      stool: 0
    };

    dayRecords.forEach(record => {
      const type = getRecordType(record);

      if (type === "milk") {
        dayTotals[date].milk +=
          Number(getMilkAmount(record)) || 0;
      }

      if (type === "diaper") {
        if (record.urine === "＋") dayTotals[date].urine++;
        if (record.stool === "＋") dayTotals[date].stool++;
      }

      if (type === "legacy-diaper") {
        if (getUrine(record) === "＋") {
          dayTotals[date].urine++;
        }

        if (getStool(record) === "＋") {
          dayTotals[date].stool++;
        }
      }
    });
  });

  const weekdayNames = ["月", "火", "水", "木", "金", "土", "日"];

  const headerCells = dates.map((date, index) => {
    const day = Number(date.slice(8, 10));

    return `
      <th>
        ${day}日
        <span>${weekdayNames[index]}</span>
      </th>
    `;
  }).join("");

  const rows = [];

  // 0時から23時まで
  for (let hour = 0; hour < 24; hour++) {
    const cells = dates.map(date => {
      const hourRecords = weekRecords.filter(record => {
        if (getRecordDate(record) !== date) return false;

        const recordHour = Number(
          (record.time || "00:00").split(":")[0]
        );

        return recordHour === hour;
      });

      const contents = hourRecords.map(record => {
        return `<div class="entry">${getPrintRecordText(record)}</div>`;
      }).join("");

      return `<td>${contents}</td>`;
    }).join("");

    rows.push(`
      <tr>
        <th class="hour">${hour}</th>
        ${cells}
      </tr>
    `);
  }

  // 1日の合計
  const totalCells = dates.map(date => {
    const total = dayTotals[date];

    return `
      <td class="total">
        <b>M${total.milk}ml</b>
        <span>尿 ${total.urine}回</span>
        <span>便 ${total.stool}回</span>
      </td>
    `;
  }).join("");

  const printWindow = window.open("", "_blank");

  if (!printWindow) {
    alert("印刷画面を開けませんでした。ポップアップを許可してください。");
    return;
  }

  printWindow.document.open();

  printWindow.document.write(`
<!DOCTYPE html>
<html lang="ja">
<head>
<meta charset="UTF-8">
<title>ささら記録 週間記録表</title>

<style>
@page {
  size: A4 portrait;
  margin: 7mm;
}

* {
  box-sizing: border-box;
}

html, body {
  margin: 0;
  padding: 0;
  font-family: "Yu Gothic", "Meiryo", sans-serif;
  color: #222;
}

body {
  width: 100%;
}

h1 {
  text-align: center;
  font-size: 15px;
  margin: 0 0 3px;
}

.period {
  text-align: center;
  font-size: 10px;
  margin-bottom: 6px;
}

table {
  width: 100%;
  table-layout: fixed;
  border-collapse: collapse;
}

th, td {
  border: 1px solid #777;
  padding: 1px;
  text-align: center;
  vertical-align: middle;
}

thead th {
  height: 27px;
  background: #e8ebdf;
  font-size: 10px;
}

thead th span {
  display: block;
  font-size: 8px;
}

.hour {
  width: 8%;
  font-size: 8px;
  background: #f2f2f2;
}

tbody td {
  height: 7.5mm;
  font-size: 7px;
  overflow-wrap: anywhere;
}

.entry {
  line-height: 1.35;
  padding: 0;
  font-weight: 500;
}

tfoot td {
  height: 13mm;
  background: #f2f2ed;
  font-size: 7px;
}

.total span {
  display: block;
  margin-top: 2px;
}

.total b {
  display: block;
  font-size: 8px;
}

.note {
  margin-top: 4px;
  font-size: 7px;
}

@media print {
  body {
    -webkit-print-color-adjust: exact;
    print-color-adjust: exact;
  }
}
</style>
</head>

<body>

<h1>ささら記録　週間記録表</h1>

<div class="period">
  ${formatDate(dates[0])} 〜 ${formatDate(dates[6])}
</div>

<table>
<thead>
<tr>
  <th class="hour">時</th>
  ${headerCells}
</tr>
</thead>

<tbody>
${rows.join("")}
</tbody>

<tfoot>
<tr>
  <th>合計</th>
  ${totalCells}
</tr>
</tfoot>
</table>

<p class="note">
※ Mはミルク量（ml）。尿・便の＋はあり、－はなし。
</p>

<script>
window.onload = () => {
  setTimeout(() => window.print(), 400);
};
<\/script>

</body>
</html>
`);

  printWindow.document.close();
}

// =====================================
// 追加機能の見た目
// =====================================

function addExtraStyles() {
  if (document.getElementById("extra-feature-styles")) return;

  const style = document.createElement("style");
  style.id = "extra-feature-styles";

  style.textContent = `
    .record-actions {
      display: flex;
      gap: 6px;
      align-items: center;
    }

    .edit-button {
      border: 0;
      border-radius: 8px;
      padding: 7px 10px;
      background: #e8f1ff;
      color: #24558c;
      cursor: pointer;
    }

    #edit-modal select,
    #edit-modal input {
      width: 100%;
      box-sizing: border-box;
      padding: 10px;
      margin: 5px 0 12px;
      border: 1px solid #ccc;
      border-radius: 7px;
      font-size: 16px;
    }
  `;

  document.head.appendChild(style);
}

// =====================================
// HTMLから呼び出す関数
// =====================================

window.addMilk = addMilk;
window.addDiaper = addDiaper;
window.addNursing = addNursing;
window.addPumping = addPumping;

window.saveMilk = saveMilk;
window.saveDiaper = saveDiaper;
window.saveTimeRecord = saveTimeRecord;
window.saveEditedRecord = saveEditedRecord;

window.closeModal = closeModal;
window.changeMonth = changeMonth;
window.showToday = showToday;
window.changeViewDate = changeViewDate;
window.setFilter = setFilter;

// =====================================
// 初期化
// =====================================

const viewDateInput = document.getElementById("view-date");

if (viewDateInput) {
  viewDateInput.value = viewDate;
}

calendarMonth = new Date();
calendarMonth.setDate(1);

addExtraStyles();
updateScreen();

// 週間表ボタン
const weeklyButton = document.getElementById("weekly-report-button");

if (weeklyButton) {
  weeklyButton.addEventListener("click", printWeeklyReport);
}

// =====================================
// Firestoreリアルタイム読み込み
// =====================================

onSnapshot(
  recordsRef,
  snapshot => {
    recordsData = snapshot.docs.map(document => ({
      id: document.id,
      ...document.data()
    }));

    updateScreen();
  },
  error => {
    console.error("読み込みエラー:", error);
    alert("記録を読み込めませんでした。通信状態を確認してください。");
  }
);

// 前回ミルクからの経過時間を1分ごとに更新
setInterval(updateLastMilk, 60000);

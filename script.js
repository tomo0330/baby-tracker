import { initializeApp } from "https://www.gstatic.com/firebasejs/12.6.0/firebase-app.js";
import {
  getFirestore,
  collection,
  addDoc,
  deleteDoc,
  doc,
  onSnapshot
} from "https://www.gstatic.com/firebasejs/12.6.0/firebase-firestore.js";

// Firebase設定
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
let pendingText = "";
let currentFilter = "all";
let calendarMonth = new Date();
let viewDate = getTodayKey();

// 日付を YYYY-MM-DD 形式にする
function dateKey(date) {
  const y = date.getFullYear();
  const m = String(date.getMonth() + 1).padStart(2, "0");
  const d = String(date.getDate()).padStart(2, "0");
  return `${y}-${m}-${d}`;
}

function getTodayKey() {
  return dateKey(new Date());
}

function getCurrentTime() {
  const now = new Date();
  return `${String(now.getHours()).padStart(2, "0")}:${String(now.getMinutes()).padStart(2, "0")}`;
}

function formatDate(dateString) {
  const [y, m, d] = dateString.split("-").map(Number);
  return `${y}年${m}月${d}日`;
}

// 古い記録で date がない場合は timestamp から日付を取得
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

  const date = getRecordDate(record);
  const time = record.time || "00:00";
  return new Date(`${date}T${time}:00`).getTime();
}

function getRecordsForDate(date) {
  return recordsData
    .filter(record => getRecordDate(record) === date)
    .sort((a, b) => getRecordTimestamp(a) - getRecordTimestamp(b));
}

// 前回入力したミルク量を取得
function getLastMilkAmount() {
  const milkRecords = recordsData
    .filter(record => record.text && record.text.includes("ミルク"))
    .sort((a, b) => getRecordTimestamp(b) - getRecordTimestamp(a));

  for (const record of milkRecords) {
    const match = record.text.match(/(\d+(?:\.\d+)?)\s*ml/i);
    if (match) return match[1];
  }

  return "";
}

// 古い記録にも一覧上では絵文字を表示
function formatRecordText(text) {
  if (text.includes("ミルク") && !text.includes("🍼")) {
    return `🍼 ${text}`;
  }

  if (text.includes("おしっこ") && !text.includes("💧")) {
    return `💧 ${text}`;
  }

  if (text.includes("うんち") && !text.includes("💩")) {
    return `💩 ${text}`;
  }

  return text;
}

// 画面全体を更新
function updateScreen() {
  renderCalendar();
  updateDailySummary();
  updateLastMilk();
  renderRecords();
}

// カレンダー描画
function renderCalendar() {
  const title = document.getElementById("calendar-title");
  const container = document.getElementById("calendar-days");

  if (!title || !container) {
    console.error("カレンダーのHTML要素が見つかりません。index.htmlを確認してください。");
    return;
  }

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
    const date = `${year}-${String(month + 1).padStart(2, "0")}-${String(day).padStart(2, "0")}`;

    const button = document.createElement("button");
    button.className = "calendar-day";
    button.textContent = day;

    if (date === getTodayKey()) button.classList.add("today");
    if (date === viewDate) button.classList.add("selected");

    const dayRecords = getRecordsForDate(date);

    if (dayRecords.length > 0) {
      const markers = document.createElement("span");
      markers.className = "calendar-markers";

      if (dayRecords.some(r => r.text.includes("ミルク"))) {
        markers.appendChild(makeDot("milk-dot"));
      }

      if (dayRecords.some(r => r.text.includes("おしっこ"))) {
        markers.appendChild(makeDot("pee-dot"));
      }

      if (dayRecords.some(r => r.text.includes("うんち"))) {
        markers.appendChild(makeDot("poop-dot"));
      }

      button.appendChild(markers);
    }

    button.addEventListener("click", () => selectDate(date));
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

// 日別集計
function updateDailySummary() {
  const dayRecords = getRecordsForDate(viewDate);

  let milkTotal = 0;
  let milkCount = 0;
  let peeCount = 0;
  let poopCount = 0;

  dayRecords.forEach(record => {
    if (record.text.includes("ミルク")) {
      milkCount++;

      const match = record.text.match(/(\d+(?:\.\d+)?)\s*ml/i);
      if (match) milkTotal += Number(match[1]);

    } else if (record.text.includes("おしっこ")) {
      peeCount++;

    } else if (record.text.includes("うんち")) {
      poopCount++;
    }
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
      <span>💧 おしっこ</span>
      <strong>${peeCount}回</strong>
    </div>

    <div class="summary-item">
      <span>💩 うんち</span>
      <strong>${poopCount}回</strong>
    </div>
  `;
}

// 前回のミルクと経過時間
function updateLastMilk() {
  const milkRecords = recordsData
    .filter(record => record.text.includes("ミルク"))
    .sort((a, b) => getRecordTimestamp(a) - getRecordTimestamp(b));

  const lastMilk = milkRecords[milkRecords.length - 1];

  const timeElement = document.getElementById("last-milk-time");
  const elapsedElement = document.getElementById("milk-elapsed");

  if (!lastMilk) {
    timeElement.textContent = "まだミルクの記録がありません";
    elapsedElement.textContent = "--";
    return;
  }

  const lastDate = getRecordDate(lastMilk);
  const lastTime = lastMilk.time || "00:00";

  timeElement.textContent = `${formatDate(lastDate)} ${lastTime}`;

  const elapsed = Math.max(0, Date.now() - getRecordTimestamp(lastMilk));
  const totalMinutes = Math.floor(elapsed / 60000);

  const days = Math.floor(totalMinutes / 1440);
  const hours = Math.floor((totalMinutes % 1440) / 60);
  const minutes = totalMinutes % 60;

  if (days > 0) {
    elapsedElement.textContent = `${days}日 ${hours}時間 ${minutes}分`;
  } else {
    elapsedElement.textContent = `${hours}時間 ${minutes}分`;
  }
}

// 記録一覧
function renderRecords() {
  const container = document.getElementById("records");
  container.innerHTML = "";

  document.getElementById("records-title").textContent =
    `${formatDate(viewDate)}の記録一覧`;

  let list = getRecordsForDate(viewDate);

  if (currentFilter === "milk") {
    list = list.filter(r => r.text.includes("ミルク"));

  } else if (currentFilter === "pee") {
    list = list.filter(r => r.text.includes("おしっこ"));

  } else if (currentFilter === "poop") {
    list = list.filter(r => r.text.includes("うんち"));
  }

  list.reverse();

  if (list.length === 0) {
    container.innerHTML = `<p class="empty-message">この日の記録はありません</p>`;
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
    description.textContent = formatRecordText(record.text);

    info.append(time, description);

    const deleteButton = document.createElement("button");
    deleteButton.className = "delete-button";
    deleteButton.textContent = "削除";
    deleteButton.addEventListener("click", () => deleteRecord(record.id));

    item.append(info, deleteButton);
    container.appendChild(item);
  });
}

function setFilter(filter) {
  currentFilter = filter;
  renderRecords();
}

// モーダル操作
function openModal(id) {
  document.getElementById(id).style.display = "flex";
}

function closeModal(id) {
  document.getElementById(id).style.display = "none";
}

// ミルク入力
function addMilk() {
  document.getElementById("milk-date").value = viewDate;
  document.getElementById("milk-time").value = getCurrentTime();

  // 前回入力したミルク量を自動で補完
  document.getElementById("milk-amount").value = getLastMilkAmount();

  openModal("milk-modal");
}

function addPee() {
  openTimeModal("おしっこ");
}

function addPoop() {
  openTimeModal("うんち");
}

function openTimeModal(type) {
  pendingText = type === "おしっこ"
    ? "💧 おしっこ"
    : "💩 うんち";

  document.getElementById("time-modal-title").textContent =
    type === "おしっこ"
      ? "💧 おしっこを記録"
      : "💩 うんちを記録";

  document.getElementById("time-date").value = viewDate;
  document.getElementById("time-value").value = getCurrentTime();

  openModal("time-modal");
}

// ミルク保存
async function confirmMilk() {
  const amount = document.getElementById("milk-amount").value;
  const date = document.getElementById("milk-date").value;
  const time = document.getElementById("milk-time").value;

  if (amount === "" || Number(amount) < 0 || !date || !time) {
    alert("ミルク量・日付・時間を入力してください");
    return;
  }

  await addRecord(`🍼 ミルク ${amount}ml`, date, time);
  closeModal("milk-modal");
}

// おしっこ・うんち保存
async function confirmTimeRecord() {
  const date = document.getElementById("time-date").value;
  const time = document.getElementById("time-value").value;

  if (!date || !time) {
    alert("日付と時間を入力してください");
    return;
  }

  await addRecord(pendingText, date, time);
  closeModal("time-modal");
}

// Firestoreへ保存
async function addRecord(text, date, time) {
  try {
    const timestamp = new Date(`${date}T${time}:00`).getTime();

    await addDoc(recordsRef, {
      date,
      time,
      text,
      timestamp,
      createdAt: Date.now()
    });

  } catch (error) {
    console.error("保存エラー:", error);
    alert("記録を保存できませんでした。通信状態を確認してください。");
  }
}

// 記録削除
async function deleteRecord(id) {
  if (!confirm("この記録を削除しますか？")) return;

  try {
    await deleteDoc(doc(db, "records", id));

  } catch (error) {
    console.error("削除エラー:", error);
    alert("削除できませんでした。");
  }
}

// Firestoreからリアルタイム取得
onSnapshot(recordsRef, snapshot => {
  recordsData = snapshot.docs.map(document => ({
    id: document.id,
    ...document.data()
  }));

  updateScreen();

}, error => {
  console.error("読み込みエラー:", error);
  alert("記録を読み込めませんでした。");
});

// HTMLから呼び出す関数
// 初期描画より先に登録してエラーを防ぐ
window.addMilk = addMilk;
window.addPee = addPee;
window.addPoop = addPoop;
window.confirmMilk = confirmMilk;
window.confirmTimeRecord = confirmTimeRecord;
window.closeModal = closeModal;
window.changeMonth = changeMonth;
window.showToday = showToday;
window.changeViewDate = changeViewDate;
window.setFilter = setFilter;

// 初期表示
document.getElementById("view-date").value = viewDate;

calendarMonth = new Date();
calendarMonth.setDate(1);

updateScreen();

// 経過時間を1分ごとに更新
setInterval(updateLastMilk, 60000);

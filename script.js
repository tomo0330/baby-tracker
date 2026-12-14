import { initializeApp } from "https://www.gstatic.com/firebasejs/12.6.0/firebase-app.js";
import {
  getFirestore, collection, addDoc, updateDoc, deleteDoc, doc, onSnapshot, setDoc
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
  if (r.amount !== undefined && r.amount !== null && r.amount !== "") {
    return Number(r.amount);
  }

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
    "&":"&amp;",
    "<":"&lt;",
    ">":"&gt;",
    '"':"&quot;",
    "'":"&#39;"
  }[c]));
}

function el(id) {
  return document.getElementById(id);
}

/* 画面更新 */

function updateScreen() {
  renderCalendar();
  renderSummary();
  renderLastMilk();
  renderRecords();
}

/* カレンダー */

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

  if (el("view-date")) {
    el("view-date").value = date;
  }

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


/* 日別集計 */
function renderSummary() {
  const list = sortedForDate(viewDate);

  const milk = list.filter(r => typeOf(r) === "milk");
  const pumpingRecords = list.filter(r => typeOf(r) === "pumping");
  const nursing = list.filter(r => typeOf(r) === "nursing").length;

  const total = milk.reduce((s, r) => s + milkAmount(r), 0);
  const feedingCount = nursing + pumpingRecords.length;

  const diaper = list.filter(r => typeOf(r) === "diaper");

  const legacyPee = list.filter(r =>
    typeOf(r) === "diaper-legacy" &&
    String(r.text || "").includes("おしっこ")
  ).length;

  const legacyPoop = list.filter(r =>
    typeOf(r) === "diaper-legacy" &&
    String(r.text || "").includes("うんち")
  ).length;

  el("summary-title").textContent =
    viewDate === getTodayKey()
      ? "今日の集計"
      : `${formatDate(viewDate)}の集計`;

el("daily-summary").innerHTML = `
  <div class="summary-item">
    <span>🍼 ミルク</span>
    <strong>${total} ml</strong>
    <small>${milk.length}回</small>
  </div>

  <div class="summary-item">
    <span>🤱 搾乳・授乳</span>
    <strong>${pumpingRecords.reduce((s, r) => s + Number(r.amount ?? 0), 0)} ml</strong>
    <small>${feedingCount}回</small>
  </div>

  <div class="summary-item">
    <span>💧 尿</span>
    <strong>${diaper.filter(r => r.urine === "＋" || r.urine === "+").length + legacyPee}回</strong>
  </div>

  <div class="summary-item">
    <span>💩 便</span>
    <strong>${diaper.filter(r => r.stool === "＋" || r.stool === "+").length + legacyPoop}回</strong>
  </div>

  <div class="summary-item">
    <span>🛁 沐浴</span>
    <strong>${list.filter(r => typeOf(r) === "bath").length}回</strong>
  </div>
`;
}


function getNextMilkTime() {
  const list = recordsData
    .filter(r => typeOf(r) === "milk")
    .sort((a, b) => timestamp(b) - timestamp(a));

  if (!list.length) return null;

  const interval = Number(familySettings?.intervalHours) || 3;

  return new Date(
    timestamp(list[0]) + interval * 60 * 60 * 1000
  );
}

function dutySlotKey(date) {
  // 担当枠は分単位の完全一致ではなく、前後1分のずれを吸収して照合する。
  return `${dateKey(date)}T${String(date.getHours()).padStart(2, "0")}:${String(date.getMinutes()).padStart(2, "0")}`;
}

function getDutyMemberId(targetDate, schedule = familySettings.schedule || {}) {
  const targetTime = targetDate.getTime();
  const exactKey = dutySlotKey(targetDate);
  if (schedule[exactKey]) return schedule[exactKey];

  // 23:59→翌00:00、02:59→03:00 のような1分差を同じ担当枠として扱う。
  let nearestMemberId = "";
  let nearestDiff = Infinity;

  for (const [key, memberId] of Object.entries(schedule)) {
    if (!memberId) continue;
    const match = key.match(/^(\d{4}-\d{2}-\d{2})T(\d{2}):(\d{2})$/);
    if (!match) continue;
    const slotTime = new Date(`${match[1]}T${match[2]}:${match[3]}:00`).getTime();
    const diff = Math.abs(slotTime - targetTime);
    if (diff <= 60 * 1000 && diff < nearestDiff) {
      nearestDiff = diff;
      nearestMemberId = memberId;
    }
  }

  return nearestMemberId;
}



/* 前回のミルク */


function renderLastMilk() {
  const list = recordsData
    .filter(r => typeOf(r) === "milk")
    .sort((a, b) => timestamp(b) - timestamp(a));

  const timeArea = document.getElementById("last-milk-time");
  const elapsedArea = document.getElementById("milk-elapsed");
  const nextTimeArea = document.getElementById("next-milk-time");
  const nextMemberArea = document.getElementById("next-milk-member");

  let button = document.getElementById("next-duty-button");

  if (!button) {
    button = document.createElement("button");
    button.id = "next-duty-button";
    button.className = "save-button";
    button.textContent = "次の担当をする";
    button.style.marginTop = "8px";
    nextMemberArea.insertAdjacentElement("afterend", button);
  }

  if (!list.length) {
    timeArea.textContent = "記録はありません";
    elapsedArea.textContent = "--";
    nextTimeArea.textContent = "--:--";
    nextMemberArea.textContent = "担当：未設定";
    button.style.display = "none";
    return;
  }

  button.style.display = "inline-block";

  const lastMilk = list[0];
  const lastTime = new Date(timestamp(lastMilk));
  const now = new Date();

  const elapsed = Math.max(0, Math.floor((now - lastTime) / 60000));
  const hours = Math.floor(elapsed / 60);
  const minutes = elapsed % 60;

  timeArea.textContent = `${recordDate(lastMilk)} ${lastMilk.time}`;
  elapsedArea.textContent = `${hours}時間${minutes}分`;

  const nextTime = getNextMilkTime();

  nextTimeArea.textContent =
    `${nextTime.getFullYear()}/${String(nextTime.getMonth() + 1).padStart(2, "0")}/${String(nextTime.getDate()).padStart(2, "0")} ${String(nextTime.getHours()).padStart(2, "0")}:${String(nextTime.getMinutes()).padStart(2, "0")}`;

  const slotKey = dutySlotKey(nextTime);
  const memberId = getDutyMemberId(nextTime);
  const member = familySettings.members?.find(m => m.id === memberId);

  nextMemberArea.textContent = member
    ? `担当：${member.name}`
    : "担当：未設定";

  button.onclick = async () => {
    const myMember = familySettings.members.find(
      m => m.id === currentMemberId
    );

    if (!myMember) {
      alert("家族設定で、このスマホの使用者を選択してください。");
      return;
    }

    const newSchedule = {
      ...familySettings.schedule,
      [slotKey]: currentMemberId
    };

    try {
      await setDoc(familyRef, {
        ...familySettings,
        schedule: newSchedule
      }, { merge: true });

      familySettings.schedule = newSchedule;

      renderDutySchedule();
      renderLastMilk();

      alert(`${myMember.name}さんを次回の担当に設定しました！`);

    } catch (error) {
      console.error(error);
      alert("担当表を更新できませんでした。");
    }
  };
}


/* 記録一覧 */

function recordLabel(r) {
  const type = typeOf(r);

  if (type === "milk") return `M${milkAmount(r)}ml`;
  if (type === "diaper") return `尿${r.urine || "－"}　便${r.stool || "－"}`;
  if (type === "diaper-legacy") return String(r.text || "");
  if (type === "nursing") return "授乳";
  if (type === "pumping") return `搾乳 ${r.amount ?? ""}ml`;
  if (type === "bath") return "沐浴";

  return String(r.text || "記録");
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

  /* フィルターボタンの選択状態 */
  document.querySelectorAll(".filter-buttons button").forEach(button => {
    button.classList.toggle(
      "active",
      button.getAttribute("onclick")?.includes(`'${currentFilter}'`)
    );
  });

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

/* モーダル */

function openModal(id) {
  el(id).style.display = "flex";
}

function closeModal(id) {
  el(id).style.display = "none";

  if (id === "edit-modal") {
    editingId = null;
  }
}

function prepareTimeModal(kind) {
  modalKind = kind;

  el("time-date").value = viewDate;
  el("time-value").value = currentTime();

  const names = {
    nursing: "授乳を記録",
    pumping: "搾乳を記録"
  };

  el("time-modal-title").textContent = names[kind];
  el("pumping-amount-area").style.display =
    kind === "pumping" ? "block" : "none";

  el("pumping-amount").value = "";

  openModal("time-modal");
}

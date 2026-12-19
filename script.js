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
  return `${dateKey(date)}T${String(date.getHours()).padStart(2, "0")}:${String(date.getMinutes()).padStart(2, "0")}`;
}


function getDutyOrder() {
  if (Array.isArray(familySettings.dutyOrder) &&
      familySettings.dutyOrder.length) {
    return familySettings.dutyOrder;
  }

  // 旧形式の担当表が残っている場合は、順番として読み込む
  return Object.keys(familySettings.schedule || {})
    .sort()
    .map(key => familySettings.schedule[key] || "");
}

function getDutyMemberId() {
  const order = getDutyOrder();

  if (!order.length) return "";

  const index = Number(familySettings.dutyIndex) || 0;

  return order[index % order.length] || "";
}


/* 前回のミルク */
function renderLastMilk() {
  const list = recordsData
    .filter(r => typeOf(r) === "milk")
    .sort((a, b) => timestamp(b) - timestamp(a));

  const timeArea = el("last-milk-time");
  const elapsedArea = el("milk-elapsed");
  const nextTimeArea = el("next-milk-time");
  const nextMemberArea = el("next-milk-member");

  if (!timeArea || !elapsedArea || !nextTimeArea || !nextMemberArea) return;

  if (!list.length) {
    timeArea.textContent = "記録はありません";
    elapsedArea.textContent = "--";
    nextTimeArea.textContent = "--:--";
  } else {
    const lastMilk = list[0];
    const lastTime = new Date(timestamp(lastMilk));
    const elapsed = Math.max(0, Math.floor((Date.now() - lastTime) / 60000));

    timeArea.textContent = `${recordDate(lastMilk)} ${lastMilk.time}`;
    elapsedArea.textContent = `${Math.floor(elapsed / 60)}時間${elapsed % 60}分`;

    const nextTime = getNextMilkTime();

    nextTimeArea.textContent =
      `${nextTime.getFullYear()}/${String(nextTime.getMonth() + 1).padStart(2, "0")}/${String(nextTime.getDate()).padStart(2, "0")} ${String(nextTime.getHours()).padStart(2, "0")}:${String(nextTime.getMinutes()).padStart(2, "0")}`;
  }

  const order = getDutyOrder();
  const index = Number(familySettings.dutyIndex) || 0;

  const nextMemberId = order.length ? order[index % order.length] : "";
  const followingMemberId = order.length
    ? order[(index + 1) % order.length]
    : "";

  const nextMember = familySettings.members.find(m => m.id === nextMemberId);
  const followingMember = familySettings.members.find(m => m.id === followingMemberId);

  nextMemberArea.innerHTML = "";

  const label = document.createElement("div");
  label.textContent = nextMember
    ? `次回担当：${nextMember.name}`
    : "担当：未設定";

  const nextLabel = document.createElement("div");
  nextLabel.textContent = followingMember
    ? `その次の担当：${followingMember.name}`
    : "その次の担当：未設定";

  function makeDutyButton(text, offset) {
    const button = document.createElement("button");
    button.type = "button";
    button.textContent = text;

    button.addEventListener("click", async () => {
      const myMember = familySettings.members.find(
        m => m.id === currentMemberId
      );

      if (!myMember) {
        alert("このスマホの使用者を選択してください。");
        return;
      }

      let newOrder = [...getDutyOrder()];

      if (!newOrder.length) {
        newOrder = familySettings.members.map(m => m.id);
      }

      while (newOrder.length <= index + offset) {
        newOrder.push("");
      }

      newOrder[index + offset] = currentMemberId;

      try {
        await setDoc(familyRef, {
          dutyOrder: newOrder
        }, { merge: true });

        familySettings.dutyOrder = newOrder;

        renderLastMilk();
        renderDutySchedule();

        alert(`${myMember.name}さんを${offset === 0 ? "次回" : "その次"}の担当に設定しました！`);
      } catch (error) {
        console.error(error);
        alert("担当を変更できませんでした。");
      }
    });

    return button;
  }

  nextMemberArea.append(
    label,
    makeDutyButton("この担当をする", 0),
    nextLabel,
    makeDutyButton("次の担当をする", 1)
  );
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

function showFeedingChoices() {
  let modal = document.getElementById("feeding-choice-modal");

  if (!modal) {
    modal = document.createElement("div");
    modal.id = "feeding-choice-modal";

    modal.style.cssText = `
      position:fixed;
      inset:0;
      z-index:9999;
      background:rgba(0,0,0,.5);
      display:none;
      align-items:center;
      justify-content:center;
      padding:16px;
    `;

    modal.innerHTML = `
      <div style="
        background:white;
        width:100%;
        max-width:360px;
        padding:20px;
        border-radius:16px;
      ">
        <h2 style="text-align:center;margin-top:0;">登録する内容</h2>

        <div style="display:grid;gap:10px;">
          <button type="button" data-choice="milk"
            style="background:#fff0c9;color:#5b4820;padding:16px;border:0;border-radius:10px;font-size:17px;font-weight:bold;">
            🍼 ミルク
          </button>

          <button type="button" data-choice="pumping"
            style="background:#dff3ff;color:#31566d;padding:16px;border:0;border-radius:10px;font-size:17px;font-weight:bold;">
            🥛 搾乳
          </button>

          <button type="button" data-choice="nursing"
            style="background:#f7e8f0;color:#70465b;padding:16px;border:0;border-radius:10px;font-size:17px;font-weight:bold;">
            🤱 授乳
          </button>
        </div>

        <button type="button" data-close
          style="width:100%;margin-top:12px;padding:12px;border:0;border-radius:10px;background:#eee;">
          閉じる
        </button>
      </div>
    `;

    document.body.appendChild(modal);

    modal.addEventListener("click", event => {
      if (event.target === modal || event.target.closest("[data-close]")) {
        modal.style.display = "none";
        return;
      }

      const choice = event.target.closest("[data-choice]");
      if (!choice) return;

      modal.style.display = "none";

      if (choice.dataset.choice === "milk") addMilk();
      if (choice.dataset.choice === "pumping") addPumping();
      if (choice.dataset.choice === "nursing") addNursing();
    });
  }

  modal.style.display = "flex";
}

function addFeeding() {
  let modal = document.getElementById("feeding-modal");

  if (!modal) {
    modal = document.createElement("div");
    modal.id = "feeding-modal";

    modal.style.cssText = `
      position:fixed;
      inset:0;
      z-index:9999;
      background:rgba(0,0,0,.5);
      display:none;
      align-items:center;
      justify-content:center;
      padding:16px;
      overflow-y:auto;
    `;

    modal.innerHTML = `
      <div style="
        background:white;
        width:100%;
        max-width:420px;
        max-height:90vh;
        overflow-y:auto;
        padding:20px;
        border-radius:16px;
        box-sizing:border-box;
      ">
        <h2 style="text-align:center;margin-top:0;">🍼 ミルク・搾乳・授乳</h2>

        <label>日付</label>
        <input id="feeding-date" type="date"
          style="width:100%;padding:12px;margin:6px 0 14px;box-sizing:border-box;">

        <label>時間</label>
        <input id="feeding-time" type="time"
          style="width:100%;padding:12px;margin:6px 0 18px;box-sizing:border-box;">

        <div style="padding:14px;background:#fff8e8;border-radius:12px;margin-bottom:12px;">
          <strong>🍼 ミルク</strong>
          <div style="display:flex;align-items:center;gap:8px;margin-top:10px;">
            <input id="feeding-milk" type="number" min="0" placeholder="量（記録しない場合は空欄）"
              style="width:100%;padding:12px;box-sizing:border-box;">
            <span>ml</span>
          </div>
        </div>

        <div style="padding:14px;background:#eef8ff;border-radius:12px;margin-bottom:12px;">
          <strong>🥛 搾乳</strong>
          <div style="display:flex;align-items:center;gap:8px;margin-top:10px;">
            <input id="feeding-pumping" type="number" min="0" placeholder="量（記録しない場合は空欄）"
              style="width:100%;padding:12px;box-sizing:border-box;">
            <span>ml</span>
          </div>
        </div>

        <div style="padding:14px;background:#f9eff5;border-radius:12px;margin-bottom:18px;">
          <strong>🤱 授乳</strong>
          <div style="display:grid;grid-template-columns:1fr 1fr;gap:8px;margin-top:10px;">
            <button type="button" data-nursing="yes"
              style="padding:14px;border:2px solid #d8b6c8;border-radius:10px;background:white;font-size:16px;">
              した
            </button>
            <button type="button" data-nursing="no"
              style="padding:14px;border:2px solid #ddd;border-radius:10px;background:#eee;font-size:16px;">
              してない
            </button>
          </div>
          <input id="feeding-nursing" type="hidden" value="no">
        </div>

        <button type="button" id="feeding-save"
          style="width:100%;padding:15px;border:0;border-radius:10px;background:#486b91;color:white;font-size:17px;font-weight:bold;">
          登録する
        </button>

        <button type="button" id="feeding-close"
          style="width:100%;padding:12px;margin-top:8px;border:0;border-radius:10px;background:#eee;">
          閉じる
        </button>
      </div>
    `;

    document.body.appendChild(modal);

    modal.querySelectorAll("[data-nursing]").forEach(button => {
      button.addEventListener("click", () => {
        const value = button.dataset.nursing;
        el("feeding-nursing").value = value;

        modal.querySelectorAll("[data-nursing]").forEach(b => {
          b.style.background = b.dataset.nursing === value
            ? (value === "yes" ? "#e8d0df" : "#ddd")
            : "white";
        });
      });
    });

    el("feeding-save").addEventListener("click", saveUnifiedFeeding);

    el("feeding-close").addEventListener("click", () => {
      modal.style.display = "none";
    });

    modal.addEventListener("click", event => {
      if (event.target === modal) {
        modal.style.display = "none";
      }
    });
  }

  el("feeding-date").value = getTodayKey();
  el("feeding-time").value = currentTime();
  el("feeding-milk").value = familySettings.initialMilkAmount ?? "";
  el("feeding-pumping").value = "";
  el("feeding-nursing").value = "no";

  modal.querySelectorAll("[data-nursing]").forEach(button => {
    const selected = button.dataset.nursing === "no";
    button.style.background = selected ? "#ddd" : "white";
  });

  modal.style.display = "flex";
}

async function saveUnifiedFeeding() {
  const date = el("feeding-date").value;
  const time = el("feeding-time").value;
  const milk = el("feeding-milk").value;
  const pumping = el("feeding-pumping").value;
  const nursing = el("feeding-nursing").value;

  if (!date || !time) {
    alert("日付と時間を入力してください");
    return;
  }

  if (
    (milk !== "" && (!Number.isFinite(Number(milk)) || Number(milk) < 0)) ||
    (pumping !== "" && (!Number.isFinite(Number(pumping)) || Number(pumping) < 0))
  ) {
    alert("ミルク量・搾乳量を正しく入力してください");
    return;
  }

  const data = [];

  if (milk !== "") {
    data.push({
      kind: "milk",
      amount: Number(milk),
      text: `ミルク ${milk}ml`,
      date,
      time
    });
  }

  if (pumping !== "") {
    data.push({
      kind: "pumping",
      amount: Number(pumping),
      text: `搾乳 ${pumping}ml`,
      date,
      time
    });
  }

  if (nursing === "yes") {
    data.push({
      kind: "nursing",
      text: "授乳",
      date,
      time
    });
  }

  if (!data.length) {
    alert("記録する内容を入力・選択してください");
    return;
  }

  for (const item of data) {
    const success = await saveNew(item);

    if (!success) return;
  }

  el("feeding-modal").style.display = "none";
}

window.addFeeding = addFeeding;
/* ミルク */

function addMilk() {
  el("milk-date").value = getTodayKey();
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

async function saveMilk() {
  const amount = el("milk-amount").value;
  const date = el("milk-date").value;
  const time = el("milk-time").value;

  if (amount === "" || Number(amount) < 0 || !date || !time) {
    alert("ミルク量・日付・時間を入力してください");
    return;
  }

  const success = await saveNew({
    kind: "milk",
    amount: Number(amount),
    text: `ミルク ${amount}ml`,
    date,
    time
  });

  if (success) closeModal("milk-modal");
}

/* 排泄 */

function setDiaperStatus(kind,status,edit=false) {
  const prefix = edit ? "edit-" : "";
  const field = el(`${prefix}${kind}-status`);

  if (field) field.value = status;

  document.querySelectorAll(
    `[data-status-group="${prefix}${kind}"] button`
  ).forEach(b => {
    b.classList.toggle("selected",b.dataset.status === status);
  });
}

function addDiaper() {
  el("diaper-date").value = viewDate;
  el("diaper-time").value = currentTime();

  setDiaperStatus("urine","＋");
  setDiaperStatus("stool","－");

  openModal("diaper-modal");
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

  const success = await saveNew({
    kind: "diaper",
    urine,
    stool,
    text: `排泄 尿${urine} 便${stool}`,
    date,
    time
  });

  if (success) closeModal("diaper-modal");
}

/* 沐浴 */

function addBath() {
  el("bath-date").value = viewDate;
  el("bath-time").value = currentTime();

  openModal("bath-modal");
}

async function saveBath() {
  const date = el("bath-date").value;
  const time = el("bath-time").value;

  if (!date || !time) {
    alert("日付と時間を入力してください");
    return;
  }

  const success = await saveNew({
    kind: "bath",
    text: "沐浴",
    date,
    time
  });

  if (success) closeModal("bath-modal");
}

/* 授乳・搾乳 */

async function saveTimeRecord() {
  const date = el("time-date").value;
  const time = el("time-value").value;

  if (!date || !time) {
    alert("日付と時間を入力してください");
    return;
  }

  const kind = modalKind;

  let data;

  if (kind === "pumping") {
    const amount = el("pumping-amount").value;

    if (amount === "" || Number(amount) < 0) {
      alert("搾乳量を入力してください");
      return;
    }

    data = {
      kind,
      amount: Number(amount),
      text: `搾乳 ${amount}ml`,
      date,
      time
    };
  } else {
    data = {
      kind,
      text: "授乳",
      date,
      time
    };
  }

  const success = await saveNew(data);

  if (success) closeModal("time-modal");
}

/* Firebase保存 */

async function saveNew(data) {
  try {
    await addDoc(recordsRef, {
      ...data,
      timestamp: new Date(`${data.date}T${data.time}:00`).getTime(),
      createdAt: Date.now()
    });

    // ミルクを記録したときだけ、担当順を1つ進める
    if (data.kind === "milk") {
      const order = getDutyOrder();

      if (order.length) {
        const nextIndex =
          ((Number(familySettings.dutyIndex) || 0) + 1) % order.length;

        familySettings.dutyOrder = order;
        familySettings.dutyIndex = nextIndex;

        try {
          await setDoc(familyRef, {
            dutyOrder: order,
            dutyIndex: nextIndex
          }, { merge: true });
        } catch (error) {
          console.error("担当順の保存エラー:", error);
        }
      }
    }

    return true;

  } catch (e) {
    console.error(e);
    alert("保存できませんでした。通信状態を確認してください。");
    return false;
  }
}

/* 編集 */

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

  el("edit-milk-fields").style.display =
    k === "milk" ? "block" : "none";

  el("edit-pumping-fields").style.display =
    k === "pumping" ? "block" : "none";

  el("edit-diaper-fields").style.display =
    k === "diaper" ? "block" : "none";
}

function openEdit(r) {
  ensureEditModal();

  editingId = r.id;

  let k = typeOf(r);

  if (k === "diaper-legacy") k = "diaper";

  if (!["milk","diaper","nursing","pumping","bath"].includes(k)) {
    k = "milk";
  }

  el("edit-kind").value = k;
  el("edit-amount").value = milkAmount(r) || "";
  el("edit-pumping-amount").value = r.amount ?? "";

  const oldText = String(r.text || "");

  setDiaperStatus(
    "urine",
    r.urine || (
      typeOf(r) === "diaper-legacy" && oldText.includes("おしっこ")
        ? "＋"
        : "－"
    ),
    true
  );

  setDiaperStatus(
    "stool",
    r.stool || (
      typeOf(r) === "diaper-legacy" && oldText.includes("うんち")
        ? "＋"
        : "－"
    ),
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
    !date ||
    !time ||
    (kind === "milk" && (amount === "" || Number(amount) < 0)) ||
    (kind === "pumping" && (pumpAmount === "" || Number(pumpAmount) < 0)) ||
    (kind === "diaper" && (
      !el("edit-urine-status").value ||
      !el("edit-stool-status").value
    ))
  ) {
    alert("必要な項目を入力してください");
    return;
  }

  const data = {
    kind,
    date,
    time,
    timestamp: new Date(`${date}T${time}:00`).getTime()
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

  } else if (kind === "bath") {
    data.text = "沐浴";

  } else {
    data.text = "授乳";
  }

  try {
    await updateDoc(doc(db,"records",editingId),data);
    closeModal("edit-modal");

  } catch(e) {
    console.error(e);
    alert("変更できませんでした。");
  }
}

/* 削除 */

async function removeRecord(id) {
  if (!confirm("この記録を削除しますか？")) return;

  try {
    await deleteDoc(doc(db,"records",id));

  } catch(e) {
    console.error(e);
    alert("削除できませんでした。");
  }
}

/* 週間記録表 */

function weekDates(base) {
  const [y,m,d] = base.split("-").map(Number);
  const date = new Date(y,m-1,d);

  date.setDate(date.getDate()-((date.getDay()+6)%7));

  return Array.from({length:7},(_,i) => {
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

  const rows = Array.from({length:24},(_,hour) => {
    const slotLabel = `${String(hour).padStart(2,"0")}:00`;

    const cells = byDay.map(list => {
      const inSlot = list.filter(r =>
        Number(String(r.time || "00:00").split(":")[0]) === hour
      );

      const feeding = [];

      // ミルクと搾乳を別々に集計
      const milkTotal = inSlot
        .filter(r => typeOf(r) === "milk")
        .reduce((s, r) => s + milkAmount(r), 0);

      const pumpingTotal = inSlot
        .filter(r => typeOf(r) === "pumping")
        .reduce((s, r) => s + Number(r.amount ?? 0), 0);

      if (milkTotal > 0) feeding.push(`M${milkTotal}`);
      if (pumpingTotal > 0) feeding.push(`●${pumpingTotal}`);

      if (inSlot.some(r => typeOf(r) === "nursing")) {
        feeding.push("〇");
      }

      if (inSlot.some(r => typeOf(r) === "bath")) {
        feeding.push("沐浴");
      }

      const diaper = inSlot.filter(r => typeOf(r) === "diaper");
      const legacy = inSlot.filter(r => typeOf(r) === "diaper-legacy");

      let diaperText = "";

      if (diaper.length) {
        const urine = diaper.some(r => r.urine === "＋") ? "＋" : "－";
        const stool = diaper.some(r => r.stool === "＋") ? "＋" : "－";

        diaperText = `尿${urine}<br>便${stool}`;
      }

      if (legacy.length) {
        const pee = legacy.some(r =>
          String(r.text || "").includes("おしっこ")
        );

        const poop = legacy.some(r =>
          String(r.text || "").includes("うんち")
        );

        const old = [
          pee ? "尿＋" : "",
          poop ? "便＋" : ""
        ].filter(Boolean);

        if (old.length) {
          diaperText += (diaperText ? "<br>" : "") + old.join(" ");
        }
      }

      return `
        <td class="feeding-cell">
          ${feeding.map(x => `<span class="event">${x}</span>`).join("")}
        </td>
        <td class="diaper-cell">${diaperText}</td>
      `;
    }).join("");

    return `<tr><th class="time">${slotLabel}</th>${cells}</tr>`;
  }).join("");

  const foot = byDay.map(list => {
  const milk = list.filter(r =>
    typeOf(r) === "milk" || typeOf(r) === "pumping"
  );

  const total = milk.reduce((sum,r) =>
    sum + (typeOf(r) === "milk" ? milkAmount(r) : Number(r.amount ?? 0)), 0
  );

    const diaper = list.filter(r => typeOf(r) === "diaper");
    const legacy = list.filter(r => typeOf(r) === "diaper-legacy");

    const urine =
      diaper.filter(r => r.urine === "＋").length +
      legacy.filter(r => String(r.text || "").includes("おしっこ")).length;

    const stool =
      diaper.filter(r => r.stool === "＋").length +
      legacy.filter(r => String(r.text || "").includes("うんち")).length;

    return `
      <td class="totals" colspan="2">
        ミルク合計 ${total}ml<br>
        尿＋ ${urine}回／便＋ ${stool}回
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

table{
  width:100%;
  border-collapse:collapse;
  table-layout:fixed;
  font-size:6pt;
}

col{
  width:6.6666667%;
}

th,td{
  border:1px solid #888;
  padding:0 !important;
  text-align:center;
  vertical-align:middle;
  height:4.35mm !important;
  min-height:4.35mm !important;
  max-height:4.35mm !important;
  line-height:1 !important;
  overflow:hidden;
}

thead th{
  background:#e8eddf;
  height:6mm;
  font-size:6.5pt;
}

.time{
  background:#f2f2f2;
  font-size:6pt;
  font-weight:normal;
}

.subhead{
  height:5mm;
  font-size:5.5pt;
}

.feeding-cell,.diaper-cell{
  white-space:nowrap;
}

.diaper-cell{
  font-size:5.2pt;
  line-height:1.1;
}

.event{
  display:inline;
  font-size:5.2pt;
  line-height:1;
  margin:0 1px;
  font-weight:bold;
  white-space:nowrap;
}

.totals{
  height:14mm;
  text-align:left;
  padding:1mm;
  font-size:5.7pt;
  line-height:1.5;
  background:#fafafa;
}

.footnote{
  font-size:5.5pt;
  margin-top:1.5mm;
  color:#555;
}
</style>
</head>
<body>
<h1>ささら記録　週間記録表</h1>
<div class="period">${formatDate(dates[0])} 〜 ${formatDate(dates[6])}</div>

<table>
<colgroup>
${Array.from({length:15},() => "<col>").join("")}
</colgroup>

<thead>
<tr>
<th class="time" rowspan="2">時間</th>
${dates.map((d,i) =>
  `<th colspan="2">${Number(d.slice(5,7))}/${Number(d.slice(8,10))}（${dayNames[i]}）</th>`
).join("")}
</tr>

<tr>
${dates.map(() =>
  `<th class="subhead">ミルク</th><th class="subhead">排泄</th>`
).join("")}
</tr>
</thead>

<tbody>
${rows}
<tr><th class="daily-total-title">1日<br>合計</th>${foot}</tr>
</tbody>
</table>

<div class="footnote">
M＝ミルク量（ml）／●＝搾乳量（ml）／〇＝授乳／排泄は尿・便の結果。
1時間ごとにミルク・搾乳量を合算して表示します。
</div>

<script>
window.onload=()=>setTimeout(()=>window.print(),300);
<\/script>
</body>
</html>`);

  win.document.close();
}

/* HTMLから呼び出す関数 */

window.addMilk = addMilk;
window.addDiaper = addDiaper;
window.addBath = addBath;
window.saveBath = saveBath;
window.setDiaperStatus = setDiaperStatus;

window.addNursing = () => prepareTimeModal("nursing");
window.addPumping = () => prepareTimeModal("pumping");

window.saveMilk = saveMilk;
window.saveDiaper = saveDiaper;
window.saveTimeRecord = saveTimeRecord;
window.closeModal = closeModal;

window.changeMonth = changeMonth;
window.showToday = showToday;
window.changeViewDate = changeViewDate;
window.setFilter = setFilter;
window.saveEdit = saveEdit;

/* 初期表示 */

el("view-date").value = viewDate;

calendarMonth = new Date();
calendarMonth.setDate(1);

el("weekly-report-button").addEventListener("click",weeklyPrint);



/* Firebaseリアルタイム同期 */

onSnapshot(recordsRef,snapshot => {
  recordsData = snapshot.docs.map(d => ({
    id: d.id,
    ...d.data()
  }));

  updateScreen();
　renderDutySchedule();

},error => {
  console.error(error);
  alert("記録を読み込めませんでした。");
});

/* 経過時間を1分ごとに更新 */

setInterval(renderLastMilk,60000);

// ===================================
// 家族設定・担当表
// ===================================

const familyRef = doc(db, "settings", "family");

let familySettings = {
  members: [
    { id: "member1", name: "パパ" },
    { id: "member2", name: "ママ" }
  ],
  intervalHours: 3,
  initialMilkAmount: 100,
  schedule: {},
  dutyOrder: [],
  dutyIndex: 0
};

let currentMemberId = localStorage.getItem("sasaraCurrentMember") || "member1";
updateScreen();

// 家族設定を画面に反映
function renderFamilySettings() {
  const member1 = familySettings.members.find(m => m.id === "member1");
  const member2 = familySettings.members.find(m => m.id === "member2");

  const name1Input = document.getElementById("member1-name");
  const name2Input = document.getElementById("member2-name");
  const intervalInput = document.getElementById("milk-interval");

  if (name1Input) name1Input.value = member1?.name || "パパ";
  if (name2Input) name2Input.value = member2?.name || "ママ";
  if (intervalInput) intervalInput.value = familySettings.intervalHours || 3;

  // ミルク初期量の入力欄
  let initialMilkInput = document.getElementById("initial-milk-amount");

  if (!initialMilkInput && intervalInput?.parentElement) {
    const area = document.createElement("div");
    area.innerHTML = `
      <label for="initial-milk-amount">ミルク初期量（ml）</label>
      <input id="initial-milk-amount" type="number" min="0"
        style="width:100%;padding:10px;margin:6px 0 12px;box-sizing:border-box;">
    `;

    intervalInput.parentElement.insertAdjacentElement("afterend", area);
    initialMilkInput = document.getElementById("initial-milk-amount");
  }

  if (initialMilkInput) {
    initialMilkInput.value = familySettings.initialMilkAmount ?? 100;
  }

  // このスマホの使用者リスト
  const currentMemberSelect = document.getElementById("current-member");

  if (currentMemberSelect) {
    currentMemberSelect.innerHTML = familySettings.members.map(member =>
      `<option value="${escapeHtml(member.id)}">${escapeHtml(member.name)}</option>`
    ).join("");

    if (!familySettings.members.some(m => m.id === currentMemberId)) {
      currentMemberId = familySettings.members[0]?.id || "";
    }

    currentMemberSelect.value = currentMemberId;
    localStorage.setItem("sasaraCurrentMember", currentMemberId);
  }

  renderDutySchedule();
  renderLastMilk();
}
// 担当表の名前と選択状態を更新
function renderDutySchedule() {
  const container = document.getElementById("duty-schedule");
  if (!container) return;

  const nextTime = getNextMilkTime();

  if (!nextTime) {
    container.innerHTML = "<p>ミルクを記録すると担当予定が表示されます。</p>";
    renderTodayDuty();
    return;
  }

  const interval = Number(familySettings.intervalHours) || 3;
  const count = Math.ceil(24 / interval);

  const order = getDutyOrder();
  const index = Number(familySettings.dutyIndex) || 0;

  container.innerHTML = "";

  for (let i = 0; i < count; i++) {
    const slot = new Date(
      nextTime.getTime() + i * interval * 60 * 60 * 1000
    );

    const dayLabel =
      dateKey(slot) === dateKey(new Date())
        ? "今日"
        : dateKey(slot) === dateKey(new Date(Date.now() + 86400000))
          ? "明日"
          : `${slot.getMonth() + 1}/${slot.getDate()}`;

    const row = document.createElement("div");
    row.className = "duty-row";
    row.dataset.orderOffset = i;

    const label = document.createElement("span");
    label.textContent =
      `${dayLabel} ${String(slot.getHours()).padStart(2, "0")}:${String(slot.getMinutes()).padStart(2, "0")}`;

    const select = document.createElement("select");

    select.innerHTML =
      `<option value="">担当なし</option>` +
      familySettings.members.map(member =>
        `<option value="${escapeHtml(member.id)}">${escapeHtml(member.name)}</option>`
      ).join("");

    select.value = order.length
      ? order[(index + i) % order.length] || ""
      : "";

    // 名前を切り替えたら即時保存
    select.addEventListener("change", async () => {
      const newOrder = getDutyOrder();
      const currentIndex = Number(familySettings.dutyIndex) || 0;

      while (newOrder.length < count) {
        newOrder.push("");
      }

      newOrder[(currentIndex + i) % newOrder.length] = select.value;

      try {
        await setDoc(familyRef, {
          dutyOrder: newOrder,
          dutyIndex: currentIndex
        }, { merge: true });

        familySettings.dutyOrder = newOrder;
        renderTodayDuty();
        renderLastMilk();

      } catch (error) {
        console.error(error);
        alert("担当者の保存に失敗しました。");
      }
    });

    row.append(label, select);
    container.appendChild(row);
  }

  renderTodayDuty();
}

function renderTodayDuty() {
  const area = document.getElementById("today-duty");
  if (!area) return;

  const rows = [
    ...document.querySelectorAll("#duty-schedule .duty-row")
  ];

  const names = {
    member1: familySettings.members.find(m => m.id === "member1")?.name || "パパ",
    member2: familySettings.members.find(m => m.id === "member2")?.name || "ママ"
  };

  const assigned = rows
    .map(row => ({
      time: row.querySelector("span")?.textContent,
      member: row.querySelector("select")?.value
    }))
    .filter(item => item.member);

  if (!assigned.length) {
    area.innerHTML = "<p>担当予定はまだ設定されていません。</p>";
    return;
  }

  area.innerHTML = assigned.map(item => `
    <div class="duty-row">
      <span>${escapeHtml(item.time)}</span>
      <strong>${escapeHtml(names[item.member])}</strong>
    </div>
  `).join("");
}


// 家族設定を保存
async function saveFamilySettings() {
  const name1 = document.getElementById("member1-name").value.trim() || "パパ";
  const name2 = document.getElementById("member2-name").value.trim() || "ママ";
  const interval = Number(document.getElementById("milk-interval").value) || 3;

  const initialMilkInput = document.getElementById("initial-milk-amount");
  const initialMilkAmount = initialMilkInput && initialMilkInput.value !== ""
    ? Number(initialMilkInput.value)
    : 100;

  if (
    !Number.isFinite(initialMilkAmount) ||
    initialMilkAmount < 0 ||
    !Number.isFinite(interval) ||
    interval <= 0
  ) {
    alert("ミルク初期量とミルク間隔を正しく入力してください。");
    return;
  }

  const currentMemberSelect = document.getElementById("current-member");
  if (currentMemberSelect) {
    currentMemberId = currentMemberSelect.value;
  }

  localStorage.setItem("sasaraCurrentMember", currentMemberId);

  const updatedMembers = [
    { id: "member1", name: name1 },
    { id: "member2", name: name2 }
  ];

  try {
    await setDoc(familyRef, {
      members: updatedMembers,
      intervalHours: interval,
      initialMilkAmount
    }, { merge: true });

    familySettings.members = updatedMembers;
    familySettings.intervalHours = interval;
    familySettings.initialMilkAmount = initialMilkAmount;

    renderFamilySettings();

    const status = document.getElementById("family-save-status");
    if (status) status.textContent = "保存しました！";

    updateScreen();

  } catch (error) {
    console.error("家族設定の保存エラー:", error);

    const status = document.getElementById("family-save-status");
    if (status) status.textContent = "保存に失敗しました。";
  }
}

window.saveFamilySettings = saveFamilySettings;



// このスマホの使用者を保存
document.getElementById("current-member").addEventListener("change", event => {
  currentMemberId = event.target.value;
  localStorage.setItem("sasaraCurrentMember", currentMemberId);
});

function updateCurrentMemberNames() {
  const select = document.getElementById("current-member");
  if (!select) return;

  const name1 = document.getElementById("member1-name")?.value.trim() || "パパ";
  const name2 = document.getElementById("member2-name")?.value.trim() || "ママ";

  const selected = select.value;

  select.innerHTML = `
    <option value="member1">${escapeHtml(name1)}</option>
    <option value="member2">${escapeHtml(name2)}</option>
  `;

  select.value = selected;
}

document.getElementById("member1-name")
  ?.addEventListener("input", updateCurrentMemberNames);

document.getElementById("member2-name")
  ?.addEventListener("input", updateCurrentMemberNames);

// Firestoreから家族設定を読み込む
onSnapshot(familyRef, snapshot => {
  if (snapshot.exists()) {
    const data = snapshot.data();

    familySettings = {
      ...familySettings,
      ...data,
      members: data.members || familySettings.members,
      schedule: data.schedule || {},
      dutyOrder: Array.isArray(data.dutyOrder)
        ? data.dutyOrder
        : Object.keys(data.schedule || {})
            .sort()
            .map(key => data.schedule[key] || ""),
      dutyIndex: Number(data.dutyIndex) || 0
    };
  }

  renderFamilySettings();
  renderLastMilk();
}, error => {
  console.error("家族設定の読み込みエラー:", error);
});


// 初期表示
renderDutySchedule();

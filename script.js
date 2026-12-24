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
  if (t.includes("体温")) return "temp";

  return "other";
}

function milkAmount(r) {
  if (r.amount !== undefined && r.amount !== null && r.amount !== "") {
    return Number(r.amount);
  }

  const m = String(r.text || "").match(/(\d+(?:\.\d+)?)\s*ml/i);
  return m ? Number(m[1]) : 0;
}

/* 体温 */
const TEMP_PERIODS = { morning: "朝", evening: "夜" };

function tempValue(r) {
  const v = Number(r.value);
  return Number.isFinite(v) && v > 0 ? v : null;
}

function formatTemp(v) {
  return v === null || v === undefined ? "--" : `${Number(v).toFixed(1)}℃`;
}

function isFever(v) {
  return v !== null && v >= 37.5;
}

// その日の朝・夜の体温（同じ時間帯が複数あれば最後の記録）
function tempsForDate(date) {
  const out = { morning: null, evening: null };
  recordsData
    .filter(r => recordDate(r) === date && typeOf(r) === "temp")
    .sort((a, b) => timestamp(a) - timestamp(b))
    .forEach(r => { if (r.period in out) out[r.period] = r; });
  return out;
}

function defaultTempPeriod(time) {
  const h = Number(String(time || currentTime()).split(":")[0]);
  return h < 12 ? "morning" : "evening";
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

const WEEKDAYS = ["日","月","火","水","木","金","土"];

function dayLabelText(key) {
  const [y,m,d] = key.split("-").map(Number);
  const w = WEEKDAYS[new Date(y,m-1,d).getDay()];
  if (key === getTodayKey()) return `今日 ${m}/${d}（${w}）`;
  if (key === dateKey(new Date(Date.now()-86400000))) return `昨日 ${m}/${d}（${w}）`;
  return `${y !== new Date().getFullYear() ? y+"年" : ""}${m}月${d}日（${w}）`;
}

function shiftDay(n) {
  const [y,m,d] = viewDate.split("-").map(Number);
  const next = dateKey(new Date(y,m-1,d+n));
  if (next > getTodayKey()) return;
  viewDate = next;
  calendarMonth = new Date(y,m-1+0,1);
  const [ny,nm] = next.split("-").map(Number);
  calendarMonth = new Date(ny,nm-1,1);
  if (el("view-date")) el("view-date").value = next;
  updateScreen();
}

function renderDayBar() {
  const today = new Date();
  if (el("header-date")) {
    el("header-date").textContent = `${today.getMonth()+1}月${today.getDate()}日（${WEEKDAYS[today.getDay()]}）`;
  }
  if (el("day-label")) el("day-label").textContent = dayLabelText(viewDate);
  if (el("next-day")) el("next-day").disabled = viewDate >= getTodayKey();
}

el("prev-day")?.addEventListener("click", () => shiftDay(-1));
el("next-day")?.addEventListener("click", () => shiftDay(1));

function updateScreen() {
  renderDayBar();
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
  <div class="summary-item t-milk wide">
    <span>🍼 ミルク</span>
    <strong>${total} ml</strong>
    <small>${milk.length}回</small>
  </div>

  <div class="summary-item t-nursing">
    <span>🤱 搾乳・授乳</span>
    <strong>${pumpingRecords.reduce((s, r) => s + Number(r.amount ?? 0), 0)} ml</strong>
    <small>${feedingCount}回</small>
  </div>

  <div class="summary-item t-pee">
    <span>💧 尿</span>
    <strong>${diaper.filter(r => r.urine === "＋" || r.urine === "+").length + legacyPee}回</strong>
  </div>

  <div class="summary-item t-poo">
    <span>💩 便</span>
    <strong>${diaper.filter(r => r.stool === "＋" || r.stool === "+").length + legacyPoop}回</strong>
  </div>

  <div class="summary-item t-bath">
    <span>🛁 沐浴</span>
    <strong>${list.filter(r => typeOf(r) === "bath").length}回</strong>
  </div>

  ${(() => {
    const t = tempsForDate(viewDate);
    const cell = (key) => {
      const v = t[key] ? tempValue(t[key]) : null;
      return `<div class="temp-cell${isFever(v) ? " fever" : ""}"><small>${TEMP_PERIODS[key]}</small><b>${formatTemp(v)}</b></div>`;
    };
    return `<div class="summary-item t-temp temp-summary">
      <span>🌡 体温</span>
      <div class="temp-pair">${cell("morning")}${cell("evening")}</div>
    </div>`;
  })()}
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
  renderAlarmShortcutButton();
  const list = recordsData
    .filter(r => typeOf(r) === "milk")
    .sort((a, b) => timestamp(b) - timestamp(a));

  const timeArea = el("last-milk-time");
  const elapsedArea = el("milk-elapsed");
  const nextTimeArea = el("next-milk-time");
  const nextMemberArea = el("next-milk-member");

  if (!timeArea || !elapsedArea || !nextTimeArea || !nextMemberArea) return;

  const hero = el("milk-hero");
  const bar = el("milk-progress-bar");
  const remainArea = el("next-milk-remaining");
  const hm = d => `${String(d.getHours()).padStart(2, "0")}:${String(d.getMinutes()).padStart(2, "0")}`;
  const dayPrefix = d =>
    dateKey(d) === getTodayKey() ? "" :
    dateKey(d) === dateKey(new Date(Date.now() + 86400000)) ? "明日 " :
    dateKey(d) === dateKey(new Date(Date.now() - 86400000)) ? "昨日 " :
    `${d.getMonth() + 1}/${d.getDate()} `;
  const span = min => min >= 60 ? `${Math.floor(min / 60)}時間${min % 60}分` : `${min}分`;

  if (!list.length) {
    timeArea.textContent = "記録はありません";
    elapsedArea.innerHTML = "--";
    nextTimeArea.textContent = "--:--";
    if (remainArea) remainArea.textContent = "";
    if (bar) bar.style.width = "0%";
    hero?.classList.remove("overdue", "soon");
  } else {
    const lastMilk = list[0];
    const lastTime = new Date(timestamp(lastMilk));
    const elapsed = Math.max(0, Math.floor((Date.now() - lastTime) / 60000));

    timeArea.textContent = `${dayPrefix(lastTime)}${lastMilk.time}（${milkAmount(lastMilk)}ml）`;
    elapsedArea.innerHTML = elapsed >= 60
      ? `${Math.floor(elapsed / 60)}<small>時間</small>${elapsed % 60}<small>分</small>`
      : `${elapsed}<small>分</small>`;

    const nextTime = getNextMilkTime();
    nextTimeArea.textContent = `${dayPrefix(nextTime)}${hm(nextTime)}`;

    const total = nextTime - lastTime;
    const remain = Math.round((nextTime - Date.now()) / 60000);
    if (bar) bar.style.width = `${Math.min(100, Math.max(0, (Date.now() - lastTime) / total * 100))}%`;
    if (remainArea) remainArea.textContent = remain >= 0 ? `あと${span(remain)}` : `${span(-remain)}すぎ`;
    hero?.classList.toggle("overdue", remain < 0);
    hero?.classList.toggle("soon", remain >= 0 && remain <= 30);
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

  function makeDutyRow(title, member, buttonText, offset) {
    const row = document.createElement("div");
    row.className = "duty-chip-row";
    const label = document.createElement("div");
    label.className = "duty-chip-label";
    label.innerHTML = `<small>${title}</small><strong></strong>`;
    label.querySelector("strong").textContent = member ? member.name : "未設定";
    row.append(label, makeDutyButton(buttonText, offset));
    return row;
  }

  function makeDutyButton(text, offset) {
    const button = document.createElement("button");
    button.type = "button";
    button.className = "chip-button";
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
    makeDutyRow("次回の担当", nextMember, "私がやる", 0),
    makeDutyRow("その次の担当", followingMember, "私がやる", 1)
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
  if (type === "temp") return `体温（${TEMP_PERIODS[r.period] || ""}）${formatTemp(tempValue(r))}`;

  return String(r.text || "記録");
}

function renderRecords() {
  const box = el("records");

  box.innerHTML = "";
  el("records-title").textContent = `記録一覧（${sortedForDate(viewDate).length}件）`;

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
    box.innerHTML = '<p class="empty-message">🌙 この日の記録はまだありません</p>';
    return;
  }

  for (const r of list) {
    const item = document.createElement("div");
    item.className = "record-item";

    const info = document.createElement("div");
    info.className = "record-info";

    const type = typeOf(r);
    const meta = {
      milk: ["🍼", "ミルク", "t-milk"],
      pumping: ["🥛", "搾乳", "t-pumping"],
      nursing: ["🤱", "授乳", "t-nursing"],
      diaper: ["💧", "排泄", "t-pee"],
      "diaper-legacy": ["💧", "排泄", "t-pee"],
      bath: ["🛁", "沐浴", "t-bath"],
      temp: ["🌡", "体温", "t-temp"]
    }[type] || ["📝", "記録", "t-other"];

    let detail = "";
    if (type === "milk") detail = `${milkAmount(r)}ml`;
    else if (type === "pumping") detail = `${r.amount ?? ""}ml`;
    else if (type === "diaper") {
      const pee = r.urine === "＋" || r.urine === "+";
      const poo = r.stool === "＋" || r.stool === "+";
      detail = [pee && "おしっこ", poo && "うんち"].filter(Boolean).join("・") || "なし";
      if (poo && !pee) meta[0] = "💩", meta[2] = "t-poo";
      if (poo && pee) meta[0] = "💩";
    } else if (type === "diaper-legacy") detail = String(r.text || "");
    else if (type === "temp") {
      meta[1] = `体温（${TEMP_PERIODS[r.period] || ""}）`;
      detail = formatTemp(tempValue(r)) + (isFever(tempValue(r)) ? " 高め" : "");
    }

    item.classList.add(meta[2]);

    const icon = document.createElement("span");
    icon.className = "record-icon";
    icon.textContent = meta[0];

    const time = document.createElement("strong");
    time.className = "record-time";
    time.textContent = r.time || "--:--";

    const desc = document.createElement("span");
    desc.className = "record-desc";
    desc.innerHTML = `<b></b> <span></span>`;
    desc.querySelector("b").textContent = meta[1];
    desc.querySelector("span").textContent = detail;

    info.append(time,desc);
    item.append(icon);

    const actions = document.createElement("div");
    actions.className = "record-actions";

    const edit = document.createElement("button");
    edit.className = "edit-button";
    edit.type = "button";
    edit.textContent = "編集";
    edit.onclick = () => openEdit(r);

    const del = document.createElement("button");
    del.className = "delete-button";
    del.type = "button";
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
    modal.className = "modal";

    modal.innerHTML = `
      <div class="modal-content">
        <h2>登録する内容</h2>
        <div class="choice-list">
          <button type="button" data-choice="milk" class="choice-big t-milk">🍼 ミルク</button>
          <button type="button" data-choice="pumping" class="choice-big t-pumping">🥛 搾乳</button>
          <button type="button" data-choice="nursing" class="choice-big t-nursing">🤱 授乳</button>
        </div>
        <div class="modal-buttons">
          <button type="button" data-close>閉じる</button>
        </div>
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
    modal.className = "modal";

    modal.innerHTML = `
      <div class="modal-content">
        <h2>🍼 ミルク・搾乳・授乳</h2>

        <div class="form-grid">
          <div>
            <label for="feeding-date">日付</label>
            <input id="feeding-date" type="date">
          </div>
          <div>
            <label for="feeding-time">時間</label>
            <input id="feeding-time" type="time">
          </div>
        </div>

        <div class="feed-block t-milk">
          <strong>🍼 ミルク</strong>
          <div class="amount-input">
            <input id="feeding-milk" type="number" inputmode="numeric" min="0" placeholder="記録しない場合は空欄">
            <span>ml</span>
          </div>
          <div class="amount-steps" data-target="feeding-milk">
            <button type="button" data-step="-10">−10</button>
            <button type="button" data-step="10">＋10</button>
            <button type="button" data-step="clear">クリア</button>
          </div>
        </div>

        <div class="feed-block t-pumping">
          <strong>🥛 搾乳</strong>
          <div class="amount-input">
            <input id="feeding-pumping" type="number" inputmode="numeric" min="0" placeholder="記録しない場合は空欄">
            <span>ml</span>
          </div>
        </div>

        <div class="feed-block t-nursing">
          <strong>🤱 授乳</strong>
          <div class="choice-grid">
            <button type="button" data-nursing="yes">した</button>
            <button type="button" data-nursing="no" class="selected">してない</button>
          </div>
          <input id="feeding-nursing" type="hidden" value="no">
        </div>

        <div class="modal-buttons">
          <button type="button" id="feeding-close">閉じる</button>
          <button type="button" id="feeding-save" class="save-button">登録する</button>
        </div>
      </div>
    `;

    document.body.appendChild(modal);

    modal.querySelectorAll("[data-nursing]").forEach(button => {
      button.addEventListener("click", () => {
        const value = button.dataset.nursing;
        el("feeding-nursing").value = value;

        modal.querySelectorAll("[data-nursing]").forEach(b => {
          b.classList.toggle("selected", b.dataset.nursing === value);
        });
      });
    });

    el("feeding-save").addEventListener("click", saveUnifiedFeeding);

    modal.querySelectorAll(".amount-steps button").forEach(button => {
      button.addEventListener("click", () => {
        const input = el(button.parentElement.dataset.target);
        if (button.dataset.step === "clear") { input.value = ""; return; }
        input.value = Math.max(0, (Number(input.value) || 0) + Number(button.dataset.step));
      });
    });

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
    button.classList.toggle("selected", button.dataset.nursing === "no");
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

/* 体温 */

function ensureTempModal() {
  if (el("temp-modal")) return;

  const m = document.createElement("div");
  m.id = "temp-modal";
  m.className = "modal";
  m.innerHTML = `
    <div class="modal-content t-temp">
      <h2>🌡 体温を記録</h2>
      <p>朝と夜の1日2回です。同じ日の同じ時間帯は上書きされます。</p>

      <label>時間帯</label>
      <div class="choice-grid" id="temp-period-group">
        <button type="button" data-period="morning">☀️ 朝</button>
        <button type="button" data-period="evening">🌙 夜</button>
      </div>
      <input type="hidden" id="temp-period" value="morning">

      <label for="temp-value">体温</label>
      <div class="temp-input">
        <button type="button" class="temp-step" data-step="-0.1" aria-label="0.1度下げる">−</button>
        <div class="amount-input">
          <input id="temp-value" type="number" inputmode="decimal" step="0.1" min="34" max="42">
          <span>℃</span>
        </div>
        <button type="button" class="temp-step" data-step="0.1" aria-label="0.1度上げる">＋</button>
      </div>
      <div id="temp-warning" class="temp-warning"></div>

      <div class="form-grid">
        <div>
          <label for="temp-date">日付</label>
          <input id="temp-date" type="date">
        </div>
        <div>
          <label for="temp-time">時間</label>
          <input id="temp-time" type="time">
        </div>
      </div>

      <div class="modal-buttons">
        <button type="button" onclick="closeModal('temp-modal')">キャンセル</button>
        <button type="button" class="save-button" onclick="saveTemp()">保存</button>
      </div>
    </div>
  `;
  document.body.appendChild(m);

  m.querySelectorAll("[data-period]").forEach(b => {
    b.addEventListener("click", () => setTempPeriod(b.dataset.period));
  });

  m.querySelectorAll(".temp-step").forEach(b => {
    b.addEventListener("click", () => {
      const input = el("temp-value");
      const v = (Number(input.value) || 36.5) + Number(b.dataset.step);
      input.value = v.toFixed(1);
      updateTempWarning();
    });
  });

  el("temp-value").addEventListener("input", updateTempWarning);
  m.addEventListener("click", event => {
    if (event.target === m) closeModal("temp-modal");
  });
}

function setTempPeriod(period) {
  el("temp-period").value = period;
  document.querySelectorAll("#temp-period-group button").forEach(b => {
    b.classList.toggle("selected", b.dataset.period === period);
  });
}

function updateTempWarning() {
  const v = Number(el("temp-value").value);
  el("temp-warning").textContent = isFever(v) ? "37.5℃以上です。様子を見て、必要なら受診を検討してください。" : "";
}

function lastTempValue() {
  const list = recordsData
    .filter(r => typeOf(r) === "temp" && tempValue(r) !== null)
    .sort((a, b) => timestamp(b) - timestamp(a));
  return list.length ? tempValue(list[0]) : 36.8;
}

function addTemp() {
  ensureTempModal();
  const time = currentTime();
  el("temp-date").value = viewDate;
  el("temp-time").value = time;
  el("temp-value").value = lastTempValue().toFixed(1);
  setTempPeriod(defaultTempPeriod(time));
  updateTempWarning();
  openModal("temp-modal");
}

// 同じ日・同じ時間帯の体温があれば上書き、なければ新しく保存
async function saveTempRecord(data) {
  const existing = recordsData.find(r =>
    typeOf(r) === "temp" && recordDate(r) === data.date && r.period === data.period
  );

  if (!existing) return saveNew(data);

  try {
    await updateDoc(doc(db, "records", existing.id), {
      ...data,
      timestamp: new Date(`${data.date}T${data.time}:00`).getTime()
    });
    return true;
  } catch (e) {
    console.error(e);
    alert("保存できませんでした。通信状態を確認してください。");
    return false;
  }
}

function buildTempRecord(period, value, date, time) {
  return {
    kind: "temp",
    period,
    value: Math.round(value * 10) / 10,
    text: `体温（${TEMP_PERIODS[period]}）${Number(value).toFixed(1)}℃`,
    date,
    time
  };
}

async function saveTemp() {
  const value = Number(el("temp-value").value);
  const period = el("temp-period").value;
  const date = el("temp-date").value;
  const time = el("temp-time").value;

  if (!date || !time || !(period in TEMP_PERIODS)) {
    alert("時間帯・日付・時間を入力してください");
    return;
  }
  if (!Number.isFinite(value) || value < 34 || value > 42) {
    alert("体温は34〜42℃の範囲で入力してください");
    return;
  }

  const success = await saveTempRecord(buildTempRecord(period, value, date, time));
  if (success) closeModal("temp-modal");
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
        <option value="temp">体温</option>
      </select>

      <div id="edit-temp-fields">
        <label>時間帯</label>
        <select id="edit-temp-period">
          <option value="morning">朝</option>
          <option value="evening">夜</option>
        </select>
        <label>体温（℃）</label>
        <input id="edit-temp-value" type="number" inputmode="decimal" step="0.1" min="34" max="42">
      </div>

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

  el("edit-temp-fields").style.display =
    k === "temp" ? "block" : "none";
}

function openEdit(r) {
  ensureEditModal();

  editingId = r.id;

  let k = typeOf(r);

  if (k === "diaper-legacy") k = "diaper";

  if (!["milk","diaper","nursing","pumping","bath","temp"].includes(k)) {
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

  el("edit-temp-period").value = r.period || defaultTempPeriod(r.time);
  el("edit-temp-value").value = tempValue(r) ?? "";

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
    (kind === "temp" && !(Number(el("edit-temp-value").value) >= 34 && Number(el("edit-temp-value").value) <= 42)) ||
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

  } else if (kind === "temp") {
    Object.assign(data, buildTempRecord(
      el("edit-temp-period").value,
      Number(el("edit-temp-value").value),
      date,
      time
    ));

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

    const temps = { morning: null, evening: null };
    list.filter(r => typeOf(r) === "temp").forEach(r => {
      if (r.period in temps) temps[r.period] = tempValue(r);
    });
    const t = key => temps[key] === null ? "--" : `${temps[key].toFixed(1)}℃`;

    return `
      <td class="totals" colspan="2">
        ミルク合計 ${total}ml<br>
        尿＋ ${urine}回／便＋ ${stool}回<br>
        体温 朝 ${t("morning")}／夜 ${t("evening")}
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
  height:17mm;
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
M＝ミルク量（ml）／●＝搾乳量（ml）／〇＝授乳／排泄は尿・便の結果／体温は朝・夜の記録。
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
window.addTemp = addTemp;
window.saveTemp = saveTemp;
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
  markDataReady("records");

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
    area.className = "family-member";
    area.innerHTML = `
      <label for="initial-milk-amount">ミルク初期量（ml）</label>
      <input id="initial-milk-amount" type="number" min="0">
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
  markDataReady("family");
}, error => {
  console.error("家族設定の読み込みエラー:", error);
});


// 初期表示
renderDutySchedule();


// ===================================
// 音声入力（Siri / ショートカット）とミルク通知
// ===================================
// ※ この区間の状態は var で宣言する（updateScreen() が先に呼ばれても安全にするため）

var dataReady = { records: false, family: false };
var quickAddDone = false;

function markDataReady(kind) {
  dataReady[kind] = true;

  if (dataReady.records && dataReady.family && !quickAddDone) {
    quickAddDone = true;
    handleQuickAdd();
  }

  if (kind === "family") renderNotifyFamilySettings();
}

/* 全角数字・漢数字（簡易）を半角数字に */
function normalizeVoiceText(text) {
  let t = String(text || "")
    .replace(/[０-９]/g, c => String.fromCharCode(c.charCodeAt(0) - 0xFEE0))
    .replace(/[：]/g, ":")
    .replace(/ミリリットル|ミリ|㎖|ｍｌ|ＭＬ/gi, "ml");

  // 「百二十」「八十」などの漢数字をざっくり変換
  t = t.replace(/[一二三四五六七八九十百]+/g, k => {
    const d = { 一:1, 二:2, 三:3, 四:4, 五:5, 六:6, 七:7, 八:8, 九:9 };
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

/* 「ミルク120」「おしっことうんち」「沐浴」などを記録データに変換 */
function parseVoiceText(rawText) {
  const text = normalizeVoiceText(rawText);
  const items = [];

  const amountAfter = re => {
    const m = text.match(new RegExp(`(?:${re})[^0-9]{0,6}?(\\d{1,4})`));
    return m ? Number(m[1]) : null;
  };

  if (/ミルク|みるく|ミクル/.test(text)) {
    const amount = amountAfter("ミルク|みるく|ミクル");
    const fallback = getLastMilkAmount() || familySettings.initialMilkAmount || 100;
    items.push({ kind: "milk", amount: amount ?? Number(fallback) });
  }

  if (/搾乳|さく乳|さくにゅう/.test(text)) {
    const amount = amountAfter("搾乳|さく乳|さくにゅう");
    items.push({ kind: "pumping", amount: amount ?? 0 });
  }

  if (/授乳|じゅにゅう|おっぱい|母乳/.test(text)) {
    items.push({ kind: "nursing" });
  }

  const pee = /おしっこ|オシッコ|尿|しっこ/.test(text);
  const poo = /うんち|ウンチ|うんこ|ウンコ|便/.test(text);
  const diaperOnly = /排泄|はいせつ|オムツ|おむつ/.test(text);
  if (pee || poo || diaperOnly) {
    items.push({
      kind: "diaper",
      urine: pee || (diaperOnly && !poo) ? "＋" : "－",
      stool: poo ? "＋" : "－"
    });
  }

  if (/沐浴|もくよく|お風呂|おふろ|風呂/.test(text)) {
    items.push({ kind: "bath" });
  }

  // 体温：「体温36.8」「朝の体温36度8分」「熱37.2」
  if (/体温|たいおん|熱/.test(text)) {
    const m = text.match(/(3[4-9]|4[0-2])\s*(?:\.\s*(\d)|度\s*(\d)\s*分?|度)?/);
    if (m) {
      const value = Number(`${m[1]}.${m[2] || m[3] || 0}`);
      const period = /朝|あさ/.test(text) ? "morning" : /夜|よる|晩/.test(text) ? "evening" : null;
      items.push({ kind: "temp", value, period });
    }
  }

  // 「10時30分」「10:30」があればその時刻（未来なら前日）
  let when = new Date();
  const tm = text.match(/(\d{1,2})\s*(?:時|:)\s*(半|\d{1,2})?/);
  if (tm && Number(tm[1]) < 24) {
    const d = new Date();
    const minutes = tm[2] === "半" ? 30 : Number(tm[2] || 0);
    d.setHours(Number(tm[1]), minutes, 0, 0);
    if (d.getTime() > Date.now() + 5 * 60000) d.setDate(d.getDate() - 1);
    when = d;
  }

  return { items, when };
}

function buildRecord(item, when) {
  const date = dateKey(when);
  const time = `${String(when.getHours()).padStart(2, "0")}:${String(when.getMinutes()).padStart(2, "0")}`;

  if (item.kind === "temp") {
    return buildTempRecord(item.period || defaultTempPeriod(time), item.value, date, time);
  }

  if (item.kind === "milk") {
    return { kind: "milk", amount: item.amount, text: `ミルク ${item.amount}ml`, date, time };
  }
  if (item.kind === "pumping") {
    return { kind: "pumping", amount: item.amount, text: `搾乳 ${item.amount}ml`, date, time };
  }
  if (item.kind === "nursing") {
    return { kind: "nursing", text: "授乳", date, time };
  }
  if (item.kind === "diaper") {
    return {
      kind: "diaper", urine: item.urine, stool: item.stool,
      text: `排泄 尿${item.urine} 便${item.stool}`, date, time
    };
  }
  return { kind: "bath", text: "沐浴", date, time };
}

/* URLパラメータでの記録
   ?say=ミルク120
   ?add=milk&amount=120 / ?add=diaper&urine=1&stool=1 / ?add=bath / ?add=nursing / ?add=pumping&amount=60 */
async function handleQuickAdd() {
  const params = new URLSearchParams(location.search);
  const say = params.get("say");
  const add = params.get("add");

  if (!say && !add) return;

  // 再読み込みで二重登録しないよう、先にURLから消す
  history.replaceState(null, "", location.pathname + location.hash);

  let parsed;

  if (say) {
    parsed = parseVoiceText(say);
  } else {
    const amount = params.get("amount");
    const item = { kind: add };
    if (add === "milk" || add === "pumping") {
      item.amount = amount !== null && amount !== ""
        ? Number(normalizeVoiceText(amount).replace(/[^0-9.]/g, ""))
        : Number(getLastMilkAmount() || familySettings.initialMilkAmount || 100);
    }
    if (add === "diaper") {
      const on = v => ["1", "true", "yes", "+", "＋"].includes(String(v));
      item.urine = on(params.get("urine") ?? "1") ? "＋" : "－";
      item.stool = on(params.get("stool") ?? "0") ? "＋" : "－";
    }
    parsed = ["milk", "pumping", "nursing", "diaper", "bath"].includes(add)
      ? { items: [item], when: new Date() }
      : { items: [], when: new Date() };
  }

  if (!parsed.items.length || parsed.items.some(i => i.amount !== undefined && !Number.isFinite(i.amount))) {
    showToast(`「${say || add}」を記録にできませんでした。<br>例：「ミルク120」「おしっこ」「うんち」「沐浴」`, true);
    return;
  }

  const saved = [];
  for (const item of parsed.items) {
    const data = buildRecord(item, parsed.when);
    if (!(await (data.kind === "temp" ? saveTempRecord(data) : saveNew(data)))) return;
    saved.push(recordLabelForToast(data));
  }

  const hasMilk = parsed.items.some(i => i.kind === "milk");
  const nextMilk = hasMilk
    ? new Date(parsed.when.getTime() + (Number(familySettings.intervalHours) || 3) * 3600000)
    : null;
  showToast(`🎤 ${formatHM(parsed.when)} ${saved.join("・")} を記録しました`, false, nextMilk);
}

function recordLabelForToast(d) {
  if (d.kind === "milk") return `ミルク${d.amount}ml`;
  if (d.kind === "pumping") return `搾乳${d.amount}ml`;
  if (d.kind === "nursing") return "授乳";
  if (d.kind === "diaper") return `排泄（尿${d.urine} 便${d.stool}）`;
  if (d.kind === "temp") return `体温（${TEMP_PERIODS[d.period]}）${d.value.toFixed(1)}℃`;
  return "沐浴";
}

function showToast(html, isError = false, alarmTime = null) {
  let toast = el("voice-toast");
  if (!toast) {
    toast = document.createElement("div");
    toast.id = "voice-toast";
    toast.className = "voice-toast";
    document.body.appendChild(toast);
  }

  toast.classList.toggle("error", isError);
  toast.innerHTML = `<div>${html}</div>`;

  if (alarmTime) {
    const b = document.createElement("button");
    b.type = "button";
    b.textContent = `⏰ ${formatHM(new Date(alarmTime.getTime() - alarmSettings().lead * 60000))} にiPhoneのアラームをセット`;
    b.addEventListener("click", () => openAlarmShortcut(alarmTime));
    toast.appendChild(b);
  }

  const close = document.createElement("button");
  close.type = "button";
  close.className = "toast-close";
  close.textContent = "閉じる";
  close.addEventListener("click", () => toast.remove());
  toast.appendChild(close);
}

function formatHM(d) {
  return `${String(d.getHours()).padStart(2, "0")}:${String(d.getMinutes()).padStart(2, "0")}`;
}

/* ---------- アラーム ---------- */

const ALARM_SHORTCUT_NAME = "ミルクアラーム";

function alarmSettings() {
  // 担当通知の「何分前」は家族共通の設定（settings/family.notify）
  let lead = 0;
  try { lead = Number(familySettings?.notify?.dutyLeadMinutes) || 0; } catch { lead = 0; }
  return { lead };
}

/* iPhone：ショートカット「ミルクアラーム」を起動して時計アプリのアラームを作る */
function openAlarmShortcut(date) {
  const target = new Date(date.getTime() - alarmSettings().lead * 60000);
  location.href =
    `shortcuts://run-shortcut?name=${encodeURIComponent(ALARM_SHORTCUT_NAME)}` +
    `&input=text&text=${encodeURIComponent(formatHM(target))}`;
}

/* 「次回のミルク予定」の下にアラームボタンを出す */
function renderAlarmShortcutButton() {
  const area = el("next-milk-time");
  if (!area) return;

  let button = el("alarm-shortcut-button");
  if (!button) {
    button = document.createElement("button");
    button.id = "alarm-shortcut-button";
    button.type = "button";
    button.className = "alarm-shortcut-button";
    button.addEventListener("click", () => {
      const next = getNextMilkTime();
      if (next) openAlarmShortcut(next);
    });
    (area.closest(".next-milk-row") || area).insertAdjacentElement("afterend", button);
  }

  let next = null;
  try { next = getNextMilkTime(); } catch { next = null; }
  button.style.display = next && isIOS() ? "" : "none";
  if (next) button.textContent = `⏰ iPhoneのアラームをセット（${formatHM(new Date(next.getTime() - alarmSettings().lead * 60000))}）`;
}

/* ---------- プッシュ通知（画面を閉じていても届く） ----------
   送信はサーバー側（functions/index.js の milkNotifier）が1分ごとに判定して行う。
   このスマホは「通知を受け取る端末」として pushTokens コレクションに登録する。 */

// Firebaseコンソール → プロジェクトの設定 → Cloud Messaging → ウェブプッシュ証明書 の「鍵ペア」を貼る
const VAPID_KEY = "";
const FUNCTIONS_BASE = "https://asia-northeast1-sasara-baby-tracker.cloudfunctions.net";
const PUSH_TOKEN_STORAGE = "sasaraPushToken";

var swRegistration = null;

if ("serviceWorker" in navigator) {
  navigator.serviceWorker.register("./sw.js")
    .then(reg => { swRegistration = reg; })
    .catch(error => console.error("Service Worker 登録エラー:", error));
}

function isStandaloneApp() {
  return window.matchMedia?.("(display-mode: standalone)").matches || navigator.standalone === true;
}

function isIOS() {
  return /iPhone|iPad|iPod/.test(navigator.userAgent) ||
    (navigator.platform === "MacIntel" && navigator.maxTouchPoints > 1);
}

function pushTokenRef(token) {
  return doc(db, "pushTokens", token);
}

function readDevicePrefs() {
  try {
    return { duty: true, announce: true, overdue: true, ...JSON.parse(localStorage.getItem("sasaraPushPrefs") || "{}") };
  } catch {
    return { duty: true, announce: true, overdue: true };
  }
}

function writeDevicePrefs(prefs) {
  localStorage.setItem("sasaraPushPrefs", JSON.stringify(prefs));
}

async function getPushToken() {
  const { getMessaging, getToken, isSupported } =
    await import("https://www.gstatic.com/firebasejs/12.6.0/firebase-messaging.js");

  if (!(await isSupported())) {
    throw new Error(isIOS() && !isStandaloneApp()
      ? "iPhoneでは、Safariの共有ボタン →「ホーム画面に追加」で追加したアプリから開くと通知を使えます（iOS 16.4以降）。"
      : "このブラウザはプッシュ通知に対応していません。");
  }

  if (!VAPID_KEY) {
    throw new Error("通知の初期設定（VAPIDキー）がまだです。SETUP.md の手順1を行ってください。");
  }

  const permission = await Notification.requestPermission();
  if (permission !== "granted") {
    throw new Error("通知が許可されませんでした。iPhoneの「設定」→「通知」→「ささら記録」で許可してください。");
  }

  const reg = swRegistration || await navigator.serviceWorker.ready;
  return getToken(getMessaging(app), { vapidKey: VAPID_KEY, serviceWorkerRegistration: reg });
}

async function saveDeviceRegistration(token) {
  const prefs = readDevicePrefs();
  await setDoc(pushTokenRef(token), {
    token,
    memberId: currentMemberId,
    duty: !!prefs.duty,
    announce: !!prefs.announce,
    overdue: !!prefs.overdue,
    ios: isIOS(),
    updatedAt: Date.now()
  }, { merge: true });
}

async function enablePush() {
  const status = el("push-status");
  status.textContent = "設定中…";
  try {
    const token = await getPushToken();
    localStorage.setItem(PUSH_TOKEN_STORAGE, token);
    await saveDeviceRegistration(token);
    status.textContent = "✅ このスマホで通知を受け取ります";
  } catch (error) {
    console.error(error);
    status.textContent = `⚠️ ${error.message || "通知をオンにできませんでした"}`;
  }
  renderPushPanelState();
}

async function disablePush() {
  const token = localStorage.getItem(PUSH_TOKEN_STORAGE);
  if (token) {
    try { await deleteDoc(pushTokenRef(token)); } catch (error) { console.error(error); }
  }
  localStorage.removeItem(PUSH_TOKEN_STORAGE);
  el("push-status").textContent = "通知はオフです";
  renderPushPanelState();
}

// 「このスマホの使用者」や項目を変えたら登録内容も更新する
async function syncDeviceRegistration() {
  const token = localStorage.getItem(PUSH_TOKEN_STORAGE);
  if (!token) return;
  try { await saveDeviceRegistration(token); } catch (error) { console.error(error); }
}

async function sendTestPush() {
  const token = localStorage.getItem(PUSH_TOKEN_STORAGE);
  const status = el("push-status");
  if (!token) { status.textContent = "先に「通知をオンにする」を押してください"; return; }
  status.textContent = "テスト通知を送っています…（画面を閉じて待ってみてください）";
  try {
    const res = await fetch(`${FUNCTIONS_BASE}/testPush`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ token })
    });
    status.textContent = res.ok ? "✅ テスト通知を送りました" : `⚠️ 送れませんでした（${await res.text()}）`;
  } catch (error) {
    console.error(error);
    status.textContent = "⚠️ サーバーに接続できませんでした（Cloud Functions が未設定の可能性があります）";
  }
}

function renderPushPanelState() {
  const on = !!localStorage.getItem(PUSH_TOKEN_STORAGE);
  if (!el("push-enable")) return;
  el("push-enable").style.display = on ? "none" : "";
  el("push-disable").style.display = on ? "" : "none";
  el("push-options").style.opacity = on ? "1" : ".5";
}

function renderNotifyFamilySettings() {
  const notify = familySettings.notify || {};
  if (el("notify-lead")) el("notify-lead").value = String(notify.dutyLeadMinutes ?? 0);
  if (el("notify-overdue")) el("notify-overdue").value = String(notify.overdueMinutes ?? 30);
  renderAlarmShortcutButton();
}

async function saveNotifyFamilySettings() {
  const dutyLeadMinutes = Number(el("notify-lead").value) || 0;
  const overdueMinutes = Number(el("notify-overdue").value);

  if (!Number.isFinite(overdueMinutes) || overdueMinutes < 0) {
    alert("時間を正しく入力してください");
    return;
  }

  try {
    await setDoc(familyRef, { notify: { dutyLeadMinutes, overdueMinutes } }, { merge: true });
    familySettings.notify = { dutyLeadMinutes, overdueMinutes };
    el("notify-family-status").textContent = "保存しました！";
    renderAlarmShortcutButton();
  } catch (error) {
    console.error(error);
    el("notify-family-status").textContent = "保存に失敗しました。";
  }
}

/* 通知をタップして開いたとき（?alarm=予定時刻のミリ秒）→ アラーム設定ボタンを出す */
function handleAlarmParam() {
  const params = new URLSearchParams(location.search);
  const ts = Number(params.get("alarm"));
  if (!ts) return;
  history.replaceState(null, "", location.pathname + location.hash);
  const when = new Date(ts);
  showToast(`🍼 次回 ${formatHM(when)} のミルクはあなたの担当です`, false, when);
}

/* 家族設定タブに「通知」「Siri」の設定欄を追加 */
function renderAlarmPanel() {
  const familyPanel = el("family-panel");
  if (!familyPanel || el("alarm-panel")) return;

  const prefs = readDevicePrefs();
  const voiceUrl = `${FUNCTIONS_BASE}/voice`;

  const panel = document.createElement("section");
  panel.className = "panel";
  panel.id = "alarm-panel";
  panel.innerHTML = `
    <h2>🔔 通知（このスマホ）</h2>
    <p class="alarm-note">画面を閉じていても届きます。届くのは「このスマホの使用者」宛ての通知です。</p>

    <button type="button" id="push-enable">通知をオンにする</button>
    <button type="button" id="push-disable" class="secondary">通知をオフにする</button>
    <p id="push-status" class="alarm-note"></p>

    <div id="push-options">
      <div class="alarm-row"><label><input type="checkbox" id="pref-duty"> 担当の時間になったら通知（自分が担当のときだけ）</label></div>
      <div class="alarm-row"><label><input type="checkbox" id="pref-announce"> ミルクが記録されたら「次はあなたの担当」と通知（タップでiPhoneのアラームをセット）</label></div>
      <div class="alarm-row"><label><input type="checkbox" id="pref-overdue"> ミルクの目安を過ぎたら通知（担当に関係なく）</label></div>
      <button type="button" id="push-test" class="secondary">テスト通知を送る</button>
    </div>

    <h2 class="sub-heading">⏱ 通知のタイミング（家族共通）</h2>
    <div class="alarm-row">
      <label for="notify-lead">担当の通知</label>
      <select id="notify-lead">
        <option value="0">予定時刻ちょうど</option>
        <option value="5">5分前</option>
        <option value="10">10分前</option>
        <option value="15">15分前</option>
        <option value="30">30分前</option>
      </select>
    </div>
    <div class="alarm-row">
      <label for="notify-overdue">次回ミルクの目安から何分すぎたら通知するか（0で通知しない）</label>
      <input id="notify-overdue" type="number" min="0" max="600" step="5" value="30">
    </div>
    <button type="button" id="notify-family-save">通知のタイミングを保存</button>
    <p id="notify-family-status" class="alarm-note"></p>

    <details class="howto">
      <summary>⏰ iPhoneのアラームと連動する設定（最初に1回）</summary>
      <ol>
        <li>「ショートカット」アプリで ＋ を押し、名前を <strong>${ALARM_SHORTCUT_NAME}</strong> にする</li>
        <li>アクション「<strong>入力から日付を取得</strong>」を追加（入力：ショートカットの入力）</li>
        <li>アクション「<strong>アラームを作成</strong>」を追加し、時刻に「日付」、ラベルに「ミルク」を入れる</li>
      </ol>
      <p>「次はあなたの担当」の通知をタップしてアプリを開き、「⏰ iPhoneのアラームをセット」を押すと時計アプリにアラームが入ります。</p>
    </details>

    <details class="howto">
      <summary>🎤 Siriで声だけで記録する設定（ロック中もOK）</summary>
      <ol>
        <li>「ショートカット」アプリで ＋ を押し、名前を <strong>ささら記録</strong> にする（Siriへの呼びかけになります）</li>
        <li>「<strong>テキストを音声入力</strong>」を追加（言語：日本語）</li>
        <li>「<strong>URLの内容を取得</strong>」を追加して、次のように設定
          <ul>
            <li>URL：<code>${escapeHtml(voiceUrl)}</code></li>
            <li>方法：<strong>POST</strong>、本文を要求：<strong>JSON</strong></li>
            <li>項目 <code>text</code>：「音声入力されたテキスト」</li>
            <li>項目 <code>key</code>：家族で決めた合言葉（SETUP.md の手順3）</li>
            <li>項目 <code>member</code>：<code id="voice-member-id"></code>（このスマホの使用者）</li>
          </ul>
        </li>
        <li>「<strong>辞書の値を取得</strong>」で <code>message</code> を取り出し、「<strong>テキストを読み上げる</strong>」</li>
        <li>（アラーム連動）「<strong>if</strong>」で辞書の値 <code>isMine</code> が「はい」のとき、「アラームを作成」の時刻に辞書の値 <code>nextTime</code> を入れる</li>
      </ol>
      <p>「Hey Siri、ささら記録」→「ミルク120」と話すと、画面を開かずに記録され、「次は16時3分、担当はママです」と読み上げます。</p>
      <p>話し方の例：「ミルク120」「ミルク100と授乳」「おしっこ」「うんち」「おしっことうんち」「沐浴」「搾乳60」「朝の体温36度8分」「10時半にミルク120」</p>
    </details>
  `;

  familyPanel.insertAdjacentElement("afterend", panel);

  el("pref-duty").checked = prefs.duty;
  el("pref-announce").checked = prefs.announce;
  el("pref-overdue").checked = prefs.overdue;
  el("voice-member-id").textContent = currentMemberId;

  ["duty", "announce", "overdue"].forEach(name => {
    el(`pref-${name}`).addEventListener("change", event => {
      const next = readDevicePrefs();
      next[name] = event.target.checked;
      writeDevicePrefs(next);
      syncDeviceRegistration();
    });
  });

  el("push-enable").addEventListener("click", enablePush);
  el("push-disable").addEventListener("click", disablePush);
  el("push-test").addEventListener("click", sendTestPush);
  el("notify-family-save").addEventListener("click", saveNotifyFamilySettings);

  el("current-member")?.addEventListener("change", () => {
    el("voice-member-id").textContent = currentMemberId;
    syncDeviceRegistration();
  });

  el("push-status").textContent = localStorage.getItem(PUSH_TOKEN_STORAGE)
    ? "✅ このスマホで通知を受け取ります"
    : (isIOS() && !isStandaloneApp()
      ? "iPhoneは「ホーム画面に追加」したアプリから開いて、通知をオンにしてください。"
      : "通知はオフです");

  renderPushPanelState();
  renderNotifyFamilySettings();
}

renderAlarmPanel();
handleAlarmParam();
// 起動時にトークン（まれに変わる）と登録内容（使用者・設定）を最新にしておく
(async () => {
  const saved = localStorage.getItem(PUSH_TOKEN_STORAGE);
  if (!saved) return;
  try {
    if ("Notification" in window && Notification.permission === "granted") {
      const token = await getPushToken();
      if (token && token !== saved) {
        await deleteDoc(pushTokenRef(saved)).catch(() => {});
        localStorage.setItem(PUSH_TOKEN_STORAGE, token);
      }
    }
  } catch (error) {
    console.error("通知トークン更新エラー:", error);
  }
  syncDeviceRegistration();
})();

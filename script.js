
import { initializeApp } from "https://www.gstatic.com/firebasejs/12.6.0/firebase-app.js";

import {
    getFirestore,
    collection,
    addDoc,
    onSnapshot,
    deleteDoc,
    doc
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

let recordsData = [];
let pendingText = "";
let currentFilter = "all";

let calendarMonth = new Date(
    new Date().getFullYear(),
    new Date().getMonth(),
    1
);

// 日付を文字列に変換
function formatDate(date) {
    return [
        date.getFullYear(),
        String(date.getMonth() + 1).padStart(2, "0"),
        String(date.getDate()).padStart(2, "0")
    ].join("-");
}

// 今日の日付
function getTodayKey() {
    return formatDate(new Date());
}

// 選択中の日付
function getViewDate() {
    return document.getElementById("view-date").value;
}

// 記録の日付
function getRecordDate(record) {
    if (record.date) {
        return record.date;
    }

    if (record.timestamp) {
        return formatDate(new Date(record.timestamp));
    }

    return "";
}

// 日付と時間からtimestampを作成
function makeTimestamp(date, time) {
    return new Date(date + "T" + time + ":00").getTime();
}

// 選択日の記録
function getSelectedRecords() {
    return recordsData.filter(record => {
        return getRecordDate(record) === getViewDate();
    });
}

// ==========================
// カレンダー
// ==========================

function renderCalendar() {

    const year = calendarMonth.getFullYear();
    const month = calendarMonth.getMonth();

    const title = document.getElementById("calendar-month");
    const container = document.getElementById("calendar-days");

    title.textContent = year + "年 " + (month + 1) + "月";

    container.innerHTML = "";

    const firstDay = new Date(year, month, 1).getDay();
    const lastDate = new Date(year, month + 1, 0).getDate();

    const today = getTodayKey();
    const selectedDate = getViewDate();

    // 空白セル
    for (let i = 0; i < firstDay; i++) {
        const blank = document.createElement("div");
        blank.className = "calendar-empty";
        container.appendChild(blank);
    }

    // 日付セル
    for (let day = 1; day <= lastDate; day++) {

        const date = formatDate(new Date(year, month, day));

        const dayRecords = recordsData.filter(record => {
            return getRecordDate(record) === date;
        });

        const hasMilk = dayRecords.some(record =>
            record.text.includes("🍼")
        );

        const hasPee = dayRecords.some(record =>
            record.text.includes("💧")
        );

        const hasPoop = dayRecords.some(record =>
            record.text.includes("💩")
        );

        const button = document.createElement("button");

        button.className = "calendar-day";
        button.textContent = day;

        if (date === selectedDate) {
            button.classList.add("selected");
        }

        if (date === today) {
            button.classList.add("today");
        }

        // 記録マーク
        if (hasMilk || hasPee || hasPoop) {

            const markers = document.createElement("div");
            markers.className = "calendar-markers";

            if (hasMilk) {
                const dot = document.createElement("span");
                dot.className = "marker milk-marker";
                markers.appendChild(dot);
            }

            if (hasPee) {
                const dot = document.createElement("span");
                dot.className = "marker pee-marker";
                markers.appendChild(dot);
            }

            if (hasPoop) {
                const dot = document.createElement("span");
                dot.className = "marker poop-marker";
                markers.appendChild(dot);
            }

            button.appendChild(markers);
        }

        button.onclick = function() {
            selectDate(date);
        };

        container.appendChild(button);
    }
}

// 日付選択
function selectDate(date) {

    document.getElementById("view-date").value = date;

    const selected = new Date(date + "T12:00:00");

    calendarMonth = new Date(
        selected.getFullYear(),
        selected.getMonth(),
        1
    );

    updateScreen();
}

// 月移動
function changeMonth(amount) {

    calendarMonth.setMonth(
        calendarMonth.getMonth() + amount
    );

    renderCalendar();
}

// 今日に戻る
function showToday() {
    const today = getTodayKey();

    document.getElementById("view-date").value = today;

    const date = new Date(today + "T12:00:00");

    calendarMonth = new Date(
        date.getFullYear(),
        date.getMonth(),
        1
    );

    updateScreen();
}

// 日付入力から変更
function changeViewDate() {

    const value = getViewDate();

    if (!value) return;

    const date = new Date(value + "T12:00:00");

    calendarMonth = new Date(
        date.getFullYear(),
        date.getMonth(),
        1
    );

    updateScreen();
}

// 画面全体更新
function updateScreen() {
    renderCalendar();
    updateDailySummary();
    displayRecords();
}

// ==========================
// 集計
// ==========================

function updateDailySummary() {

    const selectedRecords = getSelectedRecords();

    let milkTotal = 0;
    let milkCount = 0;
    let peeCount = 0;
    let poopCount = 0;

    selectedRecords.forEach(record => {

        if (record.text.includes("🍼")) {

            const match = record.text.match(
                /(\d+(?:\.\d+)?)\s*ml/
            );

            if (match) {
                milkTotal += Number(match[1]);
            }

            milkCount++;
        }

        if (record.text.includes("💧")) {
            peeCount++;
        }

        if (record.text.includes("💩")) {
            poopCount++;
        }
    });

    document.getElementById("summary-title").textContent =
        getViewDate() + " の集計";

    document.getElementById("records-title").textContent =
        getViewDate() + " の記録一覧";

    document.getElementById("daily-summary").innerHTML = `
        <p>🍼 ミルク合計：${milkTotal} ml</p>
        <p>🍼 ミルク回数：${milkCount} 回</p>
        <p>💧 おしっこ：${peeCount} 回</p>
        <p>💩 うんち：${poopCount} 回</p>
    `;
}

// ==========================
// 入力画面
// ==========================

function getCurrentTime() {

    const now = new Date();

    return (
        String(now.getHours()).padStart(2, "0") +
        ":" +
        String(now.getMinutes()).padStart(2, "0")
    );
}

function addMilk() {

    document.getElementById("milk-amount").value =
        localStorage.getItem("lastMilkAmount") || 80;

    document.getElementById("milk-date").value = getViewDate();
    document.getElementById("milk-time").value = getCurrentTime();

    document.getElementById("milk-modal").style.display = "flex";
}

function addPee() {
    pendingText = "💧 おしっこ";
    openTimeModal();
}

function addPoop() {
    pendingText = "💩 うんち";
    openTimeModal();
}

function openTimeModal() {

    document.getElementById("time-modal-title").textContent =
        pendingText;

    document.getElementById("time-date").value = getViewDate();
    document.getElementById("time-input").value = getCurrentTime();

    document.getElementById("time-modal").style.display = "flex";
}

function setCurrentTime() {
    document.getElementById("time-input").value = getCurrentTime();
}

function setMilkCurrentTime() {
    document.getElementById("milk-time").value = getCurrentTime();
}

function cancelTimeInput() {
    document.getElementById("time-modal").style.display = "none";
    pendingText = "";
}

async function confirmTimeInput() {

    const date = document.getElementById("time-date").value;
    const time = document.getElementById("time-input").value;

    if (!date || !time || !pendingText) {
        alert("日付と時間を入力してください");
        return;
    }

    await addRecord(pendingText, date, time);

    document.getElementById("time-modal").style.display = "none";
    pendingText = "";
}

function cancelMilkInput() {
    document.getElementById("milk-modal").style.display = "none";
}

async function confirmMilkInput() {

    const amount = document.getElementById("milk-amount").value;
    const date = document.getElementById("milk-date").value;
    const time = document.getElementById("milk-time").value;

    const number = Number(amount);

    if (!amount || !date || !time || !Number.isFinite(number) || number <= 0) {
        alert("ミルク量・日付・時間を正しく入力してください");
        return;
    }

    localStorage.setItem("lastMilkAmount", amount);

    await addRecord(
        "🍼 ミルク " + number + "ml",
        date,
        time
    );

    document.getElementById("milk-modal").style.display = "none";
}

// ==========================
// Firebase
// ==========================

async function addRecord(text, date, time) {

    const timestamp = makeTimestamp(date, time);

    if (!Number.isFinite(timestamp)) {
        alert("日付または時間が正しくありません");
        return;
    }

    const record = {
        date: date,
        time: time,
        text: text,
        timestamp: timestamp,
        createdAt: Date.now()
    };

    try {

        await addDoc(collection(db, "records"), record);

        console.log("Firestore保存成功", record);

    } catch (error) {

        console.error("Firestore保存エラー:", error);
        alert("保存に失敗しました。通信状態を確認してください");
    }
}

async function deleteRecord(id) {

    if (!confirm("この記録を削除しますか？")) {
        return;
    }

    try {

        await deleteDoc(doc(db, "records", id));

    } catch (error) {

        console.error("削除エラー:", error);
        alert("削除に失敗しました");
    }
}

// ==========================
// 記録一覧
// ==========================

function filterRecords(type) {
    currentFilter = type;
    displayRecords();
}

function displayRecords() {

    const container = document.getElementById("records");

    container.innerHTML = "";

    let filteredRecords = getSelectedRecords();

    if (currentFilter === "milk") {
        filteredRecords = filteredRecords.filter(record =>
            record.text.includes("🍼")
        );
    }

    if (currentFilter === "pee") {
        filteredRecords = filteredRecords.filter(record =>
            record.text.includes("💧")
        );
    }

    if (currentFilter === "poop") {
        filteredRecords = filteredRecords.filter(record =>
            record.text.includes("💩")
        );
    }

    filteredRecords.sort((a, b) => {
        return b.timestamp - a.timestamp;
    });

    if (filteredRecords.length === 0) {

        container.innerHTML = "<p>この日の記録はありません。</p>";
        return;
    }

    filteredRecords.forEach(record => {

        const div = document.createElement("div");
        div.className = "record-item";

        const text = document.createElement("span");

        text.textContent =
            record.time + "　" + record.text;

        const button = document.createElement("button");

        button.textContent = "削除";
        button.onclick = () => deleteRecord(record.id);

        div.appendChild(text);
        div.appendChild(button);

        container.appendChild(div);
    });
}

// ==========================
// リアルタイム読み込み
// ==========================

function loadRecordsRealtime() {

    onSnapshot(
        collection(db, "records"),

        function(snapshot) {

            recordsData = [];

            snapshot.forEach(documentSnapshot => {

                recordsData.push({
                    id: documentSnapshot.id,
                    ...documentSnapshot.data()
                });

            });

            recordsData.sort((a, b) => {
                return b.timestamp - a.timestamp;
            });

            localStorage.setItem(
                "babyRecords",
                JSON.stringify(recordsData)
            );

            updateScreen();

            console.log("Firebaseリアルタイム更新");

        },

        function(error) {

            console.error("Firebase読み込みエラー:", error);
            alert("記録を読み込めませんでした");
        }
    );
}

// キャッシュリセット
function resetCache() {
    localStorage.removeItem("babyRecords");
    location.reload();
}

// ==========================
// 初期化
// ==========================

function initialize() {

    const today = getTodayKey();

    document.getElementById("view-date").value = today;

    calendarMonth = new Date(
        new Date().getFullYear(),
        new Date().getMonth(),
        1
    );

    renderCalendar();
    loadRecordsRealtime();
}

initialize();

// HTMLから呼び出す関数
window.addMilk = addMilk;
window.addPee = addPee;
window.addPoop = addPoop;

window.filterRecords = filterRecords;

window.changeMonth = changeMonth;
window.changeViewDate = changeViewDate;
window.showToday = showToday;

window.setCurrentTime = setCurrentTime;
window.cancelTimeInput = cancelTimeInput;
window.confirmTimeInput = confirmTimeInput;

window.setMilkCurrentTime = setMilkCurrentTime;
window.cancelMilkInput = cancelMilkInput;
window.confirmMilkInput = confirmMilkInput;

window.resetCache = resetCache;

console.log("ささら記録 読み込み完了");

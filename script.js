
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

// 日付をYYYY-MM-DD形式にする
function getTodayKey() {
    const now = new Date();

    return [
        now.getFullYear(),
        String(now.getMonth() + 1).padStart(2, "0"),
        String(now.getDate()).padStart(2, "0")
    ].join("-");
}

// 選択中の日付
function getViewDate() {
    return document.getElementById("view-date").value;
}

// 記録の日付を取得
// dateがない古い記録はtimestampから判定
function getRecordDate(record) {
    if (record.date) {
        return record.date;
    }

    if (record.timestamp) {
        const date = new Date(record.timestamp);

        return [
            date.getFullYear(),
            String(date.getMonth() + 1).padStart(2, "0"),
            String(date.getDate()).padStart(2, "0")
        ].join("-");
    }

    return "";
}

// 記録用のtimestampを作成
function makeTimestamp(date, time) {
    return new Date(`${date}T${time}:00`).getTime();
}

// 今日の日付を初期設定
function initializeDate() {
    document.getElementById("view-date").value = getTodayKey();
}

// 日付変更
function changeViewDate() {
    updateDailySummary();
    displayRecords();
}

// 前日・翌日
function changeViewDay(amount) {
    const input = document.getElementById("view-date");

    const date = new Date(input.value + "T12:00:00");

    date.setDate(date.getDate() + amount);

    input.value = [
        date.getFullYear(),
        String(date.getMonth() + 1).padStart(2, "0"),
        String(date.getDate()).padStart(2, "0")
    ].join("-");

    changeViewDate();
}

// 今日に戻る
function showToday() {
    document.getElementById("view-date").value = getTodayKey();

    changeViewDate();
}

// 選択日の記録を取得
function getSelectedRecords() {
    const selectedDate = getViewDate();

    return recordsData.filter(record => {
        return getRecordDate(record) === selectedDate;
    });
}

// 今日の集計
function updateDailySummary() {
    const selectedRecords = getSelectedRecords();

    let milkTotal = 0;
    let milkCount = 0;
    let peeCount = 0;
    let poopCount = 0;

    selectedRecords.forEach(record => {

        if (record.text.includes("🍼")) {
            const match = record.text.match(/(\d+(?:\.\d+)?)\s*ml/);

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

    document.getElementById("daily-summary").innerHTML = `
        <p>🍼 ミルク合計：${milkTotal} ml</p>
        <p>🍼 ミルク回数：${milkCount} 回</p>
        <p>💧 おしっこ：${peeCount} 回</p>
        <p>💩 うんち：${poopCount} 回</p>
    `;
}

// 現在時刻を取得
function getCurrentTime() {
    const now = new Date();

    return (
        String(now.getHours()).padStart(2, "0") +
        ":" +
        String(now.getMinutes()).padStart(2, "0")
    );
}

// ミルク入力
function addMilk() {
    document.getElementById("milk-amount").value =
        localStorage.getItem("lastMilkAmount") || 80;

    document.getElementById("milk-date").value = getTodayKey();
    document.getElementById("milk-time").value = getCurrentTime();

    document.getElementById("milk-modal").style.display = "flex";
}

// おしっこ
function addPee() {
    pendingText = "💧 おしっこ";
    openTimeModal();
}

// うんち
function addPoop() {
    pendingText = "💩 うんち";
    openTimeModal();
}

// 時間入力画面
function openTimeModal() {
    document.getElementById("time-modal-title").textContent =
        pendingText;

    document.getElementById("time-date").value = getTodayKey();
    document.getElementById("time-input").value = getCurrentTime();

    document.getElementById("time-modal").style.display = "flex";
}

// 時間だけ現在にする
function setCurrentTime() {
    document.getElementById("time-input").value = getCurrentTime();
}

// ミルクの時間だけ現在にする
function setMilkCurrentTime() {
    document.getElementById("milk-time").value = getCurrentTime();
}

// 時間入力キャンセル
function cancelTimeInput() {
    document.getElementById("time-modal").style.display = "none";
    pendingText = "";
}

// 時間入力確定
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

// ミルクキャンセル
function cancelMilkInput() {
    document.getElementById("milk-modal").style.display = "none";
}

// ミルク確定
async function confirmMilkInput() {
    const amount = document.getElementById("milk-amount").value;
    const date = document.getElementById("milk-date").value;
    const time = document.getElementById("milk-time").value;

    const amountNumber = Number(amount);

    if (!amount || !date || !time || !Number.isFinite(amountNumber) || amountNumber <= 0) {
        alert("ミルク量・日付・時間を正しく入力してください");
        return;
    }

    localStorage.setItem("lastMilkAmount", amount);

    await addRecord(
        "🍼 ミルク " + amountNumber + "ml",
        date,
        time
    );

    document.getElementById("milk-modal").style.display = "none";
}

// Firebaseに記録追加
async function addRecord(text, date, time) {
    const record = {
        date: date,
        time: time,
        text: text,
        timestamp: makeTimestamp(date, time),
        createdAt: Date.now()
    };

    try {
        await addDoc(collection(db, "records"), record);

        console.log("Firestore保存成功", record);

    } catch (error) {
        console.error("Firestore保存エラー:", error);
        alert("記録の保存に失敗しました");
    }
}

// 記録削除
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

// フィルター
function filterRecords(type) {
    currentFilter = type;
    displayRecords();
}

// 記録一覧表示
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
        text.textContent = record.time + "　" + record.text;

        const button = document.createElement("button");
        button.textContent = "削除";

        button.onclick = () => deleteRecord(record.id);

        div.appendChild(text);
        div.appendChild(button);

        container.appendChild(div);
    });
}

// Firebaseリアルタイム読み込み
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

            recordsData.sort((a, b) => b.timestamp - a.timestamp);

            localStorage.setItem(
                "babyRecords",
                JSON.stringify(recordsData)
            );

            updateDailySummary();
            displayRecords();

            console.log("Firestoreリアルタイム更新");
        },

        function(error) {
            console.error("Firebase読み込みエラー:", error);
            alert("記録の読み込みに失敗しました");
        }
    );
}

// キャッシュリセット
function resetCache() {
    localStorage.removeItem("babyRecords");
    location.reload();
}

// 初期化
initializeDate();
loadRecordsRealtime();

// 日付が変わったら自動更新
setInterval(() => {
    if (getViewDate() === getTodayKey()) {
        updateDailySummary();
        displayRecords();
    }
}, 60000);

// HTMLから呼び出す関数
window.addMilk = addMilk;
window.addPee = addPee;
window.addPoop = addPoop;
window.filterRecords = filterRecords;
window.setCurrentTime = setCurrentTime;
window.cancelTimeInput = cancelTimeInput;
window.confirmTimeInput = confirmTimeInput;
window.setMilkCurrentTime = setMilkCurrentTime;
window.cancelMilkInput = cancelMilkInput;
window.confirmMilkInput = confirmMilkInput;
window.changeViewDate = changeViewDate;
window.changeViewDay = changeViewDay;
window.showToday = showToday;
window.resetCache = resetCache;

console.log("script.js 読み込みOK");

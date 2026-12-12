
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

// 今日の日付を取得
function getTodayKey() {
    const now = new Date();

    const year = now.getFullYear();
    const month = String(now.getMonth() + 1).padStart(2, "0");
    const day = String(now.getDate()).padStart(2, "0");

    return `${year}-${month}-${day}`;
}

// 今日の記録だけ取得
function getTodayRecords() {
    const today = getTodayKey();

    return recordsData.filter(record => {
        if (!record.timestamp) return false;

        return getDateKey(record.timestamp) === today;
    });
}

// タイムスタンプから日付を取得
function getDateKey(timestamp) {
    const date = new Date(timestamp);

    const year = date.getFullYear();
    const month = String(date.getMonth() + 1).padStart(2, "0");
    const day = String(date.getDate()).padStart(2, "0");

    return `${year}-${month}-${day}`;
}

// 今日の集計
function updateDailySummary() {
    const todayRecords = getTodayRecords();

    let milkTotal = 0;
    let milkCount = 0;
    let peeCount = 0;
    let poopCount = 0;

    todayRecords.forEach(record => {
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

    const summary = document.getElementById("daily-summary");

    summary.innerHTML = `
        <p>🍼 今日のミルク：${milkTotal} ml</p>
        <p>🍼 今日のミルク回数：${milkCount} 回</p>
        <p>💧 今日のおしっこ：${peeCount} 回</p>
        <p>💩 今日のうんち：${poopCount} 回</p>
    `;
}

// ミルク入力
function addMilk() {
    const modal = document.getElementById("milk-modal");
    const amountInput = document.getElementById("milk-amount");
    const timeInput = document.getElementById("milk-time");

    const lastAmount = localStorage.getItem("lastMilkAmount");

    amountInput.value = lastAmount || 80;

    const now = new Date();

    timeInput.value =
        String(now.getHours()).padStart(2, "0") + ":" +
        String(now.getMinutes()).padStart(2, "0");

    modal.style.display = "flex";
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
    const modal = document.getElementById("time-modal");
    const input = document.getElementById("time-input");

    const now = new Date();

    input.value =
        String(now.getHours()).padStart(2, "0") + ":" +
        String(now.getMinutes()).padStart(2, "0");

    modal.style.display = "flex";
}

// 現在時刻
function setCurrentTime() {
    const input = document.getElementById("time-input");
    const now = new Date();

    input.value =
        String(now.getHours()).padStart(2, "0") + ":" +
        String(now.getMinutes()).padStart(2, "0");
}

// 時間入力キャンセル
function cancelTimeInput() {
    document.getElementById("time-modal").style.display = "none";
    pendingText = "";
}

// 時間入力確定
function confirmTimeInput() {
    const time = document.getElementById("time-input").value;

    if (!time || !pendingText) return;

    addRecord(pendingText, time);

    document.getElementById("time-modal").style.display = "none";
    pendingText = "";
}

// 記録追加
async function addRecord(text, time) {
    const record = {
        time: time,
        text: text,
        timestamp: Date.now()
    };

    try {
        await addDoc(collection(db, "records"), record);
        console.log("Firestore保存成功");
    } catch (error) {
        console.error("Firestore保存エラー:", error);
        alert("記録の保存に失敗しました");
    }
}

// 記録削除
async function deleteRecord(id) {
    try {
        await deleteDoc(doc(db, "records", id));
        console.log("記録を削除しました");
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
    const records = document.getElementById("records");
    records.innerHTML = "";

    let filteredRecords = recordsData;

    if (currentFilter === "milk") {
        filteredRecords = recordsData.filter(record =>
            record.text.includes("🍼")
        );
    }

    if (currentFilter === "pee") {
        filteredRecords = recordsData.filter(record =>
            record.text.includes("💧")
        );
    }

    if (currentFilter === "poop") {
        filteredRecords = recordsData.filter(record =>
            record.text.includes("💩")
        );
    }

    if (filteredRecords.length === 0) {
        records.innerHTML = "<p>まだ記録がありません。</p>";
        return;
    }

    filteredRecords.forEach(record => {
        const div = document.createElement("div");

        div.textContent = record.time + "　" + record.text;

        const button = document.createElement("button");
        button.textContent = "削除";

        button.onclick = function() {
            deleteRecord(record.id);
        };

        div.appendChild(button);
        records.appendChild(div);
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

            recordsData.sort((a, b) => {
                return b.timestamp - a.timestamp;
            });

            localStorage.setItem(
                "babyRecords",
                JSON.stringify(recordsData)
            );

            displayRecords();
            updateDailySummary();

            console.log("Firestoreリアルタイム更新");
        },
        function(error) {
            console.error("読み込みエラー:", error);
        }
    );
}

// キャッシュリセット
function resetCache() {
    localStorage.removeItem("babyRecords");

    console.log("キャッシュリセット実行");
    alert("キャッシュを削除しました");

    location.reload();
}

// ミルク現在時刻
function setMilkCurrentTime() {
    const input = document.getElementById("milk-time");
    const now = new Date();

    input.value =
        String(now.getHours()).padStart(2, "0") + ":" +
        String(now.getMinutes()).padStart(2, "0");
}

// ミルクキャンセル
function cancelMilkInput() {
    document.getElementById("milk-modal").style.display = "none";
}

// ミルク記録確定
async function confirmMilkInput() {
    const amount = document.getElementById("milk-amount").value;
    const time = document.getElementById("milk-time").value;

    if (amount === "" || time === "") return;

    const amountNumber = Number(amount);

    if (!Number.isFinite(amountNumber) || amountNumber <= 0) {
        alert("ミルク量を正しく入力してください");
        return;
    }

    localStorage.setItem("lastMilkAmount", amount);

    await addRecord(
        "🍼 ミルク " + amountNumber + "ml",
        time
    );

    document.getElementById("milk-modal").style.display = "none";
}

// 日付変更時の再集計
setInterval(() => {
    updateDailySummary();
}, 60000);

// 初期化
loadRecordsRealtime();

// HTMLから呼び出す関数
window.resetCache = resetCache;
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

console.log("script.js 読み込みOK");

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


let recordsData =
    JSON.parse(localStorage.getItem("babyRecords")) || [];

let pendingText = "";

function addMilk() {

    const modal =
        document.getElementById("milk-modal");

    const amountInput =
        document.getElementById("milk-amount");

    const timeInput =
        document.getElementById("milk-time");

    // 前回のミルク量を取得
    const lastAmount =
        localStorage.getItem("lastMilkAmount");

    if (lastAmount) {
        amountInput.value = lastAmount;
    } else {
        amountInput.value = 80;
    }

    // 現在時刻を自動入力
    const now = new Date();

    const hours =
        String(now.getHours()).padStart(2, "0");

    const minutes =
        String(now.getMinutes()).padStart(2, "0");

    timeInput.value =
        hours + ":" + minutes;

    modal.style.display = "flex";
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

    const modal =
        document.getElementById("time-modal");

    const input =
        document.getElementById("time-input");

    const now = new Date();

    const hours =
        String(now.getHours()).padStart(2, "0");

    const minutes =
        String(now.getMinutes()).padStart(2, "0");

    input.value = hours + ":" + minutes;

    modal.style.display = "flex";
}


function setCurrentTime() {

    const input =
        document.getElementById("time-input");

    const now = new Date();

    const hours =
        String(now.getHours()).padStart(2, "0");

    const minutes =
        String(now.getMinutes()).padStart(2, "0");

    input.value = hours + ":" + minutes;
}


function cancelTimeInput() {

    document.getElementById("time-modal")
        .style.display = "none";

    pendingText = "";
}


function confirmTimeInput() {

    const time =
        document.getElementById("time-input").value;

    if (time === "") {
        return;
    }

    addRecord(pendingText, time);

    document.getElementById("time-modal")
        .style.display = "none";

    pendingText = "";
}


async function addRecord(text, time) {

    console.log("受け取った時間:", time);

    const record = {
        time: time,
        text: text,
        timestamp: Date.now()
    };

    try {

        await addDoc(
            collection(db, "records"),
            record
        );

        console.log("Firestore保存成功");

    } catch (error) {

        console.error(
            "Firestore保存エラー:",
            error
        );
    }
}

async function deleteRecord(id) {
    try {
        await deleteDoc(doc(db, "records", id));
        console.log("記録を削除しました");
    } catch (error) {
        console.error("削除エラー:", error);
    }
}

let currentFilter = "all";

function filterRecords(type) {

    currentFilter = type;

    displayRecords();
}

    function displayRecords() {
    
        const records =
            document.getElementById("records");
    
        records.innerHTML = "";
    
    
    let filteredRecords = recordsData;
    
    if (currentFilter === "milk") {
        filteredRecords = recordsData.filter(function(record) {
            return record.text.includes("🍼");
        });
    }
    
    if (currentFilter === "pee") {
        filteredRecords = recordsData.filter(function(record) {
            return record.text.includes("💧");
        });
    }
    
    if (currentFilter === "poop") {
        filteredRecords = recordsData.filter(function(record) {
            return record.text.includes("💩");
        });
    }
        
    filteredRecords.forEach(function(record) {

        const div =
            document.createElement("div");


        div.textContent =
            record.time +
            "　" +
            record.text;


        const button =
            document.createElement("button");

        button.textContent = "削除";


        button.onclick = function() {
            deleteRecord(record.id);
        };


        div.appendChild(button);

        records.appendChild(div);

    });
}


function loadRecordsRealtime() {

    onSnapshot(
        collection(db, "records"),

        function(snapshot) {

            recordsData = [];


            snapshot.forEach(function(doc) {

                recordsData.push({
                    id: doc.id,
                    ...doc.data()
                });

            });


            recordsData.sort(function(a, b) {
            
                return b.time.localeCompare(a.time);
            
            });


            localStorage.setItem(
                "babyRecords",
                JSON.stringify(recordsData)
            );


            displayRecords();


            console.log(
                "Firestoreリアルタイム更新"
            );

        }
    );
}


loadRecordsRealtime();

function resetCache() {
    localStorage.clear();
    console.log("キャッシュリセット実行");
    alert("キャッシュを削除しました");
    location.reload();
}

function setMilkCurrentTime() {

    const input =
        document.getElementById("milk-time");

    const now = new Date();

    const hours =
        String(now.getHours()).padStart(2, "0");

    const minutes =
        String(now.getMinutes()).padStart(2, "0");

    input.value = hours + ":" + minutes;
}


function cancelMilkInput() {

    document.getElementById("milk-modal")
        .style.display = "none";
}


async function confirmMilkInput() {

    const amount =
        document.getElementById("milk-amount").value;

    const time =
        document.getElementById("milk-time").value;

    if (amount === "" || time === "") {
        return;
    }

    // 次回のためにミルク量を保存
    localStorage.setItem(
        "lastMilkAmount",
        amount
    );

    await addRecord(
        "🍼 ミルク " + amount + "ml",
        time
    );

    document.getElementById("milk-modal")
        .style.display = "none";
}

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

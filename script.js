import { initializeApp } from "https://www.gstatic.com/firebasejs/12.6.0/firebase-app.js";

import {
    getFirestore,
    collection,
    addDoc,
    getDocs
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


function addMilk() {

    const amount = prompt("ミルクは何ml？");

    if (amount === null || amount === "") {
        return;
    }

    addRecord("🍼 ミルク " + amount + "ml");
}


function addPee() {

    addRecord("💧 おしっこ");

}


function addPoop() {

    addRecord("💩 うんち");

}


async function addRecord(text) {

    const now = new Date();

    const time =
        String(now.getHours()).padStart(2, "0") +
        ":" +
        String(now.getMinutes()).padStart(2, "0");


    const record = {

        time: time,
        text: text

    };


    recordsData.unshift(record);


    localStorage.setItem(
        "babyRecords",
        JSON.stringify(recordsData)
    );


    displayRecords();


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


function displayRecords() {

    const records =
        document.getElementById("records");


    records.innerHTML = "";


    recordsData.forEach(function(record) {

        const div =
            document.createElement("div");


        div.textContent =
            record.time +
            "　" +
            record.text;


        records.appendChild(div);

    });

}


displayRecords();

async function loadRecords() {

    try {

        const snapshot =
            await getDocs(collection(db, "records"));

        recordsData = [];

        console.log("Firestore件数:", snapshot.size);
        
        snapshot.forEach(function(doc) {
        
            console.log("読み込み:", doc.data());
        
            recordsData.push(doc.data());
        
        });

        recordsData.reverse();

        localStorage.setItem(
            "babyRecords",
            JSON.stringify(recordsData)
        );

        displayRecords();

        console.log("Firestore読み込み成功");

    } catch (error) {

        console.error(
            "Firestore読み込みエラー:",
            error
        );

    }
}

loadRecords();


// HTMLのonclickから呼べるようにする
window.addMilk = addMilk;
window.addPee = addPee;
window.addPoop = addPoop;

console.log("script.js 読み込みOK");

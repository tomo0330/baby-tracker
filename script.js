let recordsData = JSON.parse(localStorage.getItem("babyRecords")) || [];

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

function addRecord(text) {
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
}

function displayRecords() {
    const records = document.getElementById("records");

    records.innerHTML = "";

    recordsData.forEach(function(record) {
        const div = document.createElement("div");

        div.textContent =
            record.time + "　" + record.text;

        records.appendChild(div);
    });
}

displayRecords();

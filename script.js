function addMilk() {
    addRecord("🍼 ミルク");
}

function addPee() {
    addRecord("💧 おしっこ");
}

function addPoop() {
    addRecord("💩 うんち");
}

function addRecord(text) {
    const records = document.getElementById("records");

    const record = document.createElement("div");

    record.textContent = text;

    records.appendChild(record);
}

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

    const records = document.getElementById("records");

    const record = document.createElement("div");

    record.textContent = time + "　" + text;

    records.prepend(record);
}

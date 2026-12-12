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

    // 「まだ記録がありません」を消す
    const emptyMessage = records.querySelector("p");

    if (emptyMessage) {
        emptyMessage.remove();
    }

    const record = document.createElement("p");

    record.textContent = time + "　" + text;

    records.prepend(record);
}


<!DOCTYPE html>
<html lang="ja">
<head>
  <meta charset="UTF-8">
  <meta name="viewport" content="width=device-width, initial-scale=1.0">
  <title>ささら記録</title>
  <link rel="stylesheet" href="style.css?v=12">
  <style>
    .record-buttons{display:grid;grid-template-columns:repeat(2,minmax(0,1fr));gap:10px}
    .record-buttons button{min-height:58px;font-size:16px}
    .record-actions{display:flex;gap:6px;align-items:center}
    .edit-button{border:0;border-radius:8px;padding:7px 10px;background:#e8f1ff;color:#24558c;cursor:pointer}
    .weekly-report-area{margin-top:14px}
    .weekly-report-button{width:100%;padding:12px;border:0;border-radius:10px;background:#486b91;color:white;font-size:15px;cursor:pointer}
    .modal{display:none;position:fixed;inset:0;z-index:1000;background:rgba(0,0,0,.45);align-items:center;justify-content:center;padding:16px}
    .modal-content{width:min(100%,420px);max-height:90vh;overflow:auto;background:white;border-radius:14px;padding:20px;box-sizing:border-box}
    .modal-content label{display:block;margin:12px 0 5px}
    .modal-content input,.modal-content select{width:100%;box-sizing:border-box;padding:10px;border:1px solid #ccc;border-radius:8px;font-size:16px}
    .modal-buttons{display:flex;gap:8px;margin-top:18px}
    .modal-buttons button{flex:1;padding:11px;border:0;border-radius:8px}
    .save-button{background:#486b91;color:white}
    .choice-grid{display:grid;grid-template-columns:1fr 1fr;gap:8px}
    .choice-grid button{padding:12px 6px;border:1px solid #cbd2da;border-radius:9px;background:#f5f7fa;color:#333;font-size:15px;cursor:pointer}
    .choice-grid button.selected{background:#486b91;color:white;border-color:#486b91;font-weight:bold}
    @media(max-width:420px){.record-buttons{grid-template-columns:1fr 1fr}}
  </style>
</head>
<body>
<header><h1>ささら記録</h1></header>
<main>
  <section class="record-buttons">
    <button class="milk-button" onclick="addMilk()">🍼 ミルク</button>
    <button class="pee-button" onclick="addDiaper()">💧 排泄</button>
    <button onclick="addNursing()">🤱 授乳</button>
    <button onclick="addPumping()">🥛 搾乳</button>
    <button onclick="addBath()">🛁 沐浴</button>
  </section>

  <section class="panel">
    <h2 id="summary-title">今日の集計</h2>
    <div id="daily-summary" class="summary-grid"></div>
  </section>

  <section class="panel milk-status">
    <h2>🍼 前回のミルク</h2>
    <div id="last-milk-time" class="last-milk-time">記録はありません</div>
    <div class="elapsed-label">前回のミルクから</div>
    <div id="milk-elapsed" class="milk-elapsed">--</div>
  </section>

  <section class="panel">
    <div class="calendar-header">
      <button onclick="changeMonth(-1)">‹</button>
      <h2 id="calendar-title"></h2>
      <button onclick="changeMonth(1)">›</button>
    </div>
    <div class="calendar-weekdays">
      <div>日</div><div>月</div><div>火</div><div>水</div>
      <div>木</div><div>金</div><div>土</div>
    </div>
    <div id="calendar-days" class="calendar-days"></div>
    <div class="date-controls">
      <input type="date" id="view-date" onchange="changeViewDate()">
      <button onclick="showToday()">今日に戻る</button>
    </div>
    <div class="weekly-report-area">
      <button id="weekly-report-button" class="weekly-report-button">📄 この週の記録表を印刷・PDF保存</button>
      <p>選択した日付を含む月曜日〜日曜日をA4縦で印刷します。</p>
    </div>
  </section>

  <section class="panel">
    <h2 id="records-title">記録一覧</h2>
    <div class="filter-buttons">
      <button onclick="setFilter('all')">すべて</button>
      <button onclick="setFilter('milk')">ミルク</button>
      <button onclick="setFilter('diaper')">排泄</button>
      <button onclick="setFilter('nursing')">授乳</button>
      <button onclick="setFilter('pumping')">搾乳</button>
      <button onclick="setFilter('bath')">沐浴</button>
    </div>
    <div id="records"></div>
  </section>
</main>

<div id="milk-modal" class="modal">
  <div class="modal-content">
    <h2>🍼 ミルクを記録</h2>
    <label for="milk-amount">ミルク量（ml）</label>
    <input type="number" id="milk-amount" min="0" placeholder="例：120">
    <label for="milk-date">日付</label>
    <input type="date" id="milk-date">
    <label for="milk-time">時間</label>
    <input type="time" id="milk-time">
    <div class="modal-buttons">
      <button onclick="closeModal('milk-modal')">キャンセル</button>
      <button class="save-button" onclick="saveMilk()">保存</button>
    </div>
  </div>
</div>

<div id="diaper-modal" class="modal">
  <div class="modal-content">
    <h2>💧 排泄を記録</h2>
    <p>尿と便の両方を選んでね。</p>
    <label>尿</label>
    <div class="choice-grid" data-status-group="urine">
      <button type="button" data-status="＋" onclick="setDiaperStatus('urine','＋')">＋ した</button>
      <button type="button" data-status="－" onclick="setDiaperStatus('urine','－')">－ していない</button>
    </div>
    <input id="urine-status" type="hidden" value="＋">
    <label>便</label>
    <div class="choice-grid" data-status-group="stool">
      <button type="button" data-status="＋" onclick="setDiaperStatus('stool','＋')">＋ した</button>
      <button type="button" data-status="－" onclick="setDiaperStatus('stool','－')">－ していない</button>
    </div>
    <input id="stool-status" type="hidden" value="－">
    <label for="diaper-date">日付</label>
    <input type="date" id="diaper-date">
    <label for="diaper-time">時間</label>
    <input type="time" id="diaper-time">
    <div class="modal-buttons">
      <button onclick="closeModal('diaper-modal')">キャンセル</button>
      <button class="save-button" onclick="saveDiaper()">保存</button>
    </div>
  </div>
</div>

<div id="time-modal" class="modal">
  <div class="modal-content">
    <h2 id="time-modal-title">記録</h2>
    <div id="pumping-amount-area" style="display:none">
      <label for="pumping-amount">搾乳量（ml）</label>
      <input type="number" id="pumping-amount" min="0" placeholder="例：60">
    </div>
    <label for="time-date">日付</label>
    <input type="date" id="time-date">
    <label for="time-value">時間</label>
    <input type="time" id="time-value">
    <div class="modal-buttons">
      <button onclick="closeModal('time-modal')">キャンセル</button>
      <button class="save-button" onclick="saveTimeRecord()">保存</button>
    </div>
  </div>
</div>

<script type="module" src="script.js?v=12"></script>
</body>
</html>

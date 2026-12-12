import { initializeApp } from "https://www.gstatic.com/firebasejs/12.6.0/firebase-app.js";

function weeklyPrint(){
  const dates=weekDates(viewDate);
  const dayNames=["月","火","水","木","金","土","日"];

  const byDay=dates.map(date=>
    recordsData
      .filter(r=>recordDate(r)===date)
      .sort((a,b)=>timestamp(a)-timestamp(b))
  );

  // 1時間ごとに24行
  const rows=Array.from({length:24},(_,hour)=>{
    const slotLabel=`${String(hour).padStart(2,"0")}:00`;

    const cells=byDay.map(list=>{
      const inHour=list.filter(r=>{
        const hh=Number(String(r.time||"00:00").split(":")[0]);
        return hh===hour;
      });

      // 左側：ミルク・搾乳・授乳
      const milkLabels=[
        ...new Set(
          inHour
            .filter(r=>typeOf(r)==="milk")
            .map(r=>`M${milkAmount(r)}`)
        )
      ];

      const pumpingLabels=[
        ...new Set(
          inHour
            .filter(r=>typeOf(r)==="pumping")
            .map(r=>`●${r.amount??""}`)
        )
      ];

      const nursingLabels=
        inHour.some(r=>typeOf(r)==="nursing")?["〇"]:[];

      const feedingLines=[
        ...milkLabels,
        ...pumpingLabels,
        ...nursingLabels
      ];

      // 右側：尿・便
      const diapers=inHour.filter(r=>typeOf(r)==="diaper");
      const legacy=inHour.filter(r=>typeOf(r)==="diaper-legacy");

      let urine="";
      let stool="";

      if(diapers.length){
        urine=diapers.some(r=>r.urine==="＋")?"＋":"－";
        stool=diapers.some(r=>r.stool==="＋")?"＋":"－";
      }

      // 旧形式の記録は、記録された側だけ表示
      if(legacy.length){
        if(legacy.some(r=>String(r.text||"").includes("おしっこ"))){
          urine="＋";
        }
        if(legacy.some(r=>String(r.text||"").includes("うんち"))){
          stool="＋";
        }
      }

      const feedingHtml=feedingLines
        .map(x=>`<div class="feeding-line">${escapeHtml(x)}</div>`)
        .join("");

      const diaperHtml=[
        urine?`<div>尿${urine}</div>`:"",
        stool?`<div>便${stool}</div>`:""
      ].join("");

      return `
        <td>
          <div class="record-layout">
            <div class="feeding">${feedingHtml}</div>
            <div class="diaper">${diaperHtml}</div>
          </div>
        </td>`;
    }).join("");

    return `<tr><th class="time">${slotLabel}</th>${cells}</tr>`;
  }).join("");

  // 1日ごとの合計
  const foot=byDay.map(list=>{
    const milk=list.filter(r=>typeOf(r)==="milk");
    const total=milk.reduce((sum,r)=>sum+milkAmount(r),0);

    const diapers=list.filter(r=>typeOf(r)==="diaper");
    const legacy=list.filter(r=>typeOf(r)==="diaper-legacy");

    const urine=
      diapers.filter(r=>r.urine==="＋").length+
      legacy.filter(r=>String(r.text||"").includes("おしっこ")).length;

    const stool=
      diapers.filter(r=>r.stool==="＋").length+
      legacy.filter(r=>String(r.text||"").includes("うんち")).length;

    return `
      <td class="totals">
        ミルク合計 ${total}ml<br>
        尿＋ ${urine}回<br>
        便＋ ${stool}回
      </td>`;
  }).join("");

  const win=window.open("","_blank");
  if(!win){
    alert("ポップアップを許可してください。");
    return;
  }

  win.document.write(`<!doctype html>
<html lang="ja">
<head>
<meta charset="utf-8">
<title>週間記録表</title>
<style>
  @page{
    size:A4 portrait;
    margin:7mm;
  }

  *{
    box-sizing:border-box;
  }

  body{
    font-family:Arial,'Meiryo',sans-serif;
    color:#222;
    margin:0;
  }

  h1{
    text-align:center;
    font-size:14pt;
    margin:0 0 1mm;
  }

  .period{
    text-align:center;
    font-size:8pt;
    margin-bottom:2mm;
  }

  table{
    width:100%;
    border-collapse:collapse;
    table-layout:fixed;
    font-size:6pt;
  }

  th,td{
    border:1px solid #888;
    padding:.4mm;
    text-align:center;
    vertical-align:middle;
    height:8.5mm;
    line-height:1.1;
    overflow:hidden;
  }

  thead th{
    background:#e8eddf;
    height:7mm;
    font-size:6.5pt;
  }

  .time{
    width:11mm;
    background:#f2f2f2;
    font-size:6pt;
    font-weight:normal;
  }

  .record-layout{
    display:grid;
    grid-template-columns:1fr 1fr;
    width:100%;
    height:100%;
    text-align:left;
    align-items:center;
    gap:1mm;
  }

  .feeding{
    font-size:6.2pt;
    font-weight:bold;
    line-height:1.2;
    text-align:center;
  }

  .feeding-line{
    white-space:nowrap;
  }

  .diaper{
    font-size:5.8pt;
    line-height:1.3;
    text-align:center;
    white-space:nowrap;
  }

  .totals{
    height:16mm;
    text-align:left;
    padding:1mm;
    font-size:5.7pt;
    line-height:1.5;
    background:#fafafa;
  }

  .footnote{
    font-size:5.5pt;
    margin-top:1.5mm;
    color:#555;
  }
</style>
</head>
<body>

<h1>ささら記録　週間記録表</h1>

<div class="period">
  ${formatDate(dates[0])} 〜 ${formatDate(dates[6])}
</div>

<table>
  <thead>
    <tr>
      <th class="time">時間</th>
      ${dates.map((d,i)=>
        `<th>${Number(d.slice(5,7))}/${Number(d.slice(8,10))}（${dayNames[i]}）</th>`
      ).join("")}
    </tr>
  </thead>

  <tbody>
    ${rows}
    <tr>
      <th>1日合計</th>
      ${foot}
    </tr>
  </tbody>
</table>

<div class="footnote">
  M＝ミルク量（ml）／●＝搾乳量（ml）／〇＝授乳
</div>

<script>
window.onload=()=>setTimeout(()=>window.print(),300);
<\/script>

</body>
</html>`);

  win.document.close();
}

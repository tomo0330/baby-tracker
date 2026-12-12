
function weeklyPrint(){
  const dates=weekDates(viewDate);
  const dayNames=["月","火","水","木","金","土","日"];

  const byDay=dates.map(date=>
    recordsData
      .filter(r=>recordDate(r)===date)
      .sort((a,b)=>timestamp(a)-timestamp(b))
  );

  const rows=Array.from({length:24},(_,hour)=>{
    const slotLabel=`${String(hour).padStart(2,"0")}:00`;

    const cells=byDay.map(list=>{
      const inHour=list.filter(r=>{
        const [hh]=String(r.time||"00:00").split(":").map(Number);
        return hh===hour;
      });

      const milk=inHour
        .filter(r=>typeOf(r)==="milk")
        .reduce((sum,r)=>sum+milkAmount(r),0);

      const pumping=inHour
        .filter(r=>typeOf(r)==="pumping")
        .reduce((sum,r)=>sum+Number(r.amount??0),0);

      const hasNursing=inHour.some(r=>typeOf(r)==="nursing");

      const hasBath=inHour.some(r=>
        typeOf(r)==="bath" ||
        String(r.text||"").includes("沐浴") ||
        String(r.kind||"").includes("沐浴")
      );

      const feeding=[];

      if(inHour.some(r=>typeOf(r)==="milk")){
        feeding.push(`M${escapeHtml(milk)}`);
      }

      if(inHour.some(r=>typeOf(r)==="pumping")){
        feeding.push(`●${escapeHtml(pumping)}`);
      }

      if(hasNursing) feeding.push("〇");
      if(hasBath) feeding.push("沐浴");

      const diaper=inHour.filter(r=>typeOf(r)==="diaper");
      const legacy=inHour.filter(r=>typeOf(r)==="diaper-legacy");

      let diaperText="";

      if(diaper.length){
        const urine=diaper.some(r=>r.urine==="＋")?"＋":"－";
        const stool=diaper.some(r=>r.stool==="＋")?"＋":"－";

        diaperText=`尿${urine}<br>便${stool}`;
      }

      if(legacy.length){
        const pee=legacy.some(r=>
          String(r.text||"").includes("おしっこ")
        );
        const poop=legacy.some(r=>
          String(r.text||"").includes("うんち")
        );

        const old=[
          pee?"尿＋":"",
          poop?"便＋":""
        ].filter(Boolean);

        if(old.length){
          diaperText+=(diaperText?"<br>":"")+old.join(" ");
        }
      }

      return `
        <td class="feeding-cell">
          ${feeding.map(x=>`<span class="event">${x}</span>`).join("<br>")}
        </td>
        <td class="diaper-cell">${diaperText}</td>
      `;
    }).join("");

    return `<tr><th class="time">${slotLabel}</th>${cells}</tr>`;
  }).join("");

  const foot=byDay.map(list=>{
    const milk=list.filter(r=>typeOf(r)==="milk");
    const total=milk.reduce((sum,r)=>sum+milkAmount(r),0);

    const diaper=list.filter(r=>typeOf(r)==="diaper");
    const legacy=list.filter(r=>typeOf(r)==="diaper-legacy");

    const urine=
      diaper.filter(r=>r.urine==="＋").length+
      legacy.filter(r=>String(r.text||"").includes("おしっこ")).length;

    const stool=
      diaper.filter(r=>r.stool==="＋").length+
      legacy.filter(r=>String(r.text||"").includes("うんち")).length;

    return `
      <td class="totals" colspan="2">
        ミルク合計 ${total}ml<br>
        尿＋ ${urine}回／便＋ ${stool}回
      </td>
    `;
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
@page{size:A4 portrait;margin:7mm}
*{box-sizing:border-box}
body{
  font-family:Arial,'Meiryo',sans-serif;
  color:#222;
  margin:0
}
h1{
  text-align:center;
  font-size:14pt;
  margin:0 0 1mm
}
.period{
  text-align:center;
  font-size:8pt;
  margin-bottom:2mm
}
table{
  width:100%;
  border-collapse:collapse;
  table-layout:fixed;
  font-size:6pt
}
th,td{
  border:1px solid #888;
  padding:.2mm .25mm;
  text-align:center;
  vertical-align:middle;
  height:8mm;
  line-height:1.05;
  overflow:hidden
}
thead th{
  background:#e8eddf;
  height:6mm;
  font-size:6.5pt
}
.time{
  width:11mm;
  background:#f2f2f2;
  font-size:6pt;
  font-weight:normal
}
.subhead{
  height:5mm;
  font-size:5.5pt
}
.feeding-cell,.diaper-cell{
  width:auto;
  white-space:nowrap
}
.diaper-cell{
  font-size:5.2pt;
  line-height:1.1
}
.event{
  display:inline-block;
  font-size:5.7pt;
  line-height:1.05;
  margin:0 .15mm;
  font-weight:bold
}
.totals{
  height:14mm;
  text-align:left;
  padding:1mm;
  font-size:5.7pt;
  line-height:1.5;
  background:#fafafa
}
.footnote{
  font-size:5.5pt;
  margin-top:1.5mm;
  color:#555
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
<th class="time" rowspan="2">時間</th>
${dates.map((d,i)=>`
  <th colspan="2">
    ${Number(d.slice(5,7))}/${Number(d.slice(8,10))}（${dayNames[i]}）
  </th>
`).join("")}
</tr>
<tr>
${dates.map(()=>`
  <th class="subhead">ミルク・授乳等</th>
  <th class="subhead">排泄</th>
`).join("")}
</tr>
</thead>
<tbody>
${rows}
<tr><th>1日合計</th>${foot}</tr>
</tbody>
</table>
<div class="footnote">
M＝ミルク量（ml）／●＝搾乳量（ml）／〇＝授乳／沐浴＝沐浴記録
</div>
<script>
window.onload=()=>setTimeout(()=>window.print(),300);
<\/script>
</body>
</html>`);

  win.document.close();
}

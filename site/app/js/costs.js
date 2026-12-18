/* ================= 고정비 =================
   - 매달 나가는 비용(광고비·임대료·구독료 등)과 한 번 나간 비용을 기록한다.
   - 항목: 이름, 분류(공통코드 costcat), 금액, 주기(매월/한 번), 시작 월~끝 월(비우면 계속), 메모.
   - 대시보드 '손익' 보기에서 매출총이익 − 고정비 = 영업이익으로 쓴다.
*/
const COST_CYCLES=[['monthly','매월'],['once','한 번']];
const cycleName=c=>c==='once'?'한 번':'매월';
function costActive(c,m){if(!c.from)return false;return c.cycle==='once'?c.from===m:(c.from<=m&&(!c.to||m<=c.to))}
const costsInMonth=m=>DB.costs.filter(c=>costActive(c,m));
const costSum=m=>costsInMonth(m).reduce((s,c)=>s+num(c.amount),0);
const costDelta=(c,p,unit)=>deltaHtml(c,p,unit).replace('class="up"','class="X"').replace('class="down"','class="up"').replace('class="X"','class="down"');
const costPeriod=c=>c.cycle==='once'?ymFull(c.from):`${ymFull(c.from)} ~ ${c.to?ymFull(c.to):'계속'}`;

/* ---------- 조회 ---------- */
const SK_DEFAULT=()=>({name:'',category:'',cycle:'',month:'',active:'',del:'N'});
let SK=SK_DEFAULT();
const SK_FIELDS=()=>[
  {k:'name',label:'이름',ph:'예: 광고'},
  {k:'category',label:'분류',type:'select',options:[['','전체'],...codeNames('costcat',true)]},
  {k:'cycle',label:'주기',type:'select',options:[['','전체'],...COST_CYCLES]},
  {k:'month',label:'적용 월',type:'month'},
  {k:'active',label:'이번 달 적용',type:'select',options:[['','전체'],['y','적용 중'],['n','적용 안 됨(끝남·예정)']]},
  DEL_FIELD
];
SEARCH.costs={get:()=>SK,reset:()=>{SK=SK_DEFAULT()}};
function renderCosts(){
  const s=SK,now=ym(new Date());
  const rows=delSrc('costs',s.del??'N').filter(c=>has(c.name,s.name)&&(!s.category||c.category===s.category)&&(!s.cycle||c.cycle===s.cycle)&&
    (!s.month||costActive(c,s.month))&&(!s.active||(s.active==='y'?costActive(c,now):!costActive(c,now))))
    .map(c=>({...c,amount:num(c.amount),_now:costActive(c,now)}));
  const cols=[
    {k:'name',label:'이름',render:r=>`<b>${esc(r.name)}</b>`},
    {k:'category',label:'분류',cls:'small'},
    {k:'cycle',label:'주기',render:r=>cycleName(r.cycle),csvVal:r=>cycleName(r.cycle)},
    {k:'amount',label:'금액',n:1,render:r=>won(r.amount)},
    {k:'from',label:'기간',render:r=>esc(costPeriod(r)),csvVal:r=>costPeriod(r)},
    {k:'_now',label:'이번 달',val:r=>r._now?1:0,render:r=>r._now?'<span class="badge b-good">적용</span>':'<span class="muted small">-</span>',csvVal:r=>r._now?'적용':''},
    {k:'memo',label:'메모',cls:'small muted clip'}
  ];
  if(s.del!=='N')cols.push(DEL_COL);
  const thisM=costSum(now),prevM=costSum(ymAdd(now,-1));
  const monthlyN=DB.costs.filter(c=>c.cycle!=='once'&&costActive(c,now));
  const y12=[...Array(12)].map((_,i)=>costSum(ymAdd(now,-i))).reduce((a,b)=>a+b,0);
  const kpi=`<div class="kpis sm">
    <div class="kpi"><div class="l">이번 달 고정비 (${ymLabel(now)})</div><div class="v">${wonShort(thisM)}</div><div class="s">${costDelta(thisM,prevM,'지난달')}</div></div>
    <div class="kpi"><div class="l">매달 나가는 비용</div><div class="v">${monthlyN.length}<small>개</small></div><div class="s muted">월 ${won(monthlyN.reduce((a,c)=>a+num(c.amount),0))}</div></div>
    <div class="kpi"><div class="l">최근 12개월 합계</div><div class="v">${wonShort(y12)}</div><div class="s muted">월평균 ${wonShort(y12/12)}</div></div>
  </div>`;
  $('#main').innerHTML=`<div class="toolbar"><h2>고정비</h2><span class="muted small">매달 나가는 비용을 기록하면 대시보드 '손익'에서 실제 이익을 볼 수 있어요</span></div>${kpi}${searchPanel('costs',SK_FIELDS(),SK)}<div class="card grid-card">${
    grid('costs',cols,rows,{sort:'amount',dir:-1,open:id=>inTrash('costs',id)?trashModal('costs',id):costModal(id),
      actions:`<button class="sm primary" onclick="costModal()">+ 고정비 등록</button><button class="sm" onclick="const id=selected('costs','고정비');if(id)costModal(id)">상세</button><button class="sm danger" onclick="const id=selected('costs','고정비');if(id)delCost(id)">삭제</button>`,
      empty:DB.costs.length?'조건에 맞는 고정비가 없습니다.':'아직 고정비가 없습니다. [+ 고정비 등록]으로 광고비·임대료 같은 비용을 넣어보세요.'})}</div>`;
  bindGrid('costs');
}

/* ---------- 등록·수정 ---------- */
function costModal(id){
  const now=ym(new Date());
  const c=id?DB.costs.find(x=>x.id===id):{name:'',category:codeNames('costcat')[0]||'',amount:'',cycle:'monthly',from:now,to:'',memo:''};
  if(!c)return;
  const cats=codeNames('costcat');if(c.category&&!cats.includes(c.category))cats.push(c.category);
  openModal(`<h2>${id?'고정비 수정':'고정비 등록'} <button onclick="closeModal()">닫기</button></h2>
  <div class="grid3">
   <label class="f">이름<input id="kName" value="${esc(c.name)}" placeholder="예: 인스타그램 광고"></label>
   <label class="f">분류<select id="kCat">${cats.map(n=>`<option ${c.category===n?'selected':''}>${esc(n)}</option>`).join('')}</select></label>
   <label class="f">금액 (원)<input id="kAmt" inputmode="numeric" value="${c.amount===''?'':num(c.amount).toLocaleString('ko-KR')}" oninput="const v=num(this.value);this.value=v?v.toLocaleString('ko-KR'):''"></label>
   <label class="f">주기<select id="kCycle" onchange="costCycleUI()">${COST_CYCLES.map(([v,l])=>`<option value="${v}" ${c.cycle===v?'selected':''}>${l}</option>`).join('')}</select></label>
   <label class="f" id="kFromL">시작 월<input type="month" id="kFrom" value="${esc(c.from||now)}"></label>
   <label class="f" id="kToL">끝 월 <span class="muted small">(비우면 계속)</span><input type="month" id="kTo" value="${esc(c.cycle==='once'?'':c.to||'')}"></label>
   <label class="f" style="grid-column:span 3">메모<input id="kMemo" value="${esc(c.memo||'')}"></label>
  </div>
  <div class="hint" id="kHint"></div>
  <div class="foot">${id?`<button class="danger" onclick="delCost('${id}')">삭제</button>`:''}<div class="grow"></div><button onclick="closeModal()">취소</button><button class="primary" onclick="saveCost('${id||''}')">저장</button></div>`);
  costCycleUI();
}
function costCycleUI(){
  const once=$('#kCycle').value==='once';
  $('#kToL').style.visibility=once?'hidden':'';
  $('#kFromL').firstChild.textContent=once?'나간 달':'시작 월';
  $('#kHint').textContent=once?'한 번만 나간 비용(장비 구입, 행사 광고 등)은 그 달 손익에만 들어가요.':'매월 비용은 시작 월부터 끝 월까지 매달 같은 금액으로 손익에 들어가요. 금액이 바뀌면 지금 항목에 끝 월을 넣고 새 금액으로 하나 더 등록하세요.';
}
function saveCost(id){
  const name=$('#kName').value.trim();if(!name){alert('이름을 입력해주세요');return}
  const amount=num($('#kAmt').value);if(amount<=0){alert('금액을 입력해주세요');return}
  const cycle=$('#kCycle').value,from=$('#kFrom').value;if(!from){alert(cycle==='once'?'나간 달을 넣어주세요':'시작 월을 넣어주세요');return}
  const to=cycle==='once'?from:$('#kTo').value;
  if(to&&to<from){alert('끝 월이 시작 월보다 빨라요');return}
  const v={name,category:$('#kCat').value,amount,cycle,from,to,memo:$('#kMemo').value.trim()};
  if(id){const x=DB.costs.find(c=>c.id===id);if(!x)return;Object.assign(x,v)}else DB.costs.push({id:uid(),createdAt:todayStr(),...v});
  save();closeModal();render();toast('저장했어요');
}
function delCost(id){if(!DB.costs.some(x=>x.id===id)){toast('이미 삭제된 고정비예요');return}if(!confirm("고정비를 삭제할까요?\n삭제한 고정비는 '삭제 여부 Y'로 조회해서 복원할 수 있어요."))return;softDelete('costs',id);closeModal();save();render()}

/* ================= 대시보드 '손익' 보기 =================
   판매액 − 상품 원가 = 매출총이익, 매출총이익 − 고정비 = 영업이익.
   고정비는 채널·공급처·브랜드 조건과 상관없는 회사 전체 비용이다.
*/
let PNL_M={};
function pnlRow(m,lines){const a=agg(lines),fixed=costSum(m);return{m,lines,...a,gross:a.profit,fixed,op:a.profit-fixed}}
function pnlTotal(rows){const t={sales:0,cost:0,gross:0,fixed:0,op:0,count:0};rows.forEach(r=>{t.sales+=r.sales;t.cost+=r.cost;t.gross+=r.gross;t.fixed+=r.fixed;t.op+=r.op;t.count+=r.count});return t}
function pnlCostEntries(months,cat){const out=[];months.forEach(m=>costsInMonth(m).forEach(c=>{if(cat&&c.category!==cat)return;out.push({id:c.id+'|'+m,costId:c.id,month:m,name:c.name,category:c.category||'(분류 없음)',cycle:c.cycle,amount:num(c.amount)})}));return out}
function pnlView(months,cur,prevL){
  PNL_M={};
  const rows=months.map(m=>{const r=pnlRow(m,cur.filter(x=>x.month===m));PNL_M[m]=r;return r});
  const prow=months.map(m=>pnlRow(ymAdd(m,-12),prevL.filter(x=>x.month===ymAdd(m,-12))));
  const T=pnlTotal(rows),P=pnlTotal(prow);
  const filtered=DS.channel||DS.ship||DS.supplier||DS.brand;
  const k=(l,v,c,pv,cls='',s)=>`<div class="kpi ${cls}"><div class="l">${l}</div><div class="v">${v}</div><div class="s">${s||deltaHtml(c,pv)}</div></div>`;
  const neg=v=>`<span class="${v<0?'neg':''}">${wonShort(v)}</span>`;
  const kpis=`<div class="kpis">
    ${k('판매액',wonShort(T.sales),T.sales,P.sales)}
    ${k('매출총이익',neg(T.gross),T.gross,P.gross,'',`<span class="muted">마진율 ${pct(T.gross,T.sales)}</span> · ${deltaHtml(T.gross,P.gross,'작년')}`)}
    ${k('고정비',wonShort(T.fixed),T.fixed,P.fixed,'',`<span class="muted">월평균 ${wonShort(T.fixed/months.length)}</span> · ${costDelta(T.fixed,P.fixed,'작년')}`)}
    ${k('영업이익',neg(T.op),T.op,P.op,T.op<0?'alert':'')}
    <div class="kpi"><div class="l">영업이익률</div><div class="v ${T.op<0?'neg':''}">${pct(T.op,T.sales)}</div><div class="s"><span class="muted">작년 같은 기간 ${pct(P.op,P.sales)}</span></div></div>
  </div>`;
  const note=!DB.costs.length?`<div class="card notice"><b>아직 고정비가 없어요.</b> 광고비·임대료처럼 매달 나가는 비용을 넣으면 실제 이익(영업이익)이 계산돼요. <a href="#" onclick="go('costs');return false">고정비 등록하기</a></div>`
    :filtered?`<p class="muted small" style="margin:-6px 0 14px">판매액·원가는 검색조건이 적용되고, 고정비는 조건과 상관없이 전체 금액이에요.</p>`:'';
  // 월별 차트: 매출총이익 vs 고정비, 위 숫자 = 영업이익
  const max=niceMax(Math.max(1,...rows.map(r=>Math.max(r.gross,r.fixed))));const H=190;
  const chart=`<div class="mc" style="--n:${months.length}">${rows.map((r,i)=>{
    const t=`<b>${ymFull(r.m)}</b><br>판매액 ${won(r.sales)}<br>상품 원가 ${won(r.cost)}<br>매출총이익 ${won(r.gross)}<br>고정비 ${won(r.fixed)}<br><b>영업이익 ${won(r.op)}</b><br><span style="opacity:.7">눌러서 이 달 손익 보기</span>`;
    return`<div class="mc-col" ${dk(t,()=>pnlMonth(r.m))}>
      <div class="mc-val ${r.op<0?'neg':''}">${r.sales||r.fixed?wonShort(r.op):''}</div>
      <div class="mc-bars" style="height:${H}px"><i class="mc-g" style="height:${Math.max(0,r.gross)/max*H}px"></i><i class="mc-f" style="height:${r.fixed/max*H}px"></i></div>
      <div class="mc-x">${ymLabel(r.m)}${i===0||r.m.endsWith('-01')?`<small>${r.m.slice(2,4)}년</small>`:''}</div></div>`}).join('')}</div>`;
  const lossN=rows.filter(r=>r.op<0&&(r.sales||r.fixed)).length;
  // 손익 구조
  const cats=Object.entries(pnlCostEntries(months).reduce((g,x)=>{g[x.category]=(g[x.category]||0)+x.amount;return g},{})).sort((a,b)=>b[1]-a[1]);
  const pr=(name,v,cls,fn,tipT)=>`<div class="pl-r ${cls}" ${dk(tipT||'',fn)}><span class="nm">${name}</span><b class="${v<0?'neg':''}">${won(v)}</b><span class="p">${T.sales?(v/T.sales*100).toFixed(1)+'%':''}</span></div>`;
  const struct=`<div class="pl"><div class="pl-h"><span></span><span>금액</span><span>판매액 대비</span></div>
    ${pr('판매액',T.sales,'top',()=>drill('판매액','손익 구조',cur))}
    ${pr('− 상품 원가',-T.cost,'sub',()=>drill('상품 원가','손익 구조',cur))}
    ${pr('매출총이익',T.gross,'tot',()=>drill('매출총이익','손익 구조',cur))}
    ${cats.map(([c,v])=>pr('− '+esc(c),-v,'sub',()=>pnlCostDrill(`고정비 · ${c}`,months,c))).join('')||pr('− 고정비',0,'sub',()=>go('costs'))}
    ${pr('영업이익',T.op,'tot final',()=>pnlCostDrill('기간 고정비 전체',months))}
  </div>`;
  const cmax=Math.max(1,...cats.map(c=>c[1]));
  const catCard=cats.length?`<div class="rk-list">${cats.map(([c,v],i)=>`<div class="rk" ${dk(`<b>${esc(c)}</b><br>${won(v)}<br>고정비의 ${(v/T.fixed*100).toFixed(1)}%<br><span style="opacity:.7">눌러서 상세 보기</span>`,()=>pnlCostDrill(`고정비 · ${c}`,months,c))}>
      <span class="rk-n ${i<3?'top':''}">${i+1}</span><span class="rk-name">${esc(c)}</span><span class="rk-bar"><i style="width:${v/cmax*100}%"></i></span><span class="rk-v">${wonShort(v)}</span><span class="rk-p">${(v/T.fixed*100).toFixed(1)}%</span></div>`).join('')}</div>`:`<div class="empty sm">고정비가 없어요 · <a href="#" onclick="go('costs');return false">등록하기</a></div>`;
  // 손익분기
  const mr=T.sales?T.gross/T.sales:0,avgFixed=T.fixed/months.length,avgSales=T.sales/months.length;
  const be=mr>0?avgFixed/mr:0;
  const beCard=`<div class="be">
    <div><span>월평균 고정비</span><b>${wonShort(avgFixed)}</b></div>
    <div><span>평균 마진율</span><b>${(mr*100).toFixed(1)}%</b></div>
    <div class="hl"><span>손익분기 월 판매액</span><b>${be?wonShort(be):'-'}</b><em>한 달에 이만큼 팔면 본전</em></div>
    <div><span>월평균 판매액</span><b>${wonShort(avgSales)}</b><em class="${be&&avgSales<be?'neg':'pos'}">${be?(avgSales>=be?'손익분기보다 '+wonShort(avgSales-be)+' 많음':'손익분기까지 '+wonShort(be-avgSales)+' 부족'):''}</em></div>
  </div><p class="muted small" style="margin:12px 0 0">손익분기 = 월평균 고정비 ÷ 마진율. 조회 기간 ${months.length}개월 중 적자 달 ${lossN}개월.</p>`;
  return kpis+note+
  `<div class="card dcard"><div class="dcard-h"><h3>월별 손익</h3><div class="legend in"><span><i style="background:var(--s1)"></i>매출총이익</span><span><i style="background:var(--gold)"></i>고정비</span><span class="muted small">막대 위 숫자 = 영업이익 · 막대를 누르면 그 달 손익이 열려요</span></div></div>
    <div class="trend-chart">${chart}</div></div>
  <div class="dgrid3">
    ${card('손익 구조',struct,`<span class="muted small">${months.length}개월 합계</span>`)}
    ${card('고정비 분류',catCard)}
    ${card('손익분기',beCard)}
  </div>`;
}
function pnlMonth(m){
  const r=PNL_M[m]||pnlRow(m,dsLines(m,m));
  const ents=pnlCostEntries([m]);
  openModal(`<h2 class="drill-h"><span>${ymFull(m)} 손익<small>판매액 − 상품 원가 − 고정비 = 영업이익</small></span><button onclick="closeModal()">닫기</button></h2>
  <div class="mini-kpis"><div><span>판매액</span><b>${wonShort(r.sales)}</b></div><div><span>매출총이익</span><b class="${r.gross<0?'neg':''}">${wonShort(r.gross)}</b></div><div><span>고정비</span><b>${wonShort(r.fixed)}</b></div><div><span>영업이익</span><b class="${r.op<0?'neg':''}">${wonShort(r.op)}</b></div></div>
  <h3>이 달 고정비 <span class="muted small">행을 ${IS_TOUCH?'누르면':'더블클릭하면'} 고정비 수정</span></h3>
  <div class="drill-grid">${pnlCostGrid(ents)}</div>
  <div class="foot"><button onclick="drill('${ymFull(m)} 주문','손익',PNL_M['${m}']?.lines||dsLines('${m}','${m}'))">이 달 주문 ${r.count}건 보기</button><div class="grow"></div><button class="primary" onclick="costModal()">+ 고정비 등록</button></div>`);
  document.querySelector('.modal').classList.add('wide');bindGrid('pnlCosts');
}
function pnlCostGrid(ents){
  return grid('pnlCosts',[
    {k:'month',label:'월',render:r=>ymFull(r.month)},
    {k:'name',label:'이름',render:r=>`<b>${esc(r.name)}</b>`},
    {k:'category',label:'분류',cls:'small'},
    {k:'cycle',label:'주기',render:r=>cycleName(r.cycle),csvVal:r=>cycleName(r.cycle)},
    {k:'amount',label:'금액',n:1,render:r=>won(r.amount)}
  ],ents,{sort:'amount',dir:-1,open:id=>costModal(id.split('|')[0]),rerender:()=>{const g=$('.modal .drill-grid');if(g){g.innerHTML=pnlCostGrid(GRIDS.pnlCosts.rows);bindGrid('pnlCosts')}},sums:{amount:r=>won(r.reduce((s,x)=>s+x.amount,0))},empty:'이 기간에 해당하는 고정비가 없어요'});
}
function pnlCostDrill(title,months,cat){
  const ents=pnlCostEntries(months,cat);
  openModal(`<h2 class="drill-h"><span>${esc(title)}<small>${ymFull(months[0])} ~ ${ymFull(months[months.length-1])}</small></span><button onclick="closeModal()">닫기</button></h2>
  <div class="drill-grid">${pnlCostGrid(ents)}</div>`);
  document.querySelector('.modal').classList.add('wide');bindGrid('pnlCosts');
}

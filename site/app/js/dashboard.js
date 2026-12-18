/* ================= 대시보드 =================
   - 위: 보기 전환(매출 현황 / 품목·브랜드 / 고객·채널 / 납기·진행) + 검색조건
   - 막대·순위 줄을 누르면 해당 자료의 상세 목록(drill)이 열리고, 목록 행을 더블클릭하면 수주 상세로 간다.
   - 집계는 품목 줄 단위(브랜드·공급처 필터가 줄에 걸리므로). 취소된 수주는 빼고 계산.
*/
const ym=d=>d.getFullYear()+'-'+String(d.getMonth()+1).padStart(2,'0');
const ymAdd=(m,n)=>ym(new Date(+m.slice(0,4),+m.slice(5,7)-1+n,1));
const ymLabel=m=>+m.slice(5,7)+'월';
const ymFull=m=>m.slice(0,4)+'년 '+(+m.slice(5,7))+'월';
const DS_DEFAULT=()=>({view:DS?.view||'sales',from:ymAdd(ym(new Date()),-11),to:ym(new Date()),channel:'',ship:'',supplier:'',brand:'',metric:'sales'});
var DS=null;DS=DS_DEFAULT();
const DS_VIEWS=[['sales','매출 현황'],['pnl','손익'],['items','품목 · 브랜드'],['customers','고객 · 채널'],['delivery','납기 · 진행']];
const METRICS={sales:{label:'판매액',fmt:n=>wonShort(n),full:won},profit:{label:'이익',fmt:n=>wonShort(n),full:won},count:{label:'주문 건수',fmt:n=>n.toLocaleString('ko-KR')+'건',full:n=>n.toLocaleString('ko-KR')+'건'}};
const PALETTE=['var(--s1)','var(--gold)','#b3aca2','#6e675f','#d9cfbf','#8f7a57'];

/* ---------- 자료 만들기 ---------- */
function dsLines(from,to,keep){
  const out=[];
  DB.orders.forEach(o=>{
    if(isCancel(o))return;
    const m=(o.date||'').slice(0,7);
    if(from&&m<from)return;if(to&&m>to)return;
    if(DS.channel&&o.channel!==DS.channel)return;
    if(DS.ship&&(o.ship||'')!==DS.ship)return;
    if(keep&&!keep(o))return;
    o.lines.forEach(l=>{
      if(DS.supplier&&l.supplier!==DS.supplier)return;
      if(DS.brand&&!has(l.brand,DS.brand))return;
      out.push(lineObj(o,l));
    });
  });
  return out;
}
function lineObj(o,l){
  const it=l.itemId&&DB.items.find(i=>i.id===l.itemId);const s=lineSales(l),c=lineCost(l);
  return{id:o.id,no:o.no,date:o.date,month:(o.date||'').slice(0,7),cust:custName(o.customerId),customerId:o.customerId,channel:o.channel||'(채널 없음)',ship:o.ship||'(미지정)',pay:o.pay||'(미지정)',status:o.status,brand:l.brand||'(브랜드 없음)',item:itemLabel(l)||'(이름 없음)',supplier:l.supplier||'(공급처 없음)',category:it?.category||'(분류 없음)',qty:num(l.qty||1),sales:s,cost:c,profit:s-c};
}
const ordLines=orders=>orders.flatMap(o=>o.lines.map(l=>lineObj(o,l)));
function agg(ls){const sales=ls.reduce((a,x)=>a+x.sales,0),cost=ls.reduce((a,x)=>a+x.cost,0);return{sales,cost,profit:sales-cost,count:new Set(ls.map(x=>x.id)).size,cust:new Set(ls.map(x=>x.customerId)).size,qty:ls.reduce((a,x)=>a+x.qty,0)}}
const mval=(a,k)=>a[k]||0;
function groupBy(ls,key){const g={};ls.forEach(x=>{const k=typeof key==='function'?key(x):x[key];(g[k]||(g[k]=[])).push(x)});return Object.entries(g).map(([name,lines])=>({name,lines,...agg(lines)}))}
function dsMonths(){let f=DS.from||ymAdd(ym(new Date()),-11),t=DS.to||ym(new Date());if(f>t)[f,t]=[t,f];const out=[];for(let m=f;m<=t&&out.length<60;m=ymAdd(m,1))out.push(m);return out}
const delta=(c,p)=>p?(c-p)/Math.abs(p)*100:null;
const deltaHtml=(c,p,unit='직전 동기간')=>{const d=delta(c,p);if(d==null)return`<span class="muted">${unit} 자료 없음</span>`;return`<span class="${d>=0?'up':'down'}">${d>=0?'▲':'▼'} ${Math.abs(d).toFixed(1)}%</span> <span class="muted">${unit} 대비</span>`};

/* ---------- 상호작용(툴팁·클릭) ---------- */
let DCH={},DCN=0;
const dk=(tipHtml,fn)=>{const k='k'+(DCN++);DCH[k]={tip:tipHtml,fn};return`data-dk="${k}" tabindex="0" role="button"`};
function bindDash(root='dashRoot'){
  const m=$('#'+root);if(!m)return;
  const hit=e=>{const t=e.target.closest('[data-dk]');return t&&DCH[t.dataset.dk]};
  m.addEventListener('mousemove',e=>{const h=hit(e);if(h?.tip)showTip(e,h.tip);else hideTip()});
  m.addEventListener('mouseleave',hideTip);
  m.addEventListener('click',e=>{const h=hit(e);if(h?.fn){hideTip();h.fn()}});
  m.addEventListener('keydown',e=>{if(e.key==='Enter'){const h=hit(e);if(h?.fn)h.fn()}});
}
const tip=$('#tip');
function showTip(e,html){tip.innerHTML=html;tip.style.display='block';const x=Math.min(e.clientX+14,innerWidth-tip.offsetWidth-8);const y=Math.min(e.clientY+14,innerHeight-tip.offsetHeight-8);tip.style.left=x+'px';tip.style.top=y+'px'}
function hideTip(){tip.style.display='none'}
function niceMax(v){if(v<=0)return 1;const p=Math.pow(10,Math.floor(Math.log10(v)));const n=v/p;return(n<=1?1:n<=2?2:n<=5?5:10)*p}
const tipOf=(title,a)=>`<b>${esc(title)}</b><br>주문 ${a.count}건 · 수량 ${a.qty}<br>판매액 ${won(a.sales)}<br>이익 ${won(a.profit)} (마진 ${pct(a.profit,a.sales)})<br><span style="opacity:.7">눌러서 상세 보기</span>`;

/* ---------- 상세 목록(drill) ---------- */
let DRILL=null;
function drill(title,sub,lines){DRILL={title,sub,lines};GRIDS.drill=null;renderDrill()}
function renderDrill(){
  const{title,sub,lines}=DRILL;const a=agg(lines);
  const cols=[
    {k:'no',label:'주문번호',cls:'small mono'},
    {k:'date',label:'주문일',render:r=>fmtDate(r.date)},
    {k:'cust',label:'고객',render:r=>`<b>${esc(r.cust)}</b>`},
    {k:'item',label:'품목'},
    {k:'supplier',label:'공급처',cls:'small'},
    {k:'ship',label:'배송',cls:'small'},
    {k:'qty',label:'수량',n:1},
    {k:'sales',label:'판매액',n:1,render:r=>won(r.sales)},
    {k:'profit',label:'이익',n:1,render:r=>`<span class="${r.profit<0?'neg':''}">${won(r.profit)}</span>`},
    {k:'status',label:'진행상황',render:r=>`<span class="st">${esc(r.status)}</span>`}
  ];
  openModal(`<h2 class="drill-h"><span>${esc(title)}<small>${esc(sub||'')}</small></span><button onclick="closeModal()">닫기</button></h2>
  <div class="mini-kpis"><div><span>주문</span><b>${a.count.toLocaleString('ko-KR')}</b> 건</div><div><span>판매액</span><b>${wonShort(a.sales)}</b></div><div><span>이익</span><b class="${a.profit<0?'neg':''}">${wonShort(a.profit)}</b></div><div><span>마진</span><b>${pct(a.profit,a.sales)}</b></div></div>
  <div class="drill-grid">${grid('drill',cols,lines.slice(),{sort:'sales',dir:-1,open:id=>orderModal(id),rerender:renderDrill,
    sums:{qty:r=>r.reduce((s,x)=>s+x.qty,0),sales:r=>won(r.reduce((s,x)=>s+x.sales,0)),profit:r=>won(r.reduce((s,x)=>s+x.profit,0))},
    empty:'해당하는 자료가 없습니다'})}</div>`);
  document.querySelector('.modal').classList.add('wide');
  bindGrid('drill');
}

/* ---------- 차트 조각 ---------- */
function monthChart(months,cur,prev,metric,label){
  const v=a=>mval(a,metric);
  const vals=months.map(m=>v(cur[m])),pv=months.map(m=>v(prev[m]));
  const max=niceMax(Math.max(1,...vals,...pv));
  const avg=vals.reduce((a,b)=>a+b,0)/months.length;const top=Math.max(...vals);
  const H=190,TOPPAD=22,fmt=METRICS[metric].fmt;
  const cols=months.map((m,i)=>{
    const h=Math.max(0,vals[i])/max*H,ph=Math.max(0,pv[i])/max*H,isMax=vals[i]===top&&top>0;
    const a=cur[m],pa=prev[m];
    const t=`<b>${ymFull(m)}</b><br>${METRICS[metric].label} ${METRICS[metric].full(vals[i])}<br>직전 동기간(${ymFull(ymAdd(m,-12))}) ${METRICS[metric].full(pv[i])}<br>주문 ${a.count}건 · 이익 ${won(a.profit)}<br><span style="opacity:.7">눌러서 상세 보기</span>`;
    return`<div class="mc-col" ${dk(t,()=>drill(`${label} · ${ymFull(m)}`,'월별 추이',a.lines))}>
      <div class="mc-val ${isMax?'max':''}">${vals[i]?fmt(vals[i]):''}</div>
      <div class="mc-bars" style="height:${H}px"><i class="mc-prev" style="height:${ph}px"></i><i class="mc-cur ${isMax?'max':''} ${vals[i]<0?'neg':''}" style="height:${h}px"></i></div>
      <div class="mc-x">${ymLabel(m)}${i===0||m.endsWith('-01')?`<small>${m.slice(2,4)}년</small>`:''}</div></div>`;
  }).join('');
  const avgTop=TOPPAD+H-(avg/max*H);
  return`<div class="mc" style="--n:${months.length}">${cols}${avg>0?`<div class="mc-avg" style="top:${avgTop}px"><span>월평균 ${fmt(Math.round(avg))}</span></div>`:''}</div>`;
}
function stackChart(months,series){ // series: [{name,color,byMonth:{m:{val,lines}}}]
  const tot=months.map(m=>series.reduce((s,x)=>s+(x.byMonth[m]?.val||0),0));
  const max=niceMax(Math.max(1,...tot));const H=170;
  return`<div class="mc" style="--n:${months.length}">${months.map((m,i)=>`<div class="mc-col stack">
    <div class="mc-val">${tot[i]||''}</div>
    <div class="mc-bars" style="height:${H}px"><span class="mc-stack">${series.map(s=>{const d=s.byMonth[m];if(!d?.val)return'';
      return`<i style="height:${d.val/max*H}px;background:${s.color}" ${dk(`<b>${ymFull(m)} · ${esc(s.name)}</b><br>주문 ${d.val}건<br><span style="opacity:.7">눌러서 상세 보기</span>`,()=>drill(`${s.name} · ${ymFull(m)}`,'고객 구성',d.lines))}></i>`}).join('')}</span></div>
    <div class="mc-x">${ymLabel(m)}${i===0||m.endsWith('-01')?`<small>${m.slice(2,4)}년</small>`:''}</div></div>`).join('')}</div>
    <div class="legend in">${series.map(s=>`<span><i style="background:${s.color}"></i>${esc(s.name)}</span>`).join('')}</div>`;
}
function rankList(groups,metric,dim,limit=8){
  if(!groups.length)return`<div class="empty sm">자료가 없습니다</div>`;
  const rows=[...groups].sort((a,b)=>mval(b,metric)-mval(a,metric));
  const shown=rows.slice(0,limit),rest=rows.slice(limit);
  if(rest.length){const ls=rest.flatMap(r=>r.lines);shown.push({name:`그 외 ${rest.length}개`,lines:ls,...agg(ls),other:true})}
  const total=rows.reduce((s,r)=>s+Math.max(0,mval(r,metric)),0);
  const max=Math.max(1,...shown.map(r=>mval(r,metric)));
  return`<div class="rk-list">${shown.map((r,i)=>{const v=mval(r,metric);return`<div class="rk ${r.other?'other':''}" ${dk(tipOf(r.name,r),()=>drill(`${dim} · ${r.name}`,`${dim}별 ${METRICS[metric].label}`,r.lines))}>
    <span class="rk-n ${i<3&&!r.other?'top':''}">${r.other?'':i+1}</span><span class="rk-name" title="${esc(r.name)}">${esc(r.name)}</span>
    <span class="rk-bar"><i style="width:${Math.max(0,v)/max*100}%"></i></span>
    <span class="rk-v ${v<0?'neg':''}">${METRICS[metric].fmt(v)}</span><span class="rk-p">${total&&v>0?(v/total*100).toFixed(1)+'%':''}</span></div>`}).join('')}</div>`;
}
function shareBar(groups,metric,dim){
  const rows=[...groups].sort((a,b)=>mval(b,metric)-mval(a,metric));
  const total=rows.reduce((s,r)=>s+Math.max(0,mval(r,metric)),0);
  if(!rows.length||!total)return`<div class="empty sm">자료가 없습니다</div>`;
  const col=i=>PALETTE[i%PALETTE.length];
  const mk=(r,i)=>dk(tipOf(r.name,r),()=>drill(`${dim} · ${r.name}`,`${dim}별 ${METRICS[metric].label}`,r.lines));
  return`<div class="share">${rows.map((r,i)=>{const v=Math.max(0,mval(r,metric));return v?`<i style="flex:${v};background:${col(i)}" ${mk(r,i)}></i>`:''}).join('')}</div>
  <div class="share-leg">${rows.map((r,i)=>{const v=mval(r,metric);return`<div ${mk(r,i)}><i style="background:${col(i)}"></i><span class="nm">${esc(r.name)}</span><b>${METRICS[metric].fmt(v)}</b><span class="muted">${total?(Math.max(0,v)/total*100).toFixed(1)+'%':''}</span></div>`}).join('')}</div>`;
}
const card=(title,body,extra='',cls='')=>`<div class="card dcard ${cls}"><div class="dcard-h"><h3>${title}</h3>${extra}</div>${body}</div>`;

/* ---------- KPI ---------- */
function kpiStrip(a,p){
  const k=(l,v,c,pv,s)=>`<div class="kpi"><div class="l">${l}</div><div class="v">${v}</div><div class="s">${pv==null?s||'':deltaHtml(c,pv)}</div></div>`;
  const per=x=>x.count?x.sales/x.count:0;
  return`<div class="kpis">
    ${k('판매액',wonShort(a.sales),a.sales,p.sales)}
    ${k('이익',`<span class="${a.profit<0?'neg':''}">${wonShort(a.profit)}</span>`,a.profit,p.profit)}
    <div class="kpi"><div class="l">마진율</div><div class="v">${pct(a.profit,a.sales)}</div><div class="s"><span class="muted">직전 동기간 ${pct(p.profit,p.sales)}</span></div></div>
    ${k('주문 건수',a.count.toLocaleString('ko-KR')+'<small>건</small>',a.count,p.count)}
    ${k('주문당 평균',wonShort(per(a)),per(a),per(p))}
  </div>`;
}

/* ---------- 검색조건 ---------- */
function dashSearch(){
  const brands=[...new Set(DB.orders.flatMap(o=>o.lines.map(l=>l.brand)).filter(Boolean))].sort();
  const sel=(k,opts)=>`<select name="${k}">${opts.map(o=>{const[v,l]=Array.isArray(o)?o:[o,o];return`<option value="${esc(v)}" ${DS[k]===v?'selected':''}>${esc(l)}</option>`}).join('')}</select>`;
  const now=ym(new Date());
  const quick=[['이번 달',now,now],['최근 3개월',ymAdd(now,-2),now],['올해',now.slice(0,4)+'-01',now],['최근 12개월',ymAdd(now,-11),now],['작년',(+now.slice(0,4)-1)+'-01',(+now.slice(0,4)-1)+'-12']];
  return`<form class="search" id="dsForm" onsubmit="event.preventDefault();dashApply()">
    <div class="search-fields">
      <label class="f wide2">조회 기간 (월)<span class="range"><input type="month" name="from" value="${DS.from}"><i>~</i><input type="month" name="to" value="${DS.to}"></span>
        <span class="quick">${quick.map(([l,f,t])=>`<a href="#" class="${DS.from===f&&DS.to===t?'on':''}" onclick="DS.from='${f}';DS.to='${t}';dashApply(true);return false">${l}</a>`).join('')}</span></label>
      <label class="f">판매 채널${sel('channel',[['','전체'],...codeNames('channel',true)])}</label>
      <label class="f">배송 구분${sel('ship',[['','전체'],...codeNames('ship',true)])}</label>
      <label class="f">공급처${sel('supplier',[['','전체'],...codeNames('supplier',true)])}</label>
      <label class="f">브랜드<input name="brand" list="dlDsBrand" value="${esc(DS.brand)}" placeholder="예: CHANEL" autocomplete="off"><datalist id="dlDsBrand">${brands.map(b=>`<option value="${esc(b)}">`).join('')}</datalist></label>
      <label class="f">기준${sel('metric',[['sales','판매액'],['profit','이익'],['count','주문 건수']])}</label>
    </div>
    <div class="search-btns"><button type="button" onclick="DS=DS_DEFAULT();renderDash()">초기화</button><button class="primary" type="submit">조회</button></div>
  </form>`;
}
function dashApply(skipRead){
  if(!skipRead){const fm=$('#dsForm');fm.querySelectorAll('input[name],select[name]').forEach(el=>{DS[el.name]=el.value})}
  renderDash();
}
function dashView(v){DS.view=v;renderDash()}

/* ---------- 화면 ---------- */
function renderDash(){
  DCH={};DCN=0;hideTip();
  const months=dsMonths();const from=months[0],to=months[months.length-1];
  const sub=`${ymFull(from)} ~ ${ymFull(to)}`+(DS.channel?` · ${DS.channel}`:'')+(DS.ship?` · ${DS.ship}`:'')+(DS.supplier?` · ${DS.supplier}`:'')+(DS.brand?` · ${DS.brand}`:'');
  const metric=DS.metric,ML=METRICS[metric].label;
  const cur=dsLines(from,to),prevL=dsLines(ymAdd(from,-12),ymAdd(to,-12));
  const A=agg(cur),P=agg(prevL);
  const tabs=`<div class="seg">${DS_VIEWS.map(([k,l])=>`<button class="${DS.view===k?'on':''}" onclick="dashView('${k}')">${l}</button>`).join('')}</div>`;
  let body='';
  if(!DB.orders.length&&!(DS.view==='pnl'&&DB.costs.length)){
    body=`<div class="card"><div class="empty">아직 수주가 없습니다. <a href="#" onclick="go('orders');return false">수주 입력하기</a> · <a href="#" onclick="go('settings');return false">예시 데이터 넣어보기</a></div></div>`;
  }else if(DS.view==='sales'){
    const byM=Object.fromEntries(months.map(m=>{const ls=cur.filter(x=>x.month===m);return[m,{lines:ls,...agg(ls)}]}));
    const prevM=Object.fromEntries(months.map(m=>{const ls=prevL.filter(x=>x.month===ymAdd(m,-12));return[m,agg(ls)]}));
    const vals=months.map(m=>mval(byM[m],metric));const best=months[vals.indexOf(Math.max(...vals))];
    body=kpiStrip(A,P)+
    `<div class="card dcard"><div class="dcard-h"><h3>월별 ${ML} 추이</h3><div class="legend in"><span><i style="background:var(--s1)"></i>조회 기간</span><span><i style="background:#ddd6cb"></i>직전 동기간</span><span><i class="dash"></i>월평균</span><span class="muted small">막대를 누르면 그 달의 상세가 열려요</span></div></div>
      <div class="trend"><div class="trend-sum">
        <div class="l">${months.length}개월 누계</div><div class="big">${METRICS[metric].fmt(mval(A,metric))}</div><div class="small">${deltaHtml(mval(A,metric),mval(P,metric))}</div>
        <div class="trend-mini"><div><span>월평균</span><b>${METRICS[metric].fmt(Math.round(mval(A,metric)/months.length))}</b></div><div><span>최고 월</span><b>${Math.max(...vals)>0?ymLabel(best):'-'}</b><em>${Math.max(...vals)>0?METRICS[metric].fmt(Math.max(...vals)):''}</em></div></div>
      </div><div class="trend-chart">${monthChart(months,byM,prevM,metric,ML)}</div></div></div>
    <div class="dgrid3">
      ${card('판매 채널',rankList(groupBy(cur,'channel'),metric,'판매 채널'))}
      ${card('배송 구분',shareBar(groupBy(cur,'ship'),metric,'배송 구분'))}
      ${card('결제 상태',shareBar(groupBy(cur,'pay'),metric,'결제 상태'))}
    </div>`;
  }else if(DS.view==='pnl'){
    body=pnlView(months,cur,prevL);
  }else if(DS.view==='items'){
    const items=groupBy(cur,'item');
    GRIDS.dashItems=GRIDS.dashItems||{sort:metric,dir:-1,sel:null};
    const rows=items.map((g,i)=>({...g,id:'g'+i,margin:g.sales?g.profit/g.sales:0}));
    const cols=[{k:'name',label:'품목',render:r=>`<b>${esc(r.name)}</b>`},{k:'count',label:'주문',n:1},{k:'qty',label:'수량',n:1},{k:'cost',label:'원가 합계',n:1,render:r=>won(r.cost)},{k:'sales',label:'판매액 합계',n:1,render:r=>won(r.sales)},{k:'profit',label:'이익',n:1,render:r=>`<span class="${r.profit<0?'neg':''}">${won(r.profit)}</span>`},{k:'margin',label:'마진율',n:1,render:r=>(r.margin*100).toFixed(1)+'%',csvVal:r=>(r.margin*100).toFixed(1)+'%'}];
    body=kpiStrip(A,P)+`<div class="dgrid3">
      ${card('브랜드',rankList(groupBy(cur,'brand'),metric,'브랜드'))}
      ${card('품목 분류',rankList(groupBy(cur,'category'),metric,'품목 분류'))}
      ${card('공급처',rankList(groupBy(cur,'supplier'),metric,'공급처'))}
    </div>
    ${card(`품목 ${ML} TOP 10`,rankList(items,metric,'품목',10),'','wide-rk')}
      ${card('품목별 집계',`<div class="grid-in">${grid('dashItems',cols,rows,{open:id=>{const r=rows.find(x=>x.id===id);if(r)drill(`품목 · ${r.name}`,'품목별 집계',r.lines)},
        sums:{count:r=>A.count,qty:r=>r.reduce((s,x)=>s+x.qty,0),cost:r=>won(A.cost),sales:r=>won(A.sales),profit:r=>won(A.profit),margin:r=>pct(A.profit,A.sales)},empty:'자료가 없습니다'})}</div>`)}`;
  }else if(DS.view==='customers'){
    const first={};DB.orders.filter(o=>!isCancel(o)).forEach(o=>{if(!first[o.customerId]||o.date<first[o.customerId])first[o.customerId]=o.date});
    const isNew=x=>(first[x.customerId]||'').slice(0,7)===x.month;
    const mk=(name,color,f)=>({name,color,byMonth:Object.fromEntries(months.map(m=>{const ls=cur.filter(x=>x.month===m&&f(x));return[m,{val:new Set(ls.map(x=>x.id)).size,lines:ls}]}))});
    const newN=new Set(cur.filter(isNew).map(x=>x.customerId)).size;
    const custs=groupBy(cur,'cust');
    body=kpiStrip(A,P)+`<div class="kpis sm">
      <div class="kpi"><div class="l">구매 고객</div><div class="v">${A.cust}<small>명</small></div><div class="s">${deltaHtml(A.cust,P.cust)}</div></div>
      <div class="kpi" ${dk('<b>첫 구매 고객</b><br><span style="opacity:.7">눌러서 상세 보기</span>',()=>drill('첫 구매 고객의 주문',sub,cur.filter(isNew)))}><div class="l">첫 구매 고객</div><div class="v">${newN}<small>명</small></div><div class="s muted">이 기간에 처음 산 고객</div></div>
      <div class="kpi" ${dk('<b>재구매 고객</b><br><span style="opacity:.7">눌러서 상세 보기</span>',()=>drill('재구매 고객의 주문',sub,cur.filter(x=>!isNew(x))))}><div class="l">재구매 고객</div><div class="v">${A.cust-newN}<small>명</small></div><div class="s muted">전에 산 적이 있는 고객</div></div>
      <div class="kpi"><div class="l">고객당 평균 구매</div><div class="v">${wonShort(A.cust?A.sales/A.cust:0)}</div><div class="s muted">판매액 ÷ 구매 고객</div></div>
    </div>
    <div class="card dcard"><div class="dcard-h"><h3>월별 주문 · 첫 구매와 재구매</h3><span class="muted small">막대를 누르면 상세가 열려요</span></div>${stackChart(months,[mk('재구매 고객 주문','var(--s1)',x=>!isNew(x)),mk('첫 구매 고객 주문','var(--gold)',isNew)])}</div>
    <div class="dgrid2">
      ${card(`고객 ${ML} TOP 10`,rankList(custs,metric,'고객',10),'','wide-rk')}
      ${card('판매 채널',rankList(groupBy(cur,'channel'),metric,'판매 채널')+`<div class="sep"></div>`+shareBar(groupBy(cur,'ship'),metric,'배송 구분'))}
    </div>`;
  }else{
    const open=dsLines('','',o=>OPEN_STATUSES.includes(o.status));
    const lv=l=>ews(DB.orders.find(o=>o.id===l.id)).level;
    const pick=f=>open.filter(f);
    const late=pick(x=>lv(x)==='late'),soon=pick(x=>lv(x)==='soon'),nod=pick(x=>lv(x)==='nodate'),ready=pick(x=>stType(x.status)==='ready');
    const n=ls=>new Set(ls.map(x=>x.id)).size;
    const box=(l,ls,cls,s)=>`<div class="kpi ${cls}" ${dk(`<b>${l}</b><br>주문 ${n(ls)}건<br><span style="opacity:.7">눌러서 상세 보기</span>`,()=>drill(l,'진행 중인 주문 기준',ls))}><div class="l">${l}</div><div class="v">${n(ls)}<small>건</small></div><div class="s muted">${s}</div></div>`;
    const due=[...new Map(open.map(x=>[x.id,x])).values()].map(x=>{const o=DB.orders.find(y=>y.id===x.id);return{o,due:o.expectedDate||o.promisedDate||'',e:ews(o)}}).filter(x=>x.due).sort((a,b)=>a.due<b.due?-1:1).slice(0,10);
    const stGroups=groupBy(open,'status').map(g=>({...g,ord:STATUSES.indexOf(g.name)})).sort((a,b)=>a.ord-b.ord);
    const smax=Math.max(1,...stGroups.map(g=>g.count));
    body=`<p class="muted small" style="margin:-6px 0 14px">납기 · 진행은 기간과 상관없이 지금 진행 중인 주문을 보여줘요. (채널 · 배송 구분 · 공급처 · 브랜드 조건은 적용)</p>
    <div class="kpis">
      ${box('납기 지연',late,late.length?'alert':'','약속한 날짜가 지났어요')}
      ${box('납기 임박',soon,'warn',`${DB.settings.warnDays}일 안에 납기`)}
      ${box('발송 대기',ready,'','물건이 준비된 주문')}
      ${box('납기 미정',nod,'','예상 납기를 넣어주세요')}
      ${box('진행 중 전체',open,'','배송 전 모든 주문')}
    </div>
    <div class="dgrid2">
      ${card('진행상황별 주문',`<div class="rk-list">${stGroups.map(g=>`<div class="rk" ${dk(tipOf(g.name,g),()=>drill(`진행상황 · ${g.name}`,'진행 중인 주문',g.lines))}><span class="rk-n"></span><span class="rk-name">${esc(g.name)}</span><span class="rk-bar"><i style="width:${g.count/smax*100}%"></i></span><span class="rk-v">${g.count}건</span><span class="rk-p">${wonShort(g.sales)}</span></div>`).join('')||'<div class="empty sm">진행 중인 주문이 없어요</div>'}</div>`)}
      ${card('공급처별 진행 중 주문',rankList(groupBy(open,'supplier'),'count','공급처'))}
    </div>
    ${card('다가오는 납기 (가까운 순 10건)',due.length?`<div class="due-list">${due.map(({o,due,e})=>`<div class="due" ${dk('',()=>orderModal(o.id))}><span class="d">${krDate(due)}</span><span class="c"><b>${esc(custName(o.customerId))}</b> <span class="muted small">${esc(o.no)}</span></span><span class="i">${esc(oItems(o))}</span><span class="st">${esc(o.status)}</span>${ewsBadge(o)}</div>`).join('')}</div>`:'<div class="empty sm">날짜가 정해진 진행 중 주문이 없어요</div>')}`;
  }
  $('#main').innerHTML=`<div id="dashRoot"><div class="toolbar"><h2>대시보드</h2><span class="muted small">${esc(sub)}</span><div class="grow"></div>${tabs}<button class="ai-btn" onclick="aiBrief('dash')">AI 브리핑</button></div>${dashSearch()}${body}</div>`;
  bindDash();
  if(DS.view==='items')bindGrid('dashItems');
}

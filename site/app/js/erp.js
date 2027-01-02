/* ================= ERP식 조회 화면 (검색조건 + 조회 표 + 더블클릭 상세) =================
   공통 부품
   - searchPanel(id, fields, state): 위쪽 검색조건. [조회]나 Enter로 검색, [초기화]로 기본값.
   - grid(id, cols, rows, opt): 아래쪽 조회 표. 제목 클릭 정렬, 클릭 선택, 더블클릭 상세(터치 기기는 한 번 탭).
     opt.idle을 켜면 아직 조회하기 전이라 건수와 엑셀 단추 없이 안내(opt.empty)만 보인다.
     opt.multi를 켜면 Ctrl+클릭(하나씩 더하고 빼기)과 Shift+클릭(사이 모두)으로 여러 행을 고른다.
*/
const IS_TOUCH=matchMedia('(pointer:coarse)').matches;
const GRID_STEP=150;    // 표는 이만큼씩 그리고, 끝까지 내리면 이어서 그린다(전체 품목을 한꺼번에 그리면 몇 초씩 멈춘다)
const GRIDS={};   // id -> {cols,rows,opt,sort,dir,picks(고른 행 id),anchor(Shift 범위의 시작 행),shown(그려 둔 행 수)}
const lc=s=>String(s??'').toLowerCase();
const has=(hay,q)=>!q||lc(hay).includes(lc(q).trim());
const monthsAgo=n=>{const d=new Date();d.setMonth(d.getMonth()-n);return d.getFullYear()+'-'+String(d.getMonth()+1).padStart(2,'0')+'-'+String(d.getDate()).padStart(2,'0')};

/* ---------- 검색조건 ---------- */
function searchPanel(id,fields,state){
  const f=x=>{
    const v=state[x.k]??'';
    if(x.type==='select')return`<label class="f">${x.label}<select name="${x.k}" ${x.on?`onchange="${x.on}"`:''}>${x.options.map(o=>{const[val,lab]=Array.isArray(o)?o:[o,o];return`<option value="${esc(val)}" ${String(v)===String(val)?'selected':''}>${esc(lab)}</option>`}).join('')}</select></label>`;
    if(x.type==='check')return`<div class="f">${x.label}<label class="chk"><input type="checkbox" name="${x.k}" value="Y" ${v==='Y'?'checked':''}> ${x.text}</label></div>`;
    if(x.type==='month')return`<label class="f">${x.label}<input type="month" name="${x.k}" value="${esc(v)}"></label>`;
    if(x.type==='daterange')return`<label class="f wide2">${x.label}<span class="range"><input type="date" name="${x.k}From" value="${esc(state[x.k+'From']||'')}"><i>~</i><input type="date" name="${x.k}To" value="${esc(state[x.k+'To']||'')}"></span></label>`;
    return`<label class="f">${x.label}<input name="${x.k}" value="${esc(v)}" placeholder="${esc(x.ph||'')}" ${x.list?`list="${x.list}"`:''} autocomplete="off"></label>`;
  };
  return`<form class="search" id="sp_${id}" onsubmit="event.preventDefault();doSearch('${id}')">
    <div class="search-fields">${fields.map(f).join('')}</div>
    <div class="search-btns"><button type="button" onclick="resetSearch('${id}')">초기화</button><button class="primary" type="submit">조회</button></div>
  </form>`;
}
function readSearch(id,state){
  const fm=$('#sp_'+id);if(!fm)return;
  fm.querySelectorAll('input,select').forEach(el=>{state[el.name]=el.type==='checkbox'&&!el.checked?'':el.value});
}

/* ---------- 조회 표 ---------- */
function grid(id,cols,rows,opt={}){
  const g=GRIDS[id]=Object.assign(GRIDS[id]||{sort:opt.sort||null,dir:opt.dir||-1},{cols,rows,opt});
  const ids=new Set(rows.map(r=>r.id));g.picks=new Set([...g.picks||[]].filter(x=>ids.has(x))); // 화면에서 사라진 행은 선택에서도 뺀다
  if(g.sort){const c=cols.find(c=>c.k===g.sort);if(c){const v=c.val||(r=>r[c.k]);rows.sort((a,b)=>{const x=v(a),y=v(b);return g.dir*(x>y?1:x<y?-1:0)})}}
  const head=cols.map(c=>`<th class="${c.n?'n':''}" style="${c.w?'width:'+c.w:''}" onclick="sortGrid('${id}','${c.k}')">${c.label}${g.sort===c.k?`<span class="arr">${g.dir<0?'▼':'▲'}</span>`:''}</th>`).join('');
  const row=g.row=r=>`<tr data-id="${esc(r.id)}" class="${g.picks.has(r.id)?'sel':''} ${opt.rowCls?opt.rowCls(r):''}">${cols.map(c=>`<td class="${c.n?'n':''} ${c.cls||''}">${c.render?c.render(r):esc(r[c.k]??'')}</td>`).join('')}</tr>`;
  g.shown=Math.min(rows.length,Math.max(GRID_STEP,g.shown||0)); // 저장한 뒤 다시 그려도 보던 자리까지는 그대로 있게
  const body=rows.slice(0,g.shown).map(row).join('');
  const sums=opt.sums?`<tfoot><tr>${cols.map((c,i)=>`<td class="${c.n?'n':''}">${i===0?(opt.sumLabel||'합계'):(opt.sums[c.k]?opt.sums[c.k](rows):'')}</td>`).join('')}</tr></tfoot>`:'';
  return`<div class="grid-bar">${opt.idle?'':`<span class="cnt-label">조회 결과 <b>${rows.length.toLocaleString('ko-KR')}</b>건</span><span class="cnt-label" id="picks_${id}">${picksText(g)}</span><span class="hint-dbl">${IS_TOUCH?'행을 누르면 상세 보기':'더블클릭하면 상세 보기'+(opt.multi?' · Ctrl나 Shift를 누르고 클릭하면 여러 개 선택':'')}</span>`}<div class="grow"></div>${opt.actions||''}${opt.idle?'':`<button class="sm" onclick="gridCSV('${id}')">엑셀(CSV)</button>`}</div>
  <div class="grid-wrap">${rows.length?`<table class="grid" id="grid_${id}"><thead><tr>${head}</tr></thead><tbody>${body}</tbody>${sums}</table>`:`<div class="empty">${opt.empty||'조건에 맞는 자료가 없습니다'}</div>`}</div>`;
}
const picksText=g=>g.picks.size>1?`선택 <b>${g.picks.size.toLocaleString('ko-KR')}</b>건`:'';
function pickRow(g,id,add,range){
  const at=range?g.rows.findIndex(r=>r.id===g.anchor):-1;
  if(at>=0){
    const to=g.rows.findIndex(r=>r.id===id);if(!add)g.picks.clear();
    g.rows.slice(Math.min(at,to),Math.max(at,to)+1).forEach(r=>g.picks.add(r.id));return;
  }
  if(add&&g.picks.has(id))g.picks.delete(id);else{if(!add)g.picks.clear();g.picks.add(id)}
  g.anchor=id;
}
function bindGrid(id){
  const t=$('#grid_'+id);if(!t)return;const g=GRIDS[id],b=t.tBodies[0];
  if(g.shown<g.rows.length){
    const wrap=t.parentElement,inner=wrap.scrollHeight>wrap.clientHeight+1; // PC는 표 안에서, 휴대폰은 화면 전체가 내려간다
    const near=new IntersectionObserver(a=>{if(!a[a.length-1].isIntersecting)return;near.disconnect();
      if(!b.isConnected||GRIDS[id]!==g)return;
      b.insertAdjacentHTML('beforeend',g.rows.slice(g.shown,g.shown+GRID_STEP).map(g.row).join(''));g.shown=Math.min(g.rows.length,g.shown+GRID_STEP);
      if(g.shown<g.rows.length)near.observe(b.lastElementChild)},{root:inner?wrap:null,rootMargin:'1500px 0px'});
    near.observe(b.lastElementChild); // 마지막 줄이 가까워지면 이어 그린다
  }
  const keys=e=>({add:!!g.opt.multi&&(e.ctrlKey||e.metaKey),range:!!g.opt.multi&&e.shiftKey});
  b.addEventListener('mousedown',e=>{const k=keys(e);if(k.add||k.range)e.preventDefault()}); // 글자가 파랗게 선택되지 않게
  b.addEventListener('click',e=>{const tr=e.target.closest('tr');if(!tr)return;
    const k=keys(e);pickRow(g,tr.dataset.id,k.add,k.range);
    [...b.rows].forEach(x=>x.classList.toggle('sel',g.picks.has(x.dataset.id)));$('#picks_'+id).innerHTML=picksText(g);
    if(IS_TOUCH&&!k.add&&!k.range)g.opt.open(tr.dataset.id)});
  b.addEventListener('dblclick',e=>{const tr=e.target.closest('tr'),k=keys(e);if(tr&&!k.add&&!k.range){window.getSelection()?.removeAllRanges();g.opt.open(tr.dataset.id)}});
}
function sortGrid(id,k){const g=GRIDS[id];g.shown=0;if(g.sort===k)g.dir*=-1;else{g.sort=k;g.dir=g.cols.find(c=>c.k===k)?.desc?-1:1}g.opt?.rerender?g.opt.rerender():render()}
function selected(id,what){
  const p=[...GRIDS[id]?.picks||[]];
  if(!p.length){toast(`먼저 표에서 ${what||'행'}을 선택하세요`);return null}
  if(p.length>1){toast('이 버튼은 하나만 선택했을 때 쓸 수 있어요');return null}
  return p[0];
}
/* 고른 행을 한꺼번에 삭제 표시한다(복원 가능). 하나만 골랐으면 원래 하나씩 지우던 확인 창을 그대로 쓴다. */
function delSelected(kind){
  const what=KIND_NAME[kind],picks=kind==='items'?itemPicks():GRIDS[kind].picks,unit=kind==='customers'?'명':kind==='orders'?'건':'개';
  if(!picks.size){toast(`먼저 표에서 삭제할 행을 선택하세요`);return}
  if(kind==='items'&&[...picks].every(id=>inTrash('items',id)))return purgeItems([...picks]); // 이미 삭제된 품목만 골랐으면 영구 삭제. 사용 중인 품목이 섞이면 그 품목만 삭제 표시한다
  if(picks.size===1)return{orders:delOrder,customers:delCust,items:delItem,costs:delCost}[kind]([...picks][0]);
  const live=DB[kind].filter(x=>picks.has(x.id));
  if(!live.length){toast(`선택한 ${what} 모두 이미 삭제됐어요`);return}
  const names=a=>a.slice(0,5).map(x=>'· '+(kind==='orders'?`${x.no} (${custName(x.customerId)})`:kind==='items'?itemLabel(x):x.name)).join('\n')+(a.length>5?`\n· 외 ${a.length-5}${unit}`:'');
  const busy=kind==='customers'?new Set(DB.orders.map(o=>o.customerId)):new Set(); // 주문이 있는 고객은 지우지 않는다
  const kept=live.filter(x=>busy.has(x.id)),list=live.filter(x=>!busy.has(x.id));
  if(!list.length){alert(`선택한 고객 ${kept.length}명은 모두 주문이 있어 삭제할 수 없어요. 주문을 먼저 삭제해주세요.`);return}
  if(!confirm([`선택한 ${what} ${list.length}${unit}${unit==='개'?'를':'을'} 삭제할까요?`,names(list),
    kept.length?`주문이 있어 삭제하지 않는 고객 ${kept.length}명\n${names(kept)}`:'',
    (kind==='items'?'이미 입력한 수주 기록은 그대로 남아요.\n':'')+`삭제한 ${what} 자료는 '삭제 여부 Y'로 조회해서 복원할 수 있어요.`].filter(Boolean).join('\n\n')))return;
  list.forEach(x=>softDelete(kind,x.id));
  save();render();toast(`${what} ${list.length}${unit} 삭제했어요`);
}
function gridCSV(id){
  const g=GRIDS[id];if(!g)return;
  const cols=g.cols.filter(c=>c.csv!==false);
  const cell=(c,r)=>{const v=c.csvVal?c.csvVal(r):c.val?c.val(r):r[c.k];return'"'+String(v??'').replace(/"/g,'""')+'"'};
  const text='\ufeff'+[cols.map(c=>'"'+c.label+'"').join(','),...g.rows.map(r=>cols.map(c=>cell(c,r)).join(','))].join('\r\n');
  download(`deblanc_${({orders:'수주',customers:'고객',items:'품목',drill:'대시보드_상세',dashItems:'품목별_집계',costs:'고정비',pnlCosts:'고정비_상세',askItems:'문의_제품별',askDays:'문의_일별',askRows:'문의_목록',askPop:'문의_하루'})[id]||id}_${todayStr()}.csv`,text,'text/csv');
}
function screen(title,sub,panel,body){
  $('#main').innerHTML=`<div class="toolbar"><h2>${title}</h2><span class="muted small">${sub||''}</span></div>${panel}<div class="card grid-card">${body}</div>`;
}

/* =================== 수주 조회 =================== */
const SO_DEFAULT=()=>({dateFrom:monthsAgo(3),dateTo:'',no:'',cust:'',item:'',supplier:'',status:'',pay:'',ship:'',channel:'',alert:'',del:'N'});
let SO=SO_DEFAULT();
const SO_FIELDS=()=>[
  {k:'date',label:'주문일',type:'daterange'},
  {k:'no',label:'주문번호',ph:'D2612…'},
  {k:'cust',label:'고객',ph:'이름·연락처·SNS'},
  {k:'item',label:'품목·브랜드',ph:'예: 플랩백, CHANEL'},
  {k:'supplier',label:'공급처',type:'select',options:[['','전체'],...codeNames('supplier',true)]},
  {k:'status',label:'진행상황',type:'select',options:[['','전체'],['진행중','진행 중(배송 전)'],...STATUSES]},
  {k:'pay',label:'결제',type:'select',options:[['','전체'],...PAY]},
  {k:'ship',label:'배송 구분',type:'select',options:[['','전체'],...codeNames('ship',true)]},
  {k:'channel',label:'판매 채널',type:'select',options:[['','전체'],...CHANNELS]},
  {k:'alert',label:'납기 경보',type:'select',options:[['','전체'],['late','지연'],['soon','임박'],['risk','지연+임박'],['nodate','납기 미정']]},
  DEL_FIELD
];
function filterOrders(s){
  const words=lc(s.item).split(/\s+/).filter(Boolean),bi=brandIndex(codeList('brand'));
  return delSrc('orders',s.del??'N').filter(o=>{
    const c=cust(o.customerId);
    if(s.dateFrom&&o.date<s.dateFrom)return false;
    if(s.dateTo&&o.date>s.dateTo)return false;
    if(!has(o.no,s.no))return false;
    if(!has([c?.name,c?.phone,c?.handle].join(' '),s.cust))return false;
    if(words.length&&!o.lines.some(l=>{const t=lc(itemLabel(l))+' '+brandText(l.brand,bi);return words.every(w=>t.includes(w))}))return false;
    if(!has(o.lines.map(l=>l.supplier||'').join(' '),s.supplier))return false;
    if(s.status==='진행중'?!OPEN_STATUSES.includes(o.status):(s.status&&o.status!==s.status))return false;
    if(s.pay&&o.pay!==s.pay)return false;
    if(s.ship&&o.ship!==s.ship)return false;
    if(s.channel&&o.channel!==s.channel)return false;
    if(s.alert){const l=ews(o).level;if(s.alert==='risk'?!['late','soon'].includes(l):l!==s.alert)return false}
    return true;
  }).map(o=>({...o,_cust:custName(o.customerId),_sales:oSales(o),_cost:oCost(o),_due:o.expectedDate||o.promisedDate||'',_sup:[...new Set(o.lines.map(l=>l.supplier).filter(Boolean))].join(', ')}));
}
function renderOrders(){
  const rows=filterOrders(SO);
  const cols=[
    {k:'no',label:'주문번호',w:'110px',cls:'small mono'},
    {k:'date',label:'주문일',render:r=>fmtDate(r.date)},
    {k:'_cust',label:'고객',render:r=>`<b>${esc(r._cust)}</b>`},
    {k:'channel',label:'채널',cls:'small muted'},
    {k:'_items',label:'품목',val:r=>oItems(r),render:r=>esc(oItems(r))+(r.lines.some(looseGroup)?' '+LOOSE_TAG:'')},
    {k:'_sup',label:'공급처',cls:'small'},
    {k:'_cost',label:'원가',n:1,render:r=>won(r._cost)},
    {k:'_sales',label:'판매액',n:1,render:r=>won(r._sales)},
    {k:'_profit',label:'이익',n:1,val:r=>r._sales-r._cost,render:r=>`<span class="${r._sales-r._cost<0?'neg':''}">${won(r._sales-r._cost)}</span>`,csvVal:r=>r._sales-r._cost},
    {k:'_margin',label:'마진',n:1,val:r=>r._sales?(r._sales-r._cost)/r._sales:0,render:r=>pct(r._sales-r._cost,r._sales),csvVal:r=>pct(r._sales-r._cost,r._sales)},
    {k:'ship',label:'배송',cls:'small'},
    {k:'pay',label:'결제',cls:'small'},
    {k:'status',label:'진행상황',render:r=>`<span class="st">${r.status}</span>`},
    {k:'_due',label:'예상 납기',render:r=>`${fmtDate(r._due)} ${r.deleted?'':ewsBadge(r)}`,csvVal:r=>r._due}
  ];
  if(SO.del!=='N')cols.push(DEL_COL);
  screen('수주','검색조건을 넣고 조회하세요',searchPanel('orders',SO_FIELDS(),SO),
    grid('orders',cols,rows,{rowCls:r=>isCancel(r)?'off':'',sort:'date',dir:-1,multi:1,open:id=>inTrash('orders',id)?trashModal('orders',id):orderModal(id),
      actions:`<button class="sm primary" onclick="orderModal()">+ 수주 입력</button><button class="sm" onclick="const id=selected('orders','수주');if(id)orderModal(id)">상세</button><button class="sm" onclick="const id=selected('orders','수주');if(id)returnOrder(id)">반품</button><button class="sm danger" onclick="delSelected('orders')">삭제</button>`,
      sumLabel:rows.some(isCancel)?'합계 <span class="small muted">취소·반품 제외</span>':'',sums:Object.fromEntries(Object.entries({_cost:r=>won(r.reduce((s,x)=>s+x._cost,0)),_sales:r=>won(r.reduce((s,x)=>s+x._sales,0)),_profit:r=>won(r.reduce((s,x)=>s+x._sales-x._cost,0)),_margin:r=>{const s=r.reduce((a,x)=>a+x._sales,0);return pct(s-r.reduce((a,x)=>a+x._cost,0),s)}}).map(([k,f])=>[k,r=>f(r.filter(x=>!isCancel(x)))])),
      empty:DB.orders.length?'조건에 맞는 수주가 없습니다. 검색조건을 바꾸거나 [초기화]를 눌러보세요.':'아직 수주가 없습니다. [+ 수주 입력]으로 시작하세요.'}));
  bindGrid('orders');
}

/* =================== 고객 조회 =================== */
const SC_DEFAULT=()=>({name:'',phone:'',handle:'',customs:'',channel:'',open:'',lastFrom:'',lastTo:'',del:'N'});
let SC=SC_DEFAULT();
const SC_FIELDS=()=>[
  {k:'name',label:'이름'},
  {k:'phone',label:'연락처'},
  {k:'handle',label:'SNS 아이디'},
  {k:'customs',label:'통관부호',type:'select',options:[['','전체'],['y','등록됨'],['n','미등록']]},
  {k:'channel',label:'주 채널',type:'select',options:[['','전체'],...CHANNELS]},
  {k:'open',label:'진행 중 주문',type:'select',options:[['','전체'],['y','있음'],['risk','납기 지연·임박 있음'],['n','없음']]},
  {k:'last',label:'최근 주문일',type:'daterange'},
  DEL_FIELD
];
function custStats(c){const os=DB.orders.filter(o=>o.customerId===c.id&&!isCancel(o));return{n:os.length,total:os.reduce((s,o)=>s+oSales(o),0),profit:os.reduce((s,o)=>s+oSales(o)-oCost(o),0),last:os.map(o=>o.date).sort().slice(-1)[0]||'',open:os.filter(o=>OPEN_STATUSES.includes(o.status)).length,risk:os.filter(o=>['late','soon'].includes(ews(o).level)).length}}
function renderCustomers(){
  const s=SC;
  const rows=delSrc('customers',s.del??'N').map(c=>({...c,...custStats(c)})).filter(c=>
    has(c.name,s.name)&&has(c.phone,s.phone)&&has(c.handle,s.handle)&&(!s.customs||(s.customs==='y'?!!c.customs:!c.customs))&&(!s.channel||c.channel===s.channel)&&
    (!s.open||(s.open==='y'?c.open>0:s.open==='n'?c.open===0:c.risk>0))&&
    (!s.lastFrom||c.last>=s.lastFrom)&&(!s.lastTo||(c.last&&c.last<=s.lastTo)));
  const cols=[
    {k:'name',label:'이름',render:r=>`<b>${esc(r.name)}</b>`},
    {k:'phone',label:'연락처'},
    {k:'channel',label:'채널',cls:'small'},
    {k:'handle',label:'SNS',cls:'small muted'},
    {k:'customs',label:'통관부호',cls:'small mono'},
    {k:'n',label:'구매 건수',n:1},
    {k:'total',label:'누적 구매액',n:1,render:r=>won(r.total)},
    {k:'profit',label:'누적 이익',n:1,render:r=>won(r.profit)},
    {k:'last',label:'최근 주문',render:r=>fmtDate(r.last)},
    {k:'open',label:'진행 중',render:r=>`${r.open?r.open+'건':''} ${r.risk?`<span class="badge b-crit">${r.risk}</span>`:''}`},
    {k:'memo',label:'메모',cls:'small muted clip'}
  ];
  if(s.del!=='N')cols.push(DEL_COL);
  screen('고객','',searchPanel('customers',SC_FIELDS(),SC),
    grid('customers',cols,rows,{sort:'last',dir:-1,multi:1,open:id=>inTrash('customers',id)?trashModal('customers',id):custDetail(id),
      actions:`<button class="sm primary" onclick="custModal()">+ 고객 등록</button><button class="sm" onclick="const id=selected('customers','고객');if(id)custDetail(id)">상세</button><button class="sm danger" onclick="delSelected('customers')">삭제</button>`,
      sums:{n:r=>r.reduce((a,x)=>a+x.n,0),total:r=>won(r.reduce((a,x)=>a+x.total,0)),profit:r=>won(r.reduce((a,x)=>a+x.profit,0))},
      empty:DB.customers.length?'조건에 맞는 고객이 없습니다.':'아직 고객이 없습니다. 수주를 입력하면 자동으로 등록돼요.'}));
  bindGrid('customers');
}
function detailGrid(pairs){return`<dl class="detail">${pairs.map(([k,v])=>`<div><dt>${k}</dt><dd>${v||'<span class="muted">-</span>'}</dd></div>`).join('')}</dl>`}
function custDetail(id){
  const c=cust(id);if(!c)return;const st=custStats(c);
  const os=DB.orders.filter(o=>o.customerId===id).sort((a,b)=>b.date.localeCompare(a.date));
  openModal(`<h2>고객 상세 · ${esc(c.name)} <button onclick="closeModal()">닫기</button></h2>
  ${detailGrid([['이름',esc(c.name)],['연락처',esc(c.phone)],['주 채널',esc(c.channel)],['SNS 아이디',esc(c.handle)],['개인통관고유부호',esc(c.customs)],['주소',esc(c.address)],['등록일',fmtDate(c.createdAt)],['메모',esc(c.memo)]])}
  <div class="mini-kpis"><div><span>구매 건수</span><b>${st.n}건</b></div><div><span>누적 구매액</span><b>${won(st.total)}</b></div><div><span>누적 이익</span><b>${won(st.profit)}</b></div><div><span>진행 중</span><b>${st.open}건</b></div></div>
  <h3>주문 내역 <span class="muted small">행을 ${IS_TOUCH?'누르면':'더블클릭하면'} 수주 상세</span></h3>
  ${os.length?`<div class="grid-wrap short"><table class="grid"><thead><tr><th>주문번호</th><th>주문일</th><th>품목</th><th class="n">판매액</th><th class="n">이익</th><th>진행상황</th><th>납기</th><th>안내</th></tr></thead><tbody>
  ${os.map(o=>`<tr ${IS_TOUCH?'onclick':'ondblclick'}="orderModal('${o.id}')"><td class="small mono">${esc(o.no)}</td><td>${fmtDate(o.date)}</td><td>${esc(oItems(o))}</td><td class="n">${won(oSales(o))}</td><td class="n">${won(oSales(o)-oCost(o))}</td><td><span class="st">${o.status}</span></td><td>${ewsBadge(o)}</td><td>${(o.history||[]).length}회</td></tr>`).join('')}</tbody></table></div>`:'<div class="empty">주문이 없습니다</div>'}
  <div class="foot"><button class="danger" onclick="delCust('${id}')">삭제</button><div class="grow"></div><button onclick="custModal('${id}')">정보 수정</button><button class="primary" onclick="orderModal(null,'${id}')">이 고객으로 수주 입력</button></div>`);
}

/* =================== 품목 조회 =================== */
const SI_DEFAULT=()=>({brand:'',name:'',category:'',sub:'',supplier:'',auto:'',sold:'',pub:'',best:'',group:'Y',del:'N'});
let SI=SI_DEFAULT();
/* 상세분류 조건: 분류를 골랐으면 그 분류의 것만, 아니면 모두 */
const siSubs=cat=>[['','전체'],...new Set(cat?subNames(cat):codeList('category').flatMap(c=>c.subs||[])),['-','정하지 않은 것만']];
function siSubSync(cat,id='items'){const el=$(`#sp_${id} [name=sub]`),was=el.value;el.innerHTML='';siSubs(cat).forEach(o=>el.add(Array.isArray(o)?new Option(o[1],o[0]):new Option(o,o)));el.value=was;if(el.selectedIndex<0)el.value=''}
const SI_FIELDS=()=>[
  {k:'brand',label:'브랜드',list:'dlItemBrands',ph:'등록된 브랜드'},
  {k:'name',label:'품목명'},
  {k:'category',label:'분류',type:'select',on:'siSubSync(this.value)',options:[['','전체'],...codeNames('category',true)]},
  {k:'sub',label:'상세분류',type:'select',options:siSubs(SI.category)},
  {k:'supplier',label:'공급처',type:'select',options:[['','전체'],...codeNames('supplier',true)]},
  {k:'auto',label:'등록 방식',type:'select',options:[['','전체'],['auto','수주에서 자동 등록'],['manual','직접 등록']]},
  {k:'sold',label:'판매 실적',type:'select',options:[['','전체'],['y','판매 있음'],['n','판매 없음']]},
  {k:'pub',label:'고객 공개',type:'select',options:[['','전체'],['Y','공개'],['N','비공개']]},
  {k:'best',label:'베스트',type:'check',text:'베스트만 보기'},
  DEL_FIELD
];
/* 품목마다의 판매 집계를 수주를 한 번만 훑어 만든다 */
function allStats(){const m=new Map();
  DB.orders.forEach(o=>{if(isCancel(o))return;const hit=new Set();o.lines.forEach(l=>{if(!l.itemId)return;let st=m.get(l.itemId);if(!st)m.set(l.itemId,st={qty:0,sales:0,cost:0,orders:0,last:''});
    st.qty+=num(l.qty);st.sales+=lineSales(l);st.cost+=lineCost(l);if(!hit.has(st)){hit.add(st);st.orders++;if(o.date>st.last)st.last=o.date}})});
  return id=>m.get(id)||{qty:0,sales:0,cost:0,orders:0,last:''}}
function itemStats(id){const st={qty:0,sales:0,cost:0,orders:0,last:''};DB.orders.filter(o=>!isCancel(o)).forEach(o=>{let hit=false;o.lines.forEach(l=>{if(l.itemId!==id)return;hit=true;st.qty+=num(l.qty);st.sales+=lineSales(l);st.cost+=lineCost(l)});if(hit){st.orders++;if(o.date>st.last)st.last=o.date}});return st}
/* 품목이 많으면 전체 목록이 무거워서, 처음에는 표를 비워 두고 [조회]를 눌렀을 때만(s.asked) 찾는다. [초기화]를 누르거나 다른 화면에 다녀오면 다시 비운다. */
function renderItems(){
  const s=SI,bi=brandIndex(codeList('brand')),idle=!s.asked;
  if(!idle)loadLikes();
  const stats=idle?null:allStats();
  const found=idle?[]:delSrc('items',s.del??'N').filter(i=>
    brandHas(i.brand,s.brand,bi)&&has(i.name,s.name)&&has(i.category,s.category)&&(!s.sub||(s.sub==='-'?!i.sub:i.sub===s.sub))&&has(i.supplier,s.supplier)&&
    (!s.auto||(s.auto==='auto'?i.auto:!i.auto))&&(!s.pub||(s.pub==='Y')===(i.pub==='Y'))&&(!s.best||i.best==='Y'))
    .map(i=>{const{cost:soldCost,...st}=stats(i.id);return{...i,...st,soldCost}}); // 판매 집계는 찾은 품목만
  const grouped=s.group!=='N',rows=(grouped?groupRows(found):found).filter(i=>!s.sold||(s.sold==='y'?i.qty>0:i.qty===0)); // 같은 상품은 한 줄로(group.js)
  const likes=r=>(r._m||[r]).reduce((a,x)=>a+likeN(x.id),0);
  const cols=[
    {k:'_cart',label:'담기',desc:1,csv:false,val:r=>inCart(r.id)?1:0,render:r=>r.deleted==='Y'?'':cartBtn(r.id)},
    {k:'_photo',label:'사진',desc:1,csv:false,val:r=>(r._m||[r]).some(x=>x.photos?.length)?1:0,render:r=>r._m?groupPics(r._m):`<span class="grid-pic">${thumbBox(r)}</span>`},
    {k:'brand',label:'브랜드'},
    {k:'name',label:'품목명',render:r=>`<b>${esc(r.name)}</b>${r._m?` <span class="gp-tag">${optCount(r._g.items.length)}${r._m.length<r._g.items.length?` 중 ${r._m.length}개`:''}</span>`:optName(r)?` <span class="small muted">${esc(optName(r))}</span>`:''}${r.auto?' <span class="badge b-gray" title="수주 입력 때 자동 등록됨">자동</span>':''}`},
    {k:'category',label:'분류',cls:'small'},
    {k:'sub',label:'상세분류',cls:'small'},
    {k:'pub',label:'고객 공개',val:r=>r._m?r._m.filter(x=>x.pub==='Y').length/r._m.length:r.pub==='Y'?1:0,render:r=>r._m?(n=>n?`<span class="badge b-good">${n<r._m.length?`${n}개 공개`:'모두 공개'}</span>`:'<span class="small muted">비공개</span>')(r._m.filter(x=>x.pub==='Y').length):r.pub==='Y'?`<span class="badge b-good">공개</span>${r.photos?.length?'':' <span class="small muted">사진 없음</span>'}`:'<span class="small muted">비공개</span>',csvVal:r=>r._m?`${r._m.filter(x=>x.pub==='Y').length}/${r._m.length} 공개`:r.pub==='Y'?'공개':'비공개'},
    {k:'best',label:'베스트',desc:1,val:r=>(r._m||[r]).some(x=>x.best==='Y')?1:0,render:r=>(r._m||[r]).some(x=>x.best==='Y')?'<span class="st">베스트</span>':'',csvVal:r=>(r._m||[r]).some(x=>x.best==='Y')?'베스트':''},
    {k:'_like',label:'하트',n:1,desc:1,val:likes,render:r=>LIKES?likes(r).toLocaleString('ko-KR'):'<span class="muted">-</span>',csvVal:r=>LIKES?likes(r):''}, // desc: 제목을 처음 누르면 많은 순
    {k:'supplier',label:'공급처',cls:'small'},
    {k:'cost',label:'기본 원가',n:1,render:r=>r._m?pickCostText(r._m)||won(0):won(r.cost),csvVal:r=>r._m?pickCostText(r._m):r.cost},
    {k:'qty',label:'판매 수량',n:1},
    {k:'sales',label:'누적 판매액',n:1,render:r=>won(r.sales)},
    {k:'_p',label:'누적 이익',n:1,val:r=>r.sales-r.soldCost,render:r=>won(r.sales-r.soldCost),csvVal:r=>r.sales-r.soldCost},
    {k:'last',label:'최근 판매',render:r=>fmtDate(r.last)}
  ];
  if(s.del!=='N')cols.push(DEL_COL);
  screen('품목','',searchPanel('items',SI_FIELDS(),SI),
    grid('items',cols,rows,{sort:'brand',dir:1,multi:1,idle,open:id=>isGid(id)?groupModal(id):inTrash('items',id)?trashModal('items',id):itemDetail(id),
      actions:`${idle?'':`<button class="sm" onclick="groupView()" title="${grouped?'같은 이름의 품목을 하나씩 모두 봅니다':'같은 이름의 품목을 한 줄로 묶어 봅니다'}">${grouped?'하나씩 보기':'같은 상품 묶어 보기'}</button>`}<button class="sm primary" onclick="itemModal()">+ 품목 등록</button><button class="sm" onclick="bulkModal()">폴더째 등록</button><button class="sm" onclick="cartPicks()">선택 담기</button><button class="sm" onclick="const id=selected('items','품목');if(id)GRIDS.items.opt.open(id)">상세</button><button class="sm" onclick="pubModal()" title="선택한 품목을 모두 고객용 사이트에 공개하거나 숨깁니다">고객 공개·숨김</button><button class="sm" onclick="toggleBest()">베스트 지정·해제</button><button class="sm ai-btn" onclick="baModal()" title="브랜드마다 베스트로 올릴 만한 상품을 골라 줍니다">AI 베스트 추천</button><button class="sm" onclick="catModal()" title="선택한 품목이나 조회한 품목 모두의 분류와 상세분류를 한꺼번에 바꿉니다">분류 지정</button><button class="sm" onclick="dupModal()">중복 찾기</button><button class="sm" onclick="tailModal()">이름 끝 괄호 숫자 정리</button><button class="sm danger" onclick="delSelected('items')">${s.del==='Y'?'영구 삭제':'삭제'}</button>`,
      sums:{qty:r=>r.reduce((a,x)=>a+x.qty,0),sales:r=>won(r.reduce((a,x)=>a+x.sales,0)),_p:r=>won(r.reduce((a,x)=>a+x.sales-x.soldCost,0))},
      empty:idle&&DB.items.length?`등록된 품목 <b>${DB.items.length.toLocaleString('ko-KR')}</b>개<br>브랜드나 품목명을 넣고 [조회]를 누르면 여기에 나와요. 조건 없이 [조회]를 누르면 전체가 나와요.`:DB.items.length?'조건에 맞는 품목이 없습니다.':'아직 품목이 없습니다. 직접 등록하거나, 수주를 입력하면 자동으로 등록돼요.'}));
  bindGrid('items');
}
const itemZoom=(id,n)=>{const i=DB.items.find(x=>x.id===id);if(i)photoZoom(i.photos,n,itemLabel(i))};
function itemDetail(id){
  const i=DB.items.find(x=>x.id===id);if(!i)return;const st=itemStats(id),odd=itemOdd(i),oddNames=[...new Set(odd.map(l=>lineNm(l)))];
  const hist=[];DB.orders.forEach(o=>o.lines.forEach(l=>{if(l.itemId===id)hist.push({o,l})}));
  hist.sort((a,b)=>b.o.date.localeCompare(a.o.date));
  openModal(`<h2>품목 상세 · ${esc(itemLabel(i))} <button onclick="closeModal()">닫기</button></h2>
  ${detailGrid([['브랜드',esc(i.brand)],['품목명',esc(i.name)],['옵션 이름',esc(optName(i))],['분류',esc(catText(i))],['공급처',esc(i.supplier)],['기본 원가',won(i.cost)],['등록',[i.createdAt?fmtDate(i.createdAt):'',i.auto?'수주에서 자동 등록':'직접 등록'].filter(Boolean).join(' · ')],['메모',esc(i.memo)],['고객 공개',i.pub==='Y'?'공개':'비공개'],['베스트',i.best==='Y'?'베스트':''],['하트',likeText(id)],['예상 납기',esc(i.lead)],['고객용 설명',esc(i.pubDesc)]])}
  ${i.photos?.length?`<div class="photos">${i.photos.map((p,n)=>`<div class="ph"><button type="button" class="ph-open" onclick="itemZoom('${id}',${n})" aria-label="사진 ${n+1} 크게 보기"><img src="${esc(thumbUrl(p))}" alt="" loading="lazy"></button></div>`).join('')}</div>`:''}
  <div class="mini-kpis"><div><span>판매 수량</span><b>${st.qty}개</b></div><div><span>누적 판매액</span><b>${won(st.sales)}</b></div><div><span>누적 이익</span><b>${won(st.sales-st.cost)}</b></div><div><span>실제 평균 마진</span><b>${pct(st.sales-st.cost,st.sales)}</b></div></div>
  <h3>판매 내역 <span class="muted small">행을 ${IS_TOUCH?'누르면':'더블클릭하면'} 수주 상세</span></h3>
  ${hist.length?`<div class="grid-wrap short"><table class="grid"><thead><tr><th>주문일</th><th>고객</th><th class="n">수량</th><th class="n">원가</th><th class="n">판매가</th><th class="n">이익</th><th>진행상황</th></tr></thead><tbody>
  ${hist.map(({o,l})=>`<tr ${IS_TOUCH?'onclick':'ondblclick'}="orderModal('${o.id}')"><td>${fmtDate(o.date)}</td><td>${esc(custName(o.customerId))}</td><td class="n">${l.qty}</td><td class="n">${won(l.cost)}</td><td class="n">${won(l.price)}</td><td class="n">${won(lineSales(l)-lineCost(l))}</td><td><span class="st">${o.status}</span></td></tr>`).join('')}</tbody></table></div>`:'<div class="empty">아직 판매 내역이 없습니다</div>'}
  ${odd.length?`<div class="row" style="margin-top:14px"><span class="small muted">수주에 다른 이름으로 적힌 곳이 ${odd.length}곳 있어요: ${esc(oddNames.slice(0,3).join(', '))}${oddNames.length>3?` 외 ${oddNames.length-3}개`:''}</span><button class="sm" onclick="fixOdd('${id}')">지금 품목명으로 맞추기</button></div>`:''}
  <div class="foot"><button class="danger" onclick="delItem('${id}')">삭제</button><div class="grow"></div>${i.solo==='Y'?`<button onclick="groupSolo('${id}','N')">같은 상품과 다시 묶기</button>`:groupOf(id).many?`<button onclick="groupModal('${groupOf(id).id}')">${optCount(groupOf(id).items.length)} 보기</button>`:''}<button onclick="itemModal('${id}')">정보 수정</button><button onclick="cartFromDetail('${id}')">${inCart(id)?'담은 목록에서 빼기':'담기'}</button><button class="primary" onclick="itemOrder('${id}')">이 품목으로 수주 등록</button></div>`);
}

/* ---------- 검색 실행·초기화 ---------- */
const SEARCH={orders:{get:()=>SO,reset:()=>{SO=SO_DEFAULT()}},customers:{get:()=>SC,reset:()=>{SC=SC_DEFAULT()}},items:{get:()=>SI,reset:()=>{SI=SI_DEFAULT()}}};
function doSearch(id){const s=SEARCH[id].get();readSearch(id,s);s.asked=true;if(GRIDS[id]){GRIDS[id].picks.clear();GRIDS[id].shown=0}render()}
function resetSearch(id){SEARCH[id].reset();if(GRIDS[id]){GRIDS[id].picks.clear();GRIDS[id].shown=0}render()}

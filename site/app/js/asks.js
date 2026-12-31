/* ================= 상품 문의 =================
   고객용 사이트에서 '문의하기'를 누른 기록을 일별, 제품별로 본다. 서버(setup/14_문의기록_설정.sql)에서 읽기만 하고 우리 자료에는 저장하지 않는다.
   카카오톡으로 실제로 보냈는지는 알 수 없다. 한 사람이 같은 날 같은 상품을 여러 번 눌러도 한 건이다.
   한 번에 여러 상품을 문의하면 문의는 1건이고, 제품별로는 상품마다 1건씩 센다. */
const ASK_CHART=62; // 막대그림에 그리는 날 수. 더 길면 최근 것만 그리고 일별 표에는 모두 나온다
const dayAdd=(s,n)=>{const d=new Date(s+'T00:00:00');d.setDate(d.getDate()+n);return d.getFullYear()+'-'+String(d.getMonth()+1).padStart(2,'0')+'-'+String(d.getDate()).padStart(2,'0')};
const SA_DEFAULT=()=>({dateFrom:dayAdd(todayStr(),-29),dateTo:todayStr(),brand:'',name:'',category:'',sub:'',view:'items',day:''}); // day: 막대를 눌러 고른 날
let SA=SA_DEFAULT(),ASKS=null,ASKS_KEY='',ASKS_AT=0,ASKS_ERR=''; // ASKS: 받은 기록 {since,rows}
const SA_FIELDS=()=>[{k:'date',label:'문의한 날',type:'daterange'},{k:'brand',label:'브랜드',list:'dlItemBrands',ph:'등록된 브랜드'},{k:'name',label:'품목명'},
  {k:'category',label:'분류',type:'select',on:"siSubSync(this.value,'asks')",options:[['','전체'],...codeNames('category',true)]},{k:'sub',label:'상세분류',type:'select',options:siSubs(SA.category)}];
const ASK_VIEWS=[['items','제품별'],['days','일별'],['rows','문의 하나씩']];
SEARCH.asks={get:()=>SA,reset:()=>{SA=SA_DEFAULT();['askItems','askDays','askRows'].forEach(k=>delete GRIDS[k])}};
const askKey=()=>SA.dateFrom+'|'+SA.dateTo;
async function loadAsks(force){ // 같은 기간은 1분 안에 다시 읽지 않는다
  const key=askKey();if(!force&&key===ASKS_KEY&&Date.now()-ASKS_AT<60000)return;
  if(key!==ASKS_KEY)ASKS=null;ASKS_KEY=key;ASKS_AT=Date.now();ASKS_ERR='';
  let data,error;
  if(PREVIEW)data=askSample();
  else try{({data,error}=await SB.rpc('ask_stats',{p_from:SA.dateFrom||null,p_to:SA.dateTo||null}))}catch(e){error=e}
  if(key!==ASKS_KEY)return; // 기다리는 사이 다른 기간을 조회했다
  if(error){ASKS_ERR=error.code==='PGRST202'?'setup':'net';ASKS_AT=0}else ASKS=data;
  if(TAB==='asks'&&!PREVIEW&&!$('#modalBg').classList.contains('on'))drawAsks();
}
const askItem=id=>DB.items.find(i=>i.id===id)||inTrash('items',id);
const ASK_NONE='목록에 없는 제품 문의',ASK_GONE='영구 삭제된 품목';
const askName=id=>{const i=askItem(id);return i?[itemLabel(i),optName(i)].filter(Boolean).join(' '):ASK_GONE};
const askNames=r=>r.i.length?askName(r.i[0])+(r.i.length>1?` 외 ${r.i.length-1}개`:''):ASK_NONE;
/* 브랜드, 품목명, 분류, 상세분류 조건에 맞는 상품만 남긴다. 조건이 있으면 맞는 상품이 하나도 없는 문의는 빠진다 */
function askRows(rows=ASKS.rows){
  if(!SA.brand&&!SA.name&&!SA.category&&!SA.sub)return rows;
  const bi=brandIndex(codeList('brand')),memo=new Map();
  const ok=id=>{if(!memo.has(id)){const i=askItem(id);memo.set(id,!!i&&brandHas(i.brand,SA.brand,bi)&&has(i.name,SA.name)&&has(i.category,SA.category)&&(!SA.sub||(SA.sub==='-'?!i.sub:i.sub===SA.sub)))}return memo.get(id)};
  return rows.map(r=>({...r,i:r.i.filter(ok)})).filter(r=>r.i.length);
}
/* 제품마다 문의 수, 문의한 사람 수, 마지막으로 문의한 날. 많이 문의한 것부터 */
function askByItem(rows){
  const m=new Map();
  rows.forEach(r=>(r.i.length?r.i:['']).forEach(id=>{
    let x=m.get(id);if(!x){const i=askItem(id);m.set(id,x={id:id||'none',_i:i,brand:i?.brand||'',name:id?i?.name||ASK_GONE:ASK_NONE,category:i?catText(i):'',n:0,who:new Set(),last:''})}
    x.n++;x.who.add(r.v);const at=r.d+' '+r.t;if(at>x.last)x.last=at;
  }));
  return[...m.values()].sort((a,b)=>b.n-a.n||b.last.localeCompare(a.last));
}
const askDate=d=>`${fmtDate(d)} (${'일월화수목금토'[new Date(d+'T00:00:00').getDay()]})`;
function askChart(rows){
  const n=new Map();rows.forEach(r=>n.set(r.d,(n.get(r.d)||0)+1));
  const to=SA.dateTo&&SA.dateTo<todayStr()?SA.dateTo:todayStr(),first=[SA.dateFrom,ASKS.since||to].sort().pop(),from=SA.dateFrom&&dayAdd(to,1-ASK_CHART)<=SA.dateFrom?SA.dateFrom:[first,dayAdd(to,1-ASK_CHART)].sort().pop();
  const days=[];for(let d=from;d<=to;d=dayAdd(d,1))days.push(d);
  const max=niceMax(Math.max(4,...days.map(d=>n.get(d)||0))),H=150;
  if(!days.length)return'';
  const cut=days.length===ASK_CHART&&(!SA.dateFrom||SA.dateFrom<from);
  return`<div class="card dcard"><div class="dcard-h"><h3>일별 문의 건수</h3><span class="muted small">${cut?`최근 ${ASK_CHART}일만 그렸어요. 그 전은 일별 표에서 볼 수 있어요`:'막대를 누르면 그날 문의한 제품이 나와요'}</span></div>
  <div class="ask-mc"><div class="mc" style="--n:${days.length}">${days.map((d,i)=>{const v=n.get(d)||0,on=SA.day===d;
    return`<div class="mc-col ${on?'on':SA.day?'dim':''}" aria-pressed="${on}" aria-label="${krDate(d)} 문의 ${v}건" ${dk(`<b>${krDate(d)}</b><br>문의 ${v.toLocaleString('ko-KR')}건`,()=>askPop(d))}><div class="mc-bars" style="height:${H+22}px"><div class="mc-val">${v||''}</div><i class="mc-cur" style="height:${v/max*H}px"></i></div><div class="mc-x">${+d.slice(8)}${i===0||d.endsWith('-01')?`<small>${+d.slice(5,7)}월</small>`:''}</div></div>`}).join('')}</div></div></div>`;
}
function askDay(d){SA.day=SA.day===d?'':d;if(SA.day&&SA.view==='days')SA.view='items';drawAsks()}
/* 막대를 누르면 그날 문의한 제품을 창으로 보인다. 창을 닫아도 아래 표는 그날 것으로 남는다 */
function askPop(d){if(SA.day!==d)askDay(d);delete GRIDS.askPop;drawAskPop()}
function drawAskPop(){
  const d=SA.day,rows=askRows().filter(r=>r.d===d),items=askByItem(rows),N=x=>x.toLocaleString('ko-KR');
  items.forEach(x=>x.at=rows.filter(r=>r.i.length?r.i.includes(x.id):x.id==='none').map(r=>r.t).sort().join(', '));
  openModal(`<h2 class="drill-h"><span>${krDate(d)} 문의한 제품<small>문의 ${N(rows.length)}건 · 문의한 사람 ${N(new Set(rows.map(r=>r.v)).size)}명</small></span><button onclick="closeModal()">닫기</button></h2>
  <div class="drill-grid">${grid('askPop',[ASK_PIC,{k:'brand',label:'브랜드'},ASK_ITEM,{k:'category',label:'분류',cls:'small'},{k:'n',label:'문의 건수',n:1,desc:1,render:r=>`<b>${N(r.n)}</b>`},{k:'at',label:'문의한 시각'}],items,
    {sort:'n',dir:-1,open:askOpen,rerender:drawAskPop,empty:'이날은 문의가 없어요.'})}</div>`);
  $('#modal').classList.add('wide');bindGrid('askPop');
}
function askView(v){SA.view=v;if(v==='days')SA.day='';drawAsks()}
function askOpen(id){if(DB.items.some(i=>i.id===id))itemDetail(id);else if(inTrash('items',id))trashModal('items',id);else toast(id==='none'?'제품을 고르지 않고 남긴 문의예요':'영구 삭제된 품목이라 볼 수 없어요')}
function askRowModal(id){
  const r=ASKS.rows.find(x=>String(x.id)===id);if(!r)return;
  if(r.i.length===1)return askOpen(r.i[0]);
  if(!r.i.length)return askOpen('none');
  openModal(`<h2>${askDate(r.d)} ${esc(r.t)} 문의 <button onclick="closeModal()">닫기</button></h2>
  <p style="margin-top:0">상품 <b>${r.i.length}개</b>를 한 번에 문의했어요.</p><div class="ask-list">${r.i.map(x=>`<button onclick="askOpen('${esc(x)}')"><span class="grid-pic">${thumbBox(askItem(x))}</span>${esc(askName(x))}</button>`).join('')}</div>
  <div class="foot"><button onclick="closeModal()">닫기</button></div>`);
}
const ASK_PIC={k:'_photo',label:'사진',csv:false,w:'64px',val:r=>r._i?.photos?.length?1:0,render:r=>`<span class="grid-pic">${thumbBox(r._i)}</span>`};
const ASK_ITEM={k:'name',label:'품목명',render:r=>`<b>${esc(r.name)}</b>${r._i&&optName(r._i)?` <span class="small muted">${esc(optName(r._i))}</span>`:''}${r._i?.deleted==='Y'?' <span class="badge b-gray">삭제됨</span>':''}`,csvVal:r=>[r.name,r._i&&optName(r._i)].filter(Boolean).join(' ')};
function renderAsks(){loadAsks();drawAsks()}
function drawAsks(){
  const wrap=document.querySelector('.ask-mc'),keep=wrap?.scrollLeft;
  const top=`<div class="toolbar"><h2>상품 문의</h2><span class="muted small">고객용 사이트에서 문의하기를 누른 기록</span>${ASKS?.since?'<div class="grow"></div><button class="ai-btn" onclick="aiBrief(\'asks\')">AI 브리핑</button>':''}</div>${searchPanel('asks',SA_FIELDS(),SA)}`;
  const note=t=>{$('#main').innerHTML=`${top}<div class="card"><div class="empty">${t}</div></div>`};
  if(!ASKS)return note(ASKS_ERR==='setup'?'아직 문의 기록이 켜지지 않았어요. 문의 기록 설정을 Supabase에서 한 번 실행하면 그때부터 쌓여요.':ASKS_ERR?'문의 기록을 불러오지 못했어요. <button class="sm" onclick="loadAsks(true);drawAsks()">다시 시도</button>':'불러오는 중이에요.');
  if(!ASKS.since)return note('아직 문의가 없어요. 고객이 문의하기를 누르면 여기에 나와요.');
  DCH={};DCN=0;hideTip();
  const all=askRows(),rows=SA.day?all.filter(r=>r.d===SA.day):all,items=askByItem(rows),N=x=>x.toLocaleString('ko-KR');
  const t=todayStr(),inToday=(!SA.dateFrom||SA.dateFrom<=t)&&(!SA.dateTo||SA.dateTo>=t);
  const kpi=(l,v,u,s)=>`<div class="kpi"><div class="l">${l}</div><div class="v">${v}<small>${u}</small></div><div class="s">${s}</div></div>`;
  const kinds=askByItem(all).filter(x=>x.id!=='none');
  const kpis=`<div class="kpis sm">${kpi('오늘 문의',inToday?N(all.filter(r=>r.d===t).length):'-',inToday?'건':'',inToday?krDate(t):'조회 기간에 오늘이 없어요')}${kpi('조회 기간 문의',N(all.length),'건',`문의한 사람 ${N(new Set(all.map(r=>r.v)).size)}명`)}${kpi('문의한 제품',N(kinds.length),'개',kinds[0]?`가장 많이: ${esc([kinds[0].brand,kinds[0].name].filter(Boolean).join(' '))} ${N(kinds[0].n)}건`:'')}</div>`;
  const seg=`<div class="row ask-seg"><div class="seg">${ASK_VIEWS.map(([k,l])=>`<button class="${SA.view===k?'on':''}" aria-pressed="${SA.view===k}" onclick="askView('${k}')">${l}</button>`).join('')}</div>${SA.day?`<span class="small"><b>${krDate(SA.day)}</b> 문의만 보는 중</span><button class="sm" onclick="askDay('${SA.day}')">전체 기간 보기</button>`:''}</div>`;
  let id,table;
  if(SA.view==='items'){
    id='askItems';
    table=grid(id,[ASK_PIC,{k:'brand',label:'브랜드'},
      ASK_ITEM,
      {k:'category',label:'분류',cls:'small'},{k:'n',label:'문의 건수',n:1,desc:1,render:r=>`<b>${N(r.n)}</b>`},{k:'who',label:'문의한 사람',n:1,desc:1,val:r=>r.who.size,render:r=>N(r.who.size)},
      {k:'last',label:'마지막 문의',desc:1,render:r=>`${askDate(r.last.slice(0,10))} ${r.last.slice(11)}`}],items,{sort:'n',dir:-1,open:askOpen,empty:'조건에 맞는 문의가 없어요.'});
  }else if(SA.view==='days'){
    id='askDays';
    const m=new Map();rows.forEach(r=>m.has(r.d)?m.get(r.d).push(r):m.set(r.d,[r]));
    const days=[...m].map(([d,l])=>{const b=askByItem(l).filter(x=>x.id!=='none');return{id:d,n:l.length,who:new Set(l.map(r=>r.v)).size,kinds:b.length,top:b.slice(0,3).map(x=>`${[x.brand,x.name].filter(Boolean).join(' ')} ${x.n}건`).join(', ')}});
    table=grid(id,[{k:'id',label:'날짜',desc:1,render:r=>askDate(r.id)},{k:'n',label:'문의 건수',n:1,desc:1,render:r=>`<b>${N(r.n)}</b>`},{k:'who',label:'문의한 사람',n:1,desc:1},{k:'kinds',label:'문의한 제품',n:1,desc:1,render:r=>N(r.kinds)+'개',csvVal:r=>r.kinds},{k:'top',label:'많이 문의한 제품'}],days,
      {sort:'id',dir:-1,open:askPop,sums:{n:r=>N(r.reduce((a,x)=>a+x.n,0))},empty:'조건에 맞는 문의가 없어요.'});
  }else{
    id='askRows';
    const l=rows.map(r=>({id:String(r.id),at:r.d+' '+r.t,_i:askItem(r.i[0]),names:askNames(r),all:r.i.map(askName).join(', ')||ASK_NONE,k:r.i.length}));
    table=grid(id,[{k:'at',label:'문의한 때',desc:1,render:r=>`${askDate(r.at.slice(0,10))} ${r.at.slice(11)}`},ASK_PIC,{k:'names',label:'제품',render:r=>`<b>${esc(r.names)}</b>`,csvVal:r=>r.all},{k:'k',label:'제품 수',n:1,desc:1}],l,{sort:'at',dir:-1,open:askRowModal,empty:'조건에 맞는 문의가 없어요.'});
  }
  $('#main').innerHTML=`<div id="askRoot">${top}${kpis}${askChart(all)}<div class="card grid-card">${seg}${table}</div>
  <div class="hint">${fmtDate(ASKS.since)}부터 기록했어요. 문의하기 버튼을 누른 것을 세며, 카카오톡으로 실제로 보냈는지는 알 수 없어요. 한 사람이 같은 날 같은 제품을 여러 번 눌러도 1건이에요. 여러 제품을 한 번에 문의하면 문의는 1건, 제품별로는 각각 1건으로 세요.</div></div>`;
  bindDash('askRoot');bindGrid(id);
  const w=document.querySelector('.ask-mc');if(w)w.scrollLeft=keep??w.scrollWidth;
}
/* AI 브리핑에 보낼 집계. 조회조건에 맞는 문의만 담고, 문의한 사람은 몇 명인지만 보낸다(번호도 보내지 않는다).
   바로 앞의 같은 길이 기간을 함께 읽어 견준다. 그 기간에 기록이 다 있지 않으면 견주지 않는다고 적는다. */
async function asksPayload(){
  const t=todayStr(),since=ASKS.since,to=SA.dateTo&&SA.dateTo<t?SA.dateTo:t,from=[SA.dateFrom||since,since].sort()[1],n=daysBetween(from,to)+1,pFrom=dayAdd(from,-n),pTo=dayAdd(from,-1);
  const rows=askRows();let before=null; // 기다리는 사이 화면의 조건이 바뀌어도 섞이지 않게 먼저 뽑는다
  if(n>0&&since<=pFrom){
    const r=PREVIEW?{data:askSample(pFrom,pTo)}:await SB.rpc('ask_stats',{p_from:pFrom,p_to:pTo}).then(x=>x,()=>({}));
    if(r.data)before=askRows(r.data.rows);
  }
  const people=l=>new Set(l.map(r=>r.v)).size,items=askByItem(rows),real=items.filter(x=>x._i),was=before&&new Map(askByItem(before).map(x=>[x.id,x.n]));
  const total=l=>({문의:l.length,문의한사람:people(l),문의한제품수:askByItem(l).filter(x=>x.id!=='none').length,목록에없는제품문의:l.filter(r=>!r.i.length).length});
  const count=(l,f)=>{const m={};l.forEach(x=>{const k=f(x);m[k]=(m[k]||0)+1});return m};
  // 여러 상품을 한 번에 문의해도 브랜드와 분류마다 한 건으로 센다
  const by=f=>Object.entries(count(rows.flatMap(r=>[...new Set(r.i.map(askItem).filter(Boolean).map(f))]),x=>x)).sort((a,b)=>b[1]-a[1]).slice(0,10).map(([이름,문의])=>({이름,문의}));
  const sold=new Map();DB.orders.filter(o=>!isCancel(o)&&o.date>=from&&o.date<=to).forEach(o=>o.lines.forEach(l=>{if(l.itemId)sold.set(l.itemId,(sold.get(l.itemId)||0)+num(l.qty||1))}));
  const day=count(rows,r=>r.d),days=[];for(let d=[from,dayAdd(to,1-ASK_CHART)].sort()[1];d<=to;d=dayAdd(d,1))days.push({날짜:d,문의:day[d]||0});
  return{화면:'상품 문의',
    안내:"이 자료는 대시보드의 매출이 아니라, 고객이 고객용 사이트에서 '문의하기'를 누른 기록의 집계입니다. 어떤 제품에 관심이 몰리는지, 날짜별 흐름, 문의는 많은데 같은 기간 판매가 없는 제품, 목록에 없는 제품 문의를 중심으로 브리핑하세요. 문의와 판매는 서로 연결된 자료가 아니므로 전환율을 계산하거나 문의한 사람이 샀다고 말하지 마세요. 실제로 카카오톡을 보냈는지는 알 수 없습니다. 건수가 적으면 단정하지 마세요. actions는 재고·공급처 확인, 광고할 제품 고르기, 베스트 지정, 답변 준비처럼 문의에 맞는 일로 쓰세요.",
    오늘:t,조회조건:{기간:`${from} ~ ${to} (${n}일)`,브랜드:SA.brand||'전체',품목명:SA.name||'전체',분류:SA.category||'전체',상세분류:SA.sub==='-'?'정하지 않은 것':SA.sub||'전체'},기록시작일:since,
    합계:total(rows),오늘문의:from<=t&&to===t?day[t]||0:'조회 기간에 오늘이 없음',
    직전기간합계:before?{기간:`${pFrom} ~ ${pTo}`,...total(before)}:'기록이 부족해 견줄 수 없음',
    일별:days,요일별:count(rows,r=>'일월화수목금토'[new Date(r.d+'T00:00:00').getDay()]),시간대별:count(rows,r=>+r.t.slice(0,2)<12?'오전':+r.t.slice(0,2)<18?'오후':'저녁'),
    많이문의한제품:real.slice(0,15).map(x=>({이름:askName(x.id),분류:x.category,문의:x.n,문의한사람:x.who.size,...(was?{직전기간문의:was.get(x.id)||0}:{}),같은기간판매수량:sold.get(x.id)||0,지금고객공개:x._i.pub==='Y'&&x._i.deleted!=='Y'?'공개':'비공개',베스트:x._i.best==='Y'?'예':'아니오'})),
    브랜드별:by(i=>i.brand||'(브랜드 없음)'),분류별:by(i=>catText(i)||'(분류 없음)')};
}
/* 미리보기용 지어낸 기록 */
function askSample(from=SA.dateFrom,to=SA.dateTo){
  let s=7;const rnd=()=>(s=s*16807%2147483647)/2147483647,ids=[...DB.items].sort((a,b)=>!!b.photos?.length-!!a.photos?.length).map(i=>i.id),rows=[],since=dayAdd(todayStr(),-40);let id=0;
  for(let d=since;d<=todayStr();d=dayAdd(d,1)){
    const wk=[0,6].includes(new Date(d+'T00:00:00').getDay());let l=[];
    for(let k=d===todayStr()?4:Math.floor(rnd()*(wk?9:6));k>0;k--){
      const many=rnd()<.2?2+Math.floor(rnd()*3):1,i=rnd()<.06?[]:[...new Set(Array.from({length:many},()=>ids[Math.floor(rnd()**2*ids.length)]))];
      l.push({d,t:String(9+Math.floor(rnd()*14)).padStart(2,'0')+':'+String(Math.floor(rnd()*60)).padStart(2,'0'),i,v:1+Math.floor(rnd()*70)});
    }
    l.sort((a,b)=>a.t.localeCompare(b.t)).forEach(r=>rows.unshift({id:++id,...r}));
  }
  return{since,rows:rows.filter(r=>(!from||r.d>=from)&&(!to||r.d<=to))};
}

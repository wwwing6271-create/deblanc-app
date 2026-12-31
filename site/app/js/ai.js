/* ================= AI 브리핑 =================
   - 대시보드·납기 EWS·상품 문의의 [AI 브리핑] 버튼 → 오른쪽 패널에 Gemini 분석을 보여준다.
   - 키는 사이트에 없다. Supabase Edge Function(ai-brief)이 서버에서 Gemini를 부른다.
   - 보내는 자료는 집계 숫자뿐: 고객 이름·연락처·주소·SNS 아이디는 보내지 않는다(고객은 '고객1'처럼 번호로).
*/
let AI_CACHE={};
const AI_FN='rapid-task'; // Supabase에 올린 Edge Function 이름(slug)
const aiR=v=>Math.round(v||0);
function aiAgg(a){return{판매액:aiR(a.sales),원가:aiR(a.cost),이익:aiR(a.profit),마진율:a.sales?+(a.profit/a.sales*100).toFixed(1):0,주문건수:a.count,구매고객수:a.cust}}
function aiTop(groups,n=8,anon){return[...groups].sort((a,b)=>b.sales-a.sales).slice(0,n).map((g,i)=>({이름:anon?`고객${i+1}`:g.name,판매액:aiR(g.sales),이익:aiR(g.profit),주문:g.count}))}

function dashPayload(){
  const months=dsMonths();const from=months[0],to=months[months.length-1];
  const cur=dsLines(from,to),prev=dsLines(ymAdd(from,-12),ymAdd(to,-12));
  const first={};DB.orders.filter(o=>!isCancel(o)).forEach(o=>{if(!first[o.customerId]||o.date<first[o.customerId])first[o.customerId]=o.date});
  const newC=new Set(cur.filter(x=>(first[x.customerId]||'').slice(0,7)===x.month).map(x=>x.customerId)).size;
  const open=DB.orders.filter(o=>OPEN_STATUSES.includes(o.status));const lv=k=>open.filter(o=>ews(o).level===k).length;
  return{
    오늘:todayStr(),보고있는보기:(DS_VIEWS.find(v=>v[0]===DS.view)||[])[1],
    조회조건:{기간:`${from} ~ ${to}`,판매채널:DS.channel||'전체',배송구분:DS.ship||'전체',공급처:DS.supplier||'전체',브랜드:DS.brand||'전체',기준:METRICS[DS.metric].label},
    합계:aiAgg(agg(cur)),직전동기간합계:aiAgg(agg(prev)),
    월별:months.map(m=>{const a=agg(cur.filter(x=>x.month===m)),p=agg(prev.filter(x=>x.month===ymAdd(m,-12)));const f=costSum(m);return{월:m,판매액:aiR(a.sales),이익:aiR(a.profit),고정비:aiR(f),영업이익:aiR(a.profit-f),주문:a.count,작년같은달판매액:aiR(p.sales)}}),
    손익:(()=>{const a=agg(cur),f=months.reduce((s,m)=>s+costSum(m),0);const cat={};pnlCostEntries(months).forEach(x=>{cat[x.category]=(cat[x.category]||0)+x.amount});return{설명:'이익=판매액-상품원가(매출총이익), 영업이익=매출총이익-고정비. 고정비는 조회조건과 상관없는 전체 비용',고정비합계:aiR(f),영업이익:aiR(a.profit-f),영업이익률:a.sales?+((a.profit-f)/a.sales*100).toFixed(1):0,고정비분류별:Object.fromEntries(Object.entries(cat).map(([k,v])=>[k,aiR(v)]))}})(),
    판매채널별:aiTop(groupBy(cur,'channel')),배송구분별:aiTop(groupBy(cur,'ship')),결제상태별:aiTop(groupBy(cur,'pay')),
    브랜드별:aiTop(groupBy(cur,'brand')),품목별:aiTop(groupBy(cur,'item'),10),공급처별:aiTop(groupBy(cur,'supplier')),분류별:aiTop(groupBy(cur,'category')),
    고객:{구매고객:agg(cur).cust,첫구매고객:newC,상위고객:aiTop(groupBy(cur,'customerId'),5,true)},
    진행중주문:{전체:open.length,지연:lv('late'),임박:lv('soon'),납기미정:lv('nodate'),임박기준일:num(DB.settings.warnDays)}
  };
}
function ewsPayload(){
  const open=DB.orders.filter(o=>OPEN_STATUSES.includes(o.status));const t=todayStr();
  const cnt=f=>open.filter(f).length;const L=o=>ews(o).level;
  const sup=o=>[...new Set(o.lines.map(l=>l.supplier||'(공급처 없음)'))].join(', ');
  const by=(keyf)=>{const g={};open.forEach(o=>{const k=keyf(o);const r=g[k]||(g[k]={지연:0,임박:0,여유:0,납기미정:0,금액:0});r[{late:'지연',soon:'임박',ok:'여유',nodate:'납기미정'}[L(o)]]++;r.금액+=aiR(oSales(o))});return g};
  const risk=open.filter(o=>['late','soon','nodate'].includes(L(o))).sort((a,b)=>(ewsDue(a)||'9').localeCompare(ewsDue(b)||'9')).slice(0,20).map(o=>{const lc=lastContact(o);const due=ewsDue(o);return{
    품목:o.lines.map(itemLabel).join(', '),공급처:sup(o),진행상황:o.status,배송구분:o.ship||'',경보:{late:'지연',soon:'임박',nodate:'납기 미정'}[L(o)],
    납기까지남은일:due?daysBetween(t,due):null,약속대비밀린일:ewsSlip(o)||0,마지막안내후경과일:lc?daysBetween(lc.at.slice(0,10),t):null,안내횟수:(o.history||[]).length,판매액:aiR(oSales(o)),주문후경과일:daysBetween(o.date,t)}});
  return{오늘:t,임박기준일:num(DB.settings.warnDays),
    건수:{진행중:open.length,지연:cnt(o=>L(o)==='late'),임박:cnt(o=>L(o)==='soon'),안내필요:cnt(ewsNeed),납기밀림:cnt(o=>ewsSlip(o)>0),납기미정:cnt(o=>L(o)==='nodate'),여유:cnt(o=>L(o)==='ok')},
    진행상황별:by(o=>o.status),공급처별:by(sup),위험주문:risk};
}

/* ---------- 패널 ---------- */
function aiPanelShell(kind){
  let p=$('#aiPanel');
  if(!p){p=document.createElement('aside');p.id='aiPanel';p.className='ai-panel';document.body.appendChild(p);
    const bg=document.createElement('div');bg.id='aiBg';bg.className='ai-bg';bg.onclick=closeAI;document.body.appendChild(bg)}
  const title={ews:'납기 EWS',asks:'상품 문의'}[kind]||'대시보드';
  const sub=kind==='asks'?`${SA.dateFrom||'처음'} ~ ${SA.dateTo||'오늘'}`:kind==='ews'?`진행 중인 주문 기준 · ${todayStr()}`:`${(DS_VIEWS.find(v=>v[0]===DS.view)||[])[1]} · ${DS.from} ~ ${DS.to}`;
  p.innerHTML=`<div class="ai-top"><div><span class="ai-chip">AI 브리핑</span><h3>${title}</h3><div class="muted small">${esc(sub)}</div></div>
    <div class="ai-btns"><button class="sm" title="다시 분석" onclick="aiBrief('${kind}',true)">다시 분석</button><button class="sm" onclick="closeAI()">닫기</button></div></div>
    <div class="ai-body" id="aiBody"></div>`;
  document.body.classList.add('ai-open');
  return p;
}
function closeAI(){document.body.classList.remove('ai-open')}
document.addEventListener('keydown',e=>{if(e.key==='Escape')closeAI()});

function aiStats(kind,d){
  const box=(l,v,s='')=>`<div><span>${l}</span><b>${v}</b>${s?`<em>${s}</em>`:''}</div>`;
  if(kind==='ews'){const c=d.건수;return`<div class="ai-stats">${box('지연',c.지연+'건')}${box('임박',c.임박+'건',`${d.임박기준일}일 안`)}${box('안내 필요',c.안내필요+'건')}${box('진행 중',c.진행중+'건')}</div>`}
  if(kind==='asks'){const c=d.합계,p=d.직전기간합계,top=d.많이문의한제품[0];return`<div class="ai-stats">${box('문의',c.문의+'건',p.기간?`직전 같은 기간 ${p.문의}건`:'')}${box('문의한 사람',c.문의한사람+'명')}${box('문의한 제품',c.문의한제품수+'개',top?`가장 많이: ${esc(top.이름)}`:'')}${box('목록에 없는 제품',c.목록에없는제품문의+'건')}</div>`}
  const a=d.합계,p=d.직전동기간합계;const dl=(x,y)=>y?`${x>=y?'+':''}${((x-y)/Math.abs(y)*100).toFixed(1)}%`:'-';
  return`<div class="ai-stats">${box('판매액',wonShort(a.판매액),`직전 동기간 대비 ${dl(a.판매액,p.판매액)}`)}${box('이익',wonShort(a.이익),`마진 ${a.마진율}%`)}${box('주문',a.주문건수+'건',`직전 ${p.주문건수}건`)}${box('진행 중 지연',d.진행중주문.지연+'건',`임박 ${d.진행중주문.임박}건`)}</div>`;
}
function aiResultHtml(r,note){
  return`<div class="ai-card"><div class="ai-title">${esc(r.title)}</div>
    <ul>${(r.summary||[]).map(x=>`<li>${esc(x)}</li>`).join('')}</ul>
    ${(r.actions||[]).length?`<div class="ai-sub">이번에 할 일</div><ul>${r.actions.map(x=>`<li>${esc(x)}</li>`).join('')}</ul>`:''}
    <div class="ai-foot">${note||''}고객 이름·연락처는 AI에 보내지 않아요. AI 분석이라 틀릴 수 있으니 중요한 판단은 숫자를 함께 확인해 주세요.${r.model?` · ${esc(r.model)}`:''}</div></div>`;
}
function aiSample(kind,d){
  if(kind==='ews'){const c=d.건수;return{title:`지연 ${c.지연}건과 안내 필요 ${c.안내필요}건부터 챙겨야 해요`,summary:[`진행 중인 주문 ${c.진행중}건 중 지연이 ${c.지연}건, ${d.임박기준일}일 안에 납기가 오는 주문이 ${c.임박}건이에요.`,`예상 납기가 약속보다 늦어진 주문이 ${c.납기밀림}건 있어요.`,`납기를 정하지 않은 주문이 ${c.납기미정}건이라 일정 관리가 어려워요.`],actions:['지연 주문 고객에게 오늘 진행상황과 새 예상 납기를 안내하세요.','납기 미정 주문은 공급처에 도착 예정일을 확인해 넣어 주세요.']}}
  if(kind==='asks'){const c=d.합계,[x,y]=d.많이문의한제품,no=d.많이문의한제품.filter(x=>!x.같은기간판매수량).slice(0,2).map(x=>x.이름);return{title:`문의 ${c.문의}건 중 ${x?.이름||'-'}에 관심이 가장 많아요`,summary:[`${c.문의한사람}명이 제품 ${c.문의한제품수}개를 문의했어요.`,x?`${x.이름} ${x.문의}건${y?`, ${y.이름} ${y.문의}건`:''} 순으로 많아요.`:'',no.length?`${no.join(', ')}은 문의가 있었지만 같은 기간 판매 기록이 없어요.`:'',`목록에 없는 제품을 찾는 문의도 ${c.목록에없는제품문의}건 있었어요.`].filter(Boolean),actions:['문의가 많은 제품은 공급처에 재고와 납기를 먼저 확인해 두세요.','관심이 몰린 제품을 베스트로 지정하거나 광고에 올려 보세요.']}}
  const a=d.합계;return{title:`이 기간 판매액은 ${wonShort(a.판매액)}, 마진은 ${a.마진율}%예요`,summary:[`주문 ${a.주문건수}건, 구매 고객 ${a.구매고객수}명이에요.`,`판매액이 가장 큰 브랜드는 ${d.브랜드별[0]?.이름||'-'}이에요.`,`판매 채널은 ${d.판매채널별[0]?.이름||'-'} 비중이 가장 커요.`],actions:['마진이 낮은 품목의 판매가를 점검해 보세요.','지연·임박 주문은 납기 EWS에서 먼저 안내하세요.']};
}
async function aiBrief(kind,force){
  hideTip();
  aiPanelShell(kind);
  const wait=`<div class="ai-card loading"><div class="ai-title">분석하는 중이에요…</div><div class="sk"></div><div class="sk"></div><div class="sk short"></div></div>`,box=$('#aiBody');
  let d;
  if(kind==='asks'){box.innerHTML=wait;d=await asksPayload();if($('#aiBody')!==box)return;
    if(!d.합계.문의){box.innerHTML='<div class="ai-card"><div class="ai-title">조회한 조건에 맞는 문의가 없어 분석할 것이 없어요.</div></div>';return}}
  else d=kind==='ews'?ewsPayload():dashPayload();
  const key=kind+JSON.stringify(d);
  const body=$('#aiBody');
  const stats=aiStats(kind,d);
  if(PREVIEW){body.innerHTML=aiResultHtml(aiSample(kind,d),'<b>미리보기용 예시 문장이에요.</b> 실제 사이트에서는 Gemini가 분석해요. ')+stats;return}
  if(!force&&AI_CACHE[key]){body.innerHTML=aiResultHtml(AI_CACHE[key])+stats;return}
  body.innerHTML=wait+stats;
  // 서버 기능은 dash와 ews만 안다. 상품 문의는 dash로 보내고, 무슨 자료인지는 자료 안의 '안내'에 적는다(서버에 다시 붙여넣지 않아도 되게)
  try{
    const{data:{session}}=await SB.auth.getSession();
    if(!session){sessionExpired();return}
    const res=await fetch(`${CONFIG.SUPABASE_URL}/functions/v1/${AI_FN}`,{method:'POST',headers:{'Content-Type':'application/json',apikey:CONFIG.SUPABASE_KEY,Authorization:'Bearer '+session.access_token},body:JSON.stringify({kind:kind==='asks'?'dash':kind,data:d})});
    const r=await res.json().catch(()=>({}));
    if(!res.ok)throw Object.assign(new Error(r.error||r.msg||r.message||String(res.status)),{status:res.status,detail:r.message||''});
    AI_CACHE[key]=r;
    if($('#aiBody')===body)body.innerHTML=aiResultHtml(r)+stats;
  }catch(e){
    const m=e.status===404?'AI 브리핑 설정이 아직 안 되어 있어요. (Supabase에 rapid-task 기능이 있는지 확인해 주세요)':
      e.message==='no_key'?'Gemini 키가 아직 등록되지 않았어요. (Supabase의 Edge Function Secrets에 GEMINI_API_KEY)':
      e.message==='gemini'?`Gemini 호출이 실패했어요. ${esc(e.detail||'')}`:
      e.status===401?'로그인 확인에 실패했어요. 다시 로그인하거나, rapid-task 기능의 Verify JWT 설정을 꺼 주세요.':
      e.status===403?'관리자 2단계 인증 상태에서만 쓸 수 있어요.':`분석을 가져오지 못했어요. (${esc(e.message)})`;
    body.innerHTML=`<div class="ai-card err"><div class="ai-title">${m}</div><button class="sm" onclick="aiBrief('${kind}',true)">다시 시도</button></div>${stats}`;
  }
}

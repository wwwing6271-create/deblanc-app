/* ================= 배송조회 ================= */
let SF='all';
function renderShip(){
  if(PREVIEW)DB.orders.forEach(o=>{if(o.invoice&&!o.clear&&!isDomestic(o))o.clear={...clearPreview(o.invoice),checked:'예시'};autoStatus(o)});
  let list=DB.orders.filter(o=>!isCancel(o));const T=o=>stType(o.status);
  if(SF==='need')list=list.filter(o=>o.invoice&&T(o)!=='delivered'||T(o)==='ready');
  else if(SF==='shipping')list=list.filter(o=>o.invoice&&T(o)!=='delivered');
  else if(SF==='done')list=list.filter(o=>T(o)==='delivered');
  else list=list.filter(o=>o.invoice||['ready','shipped','delivered'].includes(T(o)));
  list.sort((a,b)=>(b.shippedAt||b.date).localeCompare(a.shippedAt||a.date));
  const hasKey=!!DB.settings.trackerKey;
  $('#main').innerHTML=`<div class="toolbar"><h2 style="margin:0">배송조회</h2><div class="grow"></div>
   <select onchange="SF=this.value;renderShip()">${[['need','배송 중 + 발송 대기'],['shipping','배송 중'],['done','배송완료'],['all','전체']].map(([k,v])=>`<option value="${k}" ${SF===k?'selected':''}>${v}</option>`).join('')}</select>
   <button onclick="shipSync(true)" ${SYNC.busy?'disabled':''}>지금 새로고침</button></div>
  <div class="small muted" style="margin:-14px 0 18px" id="syncNote">${syncNote()}</div>
  ${hasKey?'':`<div class="card small">지금은 택배사 버튼을 누르면 해당 택배사 조회 페이지가 송장번호로 바로 열려요. 배송상태까지 <b>자동으로 불러오려면</b> 설정에서 스마트택배 API 키를 넣어주세요. <a href="#" onclick="go('settings');return false">설정으로</a></div>`}
  <div class="card">${list.length?`<div style="overflow-x:auto"><table><thead><tr><th>고객</th><th>품목</th><th>진행상황</th><th>택배사</th><th>송장번호</th><th>조회</th><th>최근 배송상태</th><th>통관 상태</th></tr></thead><tbody>
  ${list.map(o=>`<tr><td><b>${esc(custName(o.customerId))}</b><div class="small muted">${esc(cust(o.customerId)?.phone||'')}</div></td><td>${esc(oItems(o))}</td><td><span class="st">${o.status}</span>${o.auto?.on?'<div class="small muted nowrap" title="통관·택배 상태에 따라 자동으로 바뀌었어요">자동</div>':''}</td>
   <td><select onchange="setShip('${o.id}','courier',this.value)"><option value="">선택</option>${COURIERS.map(c=>`<option ${o.courier===c.name?'selected':''}>${c.name}</option>`).join('')}</select></td>
   <td><input value="${esc(o.invoice||'')}" placeholder="송장번호 입력" onchange="setShip('${o.id}','invoice',this.value)" style="width:150px"></td>
   <td style="white-space:nowrap">${trackUrl(o.courier,o.invoice)?`<a class="btn sm" href="${trackUrl(o.courier,o.invoice)}" target="_blank" rel="noopener">택배사에서 보기 ↗</a>`:'<span class="small muted">택배사·송장 입력</span>'}
     ${o.invoice&&!PREVIEW?` <button class="sm" onclick="shipSync(true,'${o.id}')">다시 조회</button>`:''}</td>
   <td class="track-res" id="tr_${o.id}">${trackCell(o)}</td>
   <td class="track-res" id="cl_${o.id}">${clearCell(o)}</td></tr>`).join('')}
  </tbody></table></div>`:'<div class="empty">해당하는 주문이 없습니다. 수주의 진행상황이 \'국내입고\'가 되거나 송장번호를 넣으면 여기에 나와요.</div>'}</div>`;
}
function setShip(id,k,v){const o=DB.orders.find(x=>x.id===id);o[k]=v.trim();
  if(k==='invoice'){delete o.clear;delete o.track;delete o.auto}
  // 해외에서 오는 물건은 송장을 넣어도 아직 통관 전일 수 있어, 조회 결과가 나오면 autoStatus가 바꾼다
  if(k==='invoice'&&o.invoice&&stType(o.status)==='open'&&!isDomestic(o)&&(DB.settings.trackerKey||PREVIEW))toast(o.courier?'송장 저장 · 진행상황은 통관·택배 상태에 따라 자동으로 바뀌어요':'송장 저장 · 택배사도 골라야 배송 상태를 자동으로 확인해요');
  else if(k==='invoice'&&o.invoice&&OPEN_STATUSES.includes(o.status)){o.status=ST('shipped')||o.status;o.shippedAt=todayStr();toast(`송장 저장 · 진행상황을 ${o.status}(으)로 바꿨어요`)}else toast('저장했어요');
  if(k==='courier'){delete o.track;delete o.auto}
  save();renderShip();clearTimeout(SYNC.t);SYNC.t=setTimeout(()=>shipSync(),2500)} // 저장이 끝난 뒤 새 송장을 바로 조회

/* ---------- 자동 조회 ----------
   조회는 서버 기능(rapid-task)이 대신 하고 결과는 데이터베이스(ship_cache)에 모인다. 고객용 사이트도 같은 결과를 본다.
   언제 새로 조회할지는 서버가 정한다(배송 1시간, 통관 30분 간격). 화면은 열 때, 창으로 돌아올 때, 10분마다 물어보기만 한다.
   받아온 결과는 화면의 주문에만 붙이고 따로 저장하지 않는다. 자동 저장이 다른 기기의 입력과 부딪히지 않게 하기 위해서다. */
/* ---------- 진행상황 자동 변경 ----------
   1 통관 시작 → 통관 단계, 2 택배 이동 시작 → 첫 '발송 완료' 단계, 3 배송 완료 → 첫 '배송 완료' 단계
   앞으로만 움직이고, 취소·반품은 건드리지 않는다. 신호마다 한 번만 반영해서(o.auto.n) 그 뒤 직접 고친 값은 그대로 둔다. */
const INTL_COURIERS=['12','13','14','21']; // EMS·DHL·UPS·FedEx: 통관 전 이동은 아직 해외 구간
function shipStage(o){
  if(o.track?.complete)return 3;
  const c=o.clear,over=!isDomestic(o),moved=(o.track?.events||[]).some(e=>e.kind&&!/접수|통관|준비|예정|등록/.test(e.kind));
  if(moved&&(!over||clearDone(c)||!c?.found&&!INTL_COURIERS.includes(courier(o.courier)?.code)))return 2;
  return over&&c?.found?1:0;
}
function autoStatus(o){
  if(isCancel(o))return false;
  const n=shipStage(o);if(n<=(o.auto?.n||0))return false;
  o.auto={n};
  const to=[,clearStatus(),ST('shipped'),ST('delivered')][n],rank=s=>['open','ready','shipped','delivered'].indexOf(stType(s))*1000+STATUSES.indexOf(s);
  if(!to||n>1&&stType(o.status)===stType(to)||rank(to)<=rank(o.status))return false;
  o.status=to;o.auto.on=true;if(n===2)o.shippedAt=o.shippedAt||todayStr();
  return true;
}
/* 진행상황을 직접 골랐을 때: 지금까지의 신호는 이미 반영한 것으로 본다 */
function manualStatus(o){o.auto={n:Math.max(shipStage(o),o.auto?.n||0)}}
const SYNC={busy:false,at:0,err:'',rows:{},errs:{}};
const shipNo=s=>String(s||'').replace(/[^0-9A-Za-z]/g,'').toUpperCase();
const shipKey=(kind,o)=>`${kind}|${shipNo(o.invoice)}|${kind==='track'?courier(o.courier)?.code||'':''}`;
function syncNote(){
  if(PREVIEW)return'실제 사이트에서는 배송·통관 상태를 버튼 없이 자동으로 불러와요. 아래 통관 상태는 지어낸 예시예요.';
  if(SYNC.err)return esc(SYNC.err);
  return SYNC.busy?'최신 상태를 확인하고 있어요...':SYNC.at?`자동으로 확인하고 있어요 · 마지막 확인 ${new Date(SYNC.at).toTimeString().slice(0,5)}`:'자동으로 확인하고 있어요';
}
function trackCell(o){
  const t=o.track,e=SYNC.errs[shipKey('track',o)];
  return(t?`${t.complete?'<span class="badge b-good">배송완료</span> ':''}${esc(t.text||'')}<div class="small muted">${esc(t.at||'')} 조회</div>`:'')
    +(e&&!t?.complete?`<div class="small muted">${esc(e==='quota'?'이번 달 조회 한도를 다 썼어요. 택배사에서 보기를 이용해 주세요.':'아직 새 내역이 없어요: '+e)}</div>`:'');
}
/* 서버에 모인 결과를 주문에 붙인다. 바뀐 것이 있으면 true */
function applyShip(rows){
  let changed=false;SYNC.rows={};SYNC.errs={};
  rows.forEach(r=>{const k=`${r.kind}|${r.no}|${r.code}`;if(r.data)SYNC.rows[k]=r;if(r.err)SYNC.errs[k]=r.err});
  DB.orders.forEach(o=>{
    if(!o.invoice||o.sample)return;
    const t=SYNC.rows[shipKey('track',o)],c=SYNC.rows[shipKey('clear',o)];
    if(t){
      const l=t.data.events[0]||{};
      if(!o.auto&&o.track?.complete)o.auto={n:3}; // 이 기능 전에 이미 배송 완료로 맞춘 주문
      const n={complete:t.data.complete,text:[l.at,l.where,l.kind].filter(Boolean).join(' · ')||'조회 결과 없음',at:t.checked,events:t.data.events};
      if(JSON.stringify(n)!==JSON.stringify(o.track)){o.track=n;changed=true}
    }
    if(c){const n={...c.data,checked:c.checked};if(JSON.stringify(n)!==JSON.stringify(o.clear)){o.clear=n;changed=true}}
    if(autoStatus(o))changed=true;
  });
  return changed;
}
async function shipCall(body){
  const{data:{session}}=await SB.auth.getSession();
  if(!session)throw new Error('login');
  const res=await fetch(`${CONFIG.SUPABASE_URL}/functions/v1/${AI_FN}`,{method:'POST',headers:{'Content-Type':'application/json',apikey:CONFIG.SUPABASE_KEY,Authorization:'Bearer '+session.access_token},body:JSON.stringify(body)});
  const r=await res.json().catch(()=>({}));if(!res.ok)throw new Error(r.error||String(res.status));return r;
}
async function shipRead(){const{data,error}=await SB.rpc('ship_status');if(error)throw new Error('setup');return applyShip(data.rows)}
/* 글을 쓰는 중이거나 창이 열려 있으면 화면을 다시 그리지 않는다 */
const canRedraw=()=>!$('#modalBg').classList.contains('on')&&!document.activeElement?.matches('#main input,#main select,#main textarea');
let SYNC_DIRTY=false;
function syncDraw(){const el=$('#syncNote');if(el)el.innerHTML=syncNote();
  if(SYNC_DIRTY&&['dash','ews','orders','ship'].includes(TAB)&&canRedraw()){SYNC_DIRTY=false;renderNav();render()}}
async function shipSync(byHand,id){
  if(PREVIEW){if(byHand)toast('미리보기에서는 조회하지 않아요');return}
  if(!CLOUD.uid||SYNC.busy)return;
  SYNC.busy=true;SYNC.err='';syncDraw();
  try{
    if(byHand&&(CLOUD.pending||CLOUD.saving)){clearTimeout(CLOUD.timer);await pushData()} // 방금 넣은 송장번호도 서버가 알게
    if(await shipRead())SYNC_DIRTY=true;
    syncDraw();
    for(let i=0;i<5;i++){
      const r=await shipCall({kind:'refresh',...(id?{id}:{})});
      if(r.n&&await shipRead())SYNC_DIRTY=true;
      if(byHand&&!r.more)toast(r.n?(r.failed===r.n?'아직 새로 나온 내역이 없어요':'최신 상태를 불러왔어요'):id?'오늘 조회할 수 있는 횟수를 다 썼거나 이미 끝난 송장이에요':'이미 최신 상태예요');
      if(!r.more)break;
    }
    SYNC.at=Date.now();
  }catch(e){SYNC.err=['bad_kind','setup'].includes(e.message)?'자동 조회 서버 설정이 아직 끝나지 않았어요.':'지금은 조회하지 못했어요. 잠시 후 자동으로 다시 확인해요.'}
  SYNC.busy=false;SYNC_DIRTY=SYNC_DIRTY||TAB==='ship';syncDraw();
}
function startSync(){
  shipSync();
  setInterval(()=>{if(!document.hidden)shipSync()},600000);
  document.addEventListener('visibilitychange',()=>{if(!document.hidden&&Date.now()-SYNC.at>120000)shipSync()});
}

/* ---------- 통관 상태(관세청 유니패스) ----------
   송장번호를 화물운송장(HBL) 번호로 보고 위의 자동 조회 때 함께 조회한다. 인증키는 Supabase Secrets(UNIPASS_KEY)에 있고 서버 기능(rapid-task)이 대신 부른다. */
// '하기신고수리', '입항적하목록 심사완료'는 도착 단계라 통관 완료로 보지 않는다
const clearDone=c=>!!c?.found&&/수입신고\s*수리|통관목록\s*심사완료|반출완료/.test(`${c.status} ${c.progress}`);
const clearHold=c=>!!c?.found&&!clearDone(c)&&/보류|검사|취하|각하/.test(`${c.status} ${c.progress}`);
const isDomestic=o=>/국내/.test(o.ship||'');
const clearTime=s=>/^\d{8}/.test(s||'')?`${s.slice(4,6)}.${s.slice(6,8)}${s.length>=12?` ${s.slice(8,10)}:${s.slice(10,12)}`:''}`:'';
function clearCell(o){
  if(!o.invoice)return'';
  const c=o.clear,err=isDomestic(o)?'':SYNC.errs[shipKey('clear',o)];
  let t='';
  if(c?.found)t=`<span class="badge ${clearDone(c)?'b-good':clearHold(c)?'b-crit':'b-warn'}">${clearDone(c)?'통관 완료':clearHold(c)?'확인 필요':'통관 진행 중'}</span>
    <div>${esc([...new Set([c.status,c.progress].filter(Boolean))].join(' · ')||'상태 정보 없음')}</div>${c.at?`<div class="small muted">${esc(clearTime(c.at))} 처리</div>`:''}
    ${c.matches>1?`<div class="small muted">같은 번호 ${c.matches}건 중 최근 것</div>`:''}
    ${c.events?.length?`<details><summary class="small">진행 내역</summary>${c.events.map(e=>`<div class="small">${esc([clearTime(e.at),e.step,e.place].filter(Boolean).join(' · '))}</div>`).join('')}</details>`:''}`;
  else if(c)t=`<div>관세청에 조회되는 내역이 없어요</div><div class="small muted">국내에서 보낸 물건이거나 아직 입항 전일 수 있어요</div>`;
  return`${t}${err&&!clearDone(c)?`<div class="small muted">조회하지 못했어요: ${esc(err)}</div>`:''}${c?`<div class="small muted">${esc(c.checked||'')} 조회</div>`:''}`;
}
/* 미리보기용 지어낸 결과(송장번호 끝자리로 모양만 바꿈) */
function clearPreview(no){
  const d=todayStr().replace(/-/g,'');const ev=(h,step,place)=>({at:d+h+'0000',step,place});
  const k=Number(String(no).slice(-1))%4;
  if(k===0)return{found:true,matches:1,status:'수입신고수리',progress:'반출완료',at:d+'150000',arrival:d,events:[ev('15','반출신고','예시 보세창고'),ev('13','수입신고수리',''),ev('09','반입신고','예시 보세창고')]};
  if(k===1)return{found:true,matches:1,status:'수입신고',progress:'반입신고',at:d+'090000',arrival:d,events:[ev('09','반입신고','예시 보세창고')]};
  if(k===2)return{found:true,matches:1,status:'통관보류',progress:'반입신고',at:d+'100000',arrival:d,events:[ev('10','통관보류',''),ev('09','반입신고','예시 보세창고')]};
  return{found:false};
}

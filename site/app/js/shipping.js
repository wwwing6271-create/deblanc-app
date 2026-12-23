/* ================= 배송조회 ================= */
let SF='need';
function renderShip(){
  let list=DB.orders.filter(o=>!isCancel(o));const T=o=>stType(o.status);
  if(SF==='need')list=list.filter(o=>o.invoice&&T(o)!=='delivered'||T(o)==='ready');
  else if(SF==='shipping')list=list.filter(o=>o.invoice&&T(o)!=='delivered');
  else if(SF==='done')list=list.filter(o=>T(o)==='delivered');
  else list=list.filter(o=>o.invoice||['ready','shipped','delivered'].includes(T(o)));
  list.sort((a,b)=>(b.shippedAt||b.date).localeCompare(a.shippedAt||a.date));
  const hasKey=!!DB.settings.trackerKey;
  const nClear=clearTargets(DB.orders).length;
  $('#main').innerHTML=`<div class="toolbar"><h2 style="margin:0">배송조회</h2><div class="grow"></div>
   <select onchange="SF=this.value;renderShip()">${[['need','배송 중 + 발송 대기'],['shipping','배송 중'],['done','배송완료'],['all','전체']].map(([k,v])=>`<option value="${k}" ${SF===k?'selected':''}>${v}</option>`).join('')}</select>
   ${hasKey?`<button class="primary" onclick="trackAll()">배송상태 모두 불러오기</button>`:''}
   ${nClear?`<button onclick="clearAll()">통관상태 모두 불러오기 (${nClear})</button>`:''}</div>
  ${hasKey?'':`<div class="card small">지금은 택배사 버튼을 누르면 해당 택배사 조회 페이지가 송장번호로 바로 열려요. 배송상태를 이 화면으로 <b>자동으로 불러오려면</b> 설정에서 스마트택배 API 키를 넣어주세요. <a href="#" onclick="go('settings');return false">설정으로</a></div>`}
  <div class="card">${list.length?`<div style="overflow-x:auto"><table><thead><tr><th>고객</th><th>품목</th><th>진행상황</th><th>택배사</th><th>송장번호</th><th>조회</th><th>최근 배송상태</th><th>통관 상태</th></tr></thead><tbody>
  ${list.map(o=>`<tr><td><b>${esc(custName(o.customerId))}</b><div class="small muted">${esc(cust(o.customerId)?.phone||'')}</div></td><td>${esc(oItems(o))}</td><td><span class="st">${o.status}</span></td>
   <td><select onchange="setShip('${o.id}','courier',this.value)"><option value="">선택</option>${COURIERS.map(c=>`<option ${o.courier===c.name?'selected':''}>${c.name}</option>`).join('')}</select></td>
   <td><input value="${esc(o.invoice||'')}" placeholder="송장번호 입력" onchange="setShip('${o.id}','invoice',this.value)" style="width:150px"></td>
   <td style="white-space:nowrap">${trackUrl(o.courier,o.invoice)?`<a class="btn sm" href="${trackUrl(o.courier,o.invoice)}" target="_blank" rel="noopener">택배사에서 보기 ↗</a>`:'<span class="small muted">택배사·송장 입력</span>'}
     ${hasKey&&o.invoice&&courier(o.courier)?` <button class="sm" onclick="trackOne('${o.id}')">불러오기</button>`:''}</td>
   <td class="track-res" id="tr_${o.id}">${o.track?`${o.track.complete?'<span class="badge b-good">배송완료</span> ':''}${esc(o.track.text||'')}<div class="small">${esc(o.track.at||'')} 조회</div>`:''}</td>
   <td class="track-res" id="cl_${o.id}">${clearCell(o)}</td></tr>`).join('')}
  </tbody></table></div>`:'<div class="empty">해당하는 주문이 없습니다. 수주의 진행상황이 \'국내입고\'가 되거나 송장번호를 넣으면 여기에 나와요.</div>'}</div>`;
}
function setShip(id,k,v){const o=DB.orders.find(x=>x.id===id);o[k]=v.trim();
  if(k==='invoice'){delete o.clear;delete o.track;delete CLEAR_ERR[id]}
  if(k==='invoice'&&o.invoice&&OPEN_STATUSES.includes(o.status)){o.status=ST('shipped')||o.status;o.shippedAt=todayStr();toast(`송장 저장 · 진행상황을 ${o.status}(으)로 바꿨어요`)}else toast('저장했어요');
  save();renderShip()}
async function trackOne(id,quiet){
  const o=DB.orders.find(x=>x.id===id);const c=courier(o.courier);const cell=$('#tr_'+id);
  if(!c||!o.invoice)return;if(cell)cell.textContent='불러오는 중...';
  try{
    // 키가 주소(URL)에 남지 않도록 POST로 보낸다(GET 방식은 스마트택배에서 종료 예정)
    const r=await fetch('https://info.sweettracker.co.kr/api/v1/trackingInfo',{method:'POST',headers:{'Content-Type':'application/json'},
      body:JSON.stringify({t_key:DB.settings.trackerKey,t_code:c.code,t_invoice:o.invoice.replace(/[^0-9A-Za-z]/g,'')})});const d=await r.json();
    if(d.status===false||d.code){throw new Error(d.msg||'조회 실패')}
    const last=d.lastDetail||(d.trackingDetails||[]).slice(-1)[0]||{};
    o.track={complete:!!d.complete,text:[last.timeString,last.where,last.kind].filter(Boolean).join(' · ')||'조회 결과 없음',at:new Date().toLocaleString('ko-KR'),
      events:(d.trackingDetails||[]).map(x=>({at:x.timeString||'',where:x.where||'',kind:x.kind||''})).reverse().slice(0,30)}; // 고객용 사이트에 보일 내역(기사 이름·전화번호는 저장하지 않음)
    if(d.complete&&stType(o.status)!=='delivered'&&ST('delivered')){o.status=ST('delivered')}
    save();
  }catch(e){o.track={...(o.track?.events?.length?{events:o.track.events,complete:o.track.complete}:{}),text:'불러오기 실패: '+(e.message||e)+' (택배사에서 보기 버튼을 이용하세요)',at:new Date().toLocaleString('ko-KR')};save()}
  if(!quiet&&TAB==='ship')renderShip();
}
async function trackAll(){const ids=DB.orders.filter(o=>o.invoice&&courier(o.courier)&&!['delivered','cancel'].includes(stType(o.status))).map(o=>o.id);toast(`${ids.length}건 조회 중...`);for(const id of ids)await trackOne(id,true);renderShip();toast('배송상태를 불러왔어요')}

/* ---------- 통관 상태(관세청 유니패스) ----------
   송장번호를 화물운송장(HBL) 번호로 보고 조회한다. 인증키는 Supabase Secrets(UNIPASS_KEY)에 있고 서버 기능(rapid-task)이 대신 부른다. */
let CLEAR_ERR={}; // 조회 실패 문구는 저장하지 않고 화면에만 보여준다
// '하기신고수리', '입항적하목록 심사완료'는 도착 단계라 통관 완료로 보지 않는다
const clearDone=c=>!!c?.found&&/수입신고\s*수리|통관목록\s*심사완료|반출완료/.test(`${c.status} ${c.progress}`);
const clearHold=c=>!!c?.found&&!clearDone(c)&&/보류|검사|취하|각하/.test(`${c.status} ${c.progress}`);
const isDomestic=o=>/국내/.test(o.ship||'');
const clearTargets=list=>list.filter(o=>o.invoice&&!isDomestic(o)&&!clearDone(o.clear)&&!['delivered','cancel'].includes(stType(o.status)));
const clearTime=s=>/^\d{8}/.test(s||'')?`${s.slice(4,6)}.${s.slice(6,8)}${s.length>=12?` ${s.slice(8,10)}:${s.slice(10,12)}`:''}`:'';
function clearCell(o){
  if(!o.invoice)return'';
  const c=o.clear,err=CLEAR_ERR[o.id];
  const btn=`<button class="sm" onclick="clearOne('${o.id}')">${c||err?'다시 조회':'통관 조회'}</button>`;
  let t='';
  if(c?.found)t=`<span class="badge ${clearDone(c)?'b-good':clearHold(c)?'b-crit':'b-warn'}">${clearDone(c)?'통관 완료':clearHold(c)?'확인 필요':'통관 진행 중'}</span>
    <div>${esc([...new Set([c.status,c.progress].filter(Boolean))].join(' · ')||'상태 정보 없음')}</div>${c.at?`<div class="small muted">${esc(clearTime(c.at))} 처리</div>`:''}
    ${c.matches>1?`<div class="small muted">같은 번호 ${c.matches}건 중 최근 것</div>`:''}
    ${c.events?.length?`<details><summary class="small">진행 내역</summary>${c.events.map(e=>`<div class="small">${esc([clearTime(e.at),e.step,e.place].filter(Boolean).join(' · '))}</div>`).join('')}</details>`:''}`;
  else if(c)t=`<div>관세청에 조회되는 내역이 없어요</div><div class="small muted">국내에서 보낸 물건이거나 아직 입항 전일 수 있어요</div>`;
  return`${t}${err?`<div>${esc(err)}</div>`:''}${c?`<div class="small muted">${esc(c.checked||'')} 조회</div>`:''}${btn}`;
}
function clearErrText(e){
  return e.message==='bad_kind'?'서버 기능이 아직 예전 버전이에요. rapid-task 코드를 새 코드로 바꿔 주세요.':
    e.message==='no_customs_key'?'관세청 인증키가 아직 등록되지 않았어요.':
    e.message==='bad_no'?'송장번호를 확인해 주세요.':
    e.message==='customs'?`조회하지 못했어요: ${e.detail}`:
    e.status===401||e.status===403?'로그인을 확인하지 못했어요. 다시 로그인해 주세요.':
    '조회하지 못했어요. 잠시 후 다시 눌러 주세요.';
}
async function clearFetch(no){
  if(PREVIEW)return clearPreview(no);
  const{data:{session}}=await SB.auth.getSession();
  if(!session){sessionExpired();throw Object.assign(new Error('login'),{status:401})}
  const res=await fetch(`${CONFIG.SUPABASE_URL}/functions/v1/${AI_FN}`,{method:'POST',headers:{'Content-Type':'application/json',apikey:CONFIG.SUPABASE_KEY,Authorization:'Bearer '+session.access_token},body:JSON.stringify({kind:'customs',no})});
  const r=await res.json().catch(()=>({}));
  if(!res.ok)throw Object.assign(new Error(r.error||String(res.status)),{status:res.status,detail:r.message||''});
  return r;
}
/* 조회에 성공하면 true. 조회하는 사이 자료가 다시 불러와지거나 송장번호가 바뀔 수 있어 끝난 뒤 주문을 다시 찾는다. */
async function clearOne(id,quiet){
  const find=()=>DB.orders.find(x=>x.id===id);
  const no=find()?.invoice;if(!no)return false;
  const cell=$('#cl_'+id);if(cell)cell.textContent='불러오는 중...';
  let ok=false;
  try{
    const r=await clearFetch(no);const o=find();
    if(o&&o.invoice===no){o.clear={...r,checked:new Date().toLocaleString('ko-KR')};delete CLEAR_ERR[id];save();ok=true}
  }catch(e){CLEAR_ERR[id]=clearErrText(e);if(['bad_kind','no_customs_key','login'].includes(e.message))ok=null}
  if(!quiet&&TAB==='ship')renderShip();
  return ok;
}
async function clearAll(){
  const ids=clearTargets(DB.orders).map(o=>o.id);let n=0;toast(`통관 ${ids.length}건 조회 중...`);
  for(const id of ids){const r=await clearOne(id,true);if(r)n++;if(r===null)break} // 설정·로그인 문제면 나머지도 똑같이 실패하므로 멈춘다
  if(TAB==='ship')renderShip();
  toast(n===ids.length?'통관상태를 불러왔어요':`${ids.length}건 중 ${n}건을 불러왔어요`);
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

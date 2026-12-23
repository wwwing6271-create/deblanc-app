/* ================= 납기 EWS ================= */
let EWSF='risk';
const EWS_COL={late:'var(--critical)',soon:'#c9a45c',ok:'var(--s1)',nodate:'#cfc8bc'};
const EWS_NAME={late:'지연',soon:'임박',ok:'여유',nodate:'납기 미정'};
const ewsDue=o=>o.expectedDate||o.promisedDate||'';
const ewsSlip=o=>o.promisedDate&&o.expectedDate?daysBetween(o.promisedDate,o.expectedDate):0;
const ewsNeed=o=>{const l=ews(o).level;if(!['late','soon'].includes(l))return false;const lc=lastContact(o);return!lc||daysBetween(lc.at.slice(0,10),todayStr())>7};
function renderEWS(){
  DCH={};DCN=0;hideTip();
  const open=DB.orders.filter(o=>OPEN_STATUSES.includes(o.status));
  const groups={late:[],soon:[],nodate:[],ok:[]};
  open.forEach(o=>groups[ews(o).level].push(o));
  Object.values(groups).forEach(g=>g.sort((a,b)=>(ewsDue(a)||'9').localeCompare(ewsDue(b)||'9')));
  const need=open.filter(ewsNeed),slip=open.filter(o=>ewsSlip(o)>0);
  const lists={risk:[...groups.late,...groups.soon,...groups.nodate],all:[...groups.late,...groups.soon,...groups.nodate,...groups.ok],need,slip,...groups};
  const list=lists[EWSF]||lists.risk;
  const allHist=DB.orders.flatMap(o=>(o.history||[]).map(h=>({...h,o}))).sort((a,b)=>b.at.localeCompare(a.at)).slice(0,30);
  const amt=os=>wonShort(os.reduce((s,o)=>s+oSales(o),0));
  const box=(k,l,os,cls,crit)=>`<div class="ews-card ${cls} ${EWSF===k?'on':''}" ${dk(`<b>${l}</b><br>주문 ${os.length}건 · ${amt(os)}<br><span style="opacity:.7">눌러서 아래 목록에서 보기</span>`,()=>{EWSF=k;renderEWS();document.getElementById('ewsList')?.scrollIntoView({behavior:'smooth'})})}>
    <div class="ews-h">${l}</div><div class="ews-v">${os.length}<small>건</small></div><div class="ews-a">${amt(os)}</div><div class="ews-c"><span>기준</span>${crit}</div></div>`;
  // 납기 일정 막대 (남은 날짜 구간별)
  const wd=num(DB.settings.warnDays);
  const B=[['지연',d=>d<0,'late'],[`${wd}일 안`,d=>d>=0&&d<=wd,'soon'],[`${wd+1}~14일`,d=>d>wd&&d<=14,'ok'],['15~30일',d=>d>14&&d<=30,'ok'],['31~60일',d=>d>30&&d<=60,'ok'],['60일 넘게',d=>d>60,'ok']];
  const buckets=B.map(([l,f,lv])=>({l,lv,os:open.filter(o=>{const due=ewsDue(o);return due&&f(daysBetween(todayStr(),due))})}));
  buckets.push({l:'납기 미정',lv:'nodate',os:groups.nodate});
  const bmax=Math.max(1,...buckets.map(b=>b.os.length));const H=150;
  const dueChart=`<div class="mc ews-mc" style="--n:${buckets.length}">${buckets.map(b=>`<div class="mc-col" ${dk(`<b>남은 기간 · ${b.l}</b><br>주문 ${b.os.length}건 · ${amt(b.os)}<br><span style="opacity:.7">눌러서 상세 보기</span>`,()=>drill(`납기 ${b.l}`,'진행 중인 주문',ordLines(b.os)))}>
    <div class="mc-val">${b.os.length?b.os.length+'건':''}</div><div class="mc-bars" style="height:${H}px"><i class="mc-cur" style="height:${b.os.length/bmax*H}px;background:${EWS_COL[b.lv]};width:52%;max-width:46px"></i></div><div class="mc-x">${b.l}</div></div>`).join('')}</div>`;
  // 가로 누적 막대(진행상황별 · 공급처별)
  const lvls=['late','soon','ok','nodate'];
  const hstack=(rows,dim)=>{const max=Math.max(1,...rows.map(r=>r.os.length));
    return rows.length?`<div class="hs-list">${rows.map(r=>`<div class="hs"><span class="hs-name" title="${esc(r.name)}">${esc(r.name)}</span><span class="hs-bar" style="width:${r.os.length/max*100}%">${lvls.map(lv=>{const os=r.os.filter(o=>ews(o).level===lv);return os.length?`<i style="flex:${os.length};background:${EWS_COL[lv]}" ${dk(`<b>${esc(r.name)} · ${EWS_NAME[lv]}</b><br>주문 ${os.length}건 · ${amt(os)}<br><span style="opacity:.7">눌러서 상세 보기</span>`,()=>drill(`${dim} ${r.name} · ${EWS_NAME[lv]}`,'진행 중인 주문',ordLines(os)))}></i>`:''}).join('')}</span><span class="hs-v">${r.os.length}건</span></div>`).join('')}</div>`:'<div class="empty sm">진행 중인 주문이 없어요</div>'};
  const byStatus=STATUSES.filter(s=>OPEN_STATUSES.includes(s)).map(s=>({name:s,os:open.filter(o=>o.status===s)})).filter(r=>r.os.length);
  const supMap={};open.forEach(o=>new Set(o.lines.map(l=>l.supplier||'(공급처 없음)')).forEach(s=>(supMap[s]||(supMap[s]=[])).push(o)));
  const bySup=Object.entries(supMap).map(([name,os])=>({name,os})).sort((a,b)=>{const r=x=>x.os.filter(o=>['late','soon'].includes(ews(o).level)).length;return r(b)-r(a)||b.os.length-a.os.length});
  const legend=`<div class="legend in">${lvls.map(lv=>`<span><i style="background:${EWS_COL[lv]}"></i>${EWS_NAME[lv]}</span>`).join('')}</div>`;
  $('#main').innerHTML=`<div id="ewsRoot">
  <div class="toolbar"><h2>납기 EWS (조기경보)</h2><span class="muted small">진행 중인 주문 ${open.length}건 · ${amt(open)}</span><div class="grow"></div><button class="ai-btn" onclick="aiBrief('ews')">AI 브리핑</button></div>
  <div class="ews-cards">
    ${box('late','납기 지연',groups.late,'crit','예상 납기가 이미 지났어요')}
    ${box('soon','납기 임박',groups.soon,'warn',`${wd}일 안에 납기가 와요`)}
    ${box('need','안내 필요',need,'crit','지연·임박인데 7일 넘게 안내 안 함')}
    ${box('slip','납기 밀림',slip,'','예상 납기가 약속보다 늦어졌어요')}
    ${box('nodate','납기 미정',groups.nodate,'','예상 납기를 넣어주세요')}
    ${box('ok','여유 있음',groups.ok,'good',`${wd}일 넘게 남았어요`)}
  </div>
  <div class="card dcard"><div class="dcard-h"><h3>남은 기간별 주문</h3><span class="muted small">오늘 기준 납기까지 남은 날짜 · 막대를 누르면 상세가 열려요</span></div>${dueChart}</div>
  <div class="dgrid2">
    ${card('진행상황별 위험',legend+'<div style="height:12px"></div>'+hstack(byStatus,'진행상황'))}
    ${card('공급처별 위험',legend+'<div style="height:12px"></div>'+hstack(bySup,'공급처'))}
  </div>
  <div class="card" id="ewsList">
    <div class="toolbar"><h3 style="margin:0">고객 연락 대상</h3><span class="muted small">${list.length}건</span><div class="grow"></div>
      <select onchange="EWSF=this.value;renderEWS()">${[['risk','지연+임박+미정'],['late','지연만'],['soon','임박만'],['need','안내 필요'],['slip','납기 밀림'],['nodate','납기 미정'],['ok','여유 있음'],['all','진행 중 전체']].map(([k,v])=>`<option value="${k}" ${EWSF===k?'selected':''}>${v}</option>`).join('')}</select></div>
    ${list.length?`<div style="overflow-x:auto"><table><thead><tr><th>경보</th><th>고객</th><th>품목</th><th>진행상황</th><th>약속 납기</th><th>현재 예상 납기</th><th>마지막 안내</th><th></th></tr></thead><tbody>
    ${list.map(o=>{const lc=lastContact(o);const c=cust(o.customerId);const sl=ewsSlip(o);
      return`<tr><td>${ewsBadge(o)}</td><td><b>${esc(custName(o.customerId))}</b><div class="small muted">${esc(c?.phone||'')} ${esc(c?.handle||'')}</div></td>
      <td>${esc(oItems(o))}</td><td><span class="st">${o.status}</span></td>
      <td>${fmtDate(o.promisedDate)}</td><td>${fmtDate(o.expectedDate)}${sl>0?`<div class="small neg">약속보다 ${sl}일 늦음</div>`:''}</td>
      <td>${lc?`${fmtDate(lc.at.slice(0,10))} <span class="small muted">(${daysBetween(lc.at.slice(0,10),todayStr())}일 전 · 총 ${o.history.length}회)</span>`:'<span class="neg small">안내 안 함</span>'}</td>
      <td style="white-space:nowrap"><button class="primary sm" onclick="msgModal('${o.id}')">안내 메시지</button> <button class="sm" onclick="histModal('${o.id}')">이력</button> <button class="sm" onclick="orderModal('${o.id}')">수주</button></td></tr>`}).join('')}
    </tbody></table></div>`:`<div class="empty">해당하는 주문이 없습니다</div>`}
  </div>
  <div class="card"><h3>최근 고객 안내 이력</h3>
    ${allHist.length?allHist.map(h=>`<div class="hist"><b>${esc(custName(h.o.customerId))}</b> · ${esc(oItems(h.o))} · <span class="muted small">${h.at.replace('T',' ').slice(0,16)} · ${esc(h.template||'')} ${h.prevDate!==h.newDate?`· 예상납기 ${fmtDate(h.prevDate)} → <b>${fmtDate(h.newDate)}</b>`:''}</span></div>`).join(''):'<div class="empty">아직 안내 이력이 없습니다</div>'}
  </div></div>`;
  bindDash('ewsRoot');
}
function fillTemplate(text,o,vals){
  const c=cust(o.customerId);
  return text.replaceAll('{고객명}',c?.name||'고객')
    .replaceAll('{품목}',o.lines.map(itemLabel).join(', '))
    .replaceAll('{진행상황}',vals.progress)
    .replaceAll('{원래납기}',krDate(o.promisedDate))
    .replaceAll('{새납기}',krDate(vals.newDate))
    .replaceAll('{주문일}',krDate(o.date))
    .replaceAll('{택배사}',o.courier||'')
    .replaceAll('{송장번호}',o.invoice||'');
}
function msgModal(id){
  const o=DB.orders.find(x=>x.id===id);const e=ews(o);
  const tIdx=e.level==='late'||(o.promisedDate&&o.expectedDate&&o.expectedDate>o.promisedDate)?0:1;
  openModal(`<h2>고객 안내 메시지 작성 <button onclick="closeModal()">닫기</button></h2>
  <div class="muted" style="margin-bottom:10px">${esc(custName(o.customerId))} · ${esc(oItems(o))} · ${ewsBadge(o)}</div>
  <div class="grid3">
    <label class="f">메시지 종류<select id="mTpl">${DB.settings.templates.map((t,i)=>`<option value="${i}" ${i===tIdx?'selected':''}>${esc(t.name)}</option>`).join('')}</select></label>
    <label class="f">현재 진행상황<select id="mStatus">${STATUSES.filter(s=>stType(s)!=='cancel').map(s=>`<option ${s===o.status?'selected':''}>${s}</option>`).join('')}</select></label>
    <label class="f">새 예상 납기<input type="date" id="mDate" value="${o.expectedDate||o.promisedDate||''}"></label>
  </div>
  <label class="f" style="margin-top:10px">진행상황 설명 (자유롭게 고쳐도 돼요)<textarea id="mProg" rows="2">${esc(STATUS_DESC[o.status]||'')}</textarea></label>
  <label class="f" style="margin-top:10px">보낼 메시지<textarea id="mText" rows="13"></textarea></label>
  <div class="hint">인스타 DM·카톡 등에 붙여넣어 보내세요. 보낸 뒤 [보냈음 · 기록 저장]을 누르면 이력이 남고 수주의 예상 납기와 진행상황도 같이 바뀝니다.</div>
  <div class="foot"><button onclick="copyMsg()">복사</button><button class="primary" onclick="saveMsg('${o.id}')">보냈음 · 기록 저장</button></div>`);
  const regen=()=>{$('#mText').value=fillTemplate(DB.settings.templates[$('#mTpl').value].text,o,{progress:$('#mProg').value,newDate:$('#mDate').value})};
  $('#mTpl').onchange=regen;$('#mDate').onchange=regen;$('#mProg').oninput=regen;
  $('#mStatus').onchange=()=>{$('#mProg').value=STATUS_DESC[$('#mStatus').value]||'';regen()};
  regen();
}
function copyMsg(){const t=$('#mText');navigator.clipboard?.writeText(t.value).then(()=>toast('복사했어요')).catch(()=>{t.select();document.execCommand('copy');toast('복사했어요')})}
function saveMsg(id){
  const o=DB.orders.find(x=>x.id===id);
  const newDate=$('#mDate').value,st=$('#mStatus').value;
  o.history=o.history||[];
  o.history.push({at:new Date(Date.now()-new Date().getTimezoneOffset()*6e4).toISOString().slice(0,19),template:DB.settings.templates[$('#mTpl').value].name,text:$('#mText').value,prevDate:o.expectedDate||o.promisedDate||'',newDate,status:st});
  if(newDate)o.expectedDate=newDate;if(!$('#mStatus').selectedOptions[0]?.defaultSelected){o.status=st;manualStatus(o)}
  save();closeModal();toast('안내 이력을 저장했어요');render();
}
function histModal(id){
  const o=DB.orders.find(x=>x.id===id);const h=[...(o.history||[])].reverse();
  openModal(`<h2>안내 이력 · ${esc(custName(o.customerId))} <button onclick="closeModal()">닫기</button></h2>
  <div class="muted">${esc(oItems(o))} · 약속 납기 ${fmtDate(o.promisedDate)} · 현재 예상 ${fmtDate(o.expectedDate)}</div>
  ${h.length?h.map((x,i)=>`<div class="hist"><div class="small muted">${x.at.replace('T',' ').slice(0,16)} · ${esc(x.template||'')} · 진행상황: ${esc(x.status||'')} ${x.prevDate!==x.newDate?`· 예상납기 ${fmtDate(x.prevDate)} → <b>${fmtDate(x.newDate)}</b>`:''}
   <button class="sm danger" style="float:right" onclick="delHist('${o.id}',${h.length-1-i})">삭제</button></div><pre>${esc(x.text)}</pre></div>`).join(''):'<div class="empty">아직 안내한 적이 없습니다</div>'}
  <div class="foot"><button class="primary" onclick="msgModal('${o.id}')">새 안내 메시지 작성</button></div>`);
}
function delHist(id,i){if(!confirm('이 이력을 삭제할까요?'))return;const o=DB.orders.find(x=>x.id===id);o.history.splice(i,1);save();histModal(id);render()}

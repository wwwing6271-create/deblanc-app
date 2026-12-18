/* ================= 납기 EWS ================= */
let EWSF='risk';
function renderEWS(){
  const open=DB.orders.filter(o=>OPEN_STATUSES.includes(o.status));
  const groups={late:[],soon:[],nodate:[],ok:[]};
  open.forEach(o=>groups[ews(o).level].push(o));
  Object.values(groups).forEach(g=>g.sort((a,b)=>(a.expectedDate||a.promisedDate||'9').localeCompare(b.expectedDate||b.promisedDate||'9')));
  let list=EWSF==='risk'?[...groups.late,...groups.soon,...groups.nodate]:EWSF==='all'?[...groups.late,...groups.soon,...groups.nodate,...groups.ok]:groups[EWSF];
  const allHist=DB.orders.flatMap(o=>(o.history||[]).map(h=>({...h,o}))).sort((a,b)=>b.at.localeCompare(a.at)).slice(0,30);
  $('#main').innerHTML=`
  <h2>납기 EWS (조기경보)</h2>
  <div class="kpis">
    <div class="kpi alert" style="cursor:pointer" onclick="EWSF='late';renderEWS()"><div class="l">납기 지연</div><div class="v">${groups.late.length}건</div><div class="s">예상 납기가 이미 지남</div></div>
    <div class="kpi" style="cursor:pointer" onclick="EWSF='soon';renderEWS()"><div class="l">납기 임박</div><div class="v">${groups.soon.length}건</div><div class="s">${DB.settings.warnDays}일 이내 도래 (설정에서 변경)</div></div>
    <div class="kpi" style="cursor:pointer" onclick="EWSF='nodate';renderEWS()"><div class="l">납기 미정</div><div class="v">${groups.nodate.length}건</div><div class="s">예상 납기를 넣어주세요</div></div>
    <div class="kpi" style="cursor:pointer" onclick="EWSF='ok';renderEWS()"><div class="l">여유 있음</div><div class="v">${groups.ok.length}건</div></div>
  </div>
  <div class="card">
    <div class="toolbar"><h3 style="margin:0">고객 연락 대상</h3><div class="grow"></div>
      <select onchange="EWSF=this.value;renderEWS()">${[['risk','지연+임박+미정'],['late','지연만'],['soon','임박만'],['nodate','납기 미정'],['ok','여유 있음'],['all','진행 중 전체']].map(([k,v])=>`<option value="${k}" ${EWSF===k?'selected':''}>${v}</option>`).join('')}</select></div>
    ${list.length?`<div style="overflow-x:auto"><table><thead><tr><th>경보</th><th>고객</th><th>품목</th><th>진행상황</th><th>약속 납기</th><th>현재 예상 납기</th><th>마지막 안내</th><th></th></tr></thead><tbody>
    ${list.map(o=>{const lc=lastContact(o);const c=cust(o.customerId);const slip=o.promisedDate&&o.expectedDate?daysBetween(o.promisedDate,o.expectedDate):0;
      return`<tr><td>${ewsBadge(o)}</td><td><b>${esc(custName(o.customerId))}</b><div class="small muted">${esc(c?.phone||'')} ${esc(c?.handle||'')}</div></td>
      <td>${esc(oItems(o))}</td><td><span class="st">${o.status}</span></td>
      <td>${fmtDate(o.promisedDate)}</td><td>${fmtDate(o.expectedDate)}${slip>0?`<div class="small neg">약속보다 ${slip}일 늦음</div>`:''}</td>
      <td>${lc?`${fmtDate(lc.at.slice(0,10))} <span class="small muted">(${daysBetween(lc.at.slice(0,10),todayStr())}일 전 · 총 ${o.history.length}회)</span>`:'<span class="neg small">안내 안 함</span>'}</td>
      <td style="white-space:nowrap"><button class="primary sm" onclick="msgModal('${o.id}')">안내 메시지</button> <button class="sm" onclick="histModal('${o.id}')">이력</button> <button class="sm" onclick="orderModal('${o.id}')">수주</button></td></tr>`}).join('')}
    </tbody></table></div>`:`<div class="empty">해당하는 주문이 없습니다</div>`}
  </div>
  <div class="card"><h3>최근 고객 안내 이력</h3>
    ${allHist.length?allHist.map(h=>`<div class="hist"><b>${esc(custName(h.o.customerId))}</b> · ${esc(oItems(h.o))} · <span class="muted small">${h.at.replace('T',' ').slice(0,16)} · ${esc(h.template||'')} ${h.prevDate!==h.newDate?`· 예상납기 ${fmtDate(h.prevDate)} → <b>${fmtDate(h.newDate)}</b>`:''}</span></div>`).join(''):'<div class="empty">아직 안내 이력이 없습니다</div>'}
  </div>`;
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
  if(newDate)o.expectedDate=newDate;o.status=st;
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

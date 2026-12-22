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
  $('#main').innerHTML=`<div class="toolbar"><h2 style="margin:0">배송조회</h2><div class="grow"></div>
   <select onchange="SF=this.value;renderShip()">${[['need','배송 중 + 발송 대기'],['shipping','배송 중'],['done','배송완료'],['all','전체']].map(([k,v])=>`<option value="${k}" ${SF===k?'selected':''}>${v}</option>`).join('')}</select>
   ${hasKey?`<button class="primary" onclick="trackAll()">배송상태 모두 불러오기</button>`:''}</div>
  ${hasKey?'':`<div class="card small">지금은 택배사 버튼을 누르면 해당 택배사 조회 페이지가 송장번호로 바로 열려요. 배송상태를 이 화면으로 <b>자동으로 불러오려면</b> 설정에서 스마트택배 API 키를 넣어주세요. <a href="#" onclick="go('settings');return false">설정으로</a></div>`}
  <div class="card">${list.length?`<div style="overflow-x:auto"><table><thead><tr><th>고객</th><th>품목</th><th>진행상황</th><th>택배사</th><th>송장번호</th><th>조회</th><th>최근 배송상태</th></tr></thead><tbody>
  ${list.map(o=>`<tr><td><b>${esc(custName(o.customerId))}</b><div class="small muted">${esc(cust(o.customerId)?.phone||'')}</div></td><td>${esc(oItems(o))}</td><td><span class="st">${o.status}</span></td>
   <td><select onchange="setShip('${o.id}','courier',this.value)"><option value="">선택</option>${COURIERS.map(c=>`<option ${o.courier===c.name?'selected':''}>${c.name}</option>`).join('')}</select></td>
   <td><input value="${esc(o.invoice||'')}" placeholder="송장번호 입력" onchange="setShip('${o.id}','invoice',this.value)" style="width:150px"></td>
   <td style="white-space:nowrap">${trackUrl(o.courier,o.invoice)?`<a class="btn sm" href="${trackUrl(o.courier,o.invoice)}" target="_blank" rel="noopener">택배사에서 보기 ↗</a>`:'<span class="small muted">택배사·송장 입력</span>'}
     ${hasKey&&o.invoice&&courier(o.courier)?` <button class="sm" onclick="trackOne('${o.id}')">불러오기</button>`:''}</td>
   <td class="track-res" id="tr_${o.id}">${o.track?`${o.track.complete?'<span class="badge b-good">배송완료</span> ':''}${esc(o.track.text||'')}<div class="small">${esc(o.track.at||'')} 조회</div>`:''}</td></tr>`).join('')}
  </tbody></table></div>`:'<div class="empty">해당하는 주문이 없습니다. 수주의 진행상황이 \'국내입고\'가 되거나 송장번호를 넣으면 여기에 나와요.</div>'}</div>`;
}
function setShip(id,k,v){const o=DB.orders.find(x=>x.id===id);o[k]=v.trim();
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
    o.track={complete:!!d.complete,text:[last.timeString,last.where,last.kind].filter(Boolean).join(' · ')||'조회 결과 없음',at:new Date().toLocaleString('ko-KR')};
    if(d.complete&&stType(o.status)!=='delivered'&&ST('delivered')){o.status=ST('delivered')}
    save();
  }catch(e){o.track={text:'불러오기 실패: '+(e.message||e)+' (택배사에서 보기 버튼을 이용하세요)',at:new Date().toLocaleString('ko-KR')};save()}
  if(!quiet&&TAB==='ship')renderShip();
}
async function trackAll(){const ids=DB.orders.filter(o=>o.invoice&&courier(o.courier)&&!['delivered','cancel'].includes(stType(o.status))).map(o=>o.id);toast(`${ids.length}건 조회 중...`);for(const id of ids)await trackOne(id,true);renderShip();toast('배송상태를 불러왔어요')}

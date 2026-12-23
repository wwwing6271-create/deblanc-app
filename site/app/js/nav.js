/* ================= 네비게이션 ================= */
const TABS=[['dash','대시보드'],['ews','납기 EWS'],['orders','수주'],['customers','고객'],['items','품목'],['costs','고정비'],['ship','배송조회'],['codes','공통코드'],['settings','설정·백업']];
let TAB=location.hash.slice(1)||'dash';
function renderNav(){
  renderShopLink();
  const risk=DB.orders.filter(o=>['late','soon'].includes(ews(o).level)).length;
  $('#nav').innerHTML=TABS.map(([k,v])=>`<button class="${TAB===k?'on':''}" onclick="go('${k}')">${v}${k==='ews'&&risk?`<span class="cnt">${risk}</span>`:''}</button>`).join('');
}
/* 고객용 사이트 바로가기: 로고 바로 아래. 미리보기에서는 PC에 나란히 둔 고객용 미리보기 폴더를 연다. */
function renderShopLink(){
  const u=PREVIEW?'../고객용사이트_미리보기/index.html':SHOP_URL;
  $('#shopLink').innerHTML=u?`<a class="shop-link" href="${esc(u)}" target="_blank" rel="noopener">고객용 사이트 <span aria-hidden="true">↗</span></a>`:'<span class="shop-link off">고객용 사이트 준비 중</span>';
}
function go(t){TAB=t;location.hash=t;renderNav();render()}
function renderBackupNote(){
  const lb=DB.settings.lastBackup;const el=$('#backupNote');
  if(!DB.orders.length&&!DB.customers.length){el.textContent='';return}
  if(!lb){el.className='backup-note warn';el.innerHTML='아직 백업한 적이 없어요 · <a href="#" onclick="exportBackup();return false">지금 백업</a>';return}
  const d=daysBetween(lb.slice(0,10),todayStr());
  el.className='backup-note'+(d>=7?' warn':'');
  el.innerHTML=`마지막 백업 ${d===0?'오늘':d+'일 전'} · <a href="#" onclick="exportBackup();return false">백업하기</a>`;
}
function render(){
  refreshDatalists();
  ({dash:renderDash,ews:renderEWS,orders:renderOrders,customers:renderCustomers,items:renderItems,costs:renderCosts,ship:renderShip,codes:renderCodes,settings:renderSettings}[TAB]||renderDash)();
}
function refreshDatalists(){
  $('#dlItems').innerHTML=DB.items.map(i=>`<option value="${esc(i.name)}">${esc(i.brand||'')}</option>`).join('');
  const sup=codeNames('supplier');$('#dlCategories').innerHTML=codeNames('category').map(s=>`<option value="${esc(s)}">`).join('');
  $('#dlBrands').innerHTML=codeList('brand').filter(b=>b.use!==false).map(b=>`<option value="${esc(b.name)}">${esc(b.alias||'')}</option>`).join('');
  $('#dlSuppliers').innerHTML=sup.map(s=>`<option value="${esc(s)}">`).join('');
}
function openModal(html){$('#modal').classList.remove('wide');$('#modal').innerHTML=html;$('#modalBg').classList.add('on')}
function closeModal(){$('#modalBg').classList.remove('on')}

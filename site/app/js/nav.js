/* ================= 네비게이션 ================= */
/* 왼쪽 메뉴 묶음: [묶음 이름, [[화면, 메뉴 이름], ...]]. 이름이 빈 묶음은 제목 없이 보인다. */
const NAV_GROUPS=[
  ['',[['dash','대시보드']]],
  ['주문·배송',[['orders','수주'],['ews','납기 EWS'],['ship','배송조회']]],
  ['고객·품목',[['customers','고객'],['items','품목'],['asks','상품 문의']]],
  ['운영 관리',[['costs','고정비'],['codes','공통코드'],['banner','고객 사이트 배너'],['notice','고객 사이트 공지·팝업'],['settings','설정·백업']]],
];
const TABS=NAV_GROUPS.flatMap(g=>g[1]);
let TAB=location.hash.slice(1)||'dash';
function renderNav(){
  renderShopLink();
  const risk=DB.orders.filter(o=>['late','soon'].includes(ews(o).level)).length;
  const btn=([k,v])=>`<button class="${TAB===k?'on':''}"${TAB===k?' aria-current="page"':''} onclick="go('${k}')">${v}${k==='ews'&&risk?`<span class="cnt">${risk}</span>`:''}</button>`;
  $('#nav').innerHTML=NAV_GROUPS.map(([name,tabs])=>`<div class="nav-group" role="group"${name?` aria-label="${name}"`:''}>${name?`<div class="nav-title">${name}</div>`:''}${tabs.map(btn).join('')}</div>`).join('');
}
/* 고객용 사이트 바로가기: 로고 바로 아래. 미리보기에서는 PC에 나란히 둔 고객용 미리보기 폴더를 연다. */
function renderShopLink(){
  const u=PREVIEW?'../고객용사이트_미리보기/index.html':SHOP_URL;
  $('#shopLink').innerHTML=u?`<a class="shop-link" href="${esc(u)}" target="_blank" rel="noopener" title="새 창에서 열기">고객용 사이트<span class="go" aria-hidden="true"><svg viewBox="0 0 10 10"><path d="M1.5 8.5l7-7M3 1.5h5.5V7"/></svg></span></a>`:'<span class="shop-link off">고객용 사이트 준비 중</span>';
}
/* 다른 화면으로 옮기면 모든 화면의 검색조건·조회 결과·정렬·선택·보기를 처음 상태로 되돌린다. 담은 품목(cart.js)만 남는다.
   같은 화면을 다시 그릴 때(저장, 자동 새로고침)는 보던 조건을 지킨다. */
function resetScreens(){
  Object.entries(SEARCH).forEach(([id,s])=>{s.reset();delete GRIDS[id]});
  DS=null;DS=DS_DEFAULT();delete GRIDS.dashItems; // DS를 비워야 보고 있던 보기도 첫 보기로 돌아간다
  EWSF='risk';SF='all';CODE_TAB='status';
}
function go(t){if(t!==TAB){resetScreens();scrollTo(0,0)}TAB=t;location.hash=t;renderNav();render()}
function renderBackupNote(){
  const lb=DB.settings.lastBackup;const el=$('#backupNote');
  if(!DB.orders.length&&!DB.customers.length){el.textContent='';return}
  if(!lb){el.className='backup-note warn';el.innerHTML='아직 백업한 적이 없어요 · <a href="#" onclick="exportBackup();return false">지금 백업</a>';return}
  const d=daysBetween(lb.slice(0,10),todayStr());
  el.className='backup-note'+(d>=7?' warn':'');
  el.innerHTML=`마지막 백업 ${d===0?'오늘':d+'일 전'} · <a href="#" onclick="exportBackup();return false">백업하기</a>`;
}
function render(){
  GROUP_IX=null; // 품목을 고친 뒤일 수 있다
  refreshDatalists();
  ({dash:renderDash,ews:renderEWS,orders:renderOrders,customers:renderCustomers,items:renderItems,asks:renderAsks,banner:renderBanner,notice:renderNotice,costs:renderCosts,ship:renderShip,codes:renderCodes,settings:renderSettings}[TAB]||renderDash)();
  cartSync();
}
function refreshDatalists(){
  const sup=codeNames('supplier');$('#dlCategories').innerHTML=codeNames('category').map(s=>`<option value="${esc(s)}">`).join('');
  $('#dlBrands').innerHTML=codeList('brand').filter(b=>b.use!==false).map(b=>`<option value="${esc(b.name)}">${esc(b.alias||'')}</option>`).join('');
  const mine=new Set(DB.items.map(i=>i.brand).filter(Boolean)),brands=brandIndex(codeList('brand')); // 품목 화면의 검색 칸에는 등록된 품목이 있는 브랜드만
  $('#dlItemBrands').innerHTML=[...mine].sort((a,b)=>a.localeCompare(b,'ko')).map(n=>`<option value="${esc(n)}">${esc(brandFind(n,brands)?.alias||'')}</option>`).join('');
  $('#dlSuppliers').innerHTML=sup.map(s=>`<option value="${esc(s)}">`).join('');
}
function openModal(html){if(!/^<h2>중복 품목/.test(html))DUP=null;$('#modal').classList.remove('wide');$('#modal').innerHTML=html;$('#modalBg').classList.add('on')}
function closeModal(){if(!noticeLeave())return;pickClose();DUP=null;$('#modalBg').classList.remove('on')}

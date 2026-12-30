/* ================= 설정·백업 ================= */
function renderSettings(){
  const s=DB.settings;
  $('#main').innerHTML=`<h2>설정 · 백업</h2>
  <div class="card"><h3>계정 · 보안</h3>
   <p class="small muted" style="margin-top:0">데이터는 클라우드(Supabase)에 저장되고, 관리자 계정으로 로그인하고 2단계 인증(인증 앱 6자리 코드)을 통과해야만 열 수 있어요. 로그인은 이 기기에서 ${CLOUD_KEEP_HOURS}시간(하루) 동안 유지되고, 그 뒤에는 다시 로그인해야 해요. 다른 사람과 같이 쓰는 PC에서는 다 쓰고 꼭 로그아웃해 주세요.</p>
   <div class="row"><span class="badge b-good">${esc(CLOUD.email||'')} · 2단계 인증 사용 중</span><div class="grow"></div>
   <button onclick="pwModal()">비밀번호 변경</button><button onclick="logout()">로그아웃</button></div></div>
  <div class="card"><h3>백업 / 복원</h3>
   <p class="small muted" style="margin-top:0">클라우드에 자동 저장되고 최근 60번의 저장본도 서버에 따로 보관돼요. 그래도 만일을 위해 <b>한 달에 한 번쯤 백업 파일을 PC에 저장</b>해 두세요. 예전 PC 버전에서 저장한 백업 파일을 여기서 복원하면 데이터를 그대로 옮길 수 있어요.</p>
   <div class="row"><button class="primary" onclick="exportBackup()">백업 파일 저장</button>
   <label class="btn">백업 파일에서 복원<input type="file" accept=".json" style="display:none" onchange="importBackup(this.files[0])"></label>
   <button onclick="exportCSV()">수주 내역 엑셀(CSV)로 내보내기</button></div></div>
  <div class="card"><h3>납기 경보 기준</h3>
   <div class="row">예상 납기까지 <input type="number" min="1" value="${s.warnDays}" style="width:70px" onchange="DB.settings.warnDays=num(this.value)||7;save()"> 일 이내면 '납기 임박'으로 표시</div></div>
  <div class="card"><h3>고객용 사이트</h3>
   <p class="small muted" style="margin-top:0">가격은 '가격 문의'로 표시돼요. 카카오톡 오픈채팅방 주소를 넣으면 고객이 상품 화면에서 '이 상품 문의하기'를 눌렀을 때 상품 이름과 링크가 든 글이 복사되고 채팅방이 열려요. 비워 두면 글을 복사하는 버튼만 나와요.</p>
   <div class="grid2"><label class="f">오픈채팅방 주소<input id="shChat" type="url" value="${esc(s.shop.chat)}" placeholder="https://open.kakao.com/o/..." onchange="saveShop()"></label>
   <label class="f">사업자 정보 (사이트 맨 아래에 표시)<input id="shBiz" value="${esc(s.shop.biz)}" placeholder="상호, 대표자, 사업자등록번호, 연락처" onchange="saveShop()"></label></div></div>
  <div class="card"><h3>고객용 목록 사진 가볍게 하기</h3>
   <p class="small muted" style="margin-top:0">지금까지 올린 상품의 대표 사진으로 목록에 쓸 작은 사진을 만들어요. 원래 사진은 그대로예요. 한 번만 하면 되고, 새로 올리는 사진은 자동으로 만들어져요. 끝날 때까지 이 창을 열어 두세요. 중간에 닫아도 다시 누르면 이어서 해요.</p>
   <div class="row"><button id="cardGo" onclick="makeCards()"></button><span id="cardMsg" class="small" role="status"></span></div></div>
  <div class="card"><h3>품목 자동 등록</h3>
   <label class="row"><input type="checkbox" ${s.autoRegister?'checked':''} onchange="DB.settings.autoRegister=this.checked;save()"> 수주 입력 때 처음 보는 품목은 품목 목록에 자동으로 등록</label></div>
  <div class="card"><h3>배송상태 자동 불러오기 (선택)</h3>
   <p class="small muted" style="margin-top:0">스마트택배(스윗트래커) API 키를 넣으면 관리 사이트와 고객용 사이트에서 배송상태를 자동으로 불러와요. 무료는 한 달에 송장 100개까지예요. 키는 스윗트래커 개발자 사이트(tracking.sweettracker.co.kr)에서 발급받을 수 있고, 고객용 사이트로는 나가지 않아요. 키가 없어도 택배사 조회 페이지 바로가기는 그대로 쓸 수 있어요.</p>
   <div class="row"><input id="tKey" value="${esc(s.trackerKey||'')}" placeholder="API 키" style="width:320px"><button onclick="DB.settings.trackerKey=$('#tKey').value.trim();save();toast('저장했어요')">저장</button></div></div>
  <div class="card"><h3>고객 안내 메시지 문구</h3>
   <p class="small muted" style="margin-top:0">쓸 수 있는 자리표시: {고객명} {품목} {진행상황} {원래납기} {새납기} {주문일} {택배사} {송장번호}</p>
   ${s.templates.map((t,i)=>`<div style="margin-bottom:12px"><div class="row"><input value="${esc(t.name)}" onchange="DB.settings.templates[${i}].name=this.value;save()" style="font-weight:700"><div class="grow"></div>${s.templates.length>1?`<button class="sm danger" onclick="if(confirm('이 문구를 삭제할까요?')){DB.settings.templates.splice(${i},1);save();renderSettings()}">삭제</button>`:''}</div>
   <textarea rows="8" style="margin-top:6px" onchange="DB.settings.templates[${i}].text=this.value;save();toast('저장했어요')">${esc(t.text)}</textarea></div>`).join('')}
   <button onclick="DB.settings.templates.push({name:'새 문구',text:'안녕하세요 {고객명}님, '});save();renderSettings()">+ 문구 추가</button>
   <button onclick="if(confirm('기본 문구로 되돌릴까요?')){DB.settings.templates=JSON.parse(JSON.stringify(DEFAULT_TEMPLATES));save();renderSettings()}">기본 문구로 되돌리기</button></div>
  <div class="card"><h3>처음 써보기</h3>
   <div class="row"><button onclick="loadSample()">예시 데이터 넣어보기</button>${sampleCount().total?`<button onclick="clearSample()">예시 데이터만 지우기 (${sampleCount().total}건)</button>`:''}</div>
   <div class="hint">예시 데이터는 2년치 고객·품목·수주(약 230건)예요. 직접 입력한 자료와 섞여 있어도 '예시 데이터만 지우기'를 누르면 예시만 깨끗이 지워져요.</div></div>`;
  cardShow();
}
/* 예전에 올린 대표 사진의 카드 사진(_2k_c.jpg)을 만든다. 이미 있으면 건너뛰므로 여러 번 눌러도 된다 */
const CARDS={on:false,stop:false,n:0,all:0,bad:0,msg:''};
function cardShow(){const b=$('#cardGo');if(!b)return;b.textContent=CARDS.on?'멈추기':'시작';$('#cardMsg').textContent=CARDS.on?`${CARDS.n.toLocaleString('ko-KR')} / ${CARDS.all.toLocaleString('ko-KR')} 확인했어요`:CARDS.msg}
async function makeCard(p){
  const to=p.replace(/_t\.jpg$/,'_c.jpg');
  if((await netFetch(photoUrl(to),{method:'HEAD',cache:'no-store'})).ok)return;
  let r=await netFetch(photoUrl(p.replace(/_t\.jpg$/,'_m.jpg')));if(!r.ok)r=await netFetch(photoUrl(p));if(!r.ok)throw new Error('사진을 받지 못했어요');
  const{error}=await SB.storage.from('item-photos').upload(to,await photoBlob(await shrinkPhoto(await r.blob(),PHOTO_CARD),.8),{contentType:'image/jpeg',cacheControl:'31536000'});
  if(error&&!/exists/i.test(error.message))throw error;
}
/* 관리 사이트를 PC로 열어 두면 예전 사진을 저절로 가볍게 만든다. 다 끝난 브라우저에서는 다시 하지 않는다 */
const CARDS_KEY='dbl_cards_done';
function lightPhotos(){if(PREVIEW)return;setTimeout(async()=>{
  if(BULK_BUSY)return;
  await bannerLighten().catch(()=>{});
  if(!IS_TOUCH&&!CARDS.on&&!localStorage.getItem(CARDS_KEY)&&CLOUD.uid)makeCards(2);
},15000)}
async function makeCards(lanes=4){
  if(CARDS.on){CARDS.stop=true;return}
  if(PREVIEW){toast('미리보기에서는 만들지 않아요');return}
  const l=DB.items.filter(i=>i.deleted!=='Y').map(i=>i.photos?.[0]).filter(p=>/_2k_t\.jpg$/.test(p||''));
  Object.assign(CARDS,{on:true,stop:false,n:0,all:l.length,bad:0,msg:''});cardShow();
  let next=0,login=false;
  await Promise.all(Array.from({length:lanes},async()=>{while(next<l.length&&!CARDS.stop){
    try{await makeCard(l[next++])}catch(e){CARDS.bad++;if(NO_RIGHT.test(e.message)){login=true;CARDS.stop=true}}
    CARDS.n++;cardShow();
  }}));
  CARDS.on=false;if(!login&&!CARDS.stop&&!CARDS.bad)localStorage.setItem(CARDS_KEY,'1');
  CARDS.msg=login?'로그인이 풀렸어요. 다시 로그인하고 눌러 주세요.':CARDS.stop?'멈췄어요. 다시 누르면 이어서 해요.':CARDS.bad?`${CARDS.bad}장은 만들지 못했어요. 다시 누르면 그 사진만 해요.`:`모두 끝났어요 (${l.length.toLocaleString('ko-KR')}장).`;
  cardShow();
}
function saveShop(){const v=$('#shChat').value.trim();if(v&&!/^https:\/\/open\.kakao\.com\/\S+$/.test(v)){alert('오픈채팅방 주소는 https://open.kakao.com/ 으로 시작해야 해요');return}
  DB.settings.shop.chat=v;DB.settings.shop.biz=$('#shBiz').value.trim();save();toast('저장했어요')}
function download(name,text,type){const a=document.createElement('a');a.href=URL.createObjectURL(new Blob([text],{type}));a.download=name;a.click();setTimeout(()=>URL.revokeObjectURL(a.href),1000)}
function exportBackup(){DB.settings.lastBackup=new Date().toISOString();save();download(`deblanc_백업_${todayStr()}.json`,JSON.stringify(DB,null,1),'application/json');toast('백업 파일을 저장했어요 (다운로드 폴더)')}
function importBackup(f){if(!f)return;const r=new FileReader();r.onload=()=>{try{const d=JSON.parse(r.result);if(!d.orders||!d.customers)throw 0;if(!confirm(`백업 파일로 복원할까요?\n고객 ${d.customers.length}명 · 품목 ${d.items.length}개 · 수주 ${d.orders.length}건\n지금 데이터는 이 백업으로 바뀝니다.`))return;DB=normalize(d);applyCodes();save();toast('복원했어요');render()}catch(e){alert('올바른 백업 파일이 아니에요')}};r.readAsText(f)}
function exportCSV(){
  const rows=[['주문번호','주문일','고객','연락처','채널','브랜드','품목','수량','원가(개당)','판매가(개당)','원가합계','판매액','이익','공급처','진행상황','결제','약속납기','예상납기','택배사','송장번호','안내횟수','메모']];
  DB.orders.forEach(o=>o.lines.forEach(l=>rows.push([o.no,o.date,custName(o.customerId),cust(o.customerId)?.phone||'',o.channel,l.brand,l.name,l.qty,l.cost,l.price,lineCost(l),lineSales(l),lineSales(l)-lineCost(l),l.supplier||'',o.status,o.pay,o.promisedDate,o.expectedDate,o.courier,o.invoice,(o.history||[]).length,o.memo])));
  download(`deblanc_수주_${todayStr()}.csv`,'\ufeff'+rows.map(r=>r.map(v=>'"'+String(v??'').replace(/"/g,'""')+'"').join(',')).join('\r\n'),'text/csv');
}

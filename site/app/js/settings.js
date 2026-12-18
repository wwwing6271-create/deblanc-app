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
  <div class="card"><h3>품목 자동 등록</h3>
   <label class="row"><input type="checkbox" ${s.autoRegister?'checked':''} onchange="DB.settings.autoRegister=this.checked;save()"> 수주 입력 때 처음 보는 품목은 품목 목록에 자동으로 등록</label></div>
  <div class="card"><h3>배송상태 자동 불러오기 (선택)</h3>
   <p class="small muted" style="margin-top:0">스마트택배(스윗트래커) API 키를 넣으면 배송조회 화면에서 택배사별 배송상태를 자동으로 불러와요. 키는 스윗트래커 개발자 사이트(tracking.sweettracker.co.kr)에서 발급받을 수 있어요. 키가 없어도 택배사 조회 페이지 바로가기는 그대로 쓸 수 있어요.</p>
   <div class="row"><input id="tKey" value="${esc(s.trackerKey||'')}" placeholder="API 키" style="width:320px"><button onclick="DB.settings.trackerKey=$('#tKey').value.trim();save();toast('저장했어요')">저장</button></div></div>
  <div class="card"><h3>고객 안내 메시지 문구</h3>
   <p class="small muted" style="margin-top:0">쓸 수 있는 자리표시: {고객명} {품목} {진행상황} {원래납기} {새납기} {주문일} {택배사} {송장번호}</p>
   ${s.templates.map((t,i)=>`<div style="margin-bottom:12px"><div class="row"><input value="${esc(t.name)}" onchange="DB.settings.templates[${i}].name=this.value;save()" style="font-weight:700"><div class="grow"></div>${s.templates.length>1?`<button class="sm danger" onclick="if(confirm('이 문구를 삭제할까요?')){DB.settings.templates.splice(${i},1);save();renderSettings()}">삭제</button>`:''}</div>
   <textarea rows="8" style="margin-top:6px" onchange="DB.settings.templates[${i}].text=this.value;save();toast('저장했어요')">${esc(t.text)}</textarea></div>`).join('')}
   <button onclick="DB.settings.templates.push({name:'새 문구',text:'안녕하세요 {고객명}님, '});save();renderSettings()">+ 문구 추가</button>
   <button onclick="if(confirm('기본 문구로 되돌릴까요?')){DB.settings.templates=JSON.parse(JSON.stringify(DEFAULT_TEMPLATES));save();renderSettings()}">기본 문구로 되돌리기</button></div>
  <div class="card"><h3>처음 써보기</h3>
   <div class="row"><button onclick="loadSample()">예시 데이터 넣어보기</button><button class="danger" onclick="resetAll()">모든 데이터 지우기</button></div>
   <div class="hint">예시 데이터로 화면을 둘러본 뒤 '모든 데이터 지우기'로 비우고 실제 입력을 시작하면 돼요.</div></div>`;
}
function download(name,text,type){const a=document.createElement('a');a.href=URL.createObjectURL(new Blob([text],{type}));a.download=name;a.click();setTimeout(()=>URL.revokeObjectURL(a.href),1000)}
function exportBackup(){DB.settings.lastBackup=new Date().toISOString();save();download(`deblanc_백업_${todayStr()}.json`,JSON.stringify(DB,null,1),'application/json');toast('백업 파일을 저장했어요 (다운로드 폴더)')}
function importBackup(f){if(!f)return;const r=new FileReader();r.onload=()=>{try{const d=JSON.parse(r.result);if(!d.orders||!d.customers)throw 0;if(!confirm(`백업 파일로 복원할까요?\n고객 ${d.customers.length}명 · 품목 ${d.items.length}개 · 수주 ${d.orders.length}건\n지금 데이터는 이 백업으로 바뀝니다.`))return;DB=normalize(d);applyCodes();save();toast('복원했어요');render()}catch(e){alert('올바른 백업 파일이 아니에요')}};r.readAsText(f)}
function exportCSV(){
  const rows=[['주문번호','주문일','고객','연락처','채널','브랜드','품목','수량','원가(개당)','판매가(개당)','원가합계','판매액','이익','공급처','진행상황','결제','약속납기','예상납기','택배사','송장번호','안내횟수','메모']];
  DB.orders.forEach(o=>o.lines.forEach(l=>rows.push([o.no,o.date,custName(o.customerId),cust(o.customerId)?.phone||'',o.channel,l.brand,l.name,l.qty,l.cost,l.price,lineCost(l),lineSales(l),lineSales(l)-lineCost(l),l.supplier||'',o.status,o.pay,o.promisedDate,o.expectedDate,o.courier,o.invoice,(o.history||[]).length,o.memo])));
  download(`deblanc_수주_${todayStr()}.csv`,'\ufeff'+rows.map(r=>r.map(v=>'"'+String(v??'').replace(/"/g,'""')+'"').join(',')).join('\r\n'),'text/csv');
}
function resetAll(){if(!confirm('모든 고객·품목·수주 데이터를 지울까요? 되돌릴 수 없어요.\n(먼저 백업 파일을 저장해두는 걸 추천해요)'))return;if(!confirm('정말 지울까요?'))return;const s=DB.settings;DB=blankDB();DB.settings.templates=s.templates;DB.settings.trackerKey=s.trackerKey;DB.settings.codes=s.codes;applyCodes();save();render()}
function loadSample(){
  if(DB.orders.length&&!PREVIEW&&!confirm('지금 데이터에 예시 데이터를 더할까요?'))return;
  const d=n=>{const t=new Date();t.setDate(t.getDate()+n);return t.getFullYear()+'-'+String(t.getMonth()+1).padStart(2,'0')+'-'+String(t.getDate()).padStart(2,'0')};
  const C=[['김지은','010-1234-5678','인스타그램','@jieun_k'],['박서연','010-2222-3333','스레드','@sy.park'],['이민정','010-4444-5555','블로그',''],['최유나','010-6666-7777','인스타그램','@yuna.c']].map(([name,phone,channel,handle])=>({id:uid(),name,phone,channel,handle,address:'',memo:'',createdAt:d(-60)}));
  DB.customers.push(...C);
  const mk=(ci,date,lines,status,prom,exp,extra={})=>{const o={id:uid(),date:d(date),customerId:C[ci].id,channel:C[ci].channel,lines,status,pay:'완납',ship:lines.some(l=>/국내/.test(l.supplier))?'국내배송':'해외배송',promisedDate:prom==null?'':d(prom),expectedDate:exp==null?'':d(exp),courier:'',invoice:'',memo:'',history:[],...extra};o.no=nextOrderNo(o.date);
    o.lines.forEach(l=>{addCode('supplier',l.supplier);let it=DB.items.find(x=>x.name===l.name&&x.brand===l.brand);if(!it){it={id:uid(),name:l.name,brand:l.brand,category:'',cost:l.cost,price:l.price,supplier:l.supplier,memo:'',auto:true};DB.items.push(it)}l.itemId=it.id});DB.orders.push(o)};
  const L=(brand,name,cost,price,supplier,qty=1)=>({brand,name,cost,price,supplier,qty});
  mk(0,-40,[L('CHANEL','클래식 플랩백 미디움',13800000,15200000,'파리 바이어 A')],'통관중',-3,null);
  mk(1,-25,[L('HERMES','에르백 31',4200000,4900000,'파리 바이어 A')],'해외배송중',4,null);
  mk(2,-20,[L('BOTTEGA VENETA','카세트백',2900000,3450000,'밀라노 바이어 B')],'해외발주',15,null);
  mk(3,-35,[L('LOEWE','퍼즐백 스몰',2700000,3200000,'국내 수입처 C'),L('LOEWE','카드지갑',380000,480000,'국내 수입처 C')],'국내입고',-1,2);
  mk(0,-70,[L('CELINE','트리오페 숄더백',3600000,4150000,'파리 바이어 A')],'배송완료',-50,null,{courier:'CJ대한통운',invoice:'123456789012'});
  mk(1,-55,[L('CHANEL','클래식 카드지갑',780000,920000,'파리 바이어 A',2)],'발송완료',-30,-28,{courier:'우체국택배',invoice:'6012345678901'});
  mk(2,-100,[L('HERMES','에르백 31',4150000,4850000,'파리 바이어 A')],'배송완료',-80,null);
  mk(3,-5,[L('BOTTEGA VENETA','카세트백',2950000,3500000,'밀라노 바이어 B')],'주문접수',25,null);
  save();toast('예시 데이터를 넣었어요');go('dash');
}

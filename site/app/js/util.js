/* ================= 유틸 ================= */
const $=s=>document.querySelector(s);
const esc=s=>String(s??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const uid=()=>Date.now().toString(36)+Math.random().toString(36).slice(2,7);
const num=v=>{const n=Number(String(v??'').replace(/[^0-9.-]/g,''));return isFinite(n)?n:0};
const won=n=>(Math.round(n)||0).toLocaleString('ko-KR')+'원';
const wonShort=n=>{const a=Math.abs(n);if(a>=1e8)return(n/1e8).toFixed(1).replace(/\.0$/,'')+'억';if(a>=1e4)return Math.round(n/1e4).toLocaleString('ko-KR')+'만';return Math.round(n).toLocaleString('ko-KR')};
const pct=(a,b)=>b?(a/b*100).toFixed(1)+'%':'-';
const todayStr=()=>{const d=new Date();return d.getFullYear()+'-'+String(d.getMonth()+1).padStart(2,'0')+'-'+String(d.getDate()).padStart(2,'0')};
const daysBetween=(a,b)=>Math.round((new Date(b+'T00:00:00')-new Date(a+'T00:00:00'))/864e5);
const fmtDate=s=>s?s.slice(2).replace(/-/g,'.'):'-';
const krDate=s=>{if(!s)return'미정';const d=new Date(s+'T00:00:00');return`${d.getMonth()+1}월 ${d.getDate()}일(${'일월화수목금토'[d.getDay()]})`};
function toast(m){const t=$('#toast');t.textContent=m;t.style.display='block';clearTimeout(t._h);t._h=setTimeout(()=>t.style.display='none',2200)}
const cust=id=>DB.customers.find(c=>c.id===id)||DB.trash?.customers.find(c=>c.id===id);
const custName=id=>cust(id)?.name||'(삭제된 고객)';
const lineSales=l=>num(l.price)*num(l.qty||1);
const lineCost=l=>num(l.cost)*num(l.qty||1);
const oSales=o=>o.lines.reduce((s,l)=>s+lineSales(l),0);
const oCost=o=>o.lines.reduce((s,l)=>s+lineCost(l),0);
const itemLabel=l=>[l.brand,l.name].filter(Boolean).join(' ');
const oItems=o=>{const n=o.lines.map(itemLabel);return n.length>1?n[0]+` 외 ${n.length-1}건`:(n[0]||'-')};
const courier=n=>COURIERS.find(c=>c.name===n);
const trackUrl=(c,no)=>{const x=courier(c);return x&&no?x.url.replace('{no}',encodeURIComponent(String(no).replace(/[^0-9A-Za-z]/g,''))):''};

/* 납기 위험도 */
function ews(o){
  if(!OPEN_STATUSES.includes(o.status))return{level:'done',d:null};
  const due=o.expectedDate||o.promisedDate;
  if(!due)return{level:'nodate',d:null};
  const d=daysBetween(todayStr(),due);
  if(d<0)return{level:'late',d};
  if(d<=num(DB.settings.warnDays))return{level:'soon',d};
  return{level:'ok',d};
}
function ewsBadge(o){
  const e=ews(o);
  if(e.level==='late')return`<span class="badge b-crit">지연 ${-e.d}일</span>`;
  if(e.level==='soon')return`<span class="badge b-warn">${e.d===0?'오늘':'D-'+e.d}</span>`;
  if(e.level==='ok')return`<span class="badge b-good">D-${e.d}</span>`;
  if(e.level==='nodate')return`<span class="badge b-gray">납기 미정</span>`;
  return'';
}
const lastContact=o=>(o.history||[]).slice(-1)[0];

/* 삭제는 완전삭제가 아니라 삭제 표시(deleted:'Y')를 붙여 DB.trash로 옮긴다. 검색에서 '삭제 여부'로 다시 볼 수 있고 복원할 수 있다.
   품목만은 삭제된 목록에서 한 번 더 삭제하면 완전히 지운다(items.js purgeItems). */
const nowStamp=()=>new Date(Date.now()-new Date().getTimezoneOffset()*6e4).toISOString().slice(0,19);
const KIND_NAME={orders:'수주',customers:'고객',items:'품목',costs:'고정비'};
const inTrash=(kind,id)=>DB.trash[kind].find(x=>x.id===id);
function softDelete(kind,id){const a=DB[kind];const i=a.findIndex(x=>x.id===id);if(i<0)return null;const[x]=a.splice(i,1);x.deleted='Y';x.deletedAt=nowStamp();x.deletedBy=(typeof CLOUD==='object'&&CLOUD.email)||'';DB.trash[kind].push(x);return x}
function restoreItem(kind,id){const t=DB.trash[kind];const i=t.findIndex(x=>x.id===id);if(i<0)return null;const[x]=t.splice(i,1);delete x.deleted;delete x.deletedAt;delete x.deletedBy;DB[kind].push(x);
  if(kind==='orders'&&inTrash('customers',x.customerId))restoreItem('customers',x.customerId);return x}
const delSrc=(kind,del)=>del==='Y'?DB.trash[kind]:del===''?[...DB[kind],...DB.trash[kind]]:DB[kind];
const DEL_FIELD={k:'del',label:'삭제 여부',type:'select',options:[['N','N (사용 중)'],['Y','Y (삭제됨)'],['','전체']]};
const DEL_COL={k:'deletedAt',label:'삭제',render:r=>r.deleted==='Y'?`<span class="badge b-crit">삭제 ${fmtDate((r.deletedAt||'').slice(0,10))}</span>`:'',csvVal:r=>r.deleted==='Y'?'Y':'N'};
function trashModal(kind,id){
  const x=inTrash(kind,id);if(!x)return;
  const rows=kind==='orders'?[['주문번호',esc(x.no)],['주문일',fmtDate(x.date)],['고객',esc(custName(x.customerId))],['품목',esc(oItems(x))],['판매액',won(oSales(x))],['진행상황',esc(x.status)]]
    :kind==='customers'?[['이름',esc(x.name)],['연락처',esc(x.phone)],['통관부호',esc(x.customs)],['채널',esc(x.channel)],['SNS',esc(x.handle)],['메모',esc(x.memo)]]
    :kind==='costs'?[['이름',esc(x.name)],['분류',esc(x.category)],['금액',won(x.amount)],['주기',x.cycle==='once'?'한 번':'매월'],['기간',`${esc(x.from)} ~ ${esc(x.to||'계속')}`]]
    :[['브랜드',esc(x.brand)],['품목명',esc(x.name)],['분류',esc(x.category)],['공급처',esc(x.supplier)]];
  openModal(`<h2>삭제된 ${KIND_NAME[kind]} <button onclick="closeModal()">닫기</button></h2>
  ${detailGrid([...rows,['삭제 여부','<span class="badge b-crit">Y</span>'],['삭제한 때',esc((x.deletedAt||'').replace('T',' ').slice(0,16))],['삭제한 사람',esc(x.deletedBy||'-')]])}
  <div class="hint">삭제된 자료는 대시보드·납기 EWS·집계에서 빠져요. 복원하면 다시 원래대로 쓰여요.</div>
  <div class="foot">${kind==='items'?`<button class="danger" onclick="purgeItems(['${id}'])">영구 삭제</button><div class="grow"></div>`:''}<button onclick="closeModal()">닫기</button><button class="primary" onclick="restoreItem('${kind}','${id}');save();closeModal();toast('복원했어요');render()">복원</button></div>`);
}

/* ================= 공통코드 관리 =================
   DB.settings.codes = { status, pay, ship, channel, category, supplier, brand, courier }
   - 이름을 바꾸면 이미 입력된 수주·고객·품목의 값도 함께 바뀐다.
   - 품목 분류는 그 아래 상세분류(subs: 이름 목록)를 가진다. 품목에는 category와 sub 두 값으로 적는다.
   - 쓰고 있는 코드는 삭제 대신 '사용 안 함'으로 숨길 수 있다(기존 자료는 그대로).
*/
const CODE_GROUPS=[
  {k:'status',label:'진행상황',desc:'수주의 진행 단계예요. 순서대로 표시되고, 유형에 따라 납기 경보·배송조회·집계가 동작해요.'},
  {k:'pay',label:'결제 상태',desc:'수주 입력의 결제 항목에 나오는 값이에요.'},
  {k:'ship',label:'배송 구분',desc:'수주가 국내배송인지 해외배송인지 고르는 값이에요. 수주 조회에서도 이 값으로 찾을 수 있어요.'},
  {k:'costcat',label:'고정비 분류',desc:'고정비 화면에서 비용을 나누는 분류예요. 대시보드 손익에서 이 분류로 묶어 보여줘요.'},
  {k:'channel',label:'판매 채널',desc:'수주와 고객의 판매 채널이에요.'},
  {k:'category',label:'품목 분류',desc:'품목의 분류예요. 분류마다 상세분류(예: 의류의 남성의류, 여성의류)를 둘 수 있고, 품목 화면과 고객용 사이트의 검색조건에 쓰여요.'},
  {k:'supplier',label:'공급처',desc:'물건을 가져오는 분(바이어·수입처)이에요. 수주나 품목에 새 공급처를 입력하면 자동으로 추가돼요.'},
  {k:'brand',label:'브랜드',desc:'브랜드마다 대표 이름 하나만 써요. 다른 표기(예: 디올, Dior)로 입력해도 대표 이름(DIOR)으로 저장돼요.'},
  {k:'courier',label:'택배사',desc:'배송조회에 쓰는 택배사예요. 조회 주소의 {no} 자리에 송장번호가 들어가요.'}
];
let CODE_TAB='status';
const codeList=k=>DB.settings.codes[k];
function codeNames(k,all){return(codeList(k)||[]).filter(x=>all||x.use!==false).map(x=>x.name)}
function addCode(k,name){name=String(name||'').trim();if(!name)return;const l=codeList(k);if(!l.some(x=>x.name===name))l.push({name,use:true})}
/* 각 코드가 몇 건에서 쓰이는지: [종류, 건수] 목록. 한 주문에 같은 값이 여러 줄 있어도 주문은 1건으로 센다. */
function codeUses(k,name){
  const orders=f=>['주문',DB.orders.filter(o=>o[f]===name).length];
  const lines=f=>['주문',DB.orders.filter(o=>o.lines.some(l=>l[f]===name)).length];
  const items=f=>['품목',DB.items.filter(i=>i[f]===name).length];
  switch(k){
    case'status':case'pay':case'ship':case'courier':return[orders(k)];
    case'costcat':return[['고정비',DB.costs.filter(c=>c.category===name).length]];
    case'channel':return[orders('channel'),['고객',DB.customers.filter(c=>c.channel===name).length]];
    case'category':return[items('category')];
    case'supplier':case'brand':return[items(k),lines(k)];
  }
  return[];
}
const codeUsage=(k,name)=>codeUses(k,name).reduce((n,[,c])=>n+c,0);
const codeUsageText=(k,name)=>codeUses(k,name).map(([l,c])=>`${l} ${c}`).join(' · ');
function renameCode(k,from,to){
  if(from===to)return;
  const ALL=k=>[...DB[k],...DB.trash[k]];
  const set=(arr,f)=>arr.forEach(x=>{if(x[f]===from)x[f]=to});
  switch(k){
    case'status':set(ALL('orders'),'status');ALL('orders').forEach(o=>(o.history||[]).forEach(h=>{if(h.status===from)h.status=to}));ALL('orders').forEach(o=>{if(o.ret?.from===from)o.ret.from=to});break;
    case'pay':set(ALL('orders'),'pay');break;
    case'ship':set(ALL('orders'),'ship');break;
    case'costcat':set(ALL('costs'),'category');break;
    case'channel':set(ALL('orders'),'channel');set(ALL('customers'),'channel');break;
    case'category':set(ALL('items'),'category');break;
    case'supplier':set(ALL('items'),'supplier');ALL('orders').forEach(o=>set(o.lines,'supplier'));break;
    case'brand':set(ALL('items'),'brand');ALL('orders').forEach(o=>set(o.lines,'brand'));break;
    case'courier':set(ALL('orders'),'courier');break;
  }
}

/* ---------- 상세분류: 품목 분류 하나를 더 나눈 이름 ---------- */
const subNames=cat=>codeList('category').find(x=>x.name===cat)?.subs||[];
const subFit=(cat,sub)=>subNames(cat).includes(sub)?sub:''; // 분류를 바꿨을 때 그 분류에 없는 상세분류는 비운다
const catText=x=>[x.category,x.sub].filter(Boolean).join(' > ');
/* 선택 칸의 목록. now가 목록에 없어도(공통코드에서 빠진 값) 저장된 값은 보인다 */
const subOptions=(cat,now='')=>{const l=subNames(cat),all=now&&!l.includes(now)?[...l,now]:l;
  return`<option value="">${all.length?'정하지 않음':cat?'상세분류 없음':'분류 먼저'}</option>${all.map(n=>`<option value="${esc(n)}" ${n===now?'selected':''}>${esc(n)}</option>`).join('')}`};
function subSync(el,cat,now=subFit(cat,el.value)){el.innerHTML=subOptions(cat,now);el.disabled=el.options.length<2}
const subUsage=(cat,name)=>DB.items.filter(i=>i.category===cat&&i.sub===name).length;
function subCell(x,i){
  return`<td><div class="subs">${(x.subs||[]).map((n,j)=>`<span class="sub-chip"><button type="button" onclick="subRename(${i},${j})" title="이름 바꾸기">${esc(n)} <i>${subUsage(x.name,n).toLocaleString('ko-KR')}</i></button><button type="button" onclick="subDel(${i},${j})" aria-label="${esc(n)} 삭제" title="삭제">×</button></span>`).join('')}<button type="button" class="sm" onclick="subAdd(${i})">+ 상세분류</button></div></td>`;
}
function subAdd(i){
  const x=codeList('category')[i],v=prompt(`'${x.name}'에 넣을 상세분류 이름\n여러 개면 쉼표로 나눠 적어 주세요. 예: 남성의류, 여성의류`);if(!v)return;
  const l=[...(x.subs||[])],n=l.length;v.split(',').map(s=>s.trim()).filter(Boolean).forEach(s=>{if(!l.includes(s))l.push(s)});
  if(l.length===n){toast('이미 있는 이름이에요');return}
  x.subs=l;codesChanged();toast(`상세분류 ${l.length-n}개를 추가했어요`);
}
function subRename(i,j){
  const x=codeList('category')[i],from=x.subs[j],to=(prompt(`'${from}'의 새 이름\n이미 등록한 품목의 상세분류도 함께 바뀌어요.`,from)||'').trim();if(!to||to===from)return;
  if(x.subs.includes(to)){toast('같은 이름이 이미 있어요');return}
  [...DB.items,...DB.trash.items].forEach(it=>{if(it.category===x.name&&it.sub===from)it.sub=to});
  x.subs[j]=to;codesChanged();toast('바꿨어요');
}
function subDel(i,j){
  const x=codeList('category')[i],name=x.subs[j],n=subUsage(x.name,name);
  if(n){alert(`'${name}'은(는) 품목 ${n}개가 쓰고 있어서 지울 수 없어요.\n품목 화면에서 다른 상세분류로 바꾼 뒤 지워 주세요.`);return}
  if(!confirm(`'${name}'을(를) 지울까요?`))return;
  x.subs.splice(j,1);codesChanged();
}

/* ---------- 브랜드 ---------- */
const brandCode=v=>brandFind(v,brandIndex(codeList('brand')));
const brandName=v=>brandCode(v)?.name||String(v||'').trim();
/* 여러 줄을 거를 때는 index를 한 번만 만들어 넘긴다 */
const brandHas=(brand,q,index)=>has(brand,q)||has(brandText(brand,index),q);
/* 저장할 때: 대표 이름을 돌려준다. 처음 보는 브랜드는 확인받고 등록하며, 취소하면 null. */
function askBrand(v){
  v=String(v||'').trim();if(!v)return'';
  const b=brandCode(v);if(b)return b.name;
  if(!confirm(`'${v}'은(는) 공통코드에 없는 브랜드예요. 새 브랜드로 등록할까요?\n\n이미 있는 브랜드의 다른 표기라면 [취소]를 누르고 목록에서 골라주세요.`))return null;
  codeList('brand').push({name:v,alias:'',use:true});return v;
}
function brandSetAliases(b,list){const seen=new Set([brandKey(b.name)]);b.alias=list.filter(a=>{const k=brandKey(a);return k&&!seen.has(k)&&seen.add(k)}).join(', ')}
function brandMerge(from,to){
  renameCode('brand',from.name,to.name);
  const l=codeList('brand');l.splice(l.indexOf(from),1);
  brandSetAliases(to,[...brandAliases(to),from.name,...brandAliases(from)]);
}
const brandMergeOk=(from,to)=>confirm(`'${from.name}'을(를) '${to.name}'(으)로 합칠까요?\n이미 입력된 자료(${codeUsageText('brand',from.name)})의 브랜드가 '${to.name}'(으)로 바뀌고, 앞으로 '${from.name}'(으)로 입력해도 '${to.name}'(으)로 저장돼요.`);
function brandRename(x,to,inp){
  const other=brandFind(to,brandIndex(codeList('brand').filter(b=>b!==x)));
  if(other){if(!brandMergeOk(x,other)){inp.value=x.name;return}brandMerge(x,other);codesChanged();toast('합쳤어요');return}
  const n=codeUsage('brand',x.name),from=x.name;
  if(n&&!confirm(`'${from}'을(를) '${to}'(으)로 바꿀까요?\n이미 입력된 자료(${codeUsageText('brand',from)})의 값도 함께 바뀌어요.`)){inp.value=from;return}
  renameCode('brand',from,to);x.name=to;brandSetAliases(x,[...brandAliases(x),from]);codesChanged();toast('바꿨어요');
}
function brandAlias(i,inp){
  const x=codeList('brand')[i],keep=[];
  for(const a of brandAliases({alias:inp.value})){
    const other=brandFind(a,brandIndex(codeList('brand').filter(b=>b!==x)));
    if(!other){keep.push(a);continue}
    if(brandKey(other.name)!==brandKey(a)){toast(`'${a}'은(는) 이미 ${other.name}의 다른 표기예요`);continue}
    if(brandMergeOk(other,x)){brandMerge(other,x);keep.push(a,...brandAliases(other))}
  }
  brandSetAliases(x,keep);codesChanged();
}

function renderCodes(){
  const g=CODE_GROUPS.find(x=>x.k===CODE_TAB);const list=codeList(CODE_TAB);
  const extraHead=CODE_TAB==='status'?'<th style="width:150px">유형</th><th>고객 안내 문구용 설명</th>':CODE_TAB==='courier'?'<th style="width:90px">조회 코드</th><th>조회 주소</th>':CODE_TAB==='supplier'?'<th style="width:160px">연락처</th><th>메모</th>':CODE_TAB==='brand'?'<th>다른 표기 (쉼표로 구분)</th>':CODE_TAB==='category'?'<th>상세분류 (숫자는 품목 수)</th>':'';
  const extraCells=(x,i)=>CODE_TAB==='status'?`<td><select ${x.ret?'disabled title="반품 버튼이 쓰는 단계라 바꿀 수 없어요"':''} onchange="codeSet(${i},'type',this.value)">${STATUS_TYPES.map(([v,l])=>`<option value="${v}" ${x.type===v?'selected':''}>${l}</option>`).join('')}</select></td><td><input value="${esc(x.desc||'')}" onchange="codeSet(${i},'desc',this.value)"></td>`
    :CODE_TAB==='courier'?`<td><input value="${esc(x.code||'')}" onchange="codeSet(${i},'code',this.value)"></td><td><input value="${esc(x.url||'')}" onchange="codeSet(${i},'url',this.value)" placeholder="https://...{no}"></td>`
    :CODE_TAB==='supplier'?`<td><input value="${esc(x.contact||'')}" onchange="codeSet(${i},'contact',this.value)"></td><td><input value="${esc(x.memo||'')}" onchange="codeSet(${i},'memo',this.value)"></td>`
    :CODE_TAB==='brand'?`<td><input value="${esc(x.alias||'')}" onchange="brandAlias(${i},this)" placeholder="예: 디올, 크리스찬 디올"></td>`:CODE_TAB==='category'?subCell(x,i):'';
  $('#main').innerHTML=`<div class="toolbar"><h2>공통코드</h2><span class="muted small">화면 곳곳의 선택 목록에 쓰이는 값을 관리해요</span></div>
  <div class="codes">
    <div class="code-tabs card">${CODE_GROUPS.map(x=>`<button class="${x.k===CODE_TAB?'on':''}" onclick="CODE_TAB='${x.k}';renderCodes()"><span>${x.label}</span><span class="muted small">${codeList(x.k).length}</span></button>`).join('')}</div>
    <div class="card">
      <div class="grid-bar"><b>${g.label}</b><div class="grow"></div><button class="sm primary" onclick="codeAdd()">+ 추가</button></div>
      <p class="small muted" style="margin:-6px 0 14px">${g.desc}</p>
      ${CODE_TAB==='status'?`<p class="small muted" style="margin:-8px 0 14px">유형: <b>진행 중</b>·<b>발송 대기</b>는 납기 경보 대상, <b>발송 대기</b>는 배송조회의 발송 대기 목록에도 나와요. 송장을 넣으면 조회 결과에 따라 자동으로 바뀌어요. 통관이 시작되면 ${clearStatus()?`<b>${esc(clearStatus())}</b> 단계로`:'(통관 단계가 없어 그대로)'}, 택배가 움직이면 첫 번째 <b>발송 완료</b> 단계로, 배송이 끝나면 첫 번째 <b>배송 완료</b> 단계로 가요. 국내배송은 배송조회에서 송장을 넣는 즉시 발송 완료가 돼요. 뒤로 돌아가지는 않아요. <b>취소·반품</b>은 매출 집계에서 빠져요.</p>`:''}
      <div class="grid-wrap"><table class="grid code-grid"><thead><tr><th style="width:70px">순서</th><th style="width:${CODE_TAB==='courier'?'150px':'200px'}">이름</th>${extraHead}<th style="width:130px" class="n">사용 건수</th><th style="width:80px">사용</th><th style="width:60px"></th></tr></thead><tbody>
      ${list.map((x,i)=>`<tr class="${x.use===false?'off':''}"><td class="nowrap"><button class="sm icon" onclick="codeMove(${i},-1)" ${i===0?'disabled':''} title="위로">↑</button><button class="sm icon" onclick="codeMove(${i},1)" ${i===list.length-1?'disabled':''} title="아래로">↓</button></td>
        <td><input value="${esc(x.name)}" onchange="codeRename(${i},this)"></td>${extraCells(x,i)}
        <td class="n nowrap">${codeUsageText(CODE_TAB,x.name)}</td>
        <td>${CODE_TAB==='status'?'<span class="muted small">항상</span>':`<label class="row"><input type="checkbox" ${x.use!==false?'checked':''} onchange="codeSet(${i},'use',this.checked)"></label>`}</td>
        <td><button class="sm danger icon" onclick="codeDel(${i})" title="삭제">×</button></td></tr>`).join('')||`<tr><td colspan="8" class="empty">등록된 코드가 없습니다</td></tr>`}
      </tbody></table></div>
      <div class="hint">이름을 바꾸면 이미 입력된 자료의 값도 함께 바뀌어요. 쓰고 있는 코드는 지울 수 없고, '사용'을 끄면 새로 입력할 때 목록에서만 숨겨져요.${CODE_TAB==='brand'?' 두 브랜드를 하나로 합치려면 한쪽 이름을 다른 쪽 이름과 똑같이 바꾸세요.':CODE_TAB==='category'?' 상세분류는 이름을 누르면 바꿀 수 있어요.':''}</div>
    </div>
  </div>`;
}
function codesChanged(){applyCodes();save();renderCodes()}
function codeSet(i,f,v){codeList(CODE_TAB)[i][f]=typeof v==='string'?v.trim():v;codesChanged()}
function codeRename(i,inp){
  const l=codeList(CODE_TAB),x=l[i],to=inp.value.trim();
  if(!to){toast('이름을 비울 수 없어요');inp.value=x.name;return}
  if(CODE_TAB==='brand')return brandRename(x,to,inp);
  if(l.some((y,j)=>j!==i&&y.name===to)){toast('같은 이름이 이미 있어요');inp.value=x.name;return}
  const n=codeUsage(CODE_TAB,x.name);
  if(n&&!confirm(`'${x.name}'을(를) '${to}'(으)로 바꿀까요?\n이미 입력된 자료(${codeUsageText(CODE_TAB,x.name)})의 값도 함께 바뀌어요.`)){inp.value=x.name;return}
  renameCode(CODE_TAB,x.name,to);x.name=to;codesChanged();toast('바꿨어요');
}
function codeMove(i,d){const l=codeList(CODE_TAB);const j=i+d;if(j<0||j>=l.length)return;[l[i],l[j]]=[l[j],l[i]];codesChanged()}
function codeAdd(){
  const name=prompt('새 코드 이름');if(!name||!name.trim())return;
  const l=codeList(CODE_TAB);if(l.some(x=>x.name===name.trim())){toast('같은 이름이 이미 있어요');return}
  if(CODE_TAB==='brand'){const b=brandCode(name);if(b){toast(`이미 ${b.name}(으)로 등록돼 있어요`);return}}
  const x={name:name.trim(),use:true};
  if(CODE_TAB==='brand')x.alias='';
  if(CODE_TAB==='status'){x.type='open';x.desc='';delete x.use}
  if(CODE_TAB==='courier'){x.code='';x.url=''}
  l.push(x);codesChanged();
}
function codeDel(i){
  const l=codeList(CODE_TAB),x=l[i],n=codeUsage(CODE_TAB,x.name);
  if(n){alert(`'${x.name}'은(는) 쓰고 있어서(${codeUsageText(CODE_TAB,x.name)}) 지울 수 없어요.${CODE_TAB==='status'?'':'\n대신 사용을 끄면 새로 입력할 때 목록에서 숨겨져요.'}`);return}
  if(x.ret){alert('반품 버튼이 쓰는 단계라서 지울 수 없어요.');return}
  if(CODE_TAB==='status'&&['shipped','delivered','cancel'].includes(x.type)&&l.filter(y=>y.type===x.type).length===1){alert('이 유형의 마지막 단계라서 지울 수 없어요. 자동 처리(발송·배송 완료, 취소 집계)에 필요해요.');return}
  if(!confirm(`'${x.name}'을(를) 지울까요?`))return;
  l.splice(i,1);codesChanged();
}

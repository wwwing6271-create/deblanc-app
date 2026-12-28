/* ================= JARVIS 찾기 =================
   AI에는 품목 일부만 보내므로 '품목명에 플랩이 들어간 샤넬 가방은 몇 개?' 같은 질문은 AI가 셀 수 없다.
   그래서 찾을 조건은 AI가 정하고, 찾고 세는 일은 이 화면이 전체 자료에서 직접 한다.
   - AI가 답 대신 'FIND {조건}'을 보내면 jvFindAll이 결과를 만들어 같은 질문과 함께 다시 보낸다(jvSend).
   - 질문의 낱말로 바로 셀 수 있는 것은 처음부터 세어서 함께 보낸다(jvCountWords).
   - 결과의 고객은 C001 같은 번호로만 나간다.
*/
const JF_MAX=50;
const JF_NAMES={name:'품목명',nameAny:'품목명(하나라도)',nameNot:'품목명 제외',brand:'브랜드',category:'분류',supplier:'공급처',pub:'고객 공개',best:'베스트',photo:'사진',hasCost:'원가 입력',sold:'판매 있음',
  costMin:'원가 이상',costMax:'원가 이하',from:'시작일',to:'종료일',status:'진행상황',channel:'채널',ship:'배송구분',pay:'결제',customer:'고객',orderNo:'주문번호',
  open:'배송 전',dueFrom:'납기 시작',dueTo:'납기 끝',alert:'납기',notice:'안내 필요',invoice:'송장',ordersMin:'주문수 이상',ordersMax:'주문수 이하'};
const JF_BY={brand:'브랜드',category:'분류',supplier:'공급처',name:'품목명',customer:'고객',channel:'채널',status:'진행상황',ship:'배송구분',pay:'결제',month:'월',alert:'납기',due:'납기일'};
const JF_SORT={count:'개수',likes:'하트',qty:'판매수량',sales:'판매액',profit:'이익',cost:'원가',date:'날짜',due:'납기'};
const JF_ONLY={items:['pub','best','photo','hasCost','sold'],orders:['status','channel','ship','pay','customer','orderNo','open','alert','notice','invoice']};
const JF_ALERT={late:'지연',soon:'임박',ok:'여유',nodate:'납기 미정'};
const JF_BY_ONLY={items:['brand','category','supplier','name'],orders:Object.keys(JF_BY)};
const JF_GUIDE={
  언제:'품목·수주를 세거나, 찾거나, 순위를 매기는 질문인데 받은 자료만으로 정확히 답할 수 없을 때. 품목 목록은 일부만 받았으므로 직접 세지 말 것. 셀 수 없다거나 품목 화면에서 찾아보라고 답하지 말고 반드시 찾기를 쓸 것',
  방법:'answer에 다른 말 없이 FIND 뒤에 JSON 하나만 쓰고 actions는 비운다. 사이트가 전체 자료에서 찾아 결과를 돌려주면 그때 답한다. 여러 조건을 비교하려면 JSON 배열로 최대 5개',
  예시:['FIND {"kind":"items","brand":"샤넬","category":"가방","name":["플랩"]}','FIND {"kind":"items","sort":"likes","limit":10}','FIND {"kind":"orders","from":"2026-01-01","by":"brand","sort":"sales"}',
    '오늘까지 납기인데 남은 수주: FIND {"kind":"orders","open":"Y","dueTo":"YYYY-MM-DD(오늘)","sort":"due","asc":true}','FIND {"kind":"customers","to":"2026-06-30","sort":"sales"}'],
  조건:{
    kind:'items(등록된 품목) 또는 orders(수주, 취소·반품은 status로 그 이름을 넣을 때만 나옴) 또는 customers(고객)',
    공통:'name[모두 들어간 낱말], nameAny[하나라도], nameNot[빼기], brand, category, supplier, costMin, costMax(원), from, to(YYYY-MM-DD, items는 등록일, orders는 주문일)',
    items만:'pub(고객 공개), best(베스트), photo(사진 있음), hasCost(원가 입력됨), sold(판매 있음)는 Y 또는 N',
    orders만:'status, channel, ship, pay(허용값 중에서), customer(C001 같은 번호), orderNo, open(Y=아직 배송 전, N=발송했거나 끝남), dueFrom, dueTo(납기일 YYYY-MM-DD. 납기일은 예상납기, 없으면 약속납기. 이미 보낸 주문을 빼려면 open Y를 함께), alert(late=지연, soon=임박, ok=여유, nodate=납기 미정), notice(Y=지연·임박인데 7일 넘게 고객 안내 안 함), invoice(송장 있음 Y/N)',
    customers만:'ordersMin, ordersMax(주문수. 한 번도 안 산 고객은 ordersMax 0), channel, customer, from, to(마지막 주문일. 오래 안 산 고객은 to). sort는 count, sales, profit, date만, by는 channel만',
    by:'묶어서 세기: '+Object.entries(JF_BY).map(x=>x.join('=')).join(', ')+' (items는 brand, category, supplier, name만)',
    sort:Object.entries(JF_SORT).map(x=>x.join('=')).join(', ')+'. 큰 것부터이고 작은 것부터는 "asc":true',
    limit:'보여줄 줄 수. 기본 10, 최대 '+JF_MAX+'. 개수와 합계는 limit과 상관없이 전체 기준'
  }
};
const jfList=v=>(Array.isArray(v)?v:v==null||v===''?[]:[v]).map(x=>nfc(x).replace(/^%+|%+$/g,'').trim()).filter(Boolean); // '%플랩%'처럼 써도 된다
const jfFlat=s=>lc(nfc(s)).replace(/\s/g,'');
const jfHas=(text,q)=>has(nfc(text),q)||jfFlat(text).includes(jfFlat(q)); // 띄어쓰기가 달라도 찾는다

function jvFindSource(){ // 한 질문 안에서 여러 번 찾을 때 같이 쓴다
  const items=new Map(DB.items.map(i=>[i.id,i])),sold=new Map(),lines=[],code=(JV.map||jvMap()).toCode;
  DB.orders.forEach(o=>{const gone=isCancel(o),lv=ews(o).level;o.lines.forEach(l=>{
    const sales=lineSales(l),cost=lineCost(l),qty=num(l.qty||1),it=items.get(l.itemId);
    lines.push({order:o.no,gone,due:ewsDue(o),open:OPEN_STATUSES.includes(o.status)?'Y':'N',alert:lv,notice:ewsNeed(o)?'Y':'N',invoice:o.invoice?'Y':'N',date:o.date||'',month:(o.date||'').slice(0,7),brand:l.brand||'',name:l.name||'',flat:jfFlat(l.name),category:it?.category||'',supplier:l.supplier||'',cost:num(l.cost),qty,sales,profit:sales-cost,
      likes:0,customer:code[o.customerId]||'',status:o.status||'',channel:o.channel||'',ship:o.ship||'',pay:o.pay||'',orderNo:o.no});
    if(it&&!gone){const s=sold.get(it.id)||{qty:0,sales:0,profit:0};s.qty+=qty;s.sales+=sales;s.profit+=sales-cost;sold.set(it.id,s)}
  })});
  const rows=DB.items.map(i=>({brand:i.brand||'',name:i.name||'',flat:jfFlat(i.name),category:i.category||'',supplier:i.supplier||'',cost:num(i.cost),date:(i.createdAt||'').slice(0,10),likes:likeN(i.id),
    ...(sold.get(i.id)||{qty:0,sales:0,profit:0}),pub:i.pub==='Y'?'Y':'N',best:i.best==='Y'?'Y':'N',photo:i.photos?.length?'Y':'N',hasCost:num(i.cost)>0?'Y':'N',sold:sold.has(i.id)?'Y':'N'}));
  const customers=DB.customers.map(c=>{const st=custStats(c);return{customer:code[c.id],channel:c.channel||'',count:st.n,sales:st.total,profit:st.profit,date:st.last,open:st.open}});
  return{items:rows,orders:lines,customers,bi:brandIndex(codeList('brand'))};
}
function jvFindCustomers(q,src){
  const wrong=Object.keys(q).filter(k=>!['kind','ordersMin','ordersMax','channel','customer','from','to','sort','asc','limit','by'].includes(k)&&q[k]!=='');
  if(wrong.length)return{조건:q,오류:`customers에서 쓸 수 없는 조건: ${wrong.join(', ')}`};
  if((q.sort&&!['count','sales','profit','date'].includes(q.sort))||(q.by&&q.by!=='channel'))return{조건:q,오류:'customers에서 쓸 수 없는 정렬이나 묶음'};
  const ch=jfList(q.channel),cu=jfList(q.customer),k=q.sort||'sales',sum=(a,f)=>Math.round(a.reduce((s,r)=>s+r[f],0));
  const rows=src.customers.filter(r=>(q.ordersMin==null||r.count>=num(q.ordersMin))&&(q.ordersMax==null||r.count<=num(q.ordersMax))&&(!ch.length||ch.some(x=>lc(r.channel)===lc(x)))&&
    (!cu.length||cu.includes(r.customer))&&(!q.from||r.date>=q.from)&&(!q.to||(r.date&&r.date<=q.to)));
  const sort=(a,f)=>a.sort((x,y)=>(q.asc?1:-1)*(x[f]>y[f]?1:x[f]<y[f]?-1:0)),limit=Math.min(JF_MAX,Math.max(1,Math.round(num(q.limit))||10));
  const out={조건:q,찾은범위:`고객 전체 ${src.customers.length}명`,고객수:rows.length,주문수:sum(rows,'count'),판매액:sum(rows,'sales'),이익:sum(rows,'profit')};
  if(q.by){const m=new Map();rows.forEach(r=>m.set(r.channel,[...(m.get(r.channel)||[]),r]));out.묶음=[...m].sort((a,b)=>b[1].length-a[1].length).map(([c,a])=>({채널:c||'(없음)',고객수:a.length,주문수:sum(a,'count'),판매액:sum(a,'sales')}))}
  else{out.목록_열=['고객','채널','주문수','누적판매액','누적이익','마지막주문일','배송 전 주문수'];out.목록=sort([...rows],k).slice(0,limit).map(r=>[r.customer,r.channel,r.count,Math.round(r.sales),Math.round(r.profit),r.date,r.open]);
    if(rows.length>limit)out.목록_참고=`${rows.length}명 중 ${out.목록.length}명만 보임. 개수와 합계는 전체 기준`}
  return out;
}
/* 묻기 전에 세어 두는 수주 현황. 숫자는 납기 EWS·수주 화면과 같다 */
function jvOrderNow(){
  const t=todayStr(),day=n=>{const d=new Date(t+'T12:00:00');d.setDate(d.getDate()+n);return new Date(d-d.getTimezoneOffset()*6e4).toISOString().slice(0,10)};
  const wd=(new Date(t+'T12:00:00').getDay()+6)%7,sun=day(6-wd),end=ymAdd(t.slice(0,7),1)+'-01';
  const live=DB.orders.filter(o=>!isCancel(o)),open=live.filter(o=>OPEN_STATUSES.includes(o.status)).sort((a,b)=>(ewsDue(a)||'9').localeCompare(ewsDue(b)||'9'));
  const due=f=>open.filter(o=>ewsDue(o)&&f(ewsDue(o))),show=os=>({건수:os.length,판매액:Math.round(os.reduce((s,o)=>s+oSales(o),0)),주문번호:os.slice(0,20).map(o=>o.no)});
  const n=(list,f)=>Object.fromEntries(list.map(k=>[k,live.filter(o=>f(o)===k).length]));
  return{
    기준:`납기일은 예상납기, 없으면 약속납기. 납기 항목은 아직 배송 전인 주문만 셈. 오늘 ${t}(${'일월화수목금토'[new Date(t+'T12:00:00').getDay()]}요일). 주문번호는 납기가 이른 순서로 20건까지`,
    배송전_전체:show(open),납기_오늘까지_남은_주문_지연포함:show(due(d=>d<=t)),납기_지났음_지연:show(due(d=>d<t)),납기_오늘:show(due(d=>d===t)),납기_내일:show(due(d=>d===day(1))),
    [`납기_오늘부터_이번주_일요일(${sun})까지`]:show(due(d=>d>=t&&d<=sun)),납기_오늘부터_이번달말까지:show(due(d=>d>=t&&d<end)),[`납기_임박_${num(DB.settings.warnDays)}일안`]:show(open.filter(o=>ews(o).level==='soon')),납기_미정:show(open.filter(o=>!ewsDue(o))),
    안내필요_지연임박인데_7일넘게_안내안함:show(open.filter(ewsNeed)),오늘_들어온_주문:show(live.filter(o=>o.date===t)),이번달_들어온_주문:show(live.filter(o=>(o.date||'').startsWith(t.slice(0,7)))),
    진행상황별_주문수:n(STATUSES,o=>o.status),결제별_주문수_배송전만:Object.fromEntries(PAY.map(p=>[p,open.filter(o=>o.pay===p).length])),결제별_주문수_전체:n(PAY,o=>o.pay)
  };
}
function jvFind(q,src){
  if(q.kind==='customers')return jvFindCustomers(q,src);
  const kind=q.kind==='orders'?'orders':'items',other=[...JF_ONLY[kind==='items'?'orders':'items'],...(kind==='items'?['dueFrom','dueTo']:[]),'ordersMin','ordersMax'];
  const wrong=[...other.filter(k=>q[k]!=null&&q[k]!==''),...Object.keys(q).filter(k=>!JF_NAMES[k]&&!['kind','by','sort','asc','limit'].includes(k))];
  if(wrong.length)return{조건:q,오류:`${kind}에서 쓸 수 없는 조건: ${wrong.join(', ')}`};
  if(q.by&&!JF_BY_ONLY[kind].includes(q.by))return{조건:q,오류:`${kind}에서 묶을 수 없는 기준: ${q.by}`};
  const sort=JF_SORT[q.sort]?q.sort:q.by?'count':'';
  if((q.sort&&!JF_SORT[q.sort])||(kind==='orders'&&sort==='likes')||(kind==='items'&&sort==='due')||(!q.by&&sort==='count'))return{조건:q,오류:`쓸 수 없는 정렬: ${q.sort}`};
  if(kind==='items'&&sort==='likes'&&!LIKES)return{조건:q,오류:'하트 수를 읽지 못했음'};
  const all=jfList(q.name),any=jfList(q.nameAny),not=jfList(q.nameNot),B=jfList(q.brand),C=jfList(q.category),S=jfList(q.supplier);
  const brandOk=new Map(),isBrand=b=>{if(!brandOk.has(b))brandOk.set(b,B.some(x=>brandHas(b,x,src.bi)||jfHas(brandText(b,src.bi),x)));return brandOk.get(b)};
  const same=JF_ONLY[kind].filter(k=>q[k]!=null&&q[k]!=='').map(k=>[k,jfList(q[k]===true?'Y':q[k]===false?'N':q[k])]);
  const named=hit=>all.every(hit)&&(!any.length||any.some(hit))&&!not.some(hit);
  const seeGone=q.status!=null&&q.status!=='';
  const loose=src[kind].filter(r=>(!r.gone||seeGone)&&(!q.dueFrom||(r.due&&r.due>=q.dueFrom))&&(!q.dueTo||(r.due&&r.due<=q.dueTo))&&
    (!B.length||isBrand(r.brand))&&(!C.length||C.some(x=>jfHas(r.category,x)))&&(!S.length||S.some(x=>jfHas(r.supplier,x)))&&
    (q.costMin==null||r.cost>=num(q.costMin))&&(q.costMax==null||(r.cost>0&&r.cost<=num(q.costMax)))&&
    (!q.from||r.date>=q.from)&&(!q.to||(r.date&&r.date<=q.to))&&same.every(([k,v])=>v.some(x=>lc(r[k])===lc(x))));
  const rows=loose.filter(r=>named(w=>has(nfc(r.name),w))),near=loose.filter(r=>named(w=>r.flat.includes(jfFlat(w)))).length; // 개수는 품목 화면의 검색과 같게 센다
  const total=(a,k)=>a.reduce((s,r)=>s+r[k],0),orders=a=>new Set(a.map(r=>r.order)).size;
  const sum=a=>{const c=a.filter(r=>r.cost>0);return{
    ...(kind==='items'?{품목수:a.length}:{주문수:orders(a),품목줄수:a.length}),판매수량:total(a,'qty'),판매액:Math.round(total(a,'sales')),이익:Math.round(total(a,'profit')),
    ...(kind==='items'?{하트:LIKES?total(a,'likes'):'못 읽음',원가입력된수:c.length}:{}),평균원가:c.length?Math.round(total(c,'cost')/c.length):0}};
  const cmp=(a,b)=>(q.asc?1:-1)*(a>b?1:a<b?-1:0),limit=Math.min(JF_MAX,Math.max(1,Math.round(num(q.limit))||10));
  const out={조건:q,찾은범위:kind==='items'?`등록된 품목 전체 ${src.items.length}개`:seeGone?'수주 전체':'취소·반품을 뺀 수주 전체',...sum(rows)};
  if(near>rows.length)out.띄어쓰기를_무시하면=`${near}${kind==='items'?'개':'줄'}. 이 수도 함께 알려 줄 것`;
  if(q.by){
    const m=new Map();rows.forEach(r=>{const k=(q.by==='alert'?JF_ALERT[r.alert]||'배송 끝':r[q.by])||'(없음)';m.has(k)?m.get(k).push(r):m.set(k,[r])});
    const val=a=>sort==='count'?(kind==='items'?a.length:orders(a)):sort==='cost'?sum(a).평균원가:['date','due'].includes(sort)?a.reduce((d,r)=>r[sort]>d?r[sort]:d,''):total(a,sort);
    out.묶음수=m.size;out.묶음=[...m].map(([k,a])=>[k,a,val(a)]).sort((x,y)=>cmp(x[2],y[2])).slice(0,limit).map(([k,a])=>({[JF_BY[q.by]]:k,...sum(a)}));
  }else{
    const list=sort?rows.filter(r=>(sort!=='cost'||r.cost>0)&&(sort!=='due'||r.due)).sort((a,b)=>cmp(a[sort],b[sort])):rows;
    out.목록_열=kind==='items'?['브랜드','품목명','분류','공급처','기본원가','하트','판매수량','판매액','고객공개']:['주문번호','주문일','고객','브랜드','품목명','수량','판매액','이익','진행상황','결제','납기일','납기상태'];
    out.목록=list.slice(0,limit).map(r=>kind==='items'?[r.brand,r.name,r.category,r.supplier,r.cost,r.likes,r.qty,Math.round(r.sales),r.pub]:[r.order,r.date,r.customer,r.brand,r.name,r.qty,Math.round(r.sales),Math.round(r.profit),r.status,r.pay,r.due,JF_ALERT[r.alert]||'']);
    if(rows.length>limit)out.목록_참고=`${rows.length}줄(한 주문에 품목이 여럿이면 여러 줄) 중 ${out.목록.length}줄만 보임. 개수와 합계는 전체 기준`;
  }
  return out;
}
/* AI의 답이 찾기 요청이면 조건들을, 아니면 null을 돌려준다 */
function jvFindAsk(answer){
  const m=String(answer||'').match(/\bFIND\b[\s:]*([\[{][\s\S]*)/);if(!m)return null;
  for(let i=m[1].length;i>0;i--){ // 뒤에 다른 말이 붙어도 JSON만 읽는다
    if(!'}]'.includes(m[1][i-1]))continue;
    try{const q=JSON.parse(m[1].slice(0,i));return(Array.isArray(q)?q:[q]).filter(x=>x&&typeof x==='object').slice(0,5)}catch{}
  }
  return[];
}
async function jvFindAll(qs){
  if(qs.some(q=>!['orders','customers'].includes(q.kind))){await loadLikes()}
  const src=jvFindSource();return qs.map(q=>jvFind(q,src));
}
/* 질문에 브랜드·분류와 품목명 낱말이 그대로 나오면 AI에게 묻기 전에 세어 둔다 */
function jvCountWords(text){
  const src=jvFindSource(),brands=[...new Set(src.items.map(r=>r.brand))].filter(Boolean).map(b=>lc(brandText(b,src.bi))),cats=[...new Set(src.items.map(r=>r.category))].filter(Boolean);
  const base={kind:'items'},names=[];
  jvWords(text).forEach(forms=>{
    const b=forms.find(f=>brands.some(t=>t.split(' ').includes(f)));if(b){(base.brand??=[]).push(b);return}
    const c=forms.find(f=>cats.some(t=>lc(nfc(t))===f));if(c){(base.category??=[]).push(c);return}
    const n=forms.find(f=>src.items.some(r=>r.flat.includes(f)));if(n)names.push(n);
  });
  const qs=[...(base.brand||base.category?[base]:[]),...names.slice(0,6).map(n=>({...base,name:[n]})),...(names.length>1&&names.length<=6?[{...base,name:names}]:[])];
  return qs.map(q=>{const r=jvFind({...q,limit:1},src);return{조건:q,품목수:r.품목수,띄어쓰기를_무시하면:r.띄어쓰기를_무시하면}});
}
const jfN=r=>r.품목수!=null?r.품목수.toLocaleString('ko-KR')+'개':r.고객수!=null?r.고객수.toLocaleString('ko-KR')+'명':r.주문수.toLocaleString('ko-KR')+'건';
/* 답 아래에 보일 한 줄: 무엇을 어디서 찾았는지 */
function jvFindNote(rs){
  const one=r=>{
    const c=Object.entries(r.조건).filter(([k,v])=>JF_NAMES[k]&&v!==''&&v!=null).map(([k,v])=>`${JF_NAMES[k]} ${jfList(v).map(x=>k==='alert'?JF_ALERT[x]||x:x).join('+')}`).join(', ')||'조건 없음';
    return`${c} → ${jfN(r)}`};
  const ok=rs.filter(r=>!r.오류);if(!ok.length)return'';
  return`전체 자료에서 직접 찾음: ${ok.slice(0,3).map(one).join(' / ')}`;
}
/* AI가 끝내 말로 정리하지 못했을 때 찾은 결과를 그대로 보여 준다 */
function jvFindText(rs){
  return rs.map(r=>r.오류?'찾지 못했어요. '+r.오류:[`찾은 ${r.품목수!=null?'품목':r.고객수!=null?'고객':'주문'}: ${jfN(r)}`,
    ...(r.묶음||[]).slice(0,10).map(g=>`${Object.values(g)[0]}: ${jfN(g)}`),
    ...(r.목록||[]).slice(0,10).map(x=>r.품목수!=null?`${x[0]} ${x[1]}`:r.고객수!=null?`${x[0]} ${x[2]}건 ${won(x[3])}`:`${x[0]} ${x[3]} ${x[4]}`)].join('\n')).join('\n\n');
}

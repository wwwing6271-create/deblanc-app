/* ================= JARVIS (AI 비서) =================
   - 오른쪽 아래 [JARVIS] 버튼 → 대화 창. 글로 쓰거나 마이크로 말해서 질문·지시한다.
   - 서버 기능(rapid-task, kind:'ask')이 Gemini에 자료와 질문을 보내 답을 받는다. 키는 서버에만 있다.
   - 고객 이름·연락처·주소·SNS·메모는 보내지 않는다. 고객은 C001 같은 번호로 바꿔 보내고, 답이 오면 화면에서 이름으로 되돌린다.
   - 자료를 바꾸는 지시(진행상황 변경, 고정비 추가, 삭제 등)는 AI가 '제안 카드'로만 돌려주고,
     사용자가 [적용]을 눌러야 바뀐다. 적용 전 화면에서 값이 맞는지 다시 검사한다.
*/
const JV={msgs:[],busy:false,voice:false,rec:null,listening:false,map:null};

/* ---------- 고객 가명 ---------- */
function jvMap(){
  const all=[...DB.customers,...DB.trash.customers].slice().sort((a,b)=>String(a.id).localeCompare(String(b.id)));
  const toCode={},toName={};all.forEach((c,i)=>{const k='C'+String(i+1).padStart(3,'0');toCode[c.id]=k;toName[k]=c.name});
  return JV.map={toCode,toName,list:all};
}
function jvPseudo(text){ // 질문 속 고객 이름·SNS 아이디를 번호로
  const m=JV.map||jvMap();let t=String(text);
  const keys=[];m.list.forEach(c=>{if(c.name&&c.name.length>=2)keys.push([c.name,m.toCode[c.id]]);if(c.handle&&c.handle.length>=3)keys.push([c.handle,m.toCode[c.id]]);if(c.phone&&c.phone.replace(/\D/g,'').length>=8)keys.push([c.phone,m.toCode[c.id]]);if(c.customs&&c.customs.length>=6)keys.push([c.customs,m.toCode[c.id]])});
  keys.sort((a,b)=>b[0].length-a[0].length).forEach(([k,v])=>{t=t.split(k).join(v)});
  t=t.replace(/\bP\d{12}\b/gi,'(통관부호)'); // 등록 안 된 통관부호도 보내지 않음
  return t;
}
const jvReal=text=>String(text??'').replace(/\bC\d{3}\b/g,k=>{const n=JV.map?.toName[k];return n?`${n}(${k})`:k});
const jvName=text=>String(text??'').replace(/\bC\d{3}\b/g,k=>JV.map?.toName[k]||k);

/* ---------- AI에 보낼 자료 ----------
   서버는 한 번에 40만 자까지만 받는다. 품목이 수천 개가 되어도 넘지 않도록
   품목은 전체 집계와 질문에 맞는 것만 보내고, 그래도 크면 긴 목록부터 줄인다. */
const JV_MAX=300000,JV_ITEMS=150;
/* 질문에 나온 낱말. '샤넬은'처럼 조사가 붙은 말은 뒤 글자를 뗀 꼴도 함께 찾는다 */
function jvWords(text){
  const out=(nfc(text||'').toLowerCase().match(/[\p{L}\p{N}]{2,}/gu)||[]).map(w=>{const f=[w];for(let n=1;n<=3&&w.length-n>=2&&/[가-힣]$/.test(f[n-1]);n++)f.push(w.slice(0,-n));return f});
  return[...new Map(out.map(f=>[f[0],f])).values()].slice(0,40);
}
/* 질문(과 바로 앞 질문들)에 맞는 품목부터 늘어놓는다. 드문 낱말이 맞을수록 앞에 온다 */
function jvItemsFor(items){
  const bi=brandIndex(codeList('brand')),asked=JV.msgs.filter(m=>m.role==='user').slice(-3).reverse();
  const rows=items.map(i=>{const t=[brandText(i.brand,bi),i.name,i.category,i.supplier].map(x=>nfc(x||'')).join(' ').toLowerCase();return{i,t:t+' '+t.replace(/\s/g,''),s:0,now:false}});
  asked.forEach((m,back)=>jvWords(m.text).forEach(forms=>{
    for(const f of forms){const hit=rows.filter(r=>r.t.includes(f));if(!hit.length)continue;
      const w=Math.log(1+rows.length/hit.length)/(1+back*2);hit.forEach(r=>{r.s+=w;if(!back)r.now=true});break}
  }));
  const sold=new Set(DB.orders.flatMap(o=>o.lines.map(itemLabel)));
  rows.sort((a,b)=>b.s-a.s||sold.has(itemLabel(b.i))-sold.has(itemLabel(a.i))||num(b.i.cost)-num(a.i.cost));
  return{list:rows.map(r=>r.i),found:rows.filter(r=>r.now).length};
}
/* 품목 전체를 빠짐없이 센 표 */
function jvItemStats(items){
  const group=key=>{const m=new Map();items.forEach(i=>{const k=JSON.stringify(key(i));m.has(k)?m.get(k).push(num(i.cost)):m.set(k,[num(i.cost)])});
    return[...m].sort((a,b)=>b[1].length-a[1].length).slice(0,300).map(([k,c])=>{const p=c.filter(x=>x>0);return[...JSON.parse(k),c.length,p.length,p.length?Math.round(p.reduce((s,x)=>s+x,0)/p.length):0]})};
  return{
    품목_전체개수:items.length,
    품목_브랜드분류별_열:['브랜드','분류','품목수','원가입력된수','평균원가'],품목_브랜드분류별:group(i=>[i.brand||'',i.category||'']),
    품목_공급처별_열:['공급처','품목수','원가입력된수','평균원가'],품목_공급처별:group(i=>[i.supplier||'']),
    품목_원가상위_열:['브랜드','품목명','기본원가'],품목_원가상위:items.filter(i=>num(i.cost)>0).sort((a,b)=>num(b.cost)-num(a.cost)).slice(0,20).map(i=>[i.brand||'',i.name,Math.round(num(i.cost))])
  };
}
/* 정한 크기를 넘으면 가장 긴 목록을 뒤에서부터 줄이고, 줄였다는 것을 AI에 알린다 */
function jvFit(d,total){
  const size=x=>JSON.stringify(x).length,keys=Object.keys(total);
  while(size(d)>JV_MAX){
    const k=keys.filter(k=>d[k].length>10).sort((a,b)=>size(d[b])-size(d[a]))[0];if(!k)break;
    d[k]=d[k].slice(0,Math.ceil(d[k].length*.7));
  }
  const cut=k=>d[k].length<total[k];
  d.수주_참고=cut('수주')?`최근 ${d.수주.length}건만 보냄(전체 ${total.수주}건). 월별 합계는 월별손익을 쓸 것`:`전체 ${total.수주}건`;
  if(cut('고객'))d.고객_참고=`최근에 주문한 ${d.고객.length}명만 보냄(전체 ${total.고객}명)`;
  if(cut('품목'))d.품목_참고=`전체 ${total.품목}개 중 질문에 맞는 순서로 ${d.품목.length}개만 보냄(질문의 낱말이 들어간 품목 ${d.질문에_맞는_품목수}개). 목록에 없다고 단정하지 말고 찾기_사용법대로 전체에서 찾을 것`;
  delete d.질문에_맞는_품목수;
  return d;
}
function jvContext(){
  const m=jvMap();const now=ym(new Date());const R=v=>Math.round(v||0);
  const orders=DB.orders.slice().sort((a,b)=>b.date.localeCompare(a.date)).slice(0,600);
  const months=[...Array(24)].map((_,i)=>ymAdd(now,-23+i));
  const ls=dsLinesAll();
  const many=DB.items.length>JV_ITEMS,it=jvItemsFor(DB.items);
  return jvFit({
    오늘:todayStr(),이번달:now,임박기준일:num(DB.settings.warnDays),
    허용값:{진행상황:STATUSES,배송전진행상황:OPEN_STATUSES,결제:PAY,배송구분:SHIPS,판매채널:CHANNELS,고정비분류:codeNames('costcat'),택배사:COURIERS.map(c=>c.name),화면:TABS.map(t=>t[0]+'='+t[1])},
    월별손익_최근24개월:months.map(mm=>{const a=agg(ls.filter(x=>x.month===mm));const f=costSum(mm);return[mm,R(a.sales),R(a.cost),R(a.profit),R(f),R(a.profit-f),a.count]}),
    월별손익_열:['월','판매액','상품원가','매출총이익','고정비','영업이익','주문수'],
    수주_열:['주문번호','주문일','고객','채널','배송구분','결제','진행상황','약속납기','예상납기','납기경보','품목(브랜드 이름 x수량)','공급처','판매액','원가','택배사','송장'],
    수주:orders.map(o=>{const e=ews(o);return[o.no,o.date,m.toCode[o.customerId]||'',o.channel||'',o.ship||'',o.pay||'',o.status,o.promisedDate||'',o.expectedDate||'',
      {late:`지연${-e.d}일`,soon:`D-${e.d}`,ok:`D-${e.d}`,nodate:'납기미정',done:''}[e.level],o.lines.map(l=>itemLabel(l)+(num(l.qty)>1?' x'+l.qty:'')).join(', '),[...new Set(o.lines.map(l=>l.supplier).filter(Boolean))].join(', '),R(oSales(o)),R(oCost(o)),o.courier||'',o.invoice?'있음':'']}),
    고객_열:['번호','주채널','첫주문일','최근주문일','주문수','누적판매액'],
    고객:DB.customers.map(c=>{const os=DB.orders.filter(o=>o.customerId===c.id&&!isCancel(o)).map(o=>o.date).sort();return[m.toCode[c.id],c.channel||'',os[0]||'',os[os.length-1]||'',os.length,R(DB.orders.filter(o=>o.customerId===c.id&&!isCancel(o)).reduce((s,o)=>s+oSales(o),0))]}).sort((a,b)=>b[3].localeCompare(a[3])),
    ...(many?jvItemStats(DB.items):{}),질문에_맞는_품목수:it.found,
    품목_열:['브랜드','품목명','분류','공급처','기본원가'],
    품목:it.list.slice(0,JV_ITEMS).map(i=>[i.brand||'',i.name,i.category||'',i.supplier||'',R(num(i.cost))]),
    고정비_열:['이름','분류','금액','주기','시작월','끝월'],
    고정비:DB.costs.map(c=>[c.name,c.category,R(num(c.amount)),cycleName(c.cycle),c.from,c.cycle==='once'?c.from:(c.to||'계속')])
  },{수주:DB.orders.length,고객:DB.customers.length,품목:DB.items.length});
}
function dsLinesAll(){const out=[];DB.orders.forEach(o=>{if(isCancel(o))return;o.lines.forEach(l=>out.push(lineObj(o,l)))});return out}

/* ---------- 창 ---------- */
function jvButton(){
  if($('#jvFab'))return;
  const b=document.createElement('button');b.id='jvFab';b.className='jv-fab';b.innerHTML='<span class="jv-dot"></span>JARVIS';b.title='AI 비서에게 묻거나 지시하기';b.onclick=jvOpen;const f=document.querySelector('.side-foot');f?f.parentNode.insertBefore(b,f):document.body.appendChild(b);
}
function jvOpen(){
  let p=$('#jvPanel');
  if(!p){p=document.createElement('aside');p.id='jvPanel';p.className='jv-panel';document.body.appendChild(p)}
  const canMic=!!(window.SpeechRecognition||window.webkitSpeechRecognition);
  p.innerHTML=`<div class="jv-top"><div><span class="ai-chip">JARVIS</span><h3>무엇을 도와드릴까요?</h3><div class="muted small">자료로 답하고, 지시는 확인 후 적용해요</div></div>
    <div class="ai-btns"><label class="jv-voice" title="답을 소리로 읽어줘요"><input type="checkbox" ${JV.voice?'checked':''} onchange="JV.voice=this.checked;if(!this.checked)speechSynthesis?.cancel()"> 읽어주기</label><button class="sm" onclick="jvClear()">새 대화</button><button class="sm" onclick="jvClose()">닫기</button></div></div>
    <div class="jv-log" id="jvLog"></div>
    <form class="jv-in" onsubmit="event.preventDefault();jvSend()">
      ${canMic?`<button type="button" class="jv-mic ${JV.listening?'on':''}" id="jvMic" onclick="jvMic()" title="말로 하기">${JV.listening?'듣는 중':'말하기'}</button>`:''}
      <textarea id="jvQ" rows="1" placeholder="무엇이든 물어보세요" onkeydown="if(event.key==='Enter'&&!event.shiftKey&&!event.isComposing){event.preventDefault();jvSend()}"></textarea>
      <button class="primary" type="submit" id="jvSendBtn">보내기</button>
      <div class="jv-keys">Enter 보내기 · Shift+Enter 줄바꿈</div>
    </form>`;
  document.body.classList.add('jv-open');
  jvRenderLog();setTimeout(()=>$('#jvQ')?.focus(),50);
}
function jvClose(){document.body.classList.remove('jv-open');if(JV.rec&&JV.listening)JV.rec.stop();window.speechSynthesis?.cancel()}
function jvClear(){JV.msgs=[];jvRenderLog()}
const JV_SUGGEST=['이번 달 영업이익은 얼마야?','지연되거나 임박한 주문 정리해줘','올해 가장 많이 산 고객 TOP 5','마진이 낮은 품목은?','고정비 중 가장 큰 항목은?','인스타그램 광고비 월 150만 원 고정비로 추가해줘'];
function jvRenderLog(){
  const el=$('#jvLog');if(!el)return;
  if(!JV.msgs.length){el.innerHTML=`<div class="jv-hello"><p>판매·납기·고객·고정비 자료를 보고 답해드려요. 이렇게 물어보세요.</p><div class="jv-sug">${JV_SUGGEST.map(s=>`<button class="sm" onclick="jvAsk(this.textContent)">${esc(s)}</button>`).join('')}</div>
    <p class="muted small">고객 이름·연락처는 AI에 보내지 않고 번호로 바꿔 보내요. 자료를 바꾸는 지시는 [적용]을 눌러야 반영돼요.</p></div>`;return}
  el.innerHTML=JV.msgs.map((m,i)=>m.role==='user'?`<div class="jv-msg me">${esc(m.text)}</div>`
    :m.loading?`<div class="jv-msg ai loading"><div class="sk"></div><div class="sk short"></div></div>`
    :m.error?`<div class="jv-msg ai err">${esc(m.text)}${m.retry?` <button class="sm" onclick="jvRetry()">다시 시도</button>`:''}</div>`
    :`<div class="jv-msg ai"><div class="jv-ans">${jvFormat(m.text)}</div>${(m.actions||[]).map((a,j)=>jvActionCard(a,i,j)).join('')}${m.model?`<div class="jv-model">${esc(m.model)}${m.note?' · '+esc(jvName(m.note)):''}</div>`:''}</div>`).join('');
  el.scrollTop=el.scrollHeight;
}
function jvFormat(t){return esc(jvName(t)).replace(/\n/g,'<br>')}

/* ---------- 묻기 ---------- */
function jvAsk(q){const t=$('#jvQ');if(t)t.value=q;jvSend()}
function jvRetry(){const last=[...JV.msgs].reverse().find(m=>m.role==='user');if(!last)return;JV.msgs=JV.msgs.filter(m=>!m.error);JV.msgs.pop();jvSend(last.text)}
async function jvSend(text){
  const q=(text??$('#jvQ')?.value??'').trim();if(!q||JV.busy)return;
  if($('#jvQ'))$('#jvQ').value='';
  const hist=JV.msgs.filter(m=>!m.loading&&!m.error).slice(-6).map(m=>({role:m.role,text:jvPseudo(m.role==='user'?m.text:jvName(m.text+(m.note?`\n(${m.note})`:''))).slice(0,1500)}));
  JV.msgs.push({role:'user',text:q});const ph={role:'ai',loading:true};JV.msgs.push(ph);JV.busy=true;jvRenderLog();
  const done=r=>{Object.assign(ph,r,{loading:false});JV.busy=false;jvRenderLog();if(JV.voice&&r.text&&!r.error)jvSpeak(jvName(r.text))};
  if(PREVIEW){setTimeout(()=>{const r=jvPreviewAnswer(q);done({...r,...jvReply(q,r.text,r.actions)})},400);return}
  try{
    const{data:{session}}=await SB.auth.getSession();
    if(!session){sessionExpired();return}
    const data={...jvContext(),...jvCardState(),수주_현황:jvOrderNow(),찾기_사용법:JF_GUIDE,질문_낱말로_미리_센_품목수:jvCountWords(q)};
    const ask=async(hint,extra)=>{
      const res=await fetch(`${CONFIG.SUPABASE_URL}/functions/v1/${AI_FN}`,{method:'POST',headers:{'Content-Type':'application/json',apikey:CONFIG.SUPABASE_KEY,Authorization:'Bearer '+session.access_token},
        body:JSON.stringify({kind:'ask',question:jvPseudo(q).slice(0,1700)+`\n\n(${hint})`,history:hist,data:{...data,...extra}})});
      const r=await res.json().catch(()=>({}));
      if(!res.ok)throw Object.assign(new Error(r.error||String(res.status)),{status:res.status,detail:r.message||''});
      return r;
    };
    let r=await ask('사이트 안내: 납기·결제·진행상황 건수는 수주 목록을 세지 말고 수주_현황의 숫자를 쓰세요. 받은 자료로 정확히 답할 수 없는 개수·검색·순위는 못 한다고 하지 말고, 찾기_사용법대로 answer에 FIND로 요청하세요'),found=[];
    for(let n=1,qs;n<=2&&(qs=jvFindAsk(r.answer));n++){ // AI가 정한 조건으로 전체 자료에서 찾아 다시 묻는다
      found.push(...(qs.length?await jvFindAll(qs):[{조건:{},오류:'FIND 뒤의 JSON을 읽지 못했음'}]));
      r=await ask(n<2?'사이트 안내: 찾은_결과로 답하세요. 결과의 오류를 고쳐야 할 때만 FIND를 한 번 더 쓰세요':'사이트 안내: 찾은_결과로 답하세요. FIND는 더 쓸 수 없습니다',{찾은_결과:found});
    }
    if(jvFindAsk(r.answer))Object.assign(r,{answer:jvFindText(found),actions:[]});
    done({...jvReply(q,r.answer||'(답이 비어 있어요)',r.actions),model:r.model,note:jvFindNote(found)});
  }catch(e){
    const m=e.message==='bad_kind'?'서버 기능이 아직 예전 버전이에요. Supabase의 rapid-task 코드를 새 코드로 바꿔 주세요.':
      e.status===404?'AI 기능 설정이 아직 안 되어 있어요. (Supabase의 rapid-task)':
      e.message==='no_key'?'Gemini 키가 아직 등록되지 않았어요.':
      e.message==='too_large'?'보낼 자료가 너무 많아요. 질문을 조금 좁혀 주세요.':
      e.message==='gemini'?`Gemini 호출이 실패했어요. ${e.detail||''}`:
      e.status===401?'로그인 확인에 실패했어요. 다시 로그인해 주세요.':
      e.status===403?'관리자 2단계 인증 상태에서만 쓸 수 있어요.':`답을 가져오지 못했어요. (${e.message})`;
    done({error:true,retry:true,text:m});
  }
}
function jvPreviewAnswer(q){
  const late=DB.orders.filter(o=>ews(o).level==='late');const now=ym(new Date());
  const a=agg(dsLinesAll().filter(x=>x.month===now)),f=costSum(now);
  const acts=[];if(late[0])acts.push(jvNormAction({type:'open_order',orderNo:late[0].no,reason:'가장 먼저 챙길 지연 주문'}));
  if(/고정비|광고비/.test(q)&&/추가|등록|넣어/.test(q))acts.push({type:'add_cost',costName:'인스타그램 광고',costCategory:'광고비',costType:'monthly',month:now,reason:'말씀하신 고정비'});
  return{text:`미리보기에서는 AI가 연결되지 않아 예시로 답해요.\n이번 달 판매액은 ${won(a.sales)}, 매출총이익 ${won(a.profit)}, 고정비 ${won(f)}, 영업이익 ${won(a.profit-f)}예요. 지연 주문은 ${late.length}건이에요.\n실제 사이트에서는 Gemini가 질문에 맞춰 답해요.`,actions:acts,model:'미리보기'};
}

/* ---------- 지시(제안 카드) ---------- */
const JV_TYPES={update_order:'수주 변경',add_cost:'고정비 추가',delete_order:'수주 삭제',open_order:'수주 열기',draft_message:'고객 안내 문자',navigate:'화면 이동'};
const jvOrd=no=>DB.orders.find(o=>o.no===String(no||'').trim());
const isDate=s=>/^\d{4}-\d{2}-\d{2}$/.test(s||'')&&!isNaN(new Date(s+'T00:00:00'));
const isMonth=s=>/^\d{4}-(0[1-9]|1[0-2])$/.test(s||'');
function jvNormAction(a){a={...a};['orderNo','status','pay','courier','invoice','memo','costName','costCategory','costType','month','tab','expectedDate','promisedDate'].forEach(k=>{if(a[k]!=null)a[k]=String(a[k]).trim()});if(a.amount!=null)a.amount=jvMoney(a.amount)||num(a.amount);return a}
/* 글에서 금액 읽기: '40만원', '1억 2천만 원', '400,000원' → 원 단위 숫자. 금액이 없거나 서로 다른 금액이 여럿이면 0 */
function jvMoney(text){
  const found=new Set();
  for(const m of String(text??'').matchAll(/(?:\d[\d,]*(?:\.\d+)?\s*[억만천백십]*\s*)+원?/g)){
    if(!/[억만]|원$/.test(m[0]))continue;
    let total=0,part=0,n=null,big=Infinity,small=Infinity;
    for(const[t]of m[0].matchAll(/\d[\d,]*(?:\.\d+)?|[억만천백십]/g)){
      if(/\d/.test(t)){if(n!=null)return 0;n=Number(t.replace(/,/g,''));continue}
      const u={억:1e8,만:1e4,천:1e3,백:100,십:10}[t];
      if(u>=1e4){if(u>=big)return 0;total+=(part+(n??(part?0:1)))*u;part=0;big=u;small=Infinity}
      else{if(u>=small)return 0;part+=(n??1)*u;small=u}
      n=null;
    }
    found.add(Math.round(total+part+(n||0)));
  }
  return found.size===1?[...found][0]:0;
}
/* AI가 고정비 카드에서 빠뜨린 값(금액·주기·시작 월)을 질문과 답의 글에서 채운다. 여러 건이면 그 이름이 나온 부분만 본다 */
function jvFillCost(a,q,answer,single){
  if(a.type!=='add_cost')return a;
  const near=t=>String(t||'').split(/\n|,(?!\d{3})|[.!?](?!\d)|그리고/).filter(s=>a.costName&&s.includes(a.costName)).join('\n');
  const src=[single?q:near(q),a.reason,near(answer)];
  const said=src.map(jvMoney).find(v=>v>0)||0;
  if(said&&(!(a.amount>0)||a.amount*10000===said)){a.amount=said;a.amountRead=true}
  if(!['monthly','once'].includes(a.costType)){
    const t=[a.costType,...src].join(' ');
    const once=/한\s*번|일회|1회|once/i.test(t),monthly=/매월|매달|달마다|월세|(^|[^\d\s])\s*월\s*\d|month/i.test(t);
    if(once!==monthly)a.costType=once?'once':'monthly';
  }
  if(!a.month)a.month=ym(new Date());
  return a;
}
/* AI 답 정리: 빠진 값을 채우고, 그래도 적용할 수 없으면 이유를 말로 알려 준다. 방금 막힌 카드와 똑같은 카드는 되풀이하지 않는다 */
function jvReply(q,answer,actions){
  let acts=(actions||[]).slice(0,6).map(jvNormAction);
  const single=acts.filter(a=>a.type==='add_cost').length===1;
  acts.forEach(a=>jvFillCost(a,q,answer,single));
  const key=a=>[a.type,a.orderNo||a.costName||a.tab||'',jvCheck(a)].join('|');
  const before=new Set(jvBlocked().map(key));
  const bad=acts.filter(a=>jvCheck(a));
  if(!bad.length)return{text:answer,actions:acts,blocked:[]};
  const why=[...new Set(bad.map(a=>`${JV_TYPES[a.type]||'지시'}${a.costName?`(${a.costName})`:''}: ${jvCheck(a)}`))].join('\n');
  acts=acts.filter(a=>!jvCheck(a)||!before.has(key(a)));
  // 모두 막혔으면 '[적용]을 눌러주세요'라는 AI 답은 사실과 달라 이유로 바꾼다
  const text=(bad.length<(actions||[]).slice(0,6).length?answer+'\n\n':'')+'아직 적용할 수 없는 내용이 있어요.\n'+why;
  return{text,actions:acts,blocked:bad};
}
// 바로 앞 답에서 적용할 수 없었던 카드
function jvBlocked(){const m=[...JV.msgs].reverse().find(m=>m.role==='ai'&&!m.loading&&!m.error);return(m?.blocked||[])}
// 앞서 보여준 카드의 상태를 AI에 알려, '왜 적용이 안 돼?'에 이유로 답하게 한다
function jvCardState(){
  const m=[...JV.msgs].reverse().find(m=>m.role==='ai'&&!m.loading&&!m.error);
  const all=[...(m?.actions||[]),...jvBlocked().filter(a=>!(m.actions||[]).includes(a))];
  return{
    카드_작성규칙:'add_cost에는 costName, amount(원 단위 숫자, 40만 원이면 400000), costType, month를 빠짐없이 넣을 것. 금액을 모르면 카드를 만들지 말고 되물을 것.',
    ...(all.length?{직전_카드_상태:all.map(a=>({종류:JV_TYPES[a.type]||a.type,대상:jvPseudo(a.orderNo||a.costName||a.tab||''),금액:a.amount||undefined,상태:a.applied||(jvCheck(a)?'적용 불가':'적용 대기'),이유:jvPseudo(a.applied?'':jvCheck(a))||undefined})),
      직전_카드_참고:'적용이 안 되는 까닭을 물으면 위 이유를 그대로 설명하고, 고칠 값을 알 때만 고친 카드를 만들 것.'}:{})
  };
}
function jvCheck(a){ // 적용 전에 값 검사: 문제 있으면 이유 문자열
  if(!JV_TYPES[a.type])return'알 수 없는 지시예요';
  if(['update_order','delete_order','open_order','draft_message'].includes(a.type)){const o=jvOrd(a.orderNo);if(!o)return`주문번호 ${a.orderNo||'(없음)'}를 찾을 수 없어요`}
  if(a.type==='update_order'){
    const ch=jvChanges(a);if(!ch.length)return'바꿀 내용이 없어요';
    if(a.status&&!STATUSES.includes(a.status))return`'${a.status}'는 진행상황 목록에 없어요`;
    if(a.pay&&!PAY.includes(a.pay))return`'${a.pay}'는 결제 목록에 없어요`;
    if(a.courier&&!COURIERS.some(c=>c.name===a.courier))return`'${a.courier}'는 택배사 목록에 없어요`;
    for(const k of['expectedDate','promisedDate'])if(a[k]&&!isDate(a[k]))return`날짜 형식이 맞지 않아요 (${a[k]})`;
  }
  if(a.type==='add_cost'){
    if(!a.costName)return'고정비 이름이 없어요';if(!(a.amount>0))return"금액이 없어요. '월 40만 원'처럼 금액을 넣어 다시 말씀해 주세요";
    if(!['monthly','once'].includes(a.costType))return'주기(매월/한 번)가 없어요';if(!isMonth(a.month))return'시작 월이 없어요';
  }
  if(a.type==='navigate'&&!TABS.some(t=>t[0]===a.tab))return'없는 화면이에요';
  return'';
}
function jvChanges(a){
  const o=jvOrd(a.orderNo);if(!o)return[];
  const F=[['status','진행상황'],['expectedDate','예상 납기'],['promisedDate','약속 납기'],['pay','결제'],['courier','택배사'],['invoice','송장번호'],['memo','메모']];
  return F.filter(([k])=>a[k]!=null&&a[k]!==''&&a[k]!==(o[k]||'')).map(([k,l])=>({k,l,from:o[k]||'',to:a[k]}));
}
function jvActionCard(a,i,j){
  const err=a.applied?'':jvCheck(a);const o=jvOrd(a.orderNo);
  const who=o?`<b>${esc(o.no)}</b> · ${esc(custName(o.customerId))} · ${esc(oItems(o))}`:'';
  let body='';
  if(a.type==='update_order')body=`${who}<ul class="jv-diff">${jvChanges(a).map(c=>`<li>${c.l}: <s>${esc(c.k.endsWith('Date')?fmtDate(c.from):c.from||'-')}</s> → <b>${esc(c.k.endsWith('Date')?fmtDate(c.to):c.to)}</b></li>`).join('')}</ul>`;
  else if(a.type==='add_cost')body=`<b>${esc(a.costName)}</b> · ${esc(a.costCategory||'기타')} · ${a.amount>0?won(a.amount):'금액 없음'} · ${a.costType==='once'?'한 번 ('+esc(a.month)+')':'매월 ('+esc(a.month)+'부터)'}${a.amountRead&&!a.applied?'<div class="muted small">금액은 대화 내용에서 읽었어요. 맞는지 확인해 주세요</div>':''}`;
  else if(a.type==='delete_order')body=`${who}<div class="muted small">삭제 표시만 하고, 나중에 복원할 수 있어요</div>`;
  else if(['open_order','draft_message'].includes(a.type))body=who;
  else if(a.type==='navigate')body=esc((TABS.find(t=>t[0]===a.tab)||[])[1]||a.tab);
  const btn=a.applied?`<span class="badge b-good">${esc(a.applied)}</span>`:err?`<span class="badge b-crit">적용 불가</span>`
    :`<button class="sm ${['update_order','add_cost','delete_order'].includes(a.type)?'primary':''} ${a.type==='delete_order'?'danger':''}" onclick="jvApply(${i},${j})">${{update_order:'적용',add_cost:'적용',delete_order:'삭제',open_order:'열기',draft_message:'문자 열기',navigate:'이동'}[a.type]}</button>`;
  return`<div class="jv-act ${a.applied?'done':''}"><div class="jv-act-h"><span class="jv-tag">${JV_TYPES[a.type]||esc(a.type)}</span>${btn}</div><div class="jv-act-b">${body}</div>${a.reason?`<div class="muted small">${esc(jvName(a.reason))}</div>`:''}${err?`<div class="neg small">${esc(err)}</div>`:''}</div>`;
}
function jvApply(i,j){
  const a=JV.msgs[i]?.actions?.[j];if(!a||a.applied)return;
  const err=jvCheck(a);if(err){toast(err);jvRenderLog();return}
  const o=jvOrd(a.orderNo);
  if(a.type==='update_order'){const from=o.status;jvChanges(a).forEach(c=>{o[c.k]=c.to});markReturn(o,from);a.applied='적용됨';save();render();toast(`${o.no} 변경했어요`)}
  else if(a.type==='add_cost'){const cat=codeNames('costcat').includes(a.costCategory)?a.costCategory:(a.costCategory?(addCode('costcat',a.costCategory),a.costCategory):'기타');
    DB.costs.push({id:uid(),createdAt:todayStr(),name:a.costName,category:cat,amount:a.amount,cycle:a.costType,from:a.month,to:a.costType==='once'?a.month:'',memo:'JARVIS로 등록'});a.applied='추가됨';save();render();toast('고정비를 추가했어요')}
  else if(a.type==='delete_order'){if(!confirm(`${o.no} (${custName(o.customerId)}) 수주를 삭제할까요?\n삭제 표시만 하고 나중에 복원할 수 있어요.`))return;softDelete('orders',o.id);a.applied='삭제됨';save();render()}
  else if(a.type==='open_order'){orderModal(o.id);return}
  else if(a.type==='draft_message'){msgModal(o.id);return}
  else if(a.type==='navigate'){go(a.tab);return}
  jvRenderLog();
}

/* ---------- 음성 ---------- */
function jvMic(){
  const SR=window.SpeechRecognition||window.webkitSpeechRecognition;if(!SR)return;
  if(JV.listening){JV.rec?.stop();return}
  const r=JV.rec=new SR();r.lang='ko-KR';r.interimResults=true;r.continuous=false;
  let finalText='';
  r.onresult=e=>{let t='';for(const x of e.results)t+=x[0].transcript;finalText=t;const q=$('#jvQ');if(q)q.value=t};
  r.onerror=e=>{toast(e.error==='not-allowed'?'마이크 사용을 허용해 주세요':'음성을 알아듣지 못했어요')};
  r.onend=()=>{JV.listening=false;jvMicUI();if(finalText.trim())jvSend(finalText)};
  JV.listening=true;jvMicUI();window.speechSynthesis?.cancel();
  try{r.start()}catch{JV.listening=false;jvMicUI()}
}
function jvMicUI(){const b=$('#jvMic');if(b){b.classList.toggle('on',JV.listening);b.textContent=JV.listening?'듣는 중':'말하기'}}
function jvSpeak(t){if(!window.speechSynthesis)return;speechSynthesis.cancel();const u=new SpeechSynthesisUtterance(t.slice(0,600));u.lang='ko-KR';u.rate=1.05;speechSynthesis.speak(u)}
document.addEventListener('keydown',e=>{if(e.key==='Escape'&&document.body.classList.contains('jv-open'))jvClose()});
jvButton();

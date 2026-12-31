/* 이벤트 팝업: 관리 사이트의 공지에서 '팝업'을 켠 것을 사이트에 처음 들어왔을 때 보인다. 한 번에 3개까지.
   닫기: 이 탭에서는 다시 안 보인다. 오늘 하루(또는 일주일) 보지 않기: 이 브라우저에서 그동안 안 보인다. 이름이나 이미지를 바꾼 팝업은 새 팝업으로 본다 */
/* 창의 폭. 관리 사이트 popup.js의 popFit과 같은 규칙이라, 두 곳을 함께 고쳐야 한다 */
const POP_SIZE={s:320,m:400,l:500};
function popFit(l,vw,vh,style){
  const phone=vw<=640,low=style==='corner',room=vw-(low&&!phone?48:40);
  const w=l.map(p=>Math.max(low?200:240,Math.min(low?360:POP_SIZE[p.size]||400,room,(low?vh*(phone?.42:.6):vh-140)*(p.r||.8))));
  if(style!=='row'||phone||l.length<2)return{row:false,w:[Math.max(...w)]};
  const k=Math.min(1,(room-20*(l.length-1))/w.reduce((a,b)=>a+b,0));
  return k*Math.min(...w)<240?{row:false,w:[Math.max(...w)]}:{row:true,w:w.map(x=>x*k)};
}
function popups({el,load,photo,esc,ico,go}){
  let set=null,list=[],at=0;
  const key=p=>[p.id,p.name,p.photo,p.photoM].join('|'),mobile=()=>innerWidth<=640;
  const read=(s,k,v)=>{try{return JSON.parse(s().getItem(k))||v}catch(e){return v}},write=(s,k,v)=>{try{s().setItem(k,JSON.stringify(v))}catch(e){}};
  const LS=()=>localStorage,SS=()=>sessionStorage;
  const shut=new Set([].concat(read(SS,'dbl_pop',[]))); // 닫기를 누른 것
  const hidden=()=>{const h=read(LS,'dbl_pop',{});return Object.fromEntries(Object.entries(h).filter(([,t])=>t>Date.now()))};
  const until=()=>{const d=new Date();d.setHours(24,0,0,0);return set.hide==='week'?Date.now()+7*864e5:+d}; // 하루는 그날 밤 12시까지
  const src=p=>mobile()&&p.photoM||p.photo;
  const ready=load().then(async r=>{
    if(!r||!Array.isArray(r.list))return;set=r;
    const h=hidden(),l=r.list.filter(p=>p.dev!==(mobile()?'pc':'mo')).slice(0,3).filter(p=>!shut.has(key(p))&&!h[key(p)]);
    // 이미지를 다 받은 뒤에 띄운다. 받지 못한 것은 뺀다
    const ok=await Promise.all(l.map(p=>p.kind==='text'||new Promise(y=>{const i=new Image();i.onload=()=>y(true);i.onerror=()=>y(false);i.src=photo(src(p))})));
    list=l.filter((_,i)=>ok[i]);
  }).catch(()=>{});
  const text=()=>set.hide==='week'?'일주일 동안 보지 않기':'오늘 하루 보지 않기';
  const foot=k=>`<div class="pf"><button data-pop="hide" data-k="${k}">${text()}</button><button data-pop="shut" data-k="${k}">닫기</button></div>`;
  function one(p,w,i,ft){
    const m=mobile()&&p.photoM,body=p.kind==='text'?`<span class="pt ${['dark','gold'].includes(p.tone)?p.tone:''}"><span><b>${esc(p.name)}</b>${p.text?`<i>${esc(p.text)}</i>`:''}</span></span>`:`<img src="${esc(photo(src(p)))}" alt="${esc(p.name)}" style="aspect-ratio:${(m?p.rM:p.r)||.8}" draggable="false">`;
    const url=/^url:https:\/\//i.test(p.link)?p.link.slice(4):'',tag=(c,x)=>url?`<a class="${c}" href="${esc(url)}" target="_blank" rel="noopener">${x}</a>`:`<button class="${c}" data-pop="go" data-i="${i}">${x}</button>`;
    return`<div class="pp" style="width:${Math.floor(w)}px">${p.link?tag('pi',body):`<div class="pi">${body}</div>`}${p.link&&p.btn?tag('btn',esc(p.btn)):''}${ft}</div>`;
  }
  function draw(){
    const l=list.map(p=>({...p,r:p.kind==='text'?.8:mobile()&&p.photoM?p.rM:p.r})),f=popFit(l,innerWidth,innerHeight,set.style);at=Math.min(at,l.length-1);
    el.classList.toggle('row',f.row);
    el.innerHTML=f.row?l.map((p,i)=>one(list[i],f.w[i],i,foot(i))).join('')
      :l.length<2?one(list[0],f.w[0],0,foot('all'))
      :`<div class="ps" style="width:${Math.floor(f.w[0])}px"><div class="pv2">${list.map((p,i)=>`<div class="${i===at?'on':''}" ${i===at?'':'inert'}>${one(p,f.w[0],i,'')}</div>`).join('')}
        <button class="zb prev" data-pop="-1" aria-label="이전 팝업">${ico('M15 4l-8 8 8 8')}</button><button class="zb next" data-pop="1" aria-label="다음 팝업">${ico('M9 4l8 8-8 8')}</button><p class="pn" role="status">${at+1} / ${l.length}</p></div>${foot('all')}</div>`;
  }
  const corner=()=>set?.style==='corner';
  function show(){if(el.open||!list.length)return;at=0;el.classList.toggle('corner',corner());draw();corner()?el.show():el.showModal();el.focus({preventScroll:true})}
  function step(n){at=(at+n+list.length)%list.length;draw()}
  function away(k,hide){ // k: 그 번호만, 'all'이면 모두
    const gone=k==='all'?list:[list[k]];
    if(hide)write(LS,'dbl_pop',{...hidden(),...Object.fromEntries(gone.map(p=>[key(p),until()]))});
    gone.forEach(p=>shut.add(key(p)));write(SS,'dbl_pop',[...shut]);
    list=list.filter(p=>!gone.includes(p));if(!list.length)el.close();else{draw();el.focus()}
  }
  el.addEventListener('close',()=>{if(list.length){list.forEach(p=>shut.add(key(p)));write(SS,'dbl_pop',[...shut]);list=[]}}); // Esc, 바깥 누르기, 뒤로 가기로 닫은 것도
  el.addEventListener('click',e=>{
    const b=e.target.closest('[data-pop]'),d=b?.dataset;
    if(!b){if(!corner()&&!e.target.closest('.pp,.ps'))el.close();return}
    if(d.pop==='go')go(list[+d.i]);else if(d.pop==='hide'||d.pop==='shut')away(d.k==='all'?'all':+d.k,d.pop==='hide');
    else{step(+d.pop);el.querySelector(`[data-pop="${d.pop}"]`)?.focus()}
  });
  el.addEventListener('keydown',e=>{const n={ArrowLeft:-1,ArrowRight:1}[e.key];if(n&&list.length>1&&!el.classList.contains('row')){e.preventDefault();step(n)}});
  let t=null;
  el.addEventListener('touchstart',e=>{t=e.touches.length===1?{x:e.touches[0].clientX,y:e.touches[0].clientY}:null},{passive:true});
  el.addEventListener('touchend',e=>{if(!t||list.length<2||el.classList.contains('row'))return;const x=e.changedTouches[0].clientX-t.x,y=e.changedTouches[0].clientY-t.y;t=null;if(Math.abs(x)>40&&Math.abs(x)>Math.abs(y)*1.5)step(x<0?1:-1)},{passive:true});
  addEventListener('resize',()=>{if(el.open)draw()});
  return{ready,show,corner,has:()=>list.length>0};
}

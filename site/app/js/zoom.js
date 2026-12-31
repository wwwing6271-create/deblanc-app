/* ================= 사진 크게 보기 =================
   고객 사이트와 같은 방식: 화살표·키보드·손가락 밀기로 넘기고, 사진을 한 번 더 누르면 확대된다. 품목 창은 뒤에 그대로 둔다. */
const ZM={list:[],i:0,on:false,moved:false}; // on: 한 번 더 확대한 상태
const midUrl=p=>photoUrl(p.replace(/_2k_t\.jpg$/,'_2k_m.jpg')); // 중간 사진은 새로 올린 사진(_2k)에만 있다
const zmIco=d=>`<svg viewBox="0 0 24 24" width="22" height="22" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="${d}"/></svg>`;
function photoZoom(list,i,name){
  if(!list?.length)return;
  let el=$('#zoom');
  if(!el){
    el=document.createElement('dialog');el.id='zoom';el.setAttribute('aria-label','사진 크게 보기');document.body.append(el);
    el.addEventListener('click',zmClick);
    el.addEventListener('close',()=>el.innerHTML='');
  }
  const many=list.length>1;Object.assign(ZM,{list:[...list],moved:false});
  el.innerHTML=`<div class="zt"><p><b>${esc(name||'')}</b>${many?'<span id="zmN" role="status"></span>':''}</p><button type="button" id="zmK"></button><button type="button" class="zb" id="zmX" aria-label="닫기">${zmIco('M5 5l14 14M19 5L5 19')}</button></div>
  <div class="zw"><div class="zv" id="zmV"><img id="zmI" alt="${esc(name||'품목 사진')}" draggable="false"><p id="zmE" class="muted" role="alert" hidden>사진을 불러오지 못했어요. 잠시 후 다시 시도해 주세요.</p></div>${many?`<button type="button" class="zb prev" data-zs="-1" aria-label="이전 사진">${zmIco('M15 4l-8 8 8 8')}</button><button type="button" class="zb next" data-zs="1" aria-label="다음 사진">${zmIco('M9 4l8 8-8 8')}</button>`:''}</div>`;
  const im=$('#zmI'),v=$('#zmV');
  im.onload=()=>{if($('#zmI')!==im)return;im.style.visibility='';$('#zmK').disabled=false;zmFit()};
  im.onerror=()=>{if($('#zmI')!==im)return;const f=photoUrl(ZM.list[ZM.i]);if(im.src!==f){im.src=f;return}im.hidden=true;$('#zmE').hidden=false};
  // 확대한 사진은 마우스로 끌어서 옮긴다. 손가락은 브라우저의 스크롤을 그대로 쓴다
  let d=null,t=null;
  v.onpointerdown=e=>{ZM.moved=false;d=ZM.on&&e.pointerType==='mouse'&&e.button===0?{x:e.clientX,y:e.clientY,l:v.scrollLeft,t:v.scrollTop}:null};
  v.onpointermove=e=>{if(!d)return;const x=e.clientX-d.x,y=e.clientY-d.y;if(!ZM.moved&&Math.hypot(x,y)<5)return;if(!ZM.moved){ZM.moved=true;v.setPointerCapture(e.pointerId)}v.scrollLeft=d.l-x;v.scrollTop=d.t-y};
  v.onpointerup=v.onpointercancel=()=>d=null;
  v.addEventListener('touchstart',e=>{t=!ZM.on&&e.touches.length===1&&!((window.visualViewport?.scale||1)>1.01)?{x:e.touches[0].clientX,y:e.touches[0].clientY}:null},{passive:true});
  v.addEventListener('touchend',e=>{if(!t)return;const x=e.changedTouches[0].clientX-t.x,y=e.changedTouches[0].clientY-t.y;t=null;if(Math.abs(x)>50&&Math.abs(x)>Math.abs(y)*1.5)zmGo(x<0?1:-1)},{passive:true});
  if(!el.open)el.showModal();
  zmShow(list[i]?i:0);
}
function zmClick(e){
  const el=$('#zoom'),b=e.target.closest('button');
  if(b){if(b.dataset.zs)zmGo(+b.dataset.zs);else if(b.id==='zmK')zmToggle();else if(b.id==='zmX')el.close();return}
  if(e.target===el)return el.close();
  if(!e.target.closest('#zmV'))return;
  if(ZM.moved)ZM.moved=false;else if(e.target.id==='zmI')zmToggle(e.clientX,e.clientY);else el.close();
}
function zmShow(i){
  const im=$('#zmI'),n=ZM.list.length;ZM.i=i;ZM.on=false;
  im.hidden=false;im.style.visibility='hidden';$('#zmE').hidden=true;$('#zmK').disabled=true;$('#zmK').textContent='더 크게';
  // 중간 사진을 먼저 보이고, 큰 사진을 다 받으면 바꾼다
  const x=ZM.list[i],mid=midUrl(x),full=photoUrl(x);
  im.src=mid;
  if(mid!==full){const big=new Image();big.onload=()=>{if($('#zmI')===im&&ZM.i===i&&!im.hidden)im.src=full};big.src=full}
  if(n>1){$('#zmN').textContent=`${i+1} / ${n}`;[i+1,i-1].forEach(k=>new Image().src=midUrl(ZM.list[(k+n)%n]))} // 옆 사진을 미리 받아 바로 넘어가게
}
function zmGo(k){const n=ZM.list.length;if(n>1)zmShow((ZM.i+k+n)%n)}
/* 화면에 맞춘 크기, 또는 그 2배 이상(원본이 더 크면 원본 크기, 최대 4배). x, y는 누른 자리 */
function zmFit(x,y){
  const im=$('#zmI'),v=$('#zmV');if(!im?.naturalWidth||!$('#zoom').open)return;
  const r=im.getBoundingClientRect(),b=v.getBoundingClientRect(),W=im.naturalWidth,H=im.naturalHeight;
  const px=x==null?.5:(x-r.left)/r.width,py=y==null?.5:(y-r.top)/r.height;
  v.classList.toggle('on',ZM.on);
  const fit=Math.min(b.width/W,b.height/H),k=ZM.on?fit*Math.min(4,Math.max(2,1/fit)):fit;
  im.style.width=Math.floor(W*k)+'px';im.style.height=Math.floor(H*k)+'px';
  $('#zmK').textContent=ZM.on?'원래 크기로':'더 크게';
  v.scrollLeft=px*W*k-(x==null?b.width/2:x-b.left);v.scrollTop=py*H*k-(y==null?b.height/2:y-b.top);
}
const zmToggle=(x,y)=>{ZM.on=!ZM.on;zmFit(x,y)};
addEventListener('resize',()=>zmFit());
/* 크게 보는 동안의 Esc는 사진만 닫고, 뒤의 품목 창은 그대로 둔다 */
addEventListener('keydown',e=>{
  if(!$('#zoom')?.open)return;
  const n={ArrowLeft:-1,ArrowRight:1}[e.key];
  if(e.key==='Escape'){e.preventDefault();e.stopPropagation();$('#zoom').close()}
  else if(n&&!ZM.on){e.preventDefault();e.stopPropagation();zmGo(n)}
},true);

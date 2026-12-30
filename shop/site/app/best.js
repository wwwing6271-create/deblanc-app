/* 한 줄로 넘어가는 제품: 베스트(관리 사이트에서 지정)와 첫 화면의 새로 들어온 제품을 한 칸씩 옆으로 굴린다. name은 읽어 주는 이름, head는 제목 부분의 HTML. 끝까지 가면 처음 제품이 이어진다.
   한 화면에 보이는 개수는 style.css의 --n이 정하고, 그보다 많을 때만 넘긴다. */
const BEST_SEC=3; // 한 칸 넘기고 쉬는 시간(초)
function bestRoll({el,ico,card,name,head}){
  const calm=matchMedia('(prefers-reduced-motion:reduce)');
  let n=0,key='',off=calm.matches,hold=false,seen=false,busy=false,timer=0,at=0,track=null,drag=null,moved=false;
  const step=()=>track.children.length>1?track.children[1].offsetLeft-track.children[0].offsetLeft:0;
  const fits=()=>parseFloat(getComputedStyle(el).getPropertyValue('--n'))||1;
  const rolls=()=>n>Math.ceil(fits()); // 넘기는 동안 오른쪽이 비지 않게 한 장은 더 있어야 한다
  const shift=x=>track.style.transform=x?`translateX(${x}px)`:'';
  /* 옆으로 넘긴 만큼 카드를 앞뒤로 옮겨 끝이 없게 한다 */
  const turn=k=>{for(;k>0;k--)track.append(track.firstElementChild);for(;k<0;k++)track.prepend(track.lastElementChild)};
  function settle(){ // 안 보이는 카드는 키보드로 들어가지 않게 하고, 다음에 나올 사진은 미리 받는다. 화면에 아직 안 보이는 줄은 미리 받지 않는다
    const v=Math.ceil(fits());
    [...track.children].forEach((c,i)=>{c.inert=i>=v;const im=c.querySelector('img');if(im&&i>=v)im.fetchPriority='low';if(im&&seen&&i<v+2)im.loading='eager'});
    const last=track.lastElementChild.querySelector('img');if(last&&seen)last.loading='eager';
    el.classList.toggle('still',!rolls());
    const bar=el.querySelector('.bt-bar i');bar.style.width=100/n+'%';bar.style.left=at*100/n+'%';
  }
  async function slide(from,to){
    busy=true;
    try{await track.animate([{transform:`translateX(${from}px)`},{transform:`translateX(${to}px)`}],{duration:calm.matches?0:750,easing:'cubic-bezier(.3,.7,.2,1)',fill:'forwards'}).finished}catch(e){}
    busy=false;
  }
  const clear=()=>track.getAnimations().forEach(a=>a.cancel());
  async function go(k,from=0){ // k칸 넘기기. from은 손가락으로 이미 끌어 놓은 만큼
    if(busy||!rolls())return;
    const t=track,s=step();
    if(k<0&&!from){turn(-1);from=-s}
    at=(at+k+n)%n;
    await slide(from,k>0?-k*s:0);
    if(t!==track)return; // 넘기는 사이 다른 브랜드로 바뀌었다
    if(k>0)turn(k);
    shift(0);clear();settle();run();
  }
  function run(){clearTimeout(timer);if(rolls()&&!off&&!hold&&seen)timer=setTimeout(()=>document.hidden||drag||document.querySelector('dialog[open]')?run():go(1),BEST_SEC*1000)}
  function mark(){const b=el.querySelector('.stop');b.setAttribute('aria-label',off?`${name} 자동 넘김 켜기`:`${name} 자동 넘김 멈추기`);b.innerHTML=ico(off?'M8 5l11 7-11 7z':'M8 5v14M16 5v14')}

  el.addEventListener('click',e=>{
    if(moved){moved=false;e.preventDefault();e.stopPropagation();return} // 끌어서 넘긴 것은 누른 것으로 치지 않는다
    const b=e.target.closest('button');if(!b)return;
    if(b.dataset.roll)go(+b.dataset.roll);else if(b.classList.contains('stop')){off=!off;mark();run()}
  });
  const keep=v=>()=>{hold=v;if(track)run()};
  el.addEventListener('pointerenter',e=>{if(e.pointerType==='mouse')keep(true)()});el.addEventListener('pointerleave',keep(false));
  el.addEventListener('focusin',e=>{if(e.target.matches(':focus-visible'))keep(true)()});el.addEventListener('focusout',keep(false));
  // 손가락으로 밀면 따라 움직이고, 놓으면 가까운 카드에 맞춰 선다
  el.addEventListener('touchstart',e=>{moved=false;drag=!busy&&e.touches.length===1&&e.target.closest('.bt-view')&&rolls()?{x:e.touches[0].clientX,y:e.touches[0].clientY,dx:0,on:false,back:false}:null},{passive:true});
  el.addEventListener('touchmove',e=>{
    if(!drag)return;const x=e.touches[0].clientX-drag.x,y=e.touches[0].clientY-drag.y;
    if(!drag.on){if(Math.abs(x)<8&&Math.abs(y)<8)return;if(Math.abs(y)>Math.abs(x)){drag=null;return}drag.on=moved=true}
    const s=step();
    if(x>0!==drag.back){turn(x>0?-1:1);drag.back=x>0}
    drag.dx=Math.max(-s*Math.max(1,n-Math.ceil(fits())),Math.min(s,x));
    shift(drag.dx-(drag.back?s:0));
  },{passive:true});
  const end=async()=>{
    const d=drag;drag=null;if(!d?.on)return;
    const s=step(),from=d.dx-(d.back?s:0),t=track;
    if(Math.abs(d.dx)>40)return go(d.back?-1:Math.max(1,Math.round(-d.dx/s)),from||-.01);
    await slide(from,d.back?-s:0);if(t!==track)return; // 조금만 밀었으면 제자리로
    if(d.back)turn(1);shift(0);clear();settle();run();
  };
  el.addEventListener('touchend',end,{passive:true});el.addEventListener('touchcancel',end,{passive:true});
  addEventListener('resize',()=>{if(track&&!el.hidden&&!busy&&!drag){settle();run()}});
  new IntersectionObserver(a=>{const was=seen;seen=a[a.length-1].isIntersecting;if(track){if(seen&&!was&&!busy&&!drag)settle();run()}},{threshold:.35}).observe(el);

  /* 보여줄 제품이 바뀌었을 때만 새로 그린다 */
  return(items,of)=>{ // of: 브랜드나 분류 이름(전체면 빈 글자)
    const k=of+'|'+items.map(p=>p.id).join();
    if(k===key)return;key=k;
    clearTimeout(timer);n=items.length;at=0;busy=false;drag=null;el.hidden=!n;
    if(!n){track=null;el.innerHTML='';return}
    el.classList.remove('still');
    el.innerHTML=`<div class="bt-hd">${head(of)}<div class="bt-nav"><div class="bt-bar"><i></i></div><button data-roll="-1" aria-label="${name} 이전 제품">${ico('M15 4l-8 8 8 8')}</button><button data-roll="1" aria-label="${name} 다음 제품">${ico('M9 4l8 8-8 8')}</button><button class="stop"></button></div></div>
    <div class="bt-view"><div class="bt-track">${items.map(card).join('')}</div></div>`;
    track=el.querySelector('.bt-track');mark();settle();run();
  };
}

/* ================= 품목을 담아 수주로 넘기기 =================
   품목 화면에서 [담기]로 모아 두었다가 한 번에 수주 입력 창으로 넘긴다.
   검색을 바꾸거나 다른 화면에 다녀와도 유지된다. 이 브라우저 탭에만 두고 저장 자료에는 넣지 않으며, 로그아웃하면 비워진다. */
const CART_KEY='deblanc_cart';
let CART=(()=>{try{const a=JSON.parse(sessionStorage.getItem(CART_KEY));return Array.isArray(a)?a:[]}catch(e){return[]}})(); // [{id:품목, qty}]
let CART_ORDER=null; // 담은 품목으로 연 수주. 이 수주를 저장하면 비운다
const cartRows=()=>CART.map(c=>({c,it:groupById(c.id)||DB.items.find(x=>x.id===c.id)})).filter(r=>r.it); // 그 사이 삭제된 품목은 뺀다
const inCart=id=>CART.some(c=>c.id===id);
function cartSet(list){CART=list;sessionStorage.setItem(CART_KEY,JSON.stringify(CART));cartSync()}
function cartToggle(id){cartSet(inCart(id)?CART.filter(c=>c.id!==id):[...CART,{id,qty:1}])}
function cartPicks(){
  const picks=GRIDS.items.picks,list=GRIDS.items.rows.filter(i=>picks.has(i.id)&&i.deleted!=='Y');
  if(!list.length){toast(picks.size?'삭제된 품목은 담을 수 없어요':'먼저 표에서 품목을 선택하세요');return}
  const add=list.filter(i=>!inCart(i.id));if(add.length)cartSet([...CART,...add.map(i=>({id:i.id,qty:1}))]);
  toast(add.length?`${add.length}개를 담았어요`:'이미 담은 품목이에요');
}
function cartFromDetail(id){const on=inCart(id);cartToggle(id);closeModal();toast(on?'담은 목록에서 뺐어요':'담았어요')}
function cartClear(){if(!confirm('담은 품목을 모두 비울까요?'))return;cartSet([]);closeModal()}

const cartBtnText=on=>on?'✓ 담음':'담기';
const cartBtn=id=>`<button type="button" class="sm cart-btn${inCart(id)?' on':''}" data-cart="${esc(id)}" aria-pressed="${inCart(id)}" onclick="event.stopPropagation();cartToggle('${esc(id)}')" ondblclick="event.stopPropagation()">${cartBtnText(inCart(id))}</button>`;
/* 표를 다시 그리지 않고 단추와 아래 막대만 맞춘다(보던 자리 유지) */
function cartSync(){
  document.querySelectorAll('[data-cart]').forEach(b=>{const on=inCart(b.dataset.cart);b.classList.toggle('on',on);b.setAttribute('aria-pressed',on);b.textContent=cartBtnText(on)});
  let bar=$('#cartBar');if(!bar){bar=document.createElement('div');bar.id='cartBar';document.body.appendChild(bar)}
  const rows=cartRows(),on=TAB==='items'&&rows.length>0;
  document.body.classList.toggle('cart-on',on);if(!on){bar.innerHTML='';return}
  bar.innerHTML=`<button type="button" class="cart-sum" onclick="cartModal()" title="담은 목록 보기"><span class="cart-pics">${rows.slice(-5).map(r=>`<span class="cart-pic">${thumbBox(r.it.many?r.it.items.find(i=>i.photos?.length):r.it)}</span>`).join('')}</span><span>담은 품목 <b>${rows.length}</b>개</span></button>
    <div class="grow"></div><button type="button" onclick="cartModal()">목록 보기</button><button type="button" class="primary" onclick="cartOrder()">수주 등록</button>`;
}
function cartModal(){
  const rows=cartRows();if(!rows.length){closeModal();return}
  openModal(`<h2>담은 품목 <button onclick="closeModal()">닫기</button></h2>
  <div class="cart-list">${rows.map(({c,it})=>`<div class="cart-row">${it.many?groupPics(it.items):`<span class="pk-img">${thumbBox(it)||'사진 없음'}</span>`}
    <span class="pk-t"><b>${esc(it.name)}</b><span>${esc([it.brand,it.many?optCount(it.items.length)+' 중 미정':optName(it),it.category,it.supplier].filter(Boolean).join(' · '))||'&nbsp;'}</span><span>${it.many?'원가 '+(pickCostText(it.items)||'-'):num(it.cost)?'원가 '+won(it.cost):'&nbsp;'}</span></span>
    <label class="cart-qty">수량<input type="number" min="1" value="${c.qty}" onchange="cartQty('${esc(it.id)}',this)"></label>
    <button type="button" class="sm danger" aria-label="${esc(it.name)} 빼기" onclick="cartToggle('${esc(it.id)}');cartModal()">빼기</button></div>`).join('')}</div>
  <div class="foot"><button class="danger" onclick="cartClear()">모두 비우기</button><div class="grow"></div><button onclick="closeModal()">더 담기</button><button class="primary" onclick="cartOrder()">수주 등록</button></div>`);
}
function cartQty(id,el){const q=Math.max(1,Math.floor(num(el.value))||1);el.value=q;cartSet(CART.map(c=>c.id===id?{...c,qty:q}:c))}

/* 묶음은 옵션을 정하지 않은 줄(itemId 없음)로 넣는다 */
const itemLine=(it,qty=1)=>it.many?({name:it.name,brand:it.brand,qty,cost:groupCost(it)||'',price:'',supplier:oneValue(it.items,'supplier')}):({itemId:it.id,name:it.name,brand:it.brand||'',qty,cost:num(it.cost)||'',price:'',supplier:it.supplier||''});
/* 담은 품목은 수주를 저장할 때까지 남겨 둔다. 창을 그냥 닫아도 다시 열 수 있다. */
function cartOrder(){const rows=cartRows();if(!rows.length)return;
  orderModal(null,'',rows.map(r=>itemLine(r.it,r.c.qty)));CART_ORDER=EDIT;$('#oCust').focus()}
function itemOrder(id){const it=groupById(id)||DB.items.find(x=>x.id===id);if(!it)return;orderModal(null,'',[itemLine(it)]);$('#oCust').focus()}
function cartSaved(o){if(CART_ORDER===o){CART_ORDER=null;cartSet([])}}

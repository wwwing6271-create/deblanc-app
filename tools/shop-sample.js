/* 미리보기 전용 예시 자료. 실제 사이트(shop/)에는 들어가지 않는다. 서버 함수와 같은 모양으로 돌려준다. */
{
const day=n=>{const d=new Date();d.setDate(d.getDate()+n);return`${d.getFullYear()}-${String(d.getMonth()+1).padStart(2,'0')}-${String(d.getDate()).padStart(2,'0')}`};
const at=(n,t)=>`${day(n)} ${t}`;
const PHOTO={p1:'sample/p1.jpg',p2:'sample/p2.jpg',p3:'sample/p3.jpg',p4:'sample/p4.jpg',p5:'sample/p5.jpg',p6:'sample/p6.jpg',p7:'sample/p7.jpg',p8:'sample/p8.jpg'};
/* 예시 사진은 3D로 직접 만든 것이라 실제 제품이 아니다(tools/sample) */
const items=[['예시 브랜드 A','탑핸들 백 블랙','가방','p1'],['예시 브랜드 B','미니 탑핸들 백 카멜','가방','p2'],['예시 브랜드 C','와이드 토트백 올리브','가방','p3'],['예시 브랜드 B','플랩 클러치 브라운','지갑','p4'],['예시 브랜드 A','스퀘어 백 아이보리','가방','p5'],['예시 브랜드 D','플랩 클러치 버건디','지갑','p6'],['예시 브랜드 C','데일리 토트백 그레이','가방','p7'],['예시 브랜드 D','플랩 클러치 베이지','지갑','p8'],['예시 브랜드 A','실크 스카프','액세서리',''],['예시 브랜드 B','가죽 로퍼','신발',''],
 ...Array.from({length:14},(_,i)=>[`예시 브랜드 ${'ABCD'[i%4]}`,`${['울 코트','캐시미어 니트','면 셔츠','트위드 재킷'][i%4]} ${['블랙','네이비','크림'][i%3]} ${i+1}`,'의류','']),
 // 쪽 나누기를 볼 수 있게 이름만 바꾼 예시를 더한다
 ...Array.from({length:1390},(_,i)=>[`예시 브랜드 ${'ABCDEFGHIJKLMN'[i*5%14]}`,`${['탑핸들 백','토트백','플랩 클러치','스퀘어 백','미니 백'][i%5]} ${['블랙','카멜','올리브','브라운','아이보리','버건디','그레이'][i%7]} ${i+1}`,i%5===2?'지갑':'가방',['p1','p3','p4','p5','p2','p7','p6','p8'][(i%5===2?[2,6,7][i%3]:[0,1,3,4,5][i%5])]])]
 .map(([brand,name,category,k],i)=>({id:'p'+i,brand,name,category,sub:category==='의류'?['남성의류','여성의류','남성의류','여성의류',''][i%5]:category==='가방'?/토트/.test(name)?'토트백':/탑핸들/.test(name)?'탑핸들백':'숄더백':'',lead:'',desc:'',photos:k?(i?[k]:['p1','p5','p7']).map(x=>PHOTO[x]):[]}));
const L=i=>[{brand:items[i].brand,name:items[i].name,qty:1,category:items[i].category,photo:items[i].photos[0]||''}];
const SMALL='sample/p3.jpg';
const none={found:false,status:'',progress:'',events:[],checked:''},noT={complete:false,events:[],checked:''},chk=at(0,'10:00');
const O=(no,x)=>({no,date:day(-20),status:'',type:'open',desc:'',domestic:false,promised:'',expected:'',courier:'',url:'',track:noT,clear:none,...x});
const orders=[
 O('D-예시-01',{lines:L(2),status:'통관중',promised:day(4),clear:{found:true,status:'수입신고',progress:'반입신고',checked:chk,events:[{at:at(0,'09:20'),step:'수입신고'},{at:at(-1,'18:05'),step:'반입신고'},{at:at(-1,'11:40'),step:'입항보고 수리'}]}}),
 O('D-예시-02',{lines:L(4),status:'발송완료',type:'shipped',promised:day(0),courier:'CJ대한통운',clear:{found:true,status:'수입신고수리',progress:'반출완료',checked:chk,events:[{at:at(-2,'15:30'),step:'반출신고'},{at:at(-2,'13:10'),step:'수입신고수리'},{at:at(-3,'09:00'),step:'반입신고'}]},track:{complete:false,checked:chk,events:[{at:at(0,'08:42'),kind:'배송출발',where:'예시 대리점'},{at:at(0,'05:15'),kind:'간선하차',where:'예시 터미널'},{at:at(-1,'16:10'),kind:'집화처리',where:'예시 터미널'}]}}),
 O('D-예시-03',{lines:L(6),status:'해외배송중',promised:day(-2),expected:day(6)}),
 O('D-예시-04',{lines:L(9),status:'배송완료',type:'delivered',promised:day(-6),domestic:true,courier:'우체국택배',track:{complete:true,checked:chk,events:[{at:at(-6,'14:52'),kind:'배달완료',where:'예시 우체국'},{at:at(-6,'08:30'),kind:'배달준비',where:'예시 우체국'},{at:at(-7,'19:10'),kind:'접수',where:'예시 우체국'}]}})];
const likes=Object.fromEntries(items.map((p,i)=>[p.id,[24,17,0,9,31,3,12,8,0,5][i]??(i%4?0:i*7%23)])),mine=new Set(['p1']);
let miss=0;
window.SHOP_MOCK=async(fn,a)=>{
  if(fn==='shop_catalog')return{chat:'https://open.kakao.com/',biz:'사업자 정보가 표시될 자리',items};
  if(fn==='shop_list')return{chat:'https://open.kakao.com/',biz:'사업자 정보가 표시될 자리',items:items.map(p=>({...p,photos:p.photos.slice(0,1),n:p.photos.length}))};
  if(fn==='shop_item')return items.find(p=>p.id===a.p_id)?.photos||[];
  if(fn==='shop_banners')return[];
  if(fn==='shop_notices')return[
    {id:'n1',title:'연말연시 휴무 안내',top:true,date:day(0),photo:'sample/p1.jpg',body:'12월 31일부터 1월 3일까지 쉬어요.\n\n쉬는 동안 남겨주신 문의는 1월 4일부터 차례로 답해 드려요.\n주문하신 물건의 배송과 통관 상태는 쉬는 동안에도 내 주문 조회에서 확인하실 수 있어요.\n\n새해 복 많이 받으세요.'},
    {id:'n2',title:'12월 주문 마감일 안내',top:true,date:day(-4),photo:'',body:'올해 주문은 12월 28일 오후 6시까지 받아요.\n그 뒤에 주시는 주문은 1월 4일부터 진행해요.'},
    {id:'n3',title:'겨울 가방 새로 들어왔어요',top:false,date:day(-15),photo:'',body:'<!--rich-->'+`<p>이번 겨울에 어울리는 가방을 목록에 올렸어요.</p><h3>올리브 토트백</h3><p>넉넉한 크기라 <b>매일 들기 좋아요</b>. <span style="color:#7d6238">가격은 문의해 주세요.</span></p><p style="text-align:center"><img data-p="${SMALL}" data-w="70"></p><h4>이런 분께 권해요</h4><ul><li>짐이 많은 분</li><li>차분한 색을 찾는 분</li></ul>`}];
  if(fn==='shop_popups'){
    let st='row';try{st=sessionStorage.getItem('pv_style')||st}catch(e){}
    const P=(id,name,photo,link,x)=>({id,name,kind:'img',photo,photoM:'',r:.8,rM:.8,text:'',tone:'ivory',link,btn:'',size:'m',dev:'all',...x});
    return st==='text'?{style:'row',hide:'day',list:[P('t1','연말연시 휴무 안내','','notice:n1',{kind:'text',text:'12월 31일부터 1월 3일까지 쉬어요.\n문의는 1월 4일부터 답해 드려요.',tone:'dark',btn:'자세히 보기'})]}
      :{style:st,hide:'day',list:[P('e1','새해 첫 주문 이벤트','sample/e1.jpg','ask'),P('e2','겨울 가방 새로 들어왔어요','sample/e2.jpg','cat:가방'),P('e3','친구 소개 이벤트','sample/e3.jpg','notice')]};
  }
  if(fn==='shop_best')return['p4','p1','p5','p2','p0','p7','p6','p3','p11','p14','p17','p22'];
  if(fn==='shop_likes')return{counts:{...likes},mine:[...mine]};
  if(fn==='shop_like'){if(a.p_on!==mine.has(a.p_item)){likes[a.p_item]+=a.p_on?1:-1;mine[a.p_on?'add':'delete'](a.p_item)}return{ok:true,n:likes[a.p_item]}}
  if(fn==='shop_ask')return{ok:true};
  if(fn==='refresh')return new Promise(r=>setTimeout(r,1500));
  if(miss>=5)return{ok:false,reason:'locked'};
  if(a.p_name.replace(/\s/g,'')==='김하늘'&&a.p_phone==='01000001234')return{ok:true,name:'김하늘',orders,token:'preview'};
  miss++;return{ok:false,reason:'nomatch'};
};
document.querySelector('#nm').value='김하늘';document.querySelector('#ph').value='010-0000-1234';
/* 미리보기 위쪽 단추: 고른 방식으로 팝업을 처음부터 다시 띄운다 */
document.addEventListener('click',e=>{const k=e.target.dataset?.ps;if(!k)return;try{sessionStorage.removeItem('dbl_pop');localStorage.removeItem('dbl_pop');sessionStorage.setItem('pv_style',k)}catch(x){}history.replaceState(null,'','#find');location.reload()});
}

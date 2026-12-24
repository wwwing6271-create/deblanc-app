/* 미리보기 전용 예시 자료. 실제 사이트(shop/)에는 들어가지 않는다. 서버 함수와 같은 모양으로 돌려준다. */
{
const day=n=>{const d=new Date();d.setDate(d.getDate()+n);return`${d.getFullYear()}-${String(d.getMonth()+1).padStart(2,'0')}-${String(d.getDate()).padStart(2,'0')}`};
const at=(n,t)=>`${day(n)} ${t}`;
/* 사진 자리에 넣는 예시 그림 */
const shot=(k,c)=>'data:image/svg+xml;utf8,'+encodeURIComponent(art(k,c,'xmlns="http://www.w3.org/2000/svg" width="600" height="600" style="background:#efe9df"'));
const items=[['CHANEL','클래식 플랩백 미디움','가방','3~5주','flap','#2d2a28'],['LOEWE','퍼즐백 스몰','가방','2~3주','tote','#b0764a'],['BOTTEGA VENETA','카세트백','가방','3~4주','flap','#5b6146'],['CELINE','아바 백','가방','2~3주','hobo','#7a4b34'],['HERMES','카레 90 스카프','액세서리','2~3주','scarf','#b4552f'],['PRADA','리나일론 백팩','가방','2~4주','pack','#3a3d44'],['LOEWE','카드지갑','지갑','2~3주','wallet','#c09a66'],['HERMES','에르백 31','가방','4~6주','tote','#8c6a4c'],['PRADA','클레오 숄더백','가방','3~4주','hobo','#d9cdb8'],['CHANEL','클래식 카드지갑','지갑','3~4주','wallet','#33302e'],['BOTTEGA VENETA','인트레치아토 반지갑','지갑','2~3주','wallet','#6a3b34'],['CELINE','트리오페 로퍼','신발','3~4주','','']]
 .map(([brand,name,category,lead,k,c],i)=>({id:'p'+i,brand,name,category,lead,desc:'',photos:k?(i?[c]:[c,'#8c6a4c','#5b6146']).map(x=>shot(k,x)):[]}));
const L=i=>[{brand:items[i].brand,name:items[i].name,qty:1,category:items[i].category,photo:items[i].photos[0]||''}];
const none={found:false,status:'',progress:'',events:[],checked:''},noT={complete:false,events:[],checked:''},chk=at(0,'10:00');
const O=(no,x)=>({no,date:day(-20),status:'',type:'open',desc:'',domestic:false,promised:'',expected:'',courier:'',url:'',track:noT,clear:none,...x});
const orders=[
 O('D-예시-01',{lines:L(2),status:'통관중',promised:day(4),clear:{found:true,status:'수입신고',progress:'반입신고',checked:chk,events:[{at:at(0,'09:20'),step:'수입신고'},{at:at(-1,'18:05'),step:'반입신고'},{at:at(-1,'11:40'),step:'입항보고 수리'}]}}),
 O('D-예시-02',{lines:L(4),status:'발송완료',type:'shipped',promised:day(0),courier:'CJ대한통운',clear:{found:true,status:'수입신고수리',progress:'반출완료',checked:chk,events:[{at:at(-2,'15:30'),step:'반출신고'},{at:at(-2,'13:10'),step:'수입신고수리'},{at:at(-3,'09:00'),step:'반입신고'}]},track:{complete:false,checked:chk,events:[{at:at(0,'08:42'),kind:'배송출발',where:'예시 대리점'},{at:at(0,'05:15'),kind:'간선하차',where:'예시 터미널'},{at:at(-1,'16:10'),kind:'집화처리',where:'예시 터미널'}]}}),
 O('D-예시-03',{lines:L(6),status:'해외배송중',promised:day(-2),expected:day(6)}),
 O('D-예시-04',{lines:L(11),status:'배송완료',type:'delivered',promised:day(-6),domestic:true,courier:'우체국택배',track:{complete:true,checked:chk,events:[{at:at(-6,'14:52'),kind:'배달완료',where:'예시 우체국'},{at:at(-6,'08:30'),kind:'배달준비',where:'예시 우체국'},{at:at(-7,'19:10'),kind:'접수',where:'예시 우체국'}]}})];
const likes=Object.fromEntries(items.map((p,i)=>[p.id,[24,17,0,9,31,3,12,8,0,5,1,14][i]])),mine=new Set(['p1']);
let miss=0;
window.SHOP_MOCK=async(fn,a)=>{
  if(fn==='shop_catalog')return{chat:'',biz:'사업자 정보가 표시될 자리',items};
  if(fn==='shop_likes')return{counts:{...likes},mine:[...mine]};
  if(fn==='shop_like'){if(a.p_on!==mine.has(a.p_item)){likes[a.p_item]+=a.p_on?1:-1;mine[a.p_on?'add':'delete'](a.p_item)}return{ok:true,n:likes[a.p_item]}}
  if(fn==='refresh')return new Promise(r=>setTimeout(r,1500));
  if(miss>=5)return{ok:false,reason:'locked'};
  if(a.p_name.replace(/\s/g,'')==='김하늘'&&a.p_phone==='01000001234')return{ok:true,name:'김하늘',orders,token:'preview'};
  miss++;return{ok:false,reason:'nomatch'};
};
document.querySelector('#nm').value='김하늘';document.querySelector('#ph').value='010-0000-1234';
}

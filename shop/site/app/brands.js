/* ================= 브랜드 이름 통일 =================
   같은 브랜드의 여러 표기(DIOR, Dior, 디올, 크리스찬 디올)를 대표 이름 하나로 묶는다.
   - DEFAULT_BRANDS: 처음 한 번 공통코드에 들어가는 기본 목록. 이후에는 공통코드 > 브랜드에서 관리한다.
   - 이 파일은 고객용 사이트의 shop/site/app/brands.js와 내용이 같아야 한다(고객이 '디올'로 찾아도 DIOR가 나오게).
*/
const DEFAULT_BRANDS=[
  ['BALENCIAGA','발렌시아가'],['BOTTEGA VENETA','보테가 베네타, 보테가'],['BURBERRY','버버리'],['BVLGARI','불가리, BULGARI'],
  ['CARTIER','까르띠에, 카르티에'],['CELINE','셀린느, 셀린'],['CHANEL','샤넬'],['CHLOE','끌로에, 클로에'],
  ['DIOR','디올, 크리스찬 디올, 크리스챤 디올, CHRISTIAN DIOR'],['FENDI','펜디'],['FERRAGAMO','페라가모, 살바토레 페라가모, SALVATORE FERRAGAMO'],
  ['GIVENCHY','지방시'],['GOYARD','고야드'],['GUCCI','구찌'],['HERMES','에르메스'],['JIL SANDER','질샌더'],
  ['LOEWE','로에베'],['LORO PIANA','로로피아나'],['LOUIS VUITTON','루이비통, LV'],['MAISON MARGIELA','메종 마르지엘라, 마르지엘라, MARGIELA'],
  ['MIU MIU','미우미우'],['MONCLER','몽클레르, 몽클레어'],['OMEGA','오메가'],['PRADA','프라다'],['ROLEX','롤렉스'],
  ['SAINT LAURENT','생로랑, 입생로랑, YSL, YVES SAINT LAURENT'],['THE ROW','더로우'],['TIFFANY & CO.','티파니, 티파니앤코, TIFFANY, TIFFANY AND CO'],
  ['TOD\'S','토즈'],['VALENTINO','발렌티노'],['VAN CLEEF & ARPELS','반클리프 아펠, 반클리프앤아펠, 반클리프, VAN CLEEF, VAN CLEEF AND ARPELS']
].map(([name,alias])=>({name,alias}));
/* 대소문자·띄어쓰기·기호·악센트 차이는 같은 이름으로 본다 (Hermès = HERMES, 루이 비통 = 루이비통) */
const brandKey=s=>String(s??'').normalize('NFKD').replace(/[\u0300-\u036f]/g,'').toLowerCase().replace(/[^\p{L}\p{N}]/gu,'');
const brandAliases=b=>String(b.alias||'').split(/[,\n]/).map(s=>s.trim()).filter(Boolean);
function brandIndex(list){
  const m=new Map(),put=(s,b)=>{const k=brandKey(s);if(k&&!m.has(k))m.set(k,b)};
  list.forEach(b=>put(b.name,b));list.forEach(b=>brandAliases(b).forEach(a=>put(a,b)));
  return m;
}
/* 표기에 맞는 브랜드를 찾는다. '디올(DIOR)'처럼 한글과 영문을 같이 적은 것도 둘이 같은 브랜드면 찾는다. */
function brandFind(v,index){
  const hit=index.get(brandKey(v));if(hit)return hit;
  const s=String(v??''),ko=index.get(brandKey(s.replace(/[^가-힣]/g,''))),en=index.get(brandKey(s.replace(/[가-힣]/g,'')));
  return ko&&ko===en?ko:null;
}
/* 검색용 글자: 대표 이름과 다른 표기를 모두 이어 붙인다 */
function brandText(v,index){
  const kept=index.text||=new Map();let t=kept.get(v); // 품목이 많아도 브랜드마다 한 번만 만든다
  if(t===undefined){
    const b=v&&brandFind(v,index),names=[v||'',...(b?[b.name,...brandAliases(b)]:[])];
    kept.set(v,t=[...names,...names.map(n=>n.replace(/\s/g,''))].join(' ').toLowerCase());
  }
  return t;
}

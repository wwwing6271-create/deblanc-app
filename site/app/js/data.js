/* ================= 데이터 ================= */
const KEY='deblanc_db_v1';
/* 공통코드 기본값 (설정 > 공통코드에서 바꿀 수 있음. 실제 값은 DB.settings.codes) */
const STATUS_TYPES=[['open','진행 중'],['ready','발송 대기'],['shipped','발송 완료'],['delivered','배송 완료'],['cancel','취소·반품']];
const DEFAULT_STATUS=[
  {name:'주문접수',type:'open',desc:'주문이 접수되어 현지 상품 확보를 준비하고 있습니다.'},
  {name:'해외발주',type:'open',desc:'현지에서 상품 확보 및 발주가 진행 중입니다.'},
  {name:'해외배송중',type:'open',desc:'상품이 현지에서 출발하여 국내로 배송 중입니다.'},
  {name:'통관중',type:'open',clear:true,desc:'상품이 국내에 도착하여 세관 통관 절차를 진행하고 있습니다.'},
  {name:'국내입고',type:'ready',desc:'상품이 국내에 입고되어 검수 후 발송 준비 중입니다.'},
  {name:'발송완료',type:'shipped',desc:'상품이 발송되었습니다.'},
  {name:'배송완료',type:'delivered',desc:'배송이 완료되었습니다.'},
  {name:'취소',type:'cancel',desc:'주문이 취소되었습니다.'},
  {name:'반품',type:'cancel',ret:true,desc:'반품 처리가 완료되었습니다.'}
];
/* 아래 목록들은 applyCodes()가 DB.settings.codes에서 다시 채운다 */
let STATUSES=DEFAULT_STATUS.map(s=>s.name);
let OPEN_STATUSES=DEFAULT_STATUS.filter(s=>s.type==='open'||s.type==='ready').map(s=>s.name);
let CHANNELS=['인스타그램','스레드','블로그','지인/기타'];
let PAY=['미입금','예약금','완납'];
let SHIPS=['국내배송','해외배송'];
let STATUS_DESC=Object.fromEntries(DEFAULT_STATUS.map(s=>[s.name,s.desc]));
/* 택배사: 조회 링크 + 스마트택배(스윗트래커) 코드 */
const DEFAULT_COURIERS=[
  {name:'CJ대한통운',code:'04',url:'https://trace.cjlogistics.com/next/tracking.html?wblNo={no}'},
  {name:'우체국택배',code:'01',url:'https://service.epost.go.kr/trace.RetrieveDomRigiTraceList.comm?sid1={no}'},
  {name:'한진택배',code:'05',url:'https://www.hanjin.com/kor/CMS/DeliveryMgr/WaybillResult.do?mCode=MN038&schLang=KR&wblnumText2={no}'},
  {name:'롯데택배',code:'08',url:'https://www.lotteglogis.com/home/reservation/tracking/linkView?InvNo={no}'},
  {name:'로젠택배',code:'06',url:'https://www.ilogen.com/web/personal/trace/{no}'},
  {name:'경동택배',code:'23',url:'https://kdexp.com/service/delivery/etc/delivery.do?barcode={no}'},
  {name:'대신택배',code:'22',url:'https://www.ds3211.co.kr/freight/internalFreightSearch.ht?billno={no}'},
  {name:'CU편의점택배',code:'46',url:'https://www.cupost.co.kr/postbox/delivery/localResult.cupost?invoice_no={no}'},
  {name:'GS편의점택배',code:'24',url:'https://www.cvsnet.co.kr/invoice/tracking.do?invoice_no={no}'},
  {name:'EMS(국제우편)',code:'12',url:'https://service.epost.go.kr/trace.RetrieveEmsRigiTraceList.comm?POST_CODE={no}'},
  {name:'DHL',code:'13',url:'https://www.dhl.com/kr-ko/home/tracking.html?tracking-id={no}'},
  {name:'FedEx',code:'21',url:'https://www.fedex.com/fedextrack/?trknbr={no}'},
  {name:'UPS',code:'14',url:'https://www.ups.com/track?tracknum={no}'}
];
const DEFAULT_TEMPLATES=[
  {name:'납기 지연 사과',text:`안녕하세요 {고객명}님, DEBLANC입니다.

주문해주신 {품목} 관련하여 안내드립니다.
현재 {진행상황}

처음 안내드린 {원래납기}보다 일정이 늦어지게 되어 정말 죄송합니다.
해외 현지 사정과 통관 일정으로 지연이 발생했으며, 현재 기준 {새납기}까지 받아보실 수 있도록 최선을 다하겠습니다.

진행 상황이 바뀌면 바로 다시 연락드리겠습니다.
기다려주셔서 진심으로 감사드립니다.`},
  {name:'진행 상황 안내',text:`안녕하세요 {고객명}님, DEBLANC입니다.

주문해주신 {품목} 진행 상황 안내드립니다.
현재 {진행상황}

예상 수령일은 {새납기}입니다.
궁금하신 점 있으시면 언제든 편하게 문의 주세요. 감사합니다.`},
  {name:'발송 안내',text:`안녕하세요 {고객명}님, DEBLANC입니다.

기다려주신 {품목} 오늘 발송되었습니다.
택배사: {택배사}
송장번호: {송장번호}

오래 기다려주셔서 감사합니다. 받아보시고 문의사항 있으시면 연락 주세요.`}
];
function blankDB(){return{customers:[],items:[],orders:[],costs:[],settings:{warnDays:7,autoRegister:true,trackerKey:'',templates:JSON.parse(JSON.stringify(DEFAULT_TEMPLATES)),lastBackup:null,codes:defaultCodes(),shop:{chat:'',biz:'',banners:[],notices:[],popup:{style:'row',hide:'day',order:[]}}},trash:{orders:[],customers:[],items:[],costs:[]}}}
let BRAND_FIXED=0; /* 마지막으로 불러올 때 대표 이름으로 맞춘 브랜드 값의 수 */
let DB=load();
function normalize(d){const b=blankDB();d.settings=Object.assign(b.settings,d.settings||{});if(!d.settings.codes)d.settings.codes=defaultCodes();if(!d.settings.codes.ship)d.settings.codes.ship=defaultCodes().ship;d.customers=d.customers||[];d.items=d.items||[];d.orders=d.orders||[];d.costs=d.costs||[];
  d.settings.shop=Object.assign({chat:'',biz:'',banners:[],notices:[],popup:{style:'row',hide:'day',order:[]}},d.settings.shop||{});
  d.trash=Object.assign({orders:[],customers:[],items:[],costs:[]},d.trash||{});
  if(!d.settings.codes.costcat)d.settings.codes.costcat=defaultCodes().costcat;
  ['orders','customers','items','costs'].forEach(k=>{const del=d[k].filter(x=>x.deleted==='Y');if(del.length){d[k]=d[k].filter(x=>x.deleted!=='Y');d.trash[k].push(...del)}});
  ensureReturnCode(d.settings.codes.status);ensureClearCode(d.settings.codes.status);
  BRAND_FIXED=unifyBrands(d);
  return d}
/* 품목·수주에 적힌 브랜드를 공통코드의 대표 이름으로 맞춘다. 공통코드에 없는 브랜드는 지우지 않고 새 코드로 등록한다. */
function unifyBrands(d){
  const c=d.settings.codes;if(!c.brand)c.brand=defaultCodes().brand;
  let index=brandIndex(c.brand),n=0;
  [...d.items,...d.trash.items,...[...d.orders,...d.trash.orders].flatMap(o=>o.lines||[])].forEach(x=>{
    const v=String(x.brand||'').trim();if(!v)return;
    let b=brandFind(v,index);
    if(!b){b=c.brand.find(y=>y.name===v);if(!b){b={name:v,alias:'',use:true};c.brand.push(b);index=brandIndex(c.brand)}}
    if(x.brand!==b.name){x.brand=b.name;n++}
  });
  return n;
}
function load(){return blankDB()} /* 클라우드 버전: 로그인 후 cloud.js가 채운다 */
function save(){DB.savedAt=new Date().toISOString();cloudSave();renderNav();renderBackupNote()}

let COURIERS=DEFAULT_COURIERS;
function defaultCodes(){return{
  status:JSON.parse(JSON.stringify(DEFAULT_STATUS)),
  pay:['미입금','예약금','완납'].map(name=>({name,use:true})),
  ship:['국내배송','해외배송'].map(name=>({name,use:true})),
  costcat:['광고비','임대료','인건비','구독·소프트웨어','포장·소모품','배송·물류','수수료','기타'].map(name=>({name,use:true})),
  channel:['인스타그램','스레드','블로그','지인/기타'].map(name=>({name,use:true})),
  category:['가방','지갑','신발','의류','주얼리','시계','액세서리'].map(name=>({name,use:true})),
  supplier:[],
  brand:DEFAULT_BRANDS.map(b=>({...b,use:true})),
  courier:DEFAULT_COURIERS.map(c=>({...c,use:true}))
}}
/* 진행상황 유형 도우미 */
const stType=name=>(DB.settings.codes?.status||DEFAULT_STATUS).find(s=>s.name===name)?.type||'open';
const ST=type=>(DB.settings.codes?.status||DEFAULT_STATUS).find(s=>s.type===type)?.name||'';
const isCancel=o=>stType(o.status)==='cancel';
/* 반품 = 취소 유형의 한 단계(ret 표시). 그래서 매출·이익·납기 경보·배송조회·고객용 사이트에서 취소처럼 빠진다. */
function ensureReturnCode(list){
  if(list.some(s=>s.ret))return;
  const s=list.find(s=>s.name==='반품');
  if(s){s.ret=true;s.type='cancel'}else list.push({...DEFAULT_STATUS.find(s=>s.ret)});
}
/* 통관이 시작되면 자동으로 옮겨갈 단계(clear 표시). 처음 한 번 이름으로 찾아 표시해 두면 나중에 이름을 바꿔도 따라간다. */
function ensureClearCode(list){
  if(list.some(s=>s.clear))return;
  const s=list.find(s=>s.type==='open'&&/통관/.test(s.name)&&!/완료/.test(s.name));if(s)s.clear=true;
}
const clearStatus=()=>(DB.settings.codes.status.find(s=>s.clear&&s.type==='open')||{}).name||'';
const retStatus=()=>(DB.settings.codes.status.find(s=>s.ret)||{}).name;
const isReturn=o=>o.status===retStatus();
/* 진행상황이 from에서 지금 값으로 바뀐 뒤 부른다. 반품이면 반품일과 되돌아갈 단계를 적고, 반품이 아니면 지운다. */
function markReturn(o,from){if(!isReturn(o))delete o.ret;else if(!o.ret)o.ret={at:todayStr(),from:from&&from!==o.status?from:''}}
function applyCodes(){
  const c=DB.settings.codes;
  const used=a=>a.filter(x=>x.use!==false);
  STATUSES=c.status.map(s=>s.name);
  OPEN_STATUSES=c.status.filter(s=>s.type==='open'||s.type==='ready').map(s=>s.name);
  STATUS_DESC=Object.fromEntries(c.status.map(s=>[s.name,s.desc||'']));
  PAY=used(c.pay).map(x=>x.name);
  if(!c.ship)c.ship=defaultCodes().ship;
  if(!c.costcat)c.costcat=defaultCodes().costcat;
  SHIPS=used(c.ship).map(x=>x.name);
  CHANNELS=used(c.channel).map(x=>x.name);
  COURIERS=used(c.courier);
}

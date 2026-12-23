/* ================= 예시 데이터 =================
   - 24개월치 고객·품목·수주를 만든다. 모든 예시 자료에는 sample:true 표시가 붙는다.
   - '예시 데이터만 지우기'는 sample:true인 자료만 지우므로, 직접 입력한 자료는 남는다.
   - 사람 이름·연락처는 모두 지어낸 값이다.
*/
const SAMPLE_SUPPLIERS=['파리 바이어 A','밀라노 바이어 B','국내 수입처 C','도쿄 바이어 D'];
function sampleCount(){const f=k=>[...DB[k],...DB.trash[k]].filter(x=>x.sample).length;const c=f('customers'),i=f('items'),o=f('orders'),k=f('costs');return{c,i,o,k,total:c+i+o+k}}
function clearSample(silent){
  const n=sampleCount();if(!n.total){if(!silent)toast('지울 예시 데이터가 없어요');return}
  if(!silent&&!PREVIEW&&!confirm(`예시 데이터만 지울까요?\n고객 ${n.c}명 · 품목 ${n.i}개 · 수주 ${n.o}건 · 고정비 ${n.k}개\n직접 입력한 자료는 그대로 남아요.`))return;
  ['orders','customers','items','costs'].forEach(k=>{DB[k]=DB[k].filter(x=>!x.sample);DB.trash[k]=DB.trash[k].filter(x=>!x.sample)});
  DB.settings.codes.supplier=DB.settings.codes.supplier.filter(s=>!SAMPLE_SUPPLIERS.includes(s.name)||codeUsage('supplier',s.name)>0);
  if(!silent){save();toast('예시 데이터를 지웠어요');render()}
}
function loadSample(){
  if(sampleCount().total){if(!PREVIEW&&!confirm('예시 데이터가 이미 있어요. 새로 만들어 바꿀까요? (직접 입력한 자료는 그대로예요)'))return;clearSample(true)}
  else if(DB.orders.length&&!PREVIEW&&!confirm('지금 데이터에 예시 데이터를 더할까요? (나중에 예시만 따로 지울 수 있어요)'))return;
  let seed=20261218;const rnd=()=>(seed=(seed*16807)%2147483647)/2147483647;
  const pick=a=>a[Math.floor(rnd()*a.length)];
  const wpick=a=>{const t=a.reduce((s,x)=>s+x[1],0);let r=rnd()*t;for(const x of a){if((r-=x[1])<0)return x[0]}return a[0][0]};
  const ds=d=>d.getFullYear()+'-'+String(d.getMonth()+1).padStart(2,'0')+'-'+String(d.getDate()).padStart(2,'0');
  const today=new Date();today.setHours(0,0,0,0);
  const dayOff=n=>{const d=new Date(today);d.setDate(d.getDate()+n);return ds(d)};
  // 진행상황(공통코드 유형 기준)
  const codeSt=DB.settings.codes.status;const ofType=t=>codeSt.filter(s=>s.type===t).map(s=>s.name);
  const OPEN=ofType('open'),READY=ofType('ready')[0]||ST('ready'),SHIPPED=ST('shipped'),DELIV=ST('delivered'),CANCEL=ST('cancel');
  const ch=n=>CHANNELS.includes(n)?n:(CHANNELS[0]||n);
  const shipName=dom=>{const l=codeNames('ship');return dom?(l.find(x=>/국내/.test(x))||l[0]||''):(l.find(x=>/해외/.test(x))||l[1]||l[0]||'')};
  const payN=k=>PAY[k]??PAY[PAY.length-1]??'';
  const courierN=()=>pick(COURIERS.slice(0,5)).name;
  // 고객 26명(지어낸 이름)
  const fam='김이박최정강조윤장임한오서신권황안송류홍';
  const given=['지은','서연','민정','유나','하린','수빈','예린','다은','소희','지현','나연','혜진','은지','가영','채원','미주','윤아','세라','보람','지우','현정','수아','다인','민서','은비','아영'];
  const C=given.map((g,i)=>{const channel=ch(wpick([['인스타그램',55],['스레드',20],['블로그',15],['지인/기타',10]]));
    return{id:uid()+i,name:fam[i%fam.length]+g,phone:`010-${String(2000+Math.floor(rnd()*7999)).padStart(4,'0')}-${String(1000+Math.floor(rnd()*8999))}`,channel,handle:channel==='인스타그램'||channel==='스레드'?'@'+['luv','daily','my','the','so'][i%5]+'_'+g.length+String(i+11):'',address:'',memo:i%7===0?'VIP · 신상 입고 시 먼저 연락':'',createdAt:dayOff(-560+Math.floor(rnd()*300)),sample:true,w:1+(i%5===0?4:i%3===0?2:0)}});
  // 품목 카탈로그
  const CAT=[
    ['CHANEL','클래식 플랩백 미디움','가방',13800000,15600000,'파리 바이어 A',3],['CHANEL','보이백 스몰','가방',8200000,9300000,'파리 바이어 A',2],['CHANEL','클래식 카드지갑','지갑',780000,920000,'파리 바이어 A',6],
    ['HERMES','에르백 31','가방',4200000,4950000,'파리 바이어 A',3],['HERMES','오란 샌들','신발',1050000,1290000,'파리 바이어 A',5],['HERMES','카레 90 스카프','액세서리',620000,780000,'파리 바이어 A',4],
    ['LOEWE','퍼즐백 스몰','가방',2700000,3200000,'국내 수입처 C',4],['LOEWE','카드지갑','지갑',380000,480000,'국내 수입처 C',5],
    ['BOTTEGA VENETA','카세트백','가방',2950000,3450000,'밀라노 바이어 B',4],['BOTTEGA VENETA','인트레치아토 반지갑','지갑',690000,830000,'밀라노 바이어 B',4],
    ['PRADA','리나일론 백팩','가방',1850000,2250000,'밀라노 바이어 B',4],['PRADA','클레오 숄더백','가방',3100000,3600000,'밀라노 바이어 B',3],
    ['CELINE','트리오페 숄더백','가방',3600000,4150000,'파리 바이어 A',3],['CELINE','아바 백','가방',2300000,2750000,'국내 수입처 C',3],
    ['DIOR','레이디 디올 미디엄','가방',6200000,7100000,'파리 바이어 A',2],['DIOR','B23 스니커즈','신발',1150000,1390000,'국내 수입처 C',4],
    ['MIU MIU','완더 마틀라쎄 백','가방',2450000,2900000,'밀라노 바이어 B',4],['MIU MIU','발레리나 플랫','신발',1080000,1290000,'국내 수입처 C',4],
    ['GOYARD','생루이 PM','가방',1950000,2390000,'파리 바이어 A',3],['CARTIER','러브 브레이슬릿','주얼리',9800000,10900000,'국내 수입처 C',1],
    ['VAN CLEEF & ARPELS','빈티지 알함브라 목걸이','주얼리',4700000,5300000,'도쿄 바이어 D',2],['ROLEX','데이저스트 36','시계',13500000,14800000,'도쿄 바이어 D',1]
  ];
  const I=CAT.map(([brand,name,category,cost,price,supplier,w],i)=>({id:uid()+'i'+i,name,brand:brandName(brand),category,cost,price,supplier,memo:'',auto:false,sample:true,w}));
  I.forEach(it=>{addCode('brand',it.brand);addCode('supplier',it.supplier);addCode('category',it.category)});
  // 수주: 18개월, 계절성(봄·연말 많음)
  const orders=[];const msgT=DB.settings.templates;
  for(let m=23;m>=0;m--){
    const base=new Date(today.getFullYear(),today.getMonth()-m,1);const mon=base.getMonth();
    const n=Math.round(8+[0,-1,1,2,1,0,-1,-1,1,2,3,4][mon]+m*-0.12+rnd()*4);
    for(let k=0;k<n;k++){
      const last=m===0?today.getDate():new Date(base.getFullYear(),mon+1,0).getDate();
      const od=new Date(base.getFullYear(),mon,1+Math.floor(rnd()*last));if(od>today)continue;
      const age=Math.round((today-od)/864e5);
      const c=wpick(C.map(x=>[x,x.w]));
      const nl=rnd()<0.18?2:1;const lines=[];
      for(let j=0;j<nl;j++){const it=wpick(I.map(x=>[x,x.w]));const vary=0.97+rnd()*0.08;
        lines.push({itemId:it.id,brand:it.brand,name:it.name,qty:it.category==='지갑'&&rnd()<0.2?2:1,cost:Math.round(it.cost*(0.98+rnd()*0.05)/1000)*1000,price:Math.round(it.price*vary/1000)*1000,supplier:it.supplier})}
      const dom=lines.every(l=>/국내/.test(l.supplier));
      const lead=dom?7+Math.floor(rnd()*8):18+Math.floor(rnd()*22);
      const prom=new Date(od);prom.setDate(prom.getDate()+lead);
      let status,expected='',courier='',invoice='',pay=payN(2);const hist=[];
      if(rnd()<0.025){status=CANCEL;pay=payN(0)}
      else if(age>lead+12){status=rnd()<0.9?DELIV:SHIPPED;courier=courierN();invoice=String(Math.floor(1e11+rnd()*8.9e11));
        if(!dom&&rnd()<0.25){const e=new Date(prom);e.setDate(e.getDate()+3+Math.floor(rnd()*8));expected=ds(e)}}
      else{
        const prog=Math.min(0.99,age/lead);
        status=dom?(prog<0.5?OPEN[0]:READY):(OPEN[Math.min(OPEN.length-1,Math.floor(prog*OPEN.length))]||OPEN[0]);
        if(prog>0.85&&rnd()<0.5)status=READY;
        pay=rnd()<0.5?payN(2):rnd()<0.7?payN(1):payN(0);
        if(!dom&&rnd()<0.3){const e=new Date(prom);e.setDate(e.getDate()+4+Math.floor(rnd()*10));expected=ds(e)}
        if(age>lead&&rnd()<0.6&&!expected){/* 지연 그대로 두기 */}
        if(rnd()<0.1){prom.setTime(NaN)}
      }
      const promStr=isNaN(prom)?'':ds(prom);
      if(expected&&msgT.length&&rnd()<0.7){const at=new Date(od);at.setDate(at.getDate()+Math.max(1,lead-5));if(at<=today)hist.push({at:ds(at)+'T1'+Math.floor(rnd()*9)+':2'+Math.floor(rnd()*9)+':00',template:msgT[0].name,text:`${c.name}님, 현지 사정으로 도착이 조금 늦어져 새 예상 납기를 안내드려요.`,prevDate:promStr,newDate:expected,status})}
      orders.push({id:uid()+'o'+orders.length,date:ds(od),customerId:c.id,channel:c.channel,lines,status,pay,ship:shipName(dom),promisedDate:promStr,expectedDate:expected,courier,invoice,memo:rnd()<0.12?pick(['사이즈 확인 필요','선물 포장 요청','블랙 컬러 희망','영수증 동봉 요청']):'',history:hist,sample:true});
    }
  }
  orders.sort((a,b)=>a.date.localeCompare(b.date));
  C.forEach(c=>delete c.w);I.forEach(i=>delete i.w);
  // 고정비(예시)
  const m0=ymAdd(ym(today),-23);const cat=n=>codeNames('costcat',true).includes(n)?n:(codeNames('costcat')[0]||n);
  const K=[['인스타그램 광고','광고비',1500000,'monthly',m0,''],['스레드·블로그 광고','광고비',400000,'monthly',ymAdd(m0,8),''],['작업실 임대료','임대료',800000,'monthly',m0,''],
    ['포장 박스·더스트백','포장·소모품',320000,'monthly',m0,''],['택배 계약비','배송·물류',450000,'monthly',m0,''],['디자인·편집 프로그램','구독·소프트웨어',89000,'monthly',m0,''],
    ['카드·결제 수수료','수수료',600000,'monthly',m0,''],['촬영 조명 장비','기타',1200000,'once',ymAdd(m0,3),ymAdd(m0,3)],['연말 프로모션 광고','광고비',2500000,'once',ymAdd(ym(today),-12),ymAdd(ym(today),-12)],['연말 프로모션 광고','광고비',3000000,'once',ym(today),ym(today)]];
  K.forEach(([name,c,amount,cycle,from,to],i)=>DB.costs.push({id:uid()+'k'+i,name,category:cat(c),amount,cycle,from,to,memo:'',sample:true}));
  DB.customers.push(...C);DB.items.push(...I);
  orders.forEach(o=>{o.no=nextOrderNo(o.date);DB.orders.push(o)});
  applyCodes();save();toast(`예시 데이터를 넣었어요 · 수주 ${orders.length}건`);go('dash');
}

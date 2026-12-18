/* ================= 대시보드 ================= */
let DASH={period:'month',from:'',to:'',sort:'sales',dir:-1};
function periodRange(){
  const t=new Date(),y=t.getFullYear(),m=t.getMonth();
  const f=d=>d.getFullYear()+'-'+String(d.getMonth()+1).padStart(2,'0')+'-'+String(d.getDate()).padStart(2,'0');
  switch(DASH.period){
    case'month':return[f(new Date(y,m,1)),f(new Date(y,m+1,0))];
    case'lastmonth':return[f(new Date(y,m-1,1)),f(new Date(y,m,0))];
    case'year':return[y+'-01-01',y+'-12-31'];
    case'custom':return[DASH.from||'0000-01-01',DASH.to||'9999-12-31'];
    default:return['0000-01-01','9999-12-31'];
  }
}
function renderDash(){
  const[from,to]=periodRange();
  const valid=DB.orders.filter(o=>o.status!=='취소');
  const inP=valid.filter(o=>o.date>=from&&o.date<=to);
  const sales=inP.reduce((s,o)=>s+oSales(o),0),cost=inP.reduce((s,o)=>s+oCost(o),0),profit=sales-cost;
  const late=DB.orders.filter(o=>ews(o).level==='late').length,soon=DB.orders.filter(o=>ews(o).level==='soon').length;
  const open=DB.orders.filter(o=>OPEN_STATUSES.includes(o.status)).length;
  // 품목별 집계
  const agg={};
  inP.forEach(o=>o.lines.forEach(l=>{const k=itemLabel(l)||'(이름 없음)';const a=agg[k]||(agg[k]={name:k,qty:0,sales:0,cost:0,orders:0});a.qty+=num(l.qty||1);a.sales+=lineSales(l);a.cost+=lineCost(l);a.orders++}));
  let rows=Object.values(agg).map(a=>({...a,profit:a.sales-a.cost,margin:a.sales?(a.sales-a.cost)/a.sales:0}));
  rows.sort((a,b)=>DASH.dir*((a[DASH.sort]>b[DASH.sort])-(a[DASH.sort]<b[DASH.sort])));
  const th=(k,l,n)=>`<th class="sort ${n?'n':''}" onclick="dashSort('${k}')">${l}${DASH.sort===k?(DASH.dir<0?' ▼':' ▲'):''}</th>`;
  $('#main').innerHTML=`
  <div class="toolbar">
    <h2 style="margin:0">대시보드</h2><div class="grow"></div>
    <select onchange="DASH.period=this.value;renderDash()">
      ${[['month','이번 달'],['lastmonth','지난 달'],['year','올해'],['all','전체 기간'],['custom','직접 선택']].map(([k,v])=>`<option value="${k}" ${DASH.period===k?'selected':''}>${v}</option>`).join('')}
    </select>
    ${DASH.period==='custom'?`<input type="date" value="${DASH.from}" onchange="DASH.from=this.value;renderDash()"> ~ <input type="date" value="${DASH.to}" onchange="DASH.to=this.value;renderDash()">`:''}
  </div>
  <div class="kpis">
    <div class="kpi"><div class="l">판매액</div><div class="v">${won(sales)}</div><div class="s">수주 ${inP.length}건 (취소 제외)</div></div>
    <div class="kpi"><div class="l">원가</div><div class="v">${won(cost)}</div></div>
    <div class="kpi"><div class="l">이익</div><div class="v ${profit<0?'neg':''}">${won(profit)}</div><div class="s">마진율 ${pct(profit,sales)}</div></div>
    <div class="kpi ${late?'alert':''}" style="cursor:pointer" onclick="go('ews')"><div class="l">납기 지연 / 임박</div><div class="v">${late} / ${soon}건</div><div class="s">진행 중 주문 ${open}건 · 눌러서 EWS 보기</div></div>
  </div>
  <div class="charts">
    <div class="card"><h3>월별 판매액과 이익 (최근 12개월)</h3>
      <div class="legend"><span><i style="background:var(--s1)"></i>판매액</span><span><i style="background:var(--s2)"></i>이익</span></div>
      <div id="chMonth"></div></div>
    <div class="card"><h3>품목별 이익 TOP 10 <span class="muted small">(선택한 기간)</span></h3><div id="chItems"></div></div>
  </div>
  <div class="card"><h3>품목별 원가·판매액·이익 집계 <span class="muted small">(선택한 기간, 제목을 누르면 정렬)</span></h3>
    ${rows.length?`<div style="overflow-x:auto"><table><thead><tr>${th('name','품목')}${th('orders','수주 건수',1)}${th('qty','수량',1)}${th('cost','원가 합계',1)}${th('sales','판매액 합계',1)}${th('profit','이익',1)}${th('margin','마진율',1)}</tr></thead><tbody>
    ${rows.map(r=>`<tr><td>${esc(r.name)}</td><td class="n">${r.orders}</td><td class="n">${r.qty}</td><td class="n">${won(r.cost)}</td><td class="n">${won(r.sales)}</td><td class="n ${r.profit<0?'neg':''}">${won(r.profit)}</td><td class="n">${(r.margin*100).toFixed(1)}%</td></tr>`).join('')}
    <tr class="total"><td>합계</td><td class="n">${rows.reduce((s,r)=>s+r.orders,0)}</td><td class="n">${rows.reduce((s,r)=>s+r.qty,0)}</td><td class="n">${won(cost)}</td><td class="n">${won(sales)}</td><td class="n">${won(profit)}</td><td class="n">${pct(profit,sales)}</td></tr>
    </tbody></table></div>`:`<div class="empty">이 기간에 수주가 없습니다. <a href="#" onclick="go('orders');return false">수주 입력하기</a></div>`}
  </div>`;
  // 월별
  const months=[];const t=new Date();
  for(let i=11;i>=0;i--){const d=new Date(t.getFullYear(),t.getMonth()-i,1);months.push(d.getFullYear()+'-'+String(d.getMonth()+1).padStart(2,'0'))}
  const mData=months.map(m=>{const os=valid.filter(o=>o.date&&o.date.slice(0,7)===m);const s=os.reduce((a,o)=>a+oSales(o),0),c=os.reduce((a,o)=>a+oCost(o),0);return{label:+m.slice(5)+'월',full:m.replace('-','년 ')+'월',sales:s,profit:s-c,n:os.length}});
  groupedBars($('#chMonth'),mData);
  const top=[...rows].sort((a,b)=>b.profit-a.profit).slice(0,10);
  hBars($('#chItems'),top);
}
function dashSort(k){if(DASH.sort===k)DASH.dir*=-1;else{DASH.sort=k;DASH.dir=k==='name'?1:-1}renderDash()}

/* ---- 차트 (SVG) ---- */
const tip=$('#tip');
function showTip(e,html){tip.innerHTML=html;tip.style.display='block';const x=Math.min(e.clientX+14,innerWidth-tip.offsetWidth-8);tip.style.left=x+'px';tip.style.top=(e.clientY+14)+'px'}
function hideTip(){tip.style.display='none'}
function niceMax(v){if(v<=0)return 1;const p=Math.pow(10,Math.floor(Math.log10(v)));const n=v/p;return(n<=1?1:n<=2?2:n<=5?5:10)*p}
function groupedBars(el,data){
  if(!data.some(d=>d.sales||d.profit)){el.innerHTML='<div class="empty">아직 수주가 없습니다</div>';return}
  const W=560,H=260,L=62,R=8,T=10,B=28;
  const max=niceMax(Math.max(...data.map(d=>Math.max(d.sales,d.profit)),0));
  const min=Math.min(0,...data.map(d=>d.profit));const lo=min<0?-niceMax(-min):0;
  const y=v=>T+(H-T-B)*(1-(v-lo)/(max-lo));
  const gw=(W-L-R)/data.length,bw=Math.min(14,(gw-8)/2);
  let s=`<svg viewBox="0 0 ${W} ${H}" width="100%" style="display:block">`;
  for(let i=0;i<=4;i++){const v=lo+(max-lo)*i/4;s+=`<line x1="${L}" x2="${W-R}" y1="${y(v)}" y2="${y(v)}" stroke="#ece7df"/><text x="${L-6}" y="${y(v)+4}" text-anchor="end" font-size="12" fill="#8a8279">${wonShort(v)}</text>`}
  s+=`<line x1="${L}" x2="${W-R}" y1="${y(0)}" y2="${y(0)}" stroke="#cfc8bc"/>`;
  data.forEach((d,i)=>{
    const cx=L+gw*i+gw/2;
    [[d.sales,'var(--s1)',-1],[d.profit,'var(--s2)',1]].forEach(([v,c,side])=>{
      const x=side<0?cx-bw-1:cx+1;const y0=y(0),y1=y(v);const h=Math.abs(y1-y0);
      if(h>0.5)s+=`<rect x="${x}" y="${Math.min(y0,y1)}" width="${bw}" height="${h}" rx="${Math.min(3,h/2)}" fill="${c}"/>`;
    });
    s+=`<text x="${cx}" y="${H-10}" text-anchor="middle" font-size="12" fill="#8a8279">${d.label}</text>`;
    s+=`<rect x="${L+gw*i}" y="${T}" width="${gw}" height="${H-T-B}" fill="transparent" data-i="${i}" class="hit"/>`;
  });
  s+='</svg>';el.innerHTML=s;
  el.querySelectorAll('.hit').forEach(r=>{const d=data[+r.dataset.i];
    r.addEventListener('mousemove',e=>{r.setAttribute('fill','rgba(168,138,92,.07)');showTip(e,`<b>${d.full}</b><br>수주 ${d.n}건<br>판매액 ${won(d.sales)}<br>이익 ${won(d.profit)} (${pct(d.profit,d.sales)})`)});
    r.addEventListener('mouseleave',()=>{r.setAttribute('fill','transparent');hideTip()})});
}
function hBars(el,rows){
  if(!rows.length){el.innerHTML='<div class="empty">데이터가 없습니다</div>';return}
  const W=560,rh=24,L=150,R=70,H=rows.length*rh+8;
  const max=niceMax(Math.max(...rows.map(r=>Math.abs(r.profit)),1));
  let s=`<svg viewBox="0 0 ${W} ${H}" width="100%" style="display:block">`;
  rows.forEach((r,i)=>{const yy=4+i*rh;const w=Math.max(0,(W-L-R)*Math.max(r.profit,0)/max);
    const name=r.name.length>13?r.name.slice(0,12)+'…':r.name;
    s+=`<text x="${L-8}" y="${yy+15}" text-anchor="end" font-size="13" fill="#1f1d1a">${esc(name)}</text>`;
    s+=`<rect x="${L}" y="${yy+4}" width="${w}" height="${rh-10}" rx="3" fill="${r.profit<0?'var(--critical)':'var(--s2)'}"/>`;
    s+=`<text x="${L+w+6}" y="${yy+15}" font-size="13" fill="#8a8279">${wonShort(r.profit)}</text>`;
    s+=`<rect x="0" y="${yy}" width="${W}" height="${rh}" fill="transparent" data-i="${i}" class="hit"/>`});
  s+='</svg>';el.innerHTML=s;
  el.querySelectorAll('.hit').forEach(h=>{const r=rows[+h.dataset.i];
    h.addEventListener('mousemove',e=>{h.setAttribute('fill','rgba(168,138,92,.07)');showTip(e,`<b>${esc(r.name)}</b><br>수량 ${r.qty} · 판매액 ${won(r.sales)}<br>원가 ${won(r.cost)}<br>이익 ${won(r.profit)} (마진 ${(r.margin*100).toFixed(1)}%)`)});
    h.addEventListener('mouseleave',()=>{h.setAttribute('fill','transparent');hideTip()})});
}

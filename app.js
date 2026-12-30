/* UI uses textContent for all imported values, including URLs and file names. */
const $ = selector => document.querySelector(selector);
const el = (tag, cls, text) => {
  const node=document.createElement(tag);
  if (cls) node.className=cls;
  if (text !== undefined) node.textContent=text;
  return node;
};
const paths = {
  star:'m12 2 3.1 6.4 7 1-5.1 5 .9 7-5.9-3.3L6 21.4l1-7-5.1-5 7-1Z',
  globe:'M22 12a10 10 0 1 1-20 0 10 10 0 1 1 20 0 M2 12h20 M12 2q-9 10 0 20 9-10 0-20',
  down:'m6 9 6 6 6-6', x:'M6 6l12 12M6 18 18 6',
  next:'m9 6 6 6-6 6', prev:'m15 6-6 6 6 6',
  lock:'M6 10h12q2 0 2 2v7q0 2-2 2H6q-2 0-2-2v-7q0-2 2-2ZM8 10V7a4 4 0 0 1 8 0v3M12 14v3',
  info:'M22 12a10 10 0 1 1-20 0 10 10 0 1 1 20 0M12 11v5m0-9v.3',
  search:'M18 10.5a7.5 7.5 0 1 1-15 0 7.5 7.5 0 1 1 15 0M16 16l5.5 5.5',
  calendar:'M5 5h14q2 0 2 2v12q0 2-2 2H5q-2 0-2-2V7q0-2 2-2ZM7 2v6m10-6v6M3 11h18',
  tune:'M3 7h10m5 0h3M3 17h3m5 0h10M18 7a2.5 2.5 0 1 1-5 0 2.5 2.5 0 1 1 5 0M11 17a2.5 2.5 0 1 1-5 0 2.5 2.5 0 1 1 5 0',
  upload:'M4 15v4q0 2 2 2h12q2 0 2-2v-4M12 16V3m-5 5 5-5 5 5',
  download:'M4 15v4q0 2 2 2h12q2 0 2-2v-4M12 3v13m-5-5 5 5 5-5',
  asc:'M12 21V3m-6 6 6-6 6 6',desc:'M12 3v18m-6-6 6 6 6-6',
  file:'M6 2h8l5 5v15H5V2ZM14 2v6h5M9 13h6m-6 4h6'
};
function icon(key) {
  const i=el('i');
  i.setAttribute('aria-hidden','true');
  i.innerHTML='<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><path d="'+paths[key]+'"/></svg>';
  return i;
}
document.querySelectorAll('i[data-icon]').forEach(i=>i.replaceWith(icon(i.dataset.icon)));

let language = navigator.language.startsWith('ru') ? 'ru' : 'en';
const tr = (en,ru)=>language==='ru'?ru:en;
const t = key => tr(...Messages[key]);
const fmt = (n,decimals=0)=>n==null?'—':n.toLocaleString(language,{maximumFractionDigits:decimals,minimumFractionDigits:decimals});
const pct = n=>n==null?'—':fmt(n*100,2)+'%';
const signed = (n,digits=0)=>(n>0?'+':'')+fmt(n,digits);
const shortUrl = s=>s.replace(/^https?:\/\/[^/]+(?=\/.)/i,'');
const answer = (val,key)=> key==='ctr'?pct(val):fmt(val,key==='position'?1:0);
function label(node, text) { node.setAttribute('aria-label', text); node.title=text; }
function button(text,cls,action) {
  const btn=el('button',cls,text);
  btn.type='button';
  btn.onclick=action;
  return btn;
}
function picker(items, selected, title, action) {
  const field=el('span','picker');
  const select=el('select');
  for(const [key,name] of items) select.add(new Option(name,key));
  select.value=selected;
  label(select,title);
  select.onchange=()=>action(select.value);
  field.append(select,icon('down'));
  return field;
}
function download(name, text) {
  const a=el('a');
  a.href=URL.createObjectURL(new Blob([text],{type:'text/csv;charset=utf-8'}));
  a.download=name;
  a.click();
  setTimeout(()=>URL.revokeObjectURL(a.href),30000);
}
function showInfo(title, ...nodes) {
  $('#infoTitle').textContent=title;
  $('#infoContent').replaceChildren(...nodes);
  $('#infoBox').showModal();
}
document.querySelectorAll('[data-close]').forEach(b=>b.onclick=()=>b.closest('dialog').close());
for (const modal of document.querySelectorAll('dialog')) {
  modal.addEventListener('click',e=>{
    if (e.target!==modal) return;
    const rect=modal.getBoundingClientRect();
    if(e.clientX<rect.left||e.clientX>rect.right||e.clientY<rect.top||e.clientY>rect.bottom) modal.close();
  });
}

let table=Sample();
let previous=table.previous;
let isDemo=true;
let siteDays=null, oldSiteDays=null;
let mode='pair', metric='clicks', filter='all', order='gain', direction=-1, page=0;
let config={...SearchData.defaults};
let report, rows, series, oldSeries;
const PAGE_SIZE=12;
const metrics=['clicks','impressions','ctr'];
const sortFields=['name','signal','clicks','impressions','ctr','position','gain'];
const filters=['all','low','near','decline','overlap'];
const dayText=(date,year=true)=>new Date(date+'T00:00:00Z').toLocaleDateString(language,{day:'numeric', month:'short',year:year?'numeric':undefined,timeZone:'UTC'});
function range(days, fallback) {
  if(!days.length) return fallback;
  if(days.length===1) return dayText(days[0].date);
  const a=days[0].date, b=days.at(-1).date;
  return dayText(a,a.slice(0,4)!==b.slice(0,4))+' – '+dayText(b);
}
function recalculate() {
  report=SearchData.analyze(table,previous,mode,config);
  series=SearchData.trend(siteDays || table.rows);
  oldSeries=SearchData.trend(oldSiteDays || previous);
  render();
}
function resetView() {
  page=0; order='gain'; direction=-1; metric='clicks'; filter='all';
  $('#search').value='';
}
function setData(data, before=[], demo=false, chart=null, priorChart=null) {
  table=data;
  isDemo=demo;
  previous=before;
  siteDays=chart;
  oldSiteDays=priorChart;
  mode=table.kind;
  resetView();
  recalculate();
}
function render() {
  document.documentElement.lang=language;
  $('#lang').value=language;
  document.querySelectorAll('[data-i]').forEach(item=>item.textContent=t(item.dataset.i));
  document.querySelectorAll('button[data-label], a[data-label]').forEach(item=>label(item,t(item.dataset.label)));
  $('#search').placeholder=t('search');
  label($('#search'),t('search'));
  $('#demo').hidden=!isDemo;
  const dates=$('#period');
  dates.replaceChildren(icon('calendar'),el('strong','',range(series,report.prior?t('current'):t('undated'))));
  if(report.prior) dates.append(el('span','',t('versus')+' '+range(oldSeries,t('previous'))));
  const sources=$('#sources');
  sources.replaceChildren();
  sources.hidden=isDemo;
  if(!isDemo) {
    sources.append(el('span','source-name',table.name));
    if(table.kind==='pair') {
      sources.append(el('span','',t('group')),picker(
        [['pair',t('pairs')],['page',t('pages')],['query',t('queries')]],mode,t('group'),
        value=>{mode=value;resetView();recalculate();}
      ));
    } else sources.append(el('span','tag',t(table.kind==='page'?'pages':'queries')));
    if(table.skipped) sources.append(el('span','warn',t('skipped')+' · '+fmt(table.skipped)));
    if(report.absent.length) sources.append(button(t('absent')+' · '+fmt(report.absent.length),'inline',showAbsent));
    sources.append(button(t('restore'),'inline',restoreDemo));
  }
  renderMetrics();
  renderChart();
  $('#footnote').textContent=t('foot');
  renderTable();
}

function delta(current, old, key) {
  if(current==null||old==null||(!old && key!=='ctr'))return null;
  const amount=key==='ctr'?(current-old)*100:(current-old)/old*100;
  const value=Number(amount.toFixed(key==='ctr'?2:1));
  return el('span','delta '+(value>0?'up':value<0?'negative':'flat'),
    signed(value,key==='ctr'?2:1)+(key==='ctr'?' '+t('pp'):'%'));
}
function renderMetrics() {
  const container=$('#metrics');
  container.replaceChildren();
  for(const key of [...metrics,'potential']) {
    const isPotential=key==='potential';
    const panel=el('div','metric'+(key===metric?' active':''));
    const control=button('','metric-control',()=>{
      if(isPotential) return openSettings();
      metric=key;
      renderMetrics();
      renderChart();
      $('#metrics [aria-pressed=true]').focus({preventScroll:true});
    });
    if(!isPotential)control.setAttribute('aria-pressed',String(key===metric));
    const title=el('span','metric-title',t(key));
    const data=el('span','metric-data');
    data.append(el('strong','',isPotential?signed(report.potential):answer(report.totals[key],key)));
    if(isPotential) data.append(el('span','target',tr('at ','при ')+config.target.toLocaleString(language)+'% CTR'));
    else if(report.prior) {
      const tag=delta(report.totals[key],report.prior[key],key);
      if(tag)data.append(tag);
    }
    const info=button('','metric-info',()=>showInfo(t(key),el('p','',t(isPotential?'math':key+'Info'))));
    label(info,t(key)+' · '+t('info'));
    info.append(icon('info'));
    control.append(title,data);
    panel.append(control,info);
    container.append(panel);
  }
  positionInfos();
}
function positionInfos() {
  document.querySelectorAll('.metric').forEach(panel=>{
    const title=panel.querySelector('.metric-title');
    panel.querySelector('.metric-info').style.left=(title.offsetLeft+title.offsetWidth+4)+'px';
  });
}

function lineName(r) { return r.page || r.query; }
function renderChart() {
  const plot=$('#plot');
  plot.replaceChildren();
  if(series.length<2) {
    const list=el('div','ranking');
    list.append(el('div','ranking-title',t('ranking')+' · '+t(metric)));
    const top=report.rows.filter(r=>r[metric]!==null).sort((a,b)=>b[metric]-a[metric]).slice(0,4);
    for(const row of top) {
      const entry=button('','rank-row',()=>detail(row));
      const name=el('span','',row.page?shortUrl(row.page):row.query);
      name.title=lineName(row);
      const bar=el('span','rank-track'), fill=el('span');
      fill.style.width=(100*row[metric]/(top[0][metric]||1))+'%';
      bar.append(fill);
      entry.append(name,bar,el('strong','',answer(row[metric],metric)));
      list.append(entry);
    }
    plot.append(list);
    return;
  }
  const day=d=>Date.parse(d.date+'T00:00:00Z')/86400000;
  const compare=oldSeries.length>1 && day(series.at(-1))-day(series[0])===day(oldSeries.at(-1))-day(oldSeries[0]);
  const previousByDay=new Map();
  if(compare)for(const d of oldSeries)previousByDay.set(day(d)-day(oldSeries[0]),d);
  const legend=el('div','legend');
  if(siteDays)legend.append(el('span','scope',t('siteTrend')));
  legend.append(el('span','legend-item',report.prior?t('current'):t(metric)));
  if(compare)legend.append(el('span','legend-item old',t('previous')));
  plot.append(legend);
  const area=el('div','graph');
  plot.append(area);
  const width=area.clientWidth || 900, height=area.clientHeight || 236;
  const small=width<660;
  const left=small?47:60, right=small?19:31, bottom=height-34, top=14;
  const span=width-left-right;
  const numbers=[...series,...previousByDay.values()].map(s=>s[metric]).filter(Number.isFinite);
  let min=Infinity, max=-Infinity;
  for (const n of numbers) {min=Math.min(n,min);max=Math.max(n,max);}
  if (!numbers.length) {min=0;max=1;}
  const padding=Math.max((max-min)*.15,max*.04,metric==='ctr' ? .0001 : 1);
  const tickCount=small?4:5;
  const step=(max-min+padding*2)/tickCount;
  const round=Math.pow(10,Math.floor(Math.log10(step)));
  const unit=Math.max(metric==='ctr' ? .00001 : 1,Math.ceil(step/round*2)*round/2);
  const low=Math.max(0,Math.floor((min-padding)/unit)*unit);
  const high=Math.max(low+unit*tickCount,Math.ceil((max+padding/2)/unit)*unit);
  const nTicks=Math.round((high-low)/unit);
  const svg=document.createElementNS('http://www.w3.org/2000/svg','svg');
  svg.setAttribute('viewBox','0 0 '+width+' '+height);
  svg.setAttribute('role','img');
  label(svg,t(metric)+' · '+range(series,''));
  const part=(type,attrs,parent=svg,text)=>{
    const node=document.createElementNS(svg.namespaceURI,type);
    for(const [key,v] of Object.entries(attrs))node.setAttribute(key,v);
    if(text!==undefined)node.textContent=text;
    parent.append(node);return node;
  };
  const gradient=part('linearGradient',{id:'shade',x1:'0%',y1:'0%',x2:'0%',y2:'100%'},part('defs',{}));
  part('stop',{offset:'0%','stop-color':'#7355ff','stop-opacity':.21},gradient);
  part('stop',{offset:'100%','stop-color':'#7355ff','stop-opacity':.018},gradient);
  const axis=n=>metric==='ctr'?Number((n*100).toFixed(2))+'%':Intl.NumberFormat(language,{notation:'compact',maximumFractionDigits:1}).format(n);
  const y=v=>bottom-(v-low)/(high-low)*(bottom-top);
  const at=(d,arr)=>left+span*((day(d)-day(arr[0]))/(day(arr.at(-1))-day(arr[0])||1));
  for(let i=0;i<=nTicks;i++){
    const v=low+unit*i, yPos=y(v);
    part('line',{x1:left,x2:width-right,y1:yPos,y2:yPos,class:i?'grid':'axis'});
    part('text',{x:left-10,y:yPos+4,'text-anchor':'end'},svg,axis(v));
  }
  const ticks=Math.min(series.length,small?4:7);
  let lastLabel=-Infinity;
  for(let i=0;i<ticks;i++){
    const d=series[Math.round((series.length-1)*i/(ticks-1))];
    const x=at(d,series);
    if(i>0&&i<ticks-1&&(x-lastLabel<66||width-right-x<80))continue;
    lastLabel=x;
    part('line',{x1:x,x2:x,y1:bottom,y2:bottom+6,class:'axis'});
    part('text',{x,y:height-9,'text-anchor':i===ticks-1?'end':'middle'},svg,dayText(d.date,false));
  }
  function draw(data,old){
    let points=[];
    function flush(){
      if(points.length===1)part('circle',{cx:points[0][0],cy:points[0][1],r:3,fill:old?'#939bb5':'#5c39ee'});
      if(points.length<2){points=[];return;}
      const path='M'+points.map(pt=>pt.join(',')).join(' L');
      if(!old)part('path',{d:path+' V'+bottom+' H'+points[0][0]+' Z',fill:'url(#shade)'});
      part('path',{d:path,fill:'none',class:old?'trend prior':'trend'});
      points=[];
    }
    data.forEach((v,i)=>{
      if(i && day(v)-day(data[i-1])>1)flush();
      if(v[metric]==null){flush();return;}
      points.push([at(v,data),y(v[metric])]);
    });
    flush();
  }
  draw(series,false);
  if(compare)draw(oldSeries,true);
  const cross=part('line',{y1:top,y2:bottom,class:'cross',visibility:'hidden'});
  const dot=part('circle',{r:5,fill:'#573ae8',stroke:'white','stroke-width':2,visibility:'hidden'});
  const tip=el('div','tooltip');
  tip.hidden=true;
  area.append(svg,tip);
  area.tabIndex=0;
  let index=0;
  function showPoint(i) {
    index=i;
    const current=series[i],x=at(current,series);
    const prev=previousByDay.get(day(current)-day(series[0]));
    cross.setAttribute('x1',x);cross.setAttribute('x2',x);cross.setAttribute('visibility','visible');
    dot.setAttribute('cx',x);dot.setAttribute('cy',y(current[metric]));dot.setAttribute('visibility',current[metric]==null?'hidden':'visible');
    tip.replaceChildren(el('strong','',dayText(current.date)+' · '+answer(current[metric],metric)));
    if(prev)tip.append(el('div','',dayText(prev.date)+' · '+answer(prev[metric],metric)));
    tip.hidden=false;
    tip.style.left=Math.max(0,Math.min(x+10,width-tip.offsetWidth))+'px';
  }
  function hide(){tip.hidden=true;cross.setAttribute('visibility','hidden');dot.setAttribute('visibility','hidden');}
  area.onpointermove=e=>{
    const x=e.clientX-area.getBoundingClientRect().left;
    let a=0,b=series.length-1;
    while(a<b){
      const m=Math.floor((a+b)/2);
      if(at(series[m],series)<x)a=m+1;else b=m;
    }
    if(a>0 && x-at(series[a-1],series)<at(series[a],series)-x)a--;
    showPoint(a);
  };
  area.onfocus=()=>showPoint(index);
  area.onkeydown=e=>{
    if(e.key==='Escape')hide();
    if(['ArrowRight','ArrowLeft'].includes(e.key)) {
      e.preventDefault();showPoint(Math.min(series.length-1,Math.max(0,index+(e.key==='ArrowRight'?1:-1))));
    }
  };
  area.onpointerleave=hide;
  area.onblur=hide;
}

function reason(key) {
  if(key==='overlap' && table.kind!=='pair')return 'overlapMissing';
  if(key==='near' && !report.hasPosition)return 'positionMissing';
  if(key==='decline' && !report.prior)return 'priorMissing';
  return '';
}
function signal(key) { return el('span','signal '+key,t(key)); }
function compareRows(a,b) {
  if(order==='name')return direction*lineName(a).localeCompare(lineName(b),language);
  if(order==='signal')return direction*t(a.signals[0]).localeCompare(t(b.signals[0]),language);
  if(a[order]==null||b[order]==null)return Number(a[order]==null)-Number(b[order]==null);
  return direction*(a[order]-b[order]) || b.impressions-a.impressions;
}
function renderTable() {
  const tabs=$('#tabs');
  tabs.replaceChildren();
  for (const key of filters) {
    const tab=button(t(key),'tab',()=>{filter=key; page=0;renderTable();});
    tab.setAttribute('aria-pressed',String(filter===key));
    if(reason(key))tab.title=t(reason(key));
    tabs.append(tab);
  }
  const search=$('#search').value.trim().toLowerCase();
  rows=report.rows.filter(r=>(filter==='all'||r.signals.includes(filter))&&
      (!search||r.page.toLowerCase().includes(search)||r.query.toLowerCase().includes(search))).sort(compareRows);
  $('#count').textContent=fmt(rows.length);
  $('#export').disabled=!rows.length;
  const context=$('#context');
  context.hidden=filter!=='overlap'||!!reason(filter);
  context.textContent=t('overlapNote');
  const host=$('#table');
  host.replaceChildren();
  if (!rows.length) {
    const empty=el('div','empty');
    empty.append(el('p','',t(reason(filter)||'none')));
    if(reason(filter))empty.append(button(t('import'),'inline',openImport));
    empty.append(button(t('reset'),'inline',()=>{resetView();render();}));
    host.append(empty);
  } else {
    const header=el('div','data-row column-head');
    const names=[mode,'signal','clicks','impressions','ctr','position','extra'];
    sortFields.forEach((field,i)=>{
      const item=button(t(names[i]),'sort',()=>{
        direction=order===field?-direction:['name','signal','position'].includes(field)?1:-1;
        order=field;page=0;renderTable();
      });
      if(order===field)item.append(icon(direction<0?'desc':'asc'));
      header.append(item);
    });
    host.append(header);
    for (const r of rows.slice(page*PAGE_SIZE,(page+1)*PAGE_SIZE)) {
      const entry=button('','data-row record',()=>detail(r));
      const name=el('span','result-name');
      const display=r.page?shortUrl(r.page):r.query;
      const title=el('strong','',display);
      title.title=lineName(r);
      name.append(title);
      if(r.page&&r.query)name.append(el('span','',r.query));
      else if(r.page && r.page!==display)name.append(el('span','',r.page.split('/')[2]));
      const kind=filter==='all'?r.signals[0]:filter;
      const flags=el('span','flags');
      flags.append(signal(kind));
      if(r.signals.length>1){
        const more=el('span','more','+'+(r.signals.length-1));
        more.title=r.signals.filter(k=>k!==kind).map(t).join(', ');
        flags.append(more);
      }
      entry.append(name,flags);
      for(const field of ['clicks','impressions','ctr','position','gain']) {
        const cell=el('span','cell '+field,field==='gain'?signed(r.gain):answer(r[field],field));
        cell.dataset.label=t(field==='gain'?'extra':field);
        entry.append(cell);
      }
      entry.append(icon('next'));
      host.append(entry);
    }
  }
  const pager=$('#pager');
  pager.replaceChildren();
  pager.hidden=rows.length<=PAGE_SIZE;
  if(!pager.hidden) {
    const move=d=>{page+=d;renderTable();$('#opportunities').scrollIntoView({block:'start'});};
    const back=button('','quiet',()=>move(-1)), next=button('','quiet',()=>move(1));
    back.append(icon('prev'));next.append(icon('next'));
    label(back,t('pageBack'));label(next,t('pageNext'));
    back.disabled=page===0;next.disabled=(page+1)*PAGE_SIZE>=rows.length;
    pager.append(el('span','',fmt(page*PAGE_SIZE+1)+'–'+fmt(Math.min((page+1)*PAGE_SIZE,rows.length))+' '+t('of')+' '+fmt(rows.length)),back,next);
  }
}

function detail(r) {
  const nodes=[el('h3','item-title',lineName(r))];
  if(r.page&&r.query)nodes.push(el('p','',r.query));
  const totals=el('div','detail-grid');
  totals.append(el('span'),el('b','',t('current')),el('b','',t('previous')));
  for (const key of [...metrics,'position']) {
    totals.append(el('span','',t(key)),el('strong','',answer(r[key],key)),el('span','',answer(r.before?.[key],key)));
  }
  nodes.push(totals);
  if(!r.before&&report.prior)nodes.push(el('p','',t('noHistory')));
  const estimate=el('div','estimate');
  estimate.append(el('strong','',t('estimate')+' · '+signed(r.gain)));
  const formula=fmt(r.impressions)+' × '+config.target.toLocaleString(language)+'% − '+fmt(r.clicks)+' ≈ '+signed(r.gain);
  const explanation=r.ctr>=config.target/100
    ?tr('CTR already meets the selected target.','CTR уже достиг целевого значения.')
    :formula;
  estimate.append(el('p','',r.impressions<config.minimum?t('belowMinimum'):explanation));
  nodes.push(estimate,el('h3','',t('actions')));
  for(const key of r.signals) {
    const block=el('div','advice');
    block.append(signal(key),el('p','',t(key+'Note')));
    nodes.push(block);
  }
  if(r.conflicts.length) {
    nodes.push(el('h3','',t('competition')));
    for(const group of r.conflicts.slice(0,15)){
      nodes.push(el('strong','',group.query));
      for(const other of group.pages.slice(0,15))nodes.push(el('p','page-url',other.page+' · '+fmt(other.impressions)+' '+t('impressions').toLowerCase()));
    }
  }
  showInfo(t('details'),...nodes);
}

function showAbsent() {
  const nodes=[el('p','',t('absentInfo'))];
  for(const item of report.absent.slice(0,100))nodes.push(el('p','page-url',[item.page,item.query,fmt(item.clicks)+' '+t('clicks').toLowerCase()].filter(Boolean).join(' · ')));
  if(report.absent.length>100)nodes.push(el('p','',tr('Showing the first 100 rows.','Показаны первые 100 строк.')));
  showInfo(t('absent'),...nodes);
}
function exportReport() {
  const headers=[t('page'),t('query'),t('signals'),t('clicks'),t('impressions'),'CTR (%)',t('position'),t('potential'),t('target'),
    ...['clicks','impressions','position'].map(k=>t('previous')+' · '+t(k)),t('lost'),t('actions')];
  const data=rows.map(r=>[r.page,r.query,r.signals.map(t).join(' / '),r.clicks,r.impressions,
    r.ctr==null?'':Number((r.ctr*100).toFixed(4)),r.position==null?'':Number(r.position.toFixed(3)),r.gain,config.target,
    r.before?.clicks,r.before?.impressions,r.before?.position,r.lost,r.signals.map(k=>t(k+'Note')).join(' ')]);
  download('seo-opportunities.csv', SearchData.exportRows(headers,data));
}

function openSettings() {
  const wrap=$('#inputs');
  wrap.replaceChildren();
  const ranges={target:[0.01,100,.01],minimum:[1,1000000000,1],drop:[.1,100,.1],rankDrop:[.1,1000,.1],share:[.1,50,.1]};
  for(const [key,[min,max,step]] of Object.entries(ranges)){
    const row=el('label','setting');
    const caption=el('span');
    caption.append(el('b','',t(key)),el('small','',t(key+'Help')));
    const field=el('input');
    Object.assign(field,{type:'number',name:key,min,max,step,value:config[key],required:true});
    field.setAttribute('aria-label',t(key));
    row.append(caption,field);wrap.append(row);
  }
  $('#settingsBox').showModal();
}
$('#defaults').onclick=()=>{for(const field of $('#inputs').querySelectorAll('input'))field.value=SearchData.defaults[field.name];};
$('#settingsForm').onsubmit=e=>{
  e.preventDefault();
  config=Object.fromEntries([...new FormData(e.target)].map(([k,v])=>[k,Number(v)]));
  $('#settingsBox').close();page=0;recalculate();
};
$('#settings').onclick=openSettings;
$('#privacy').onclick=()=>showInfo(t('privacy'),el('p','',t('privacyText')));
$('#export').onclick=exportReport;
$('#search').oninput=()=>{page=0;renderTable();};
$('#lang').onchange=e=>{language=e.target.value;render();};
window.addEventListener('resize',()=>{if(report){positionInfos();renderChart();}});

let uploads=[];
function restoreDemo() {
  $('#importBox').close();
  const data=Sample();
  config={...SearchData.defaults};
  setData(data,data.previous,true);
}
function active(index) {
  const state=uploads[index];
  return state?.file?.tables[state.choice];
}
function slot(index) {
  const state=uploads[index];
  const host=$(index?'#priorSlot':'#currentSlot');
  host.replaceChildren();
  const heading=t(index?'previousFile':'currentFile');
  host.append(el('strong','',heading));
  const drop=el('label','drop');
  const input=el('input');
  input.type='file';
  input.accept='.csv,.tsv,.txt,.zip,.xlsx,.xls';
  input.setAttribute('aria-label',heading);
  const caption=el('span');
  caption.append(el('strong','',state.loading?t('loading'):state.name||t('dropFile')),el('small','',t('fileTypes')));
  drop.append(icon(state.file?'file':'upload'), caption,input);
  host.append(drop);
  if(state.name){
    const remove=button('','quiet remove',()=>{
      uploads[index]={choice:0};
      slot(index); readStatus();
    });
    remove.append(icon('x'));label(remove,t('remove'));host.append(remove);
  }
  input.onchange=()=>readUpload(input.files[0],index);
  drop.ondragover=e=>{e.preventDefault();drop.classList.add('over');};
  drop.ondragleave=()=>drop.classList.remove('over');
  drop.ondrop=e=>{e.preventDefault();drop.classList.remove('over');readUpload(e.dataTransfer.files[0],index);};
  if(state.file?.tables.length>1){
    const choice=picker(state.file.tables.map((v,k)=>[String(k),v.name+' · '+t(v.kind)]),String(state.choice),heading+' · '+t('sheet'),value=>{
      state.choice=Number(value);
      if(!index)syncPrevious();
      readStatus();
    });
    host.append(choice);
  }
  if(state.error)host.append(el('p','error',t(state.error)));
}
function syncPrevious() {
  if(!active(0)||!uploads[1]?.file)return;
  const match=uploads[1].file.tables.findIndex(v=>v.kind===active(0).kind);
  if(match>=0)uploads[1].choice=match;
  slot(1);
}
async function readUpload(file,index) {
  if(!file)return;
  const state={choice:0,loading:true,name:file.name};
  uploads[index]=state;
  slot(index);readStatus();
  try {
    const data=await ReportReader.read(file);
    if(uploads[index]!==state)return;
    state.file=data;
  } catch(e) {
    state.error=Object.hasOwn(Messages,e.message)?e.message:'format';
  }
  if(uploads[index]!==state)return;
  state.loading=false;
  slot(index);
  syncPrevious();
  readStatus();
}
function split(rows) {
  const dates=SearchData.trend(rows);
  if(dates.length<2||rows.some(r=>!r.date))return null;
  const first=Date.parse(dates[0].date), last=Date.parse(dates.at(-1).date);
  const duration=Math.floor(((last-first)/86400000+1)/2)*86400000;
  return {recent:rows.filter(r=>Date.parse(r.date)>last-duration), previous:rows.filter(r=>Date.parse(r.date)<first+duration)};
}
function readStatus() {
  const current=active(0), prior=active(1);
  const canSplit=current&&!prior&&!current.previous.length&&current.rows.every(r=>r.date)&&
    current.rows.some(r=>r.date!==current.rows[0].date);
  $('#splitPeriod').hidden=!canSplit;
  if(!canSplit)$('#splitDates').checked=false;
  const issues=prior&&current&&prior.kind!==current.kind;
  $('#importError').textContent=issues?t('mismatch'):'';
  $('#analyze').disabled=!current||!!issues||uploads.some(u=>u.error||u.loading);
  const status=[];
  if(current){
    status.push(t('validRows')+' · '+fmt(current.rows.length)+(prior?' / '+fmt(prior.rows.length):''));
    if(current.skipped||prior?.skipped)status.push(t('skipped')+' · '+fmt(current.skipped+(prior?.skipped||0)));
    if(!prior&&current.previous.length)status.push(t('comparisonIncluded'));
  }
  $('#fileStatus').textContent=status.join('   ·   ');
}
function openImport() {
  uploads=[{choice:0},{choice:0}];
  slot(0);slot(1);readStatus();
  $('#importBox').showModal();
}
$('#importBox').addEventListener('close',()=>{uploads=[];$('#currentSlot').replaceChildren();$('#priorSlot').replaceChildren();});
$('#import').onclick=openImport;
$('#restore').onclick=restoreDemo;
$('#analyze').onclick=()=>{
  const current=active(0), before=active(1);
  if(!current||$('#analyze').disabled)return;
  const parts=$('#splitDates').checked?split(current.rows):null;
  if($('#splitDates').checked&&!parts){$('#importError').textContent=t('splitError');return;}
  const actual={...current, rows:parts?.recent||current.rows, previous:[],skipped:current.skipped+(before?.skipped||0)};
  const prior=parts?.previous||before?.rows||current.previous;
  const siteChart=!parts&&!current.rows.some(r=>r.date)&&uploads[0].file.trend;
  const priorChart=siteChart&&before?uploads[1].file.trend:null;
  setData(actual,prior,false,siteChart||null,priorChart||null);
  $('#importBox').close();
};
$('#sampleFile').onclick=()=>{
  const demo=Sample();
  download('example-search-data.csv',SearchData.exportRows(['Date','Page','Query','Clicks','Impressions','Position'],[...demo.previous,...demo.rows].map(r=>[r.date,r.page,r.query,r.clicks,r.impressions,r.position])));
};
const seed=Sample();
setData(seed,seed.previous,true);

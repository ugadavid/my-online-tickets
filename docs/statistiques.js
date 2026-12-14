// Rendu commun à la maquette autonome et à la vue alimentée par les agrégats SQL.
const statsPresentation=(()=>{
const statsActionNames = {
 reply: ['réponse', 'réponses'], close: ['clôture', 'clôtures'],
 ignore: ['mise à l’écart', 'mises à l’écart'], restore: ['remise à traiter', 'remises à traiter'],
 answerClose: ['réponse avec clôture', 'réponses avec clôture']
};
const statsStatusLabels = ['À traiter', 'Clos', 'Écartés'];
const statsStatusColors = ['#d29649', '#428677', '#83718c'];
const statsPalette = ['#5688ae','#dd9053','#ac5e78','#4c998e','#8267aa','#9c803a','#5266ac','#ab663f','#437f65','#b06c9e'];
const statsDay = date => Date.parse(date+'T00:00:00Z') / 86400000;
const statsDate = n => new Date(n*86400000).toISOString().slice(0,10);
const frenchDay = (date,options) => new Date(date+'T12:00:00Z').toLocaleDateString('fr-FR',{...options,timeZone:'UTC'});
const quantity = (n,one,many) => fmt(n)+' '+(n>1?many:one);

function openStatsLink(route){
 const match=/^statistiques\/(\d+)\/(\d{4}-\d{2}-\d{2})$/.exec(route);
 if(!match||!data[match[1]])return;
 const day=statsDay(match[2]);if(!Number.isFinite(day)||statsDate(day)!==match[2])return;
 Object.assign(statsFilter,{range:'custom',app:match[1],activity:data[match[1]].brand,start:match[2],end:match[2]});
}

function statsReport(start,end,filter,source) {
 const days=Array.from({length:statsDay(end)-statsDay(start)+1},(_,i)=>({
  date:statsDate(statsDay(start)+i),count:0,series:new Map()
 }));
 const types=[0,0],daily=new Map(),apps=new Map();
 function totalsFor(id){if(!apps.has(id))apps.set(id,[0,0,0]);return apps.get(id)}
 for(const row of source.receptions){
  const app=data[row.app],day=days[statsDay(row.day)-statsDay(start)];
  const series=filter.app!==''?kinds[row.type]:filter.activity?app.name:app.brand;
  day.count+=row.n;day.series.set(series,(day.series.get(series)||0)+row.n);
  daily.set(day.date,day.count);types[row.type]+=row.n;totalsFor(row.app)[row.type]+=row.n;
 }
 for(const row of source.perApp)totalsFor(row.app)[2]=row.n;
 const names=filter.app!==''?kinds:filter.activity?data.filter(a=>a.brand===filter.activity).map(a=>a.name):Object.keys(groups);
 const series=names.map((name,i)=>({name,color:statsPalette[i]||'hsl('+Math.round(i*137.5)%360+' 44% 47%)',
  total:days.reduce((n,day)=>n+(day.series.get(name)||0),0)})).filter(s=>s.total);
 const byAction=new Map(),groupsUsed=[];
 for(const row of source.work){
  const action=row.action;
  byAction.set(action,(byAction.get(action)||0)+row.n);
  if(row.multiple)groupsUsed.push({action,size:row.size,n:row.n});
 }
 const actionOrder=Object.keys(statsActionNames);
 groupsUsed.sort((a,b)=>actionOrder.indexOf(a.action)-actionOrder.indexOf(b.action)||a.size-b.size);
 const statuses=[0,0,0];
 for(const row of source.balance)statuses[{closed:1,ignored:2}[row.status]||0]+=row.n;
 const report={days,series,types,statuses,byAction,groupsUsed,touched:source.touched,events:source.events,
  ops:source.work.reduce((n,row)=>n+row.n,0),total:types[0]+types[1],
  caption:[frenchDay(start)+' — '+frenchDay(end),filter.activity||'Toutes les activités',filter.app!==''?data[filter.app].name:''].filter(Boolean).join(' · '),
  name:'my-tickets-stats-'+start+'_'+end,
  apps:[...apps].sort((a,b)=>(b[1][0]+b[1][1])-(a[1][0]+a[1][1])).map(([id,counts])=>[id,...counts])};
 statsExport=report;

 function mark(s,content,tip,css){
  const level=filter.app!==''?'':filter.activity?'app':'activity';
  const attr=' class="'+css+'" style="--series:'+s.color+'" title="'+esc(tip)+'" aria-label="'+esc(tip)+'"';
  if(!level)return '<span'+attr+'>'+content+'</span>';
  const value=level==='activity'?s.name:String(data.findIndex(a=>a?.brand===filter.activity&&a.name===s.name));
  return '<button type="button" data-stats-level="'+level+'" data-value="'+esc(value)+'"'+attr+'>'+content+'</button>';
 }
 const peak=days.reduce((n,d)=>Math.max(n,d.count),1);
 const columns=days.map(day=>{
  const label=frenchDay(day.date,{day:'numeric',month:'short'});
  const stack=series.map(s=>{
   const n=day.series.get(s.name)||0;
   return n?'<div style="height:'+100*n/peak+'%">'+mark(s,n/peak>=0.12?fmt(n):'',label+' · '+s.name+' · '+quantity(n,'ticket','tickets'),'stack-hit')+'</div>':'';
  }).join('');
  return '<div class="stack-col" data-day="'+day.date+'"><b aria-label="'+esc(label+' · '+quantity(day.count,'ticket reçu','tickets reçus'))+'">'+fmt(day.count)+'</b><div class="stack-pair"><div class="stack-tickets">'+stack+'</div></div><small>'+label+'</small></div>';
 }).join('');
 const up=filter.app!==''?'<button data-stats-level="app" data-value="">‹ '+esc(filter.activity)+'</button>':filter.activity?'<button data-stats-level="activity" data-value="">‹ Toutes les activités</button>':'';
 const bars=panel('<div class="bar"><h2>Tickets reçus par jour</h2>'+up+'</div><p>'+quantity(report.total,'ticket reçu','tickets reçus')+' · '+esc(filter.app!==''?data[filter.app].name:filter.activity||'Toutes les activités')+'</p><div class="stack-scroll"><div class="stack-chart">'+columns+'</div></div><div class="stack-legend">'+series.map(s=>mark(s,'<i></i>'+esc(s.name)+' · '+fmt(s.total),s.name+' · '+s.total,'stack-key')).join('')+'</div>');

 const statusText=statuses.map((n,i)=>quantity(n,...[['à traiter','à traiter'],['clos','clos'],['écarté','écartés']][i]));
 const labelInside=report.total>0&&statuses.every(n=>n/report.total>=.2);
 const statusBar=statuses.map((n,i)=>'<i style="width:'+(report.total?100*n/report.total:0)+'%;--state:'+statsStatusColors[i]+'"><span>'+statusText[i]+'</span></i>').join('');
 const statusKeys=statuses.map((n,i)=>'<div><i style="background:'+statsStatusColors[i]+'"></i><strong>'+fmt(n)+'</strong> '+esc(statusText[i].slice(fmt(n).length+1))+'</div>').join('');
 const statePanel=panel('<h2>État des tickets reçus</h2><p>Situation au '+frenchDay(end)+'</p><div class="status-display'+(labelInside?' labelled-band':'')+'"><div class="balance-bar" role="img" aria-label="'+esc(statusText.join(' · '))+'">'+statusBar+'</div><div class="status-keys">'+statusKeys+'</div></div>');

 const actionSummary=Object.entries(statsActionNames).filter(([a])=>byAction.has(a)).map(([a,labels])=>'<li>'+quantity(byAction.get(a),...labels)+'</li>').join('');
 const details=groupsUsed.map(group=>'<li>'+esc(groupLabel(group))+'</li>').join('');
 const work=panel('<h2>Travail de l’atelier</h2><div class="work-counts"><p><strong>'+fmt(report.ops)+'</strong> '+(report.ops>1?'actions':'action')+' de traitement</p><p><strong>'+fmt(report.touched)+'</strong> '+(report.touched>1?'tickets':'ticket')+' ayant reçu une action</p></div>'+(actionSummary?'<ul class="work-kinds">'+actionSummary+'</ul>':'<p>Aucune action sur la période.</p>')+(details?'<h3>Gestes groupés</h3><ul class="work-groups">'+details+'</ul>':''));
 const donut='<div class="donutwrap"><div class="donut" style="background:'+(report.total?'conic-gradient(#76518d 0 '+100*types[0]/report.total+'%,#378475 0)':'#e9e5ed')+'"><div><strong>'+fmt(report.total)+'</strong><span>tickets</span></div></div><div class="legend">'+[['dysfonctionnement','dysfonctionnements'],['nouveauté','nouveautés']].map((labels,i)=>'<p><b>'+fmt(types[i])+'</b> '+labels[types[i]>1?1:0]+'</p>').join('')+'</div></div>';
 const body=report.apps.map(([id,...v])=>'<tr><td>'+appLink(data[id])+'</td>'+v.map(n=>'<td>'+fmt(n)+'</td>').join('')+'</tr>').join('');
 const exports='<details class="export-menu"><summary>Exporter</summary><div class="page-actions"><button data-export="summary">Synthèse CSV</button><button data-export="detail">Détail filtré CSV</button><button data-export="png">Graphiques PNG</button><button data-export="pdf">Imprimer / PDF</button></div></details><p class="print-caption">'+esc(report.caption)+'</p>';
 return exports+'<div class="dashgrid stats-layout">'+bars+statePanel+work+panel('<h2>Nature des demandes</h2>'+donut)+trendPanel(daily)+panel('<h2>Par application</h2>'+(body?table(['Application','Dysfonctionnements reçus','Nouveautés reçues','Tickets ayant reçu une action'],body):'<p>Aucune activité sur cette période.</p>'))+'</div>';
}
function groupLabel(g){
 return actions[g.action]+' en groupe · '+quantity(g.size,'ticket','tickets')+(g.size===1?' dans le périmètre':'')+(g.n>1?' · '+quantity(g.n,'geste','gestes'):'');
}
function statsSummary(d){
 return [['Périmètre',d.caption],['Tickets reçus',d.total],['État des tickets reçus'],...statsStatusLabels.map((s,i)=>[s,d.statuses[i]]),
  ['Travail de l’atelier'],['Actions de traitement',d.ops],['Tickets ayant reçu une action',d.touched],
  ...Object.entries(statsActionNames).filter(([key])=>d.byAction.has(key)).map(([key,labels])=>[labels[d.byAction.get(key)>1?1:0],d.byAction.get(key)]),
  ...d.groupsUsed.map(g=>[groupLabel(g)]),[],['Jour','Tickets reçus',...d.series.map(s=>s.name)],
  ...d.days.map(day=>[day.date,day.count,...d.series.map(s=>day.series.get(s.name)||0)]),[],
  ['Application','Dysfonctionnements reçus','Nouveautés reçues','Tickets ayant reçu une action'],...d.apps.map(([id,...v])=>[data[id].name,...v])];
}
function statsPicture(d){
 const canvas=document.createElement('canvas'),width=1100;
 const columns=Math.min(21,d.days.length),chartRows=Math.ceil(d.days.length/columns);
 const workLines=[quantity(d.ops,'action de traitement','actions de traitement')+' · '+quantity(d.touched,'ticket ayant reçu une action','tickets ayant reçu une action'),
  ...Object.entries(statsActionNames).filter(([a])=>d.byAction.has(a)).map(([a,names])=>quantity(d.byAction.get(a),...names)),...d.groupsUsed.map(groupLabel)];
 const legendRows=Math.ceil(d.series.length/4),chartBottom=180+chartRows*150;
 const stateTop=chartBottom+legendRows*30+25,workTop=stateTop+116,trendTop=workTop+workLines.length*26+35;
 const height=trendTop+165,scale=Math.min(2,16000/height);
 canvas.width=Math.round(width*scale);canvas.height=Math.round(height*scale);
 const ctx=canvas.getContext('2d');ctx.scale(scale,scale);
 function label(x,y,text,size=18){ctx.fillStyle='#32273c';ctx.font=size+'px sans-serif';ctx.fillText(String(text),x,y);}
 function rect(x,y,w,h,color){ctx.fillStyle=color;ctx.fillRect(x,y,w,h);}
 rect(0,0,width,height,'#faf8fc');
 label(40,52,'My Tickets · Statistiques',32);label(40,86,d.caption);
 label(40,132,'Tickets reçus par jour',24);label(40,161,quantity(d.total,'ticket reçu','tickets reçus'));
 const peak=d.days.reduce((max,day)=>Math.max(max,day.count),1),stride=1020/columns;
 d.days.forEach((day,i)=>{
  const x=40+(i%columns)*stride+stride/2,y=270+Math.floor(i/columns)*150;
  const w=Math.min(50,stride*.6);let top=y;
  for(const s of d.series){
   const count=day.series.get(s.name)||0,h=72*count/peak;top-=h;rect(x-w/2,top,w,h,s.color);
   if(h>=14){ctx.textAlign='center';label(x,top+h/2+4,count,12);}
  }
  ctx.textAlign='center';label(x,top-5,day.count,15);label(x,y+21,frenchDay(day.date,{day:'2-digit',month:'2-digit'}),14);ctx.textAlign='left';
 });
 d.series.forEach((s,i)=>{const x=40+(i%4)*255,y=chartBottom+Math.floor(i/4)*30;rect(x,y-13,12,12,s.color);label(x+18,y,s.name+' · '+s.total,15);});
 label(40,stateTop,'État des tickets reçus',23);label(625,stateTop,'Nature des demandes',23);
 let x=40;rect(x,stateTop+17,510,18,'#e6e1e9');
 d.statuses.forEach((n,i)=>{const w=d.total?510*n/d.total:0;rect(x,stateTop+17,w,18,statsStatusColors[i]);x+=w;});
 label(40,stateTop+65,d.statuses[0]+' à traiter · '+d.statuses[1]+' clos · '+quantity(d.statuses[2],'écarté','écartés'));
 label(625,stateTop+44,quantity(d.types[0],'dysfonctionnement','dysfonctionnements')+' · '+quantity(d.types[1],'nouveauté','nouveautés'));
 label(40,workTop,'Travail de l’atelier',23);workLines.forEach((line,i)=>label(40,workTop+32+i*26,line));
 label(40,trendTop,'Tendance des tickets reçus',23);
 const line=document.querySelector('#view svg polyline');
 if(line){
  const pts=Array.from(line.points,p=>[40+(p.x-40)*2.2,trendTop+120-(135-p.y)*.65]);
  ctx.strokeStyle='#66508a';ctx.lineWidth=3;ctx.beginPath();
  pts.forEach(([x,y],i)=>i?ctx.lineTo(x,y):ctx.moveTo(x,y));ctx.stroke();
  for(const [x,y] of pts){ctx.beginPath();ctx.arc(x,y,3,0,Math.PI*2);ctx.fill();}
  const axis=line.closest('section')?.querySelector('.trend-axis');if(axis)label(40,trendTop+146,Array.from(axis.children,e=>e.textContent).join(' — '),14);
 }else label(40,trendTop+55,'Aucun ticket sur cette période.');
 canvas.toBlob(blob=>{if(blob)downloadReport(blob,d.name+'.png')},'image/png');
}
return {openLink:openStatsLink,report:statsReport,summary:statsSummary,picture:statsPicture};
})();

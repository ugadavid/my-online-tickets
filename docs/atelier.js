const groups=Object.create(null),data=[];
const $=id=>document.getElementById(id);
const esc=v=>String(v).replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const labels={dashboard:'Vue d’ensemble',parc:'Parc applicatif',activites:'Activités',tickets:'Tickets',incidents:'Incidents',idees:'Idées',archives:'Archives',contacts:'Contacts',statistiques:'Statistiques'};
const palette=['#d9d2fa','#ffcdbc','#cae4dc','#fae2ad','#e4cbe9'];
const motifs=['◷','◇','✳','▦','◈','✿','◉','❖'];
const icon=a=>'<span class="icon" aria-hidden="true" style="background:'+palette[Object.keys(groups).indexOf(a.brand)%palette.length]+'">'+motifs[data.indexOf(a)%8]+'</span>';
const appLink=a=>'<a class="appname" href="#application/'+data.indexOf(a)+(key==='parc'?'?depuis=parc':'')+'">'+icon(a)+esc(a.name)+'</a>';
const kinds=['Dysfonctionnement','Nouveauté'];
const state={states:['À examiner','En cours','Rétabli'],lists:['À garder','À réaliser','Publiées'],inc:[],ideas:[],incidentVersions:{},ideaReleases:{},helpArticles:{},flows:{},watch:{},ticketPageSize:Number(sessionStorage.getItem('mt-ticket-size')||10)}, storage='my-tickets-atelier';
const receptionFormat=new Intl.DateTimeFormat('fr-FR',{dateStyle:'long',timeStyle:'short'});
function ticketAge(receivedAt,now=Date.now()){
 const minutes=Math.max(0,Math.floor((now-receivedAt)/60000));
 if(minutes<1)return 'À l’instant';
 const [n,unit]=minutes<60?[minutes,'minute']:minutes<1440?[Math.floor(minutes/60),'heure']:[Math.floor(minutes/1440),'jour'];
 return n+' '+unit+(n>1?'s':'')
}
function receivedTime(t,short){
 if(!t.receivedAt)return short?'—':'Date de réception inconnue';
 const date=receptionFormat.format(t.receivedAt);
 return '<time datetime="'+new Date(t.receivedAt).toISOString()+'" title="'+date+'">'+(short?ticketAge(t.receivedAt):'Reçu le '+date)+'</time>'
}
const tickets=[],issues=[],ideas=[],collections={incident:issues,idee:ideas},selectedTickets=new Set();
let onlyUnlinked=false;
function targetOf(t){return t.fiche?t.nature+'/'+t.fiche:''}
function linkCell(t){const path=targetOf(t);if(!path)return '—';const [kind,index]=path.split('/');return '<a href="#'+path+'">'+(kind==='idee'?'Idée':'Incident')+' · '+esc(t.relatedTitle||collections[kind]?.[index]?.title||'')+'</a>'}
const linked=item=>{const kind=ideas.includes(item)?'idee':'incident',path=kind+'/'+collections[kind].indexOf(item);return tickets.filter(t=>targetOf(t)===path)};
let tagFilter='';
const tagsFor=id=>tickets.find(t=>t.id===id)?.tags||[];
const tagNames=()=>state.tagNames||[];
function tagChips(id,tags=tagsFor(id)){return tags.map(n=>'<span class="tag-chip">'+esc(n)+'</span>').join(' ')||'—'}
const popupSessions=new WeakMap();
function popupValues(dialog){
 return Array.from(dialog.querySelectorAll('input,textarea,select'),field=>{
  if(field.type==='checkbox'||field.type==='radio')return field.checked;
  if(field.validity.badInput)return ['incomplete',field.value];
  return field.value
 })
}
function openPopup(dialog,extra=()=>null){
 const snapshot=()=>JSON.stringify([popupValues(dialog),extra()]);
 popupSessions.set(dialog,{snapshot,initial:snapshot()});
 dialog.showModal()
}
function dismissPopup(dialog){
 if(dialog.dataset.saving)return;
 const session=popupSessions.get(dialog);
 if(!session||session.initial===session.snapshot()){dialog.close();return}
 const confirmBox=document.createElement('dialog');
 confirmBox.setAttribute('aria-labelledby','discard-heading');
 confirmBox.innerHTML='<h2 id="discard-heading">Abandonner les modifications ?</h2><div class="page-actions"><button type="button" class="primary" autofocus>Continuer à modifier</button><button type="button">Abandonner les modifications</button></div>';
 const [keep,discard]=confirmBox.querySelectorAll('button');
 keep.onclick=()=>confirmBox.close();
 discard.onclick=()=>{confirmBox.close();dialog.close()};
 confirmBox.onclose=()=>confirmBox.remove();
 document.body.append(confirmBox);confirmBox.showModal()
}
function onBackdrop(event){
 const dialog=event.target;
 if(!(dialog instanceof HTMLDialogElement)||!dialog.open)return null;
 const r=dialog.getBoundingClientRect();
 return event.clientX<r.left||event.clientX>=r.right||event.clientY<r.top||event.clientY>=r.bottom?dialog:null
}
let backdropStart=null;
document.addEventListener('pointerdown',event=>{backdropStart=event.button===0?onBackdrop(event):null},true);
document.addEventListener('click',event=>{
 const dialog=onBackdrop(event);
 if(dialog&&dialog===backdropStart)dismissPopup(dialog);
 backdropStart=null;
},true);
document.addEventListener('cancel',event=>{
 if(event.target instanceof HTMLDialogElement){event.preventDefault();dismissPopup(event.target)}
},true);
document.addEventListener('click',event=>{
 const chat=document.querySelector('#chat-panel:not([hidden])');
 if(chat&&!chat.parentElement.contains(event.target))chat.querySelector('.chat-head button').click()
});
async function editTags(ids,afterSave){
 const selection=selectionSpec(ids),preview=await postView('selection',{selection,classement:true});
 if(!preview.total)return;
 const removed=new Set(),added=new Set(),counts=new Map(preview.tags.map(r=>[r.nom,r.n]));
 const dialog=document.createElement('dialog');
 dialog.className='attach-dialog';
 document.body.append(dialog);
 dialog.innerHTML='<form class="client-fields"><h2>Étiquettes · '+preview.total+' ticket'+(preview.total>1?'s':'')+'</h2><div class="tag-pills"></div>'+field('Nouvelle étiquette','<input name="label" maxlength="80" autocomplete="off">')+'<div class="page-actions"><button type="button" class="cancel-tags">Annuler</button><button class="primary">Enregistrer</button></div></form>';
 const form=dialog.querySelector('form'),input=form.elements.namedItem('label'),pills=form.querySelector('.tag-pills');
 function showTags(){
  pills.hidden=!counts.size;pills.replaceChildren();
  for(const [name,count] of counts){const chip=document.createElement('button');chip.type='button';
   chip.textContent=name+(count<preview.total?' ('+count+'/'+preview.total+')':'')+' ×';
   chip.onclick=()=>{counts.delete(name);removed.add(name);added.delete(name);showTags();input.focus()};pills.append(chip);}
 }
 function addTyped(){const name=input.value.trim().normalize('NFC');if(!name)return;counts.set(name,preview.total);added.add(name);removed.delete(name);input.value='';showTags();}
 input.onkeydown=e=>{if(e.key==='Enter'&&!e.isComposing){e.preventDefault();addTyped()}};
 form.onsubmit=async e=>{
  e.preventDefault();addTyped();
  if(!await writeView('etiquettes',{selection,token:preview.token,add:[...added],remove:[...removed]},form))return;
  dialog.close();await render();afterSave?.();
 };
 form.querySelector('.cancel-tags').onclick=()=>dialog.close();dialog.onclose=()=>dialog.remove();
 showTags();openPopup(dialog,()=>[...counts]);input.focus()
}
async function openAttachment(ids,onAttached){
 const selection=selectionSpec(ids),preview=await postView('selection',{selection,classement:true});if(!preview.total)return;
 for(const k of ['incident','idee']){const v=await readView('tableau',{kind:k});setCards(v.cards,k);}

 const dialog=document.createElement('dialog');dialog.className='attach-dialog';document.body.append(dialog);
 dialog.innerHTML='<form class="client-fields"><h2>Rattacher '+preview.total+' ticket'+(preview.total>1?'s':'')+'</h2>'+'<fieldset class="attach-kind"><legend>Destination</legend><label><input type="radio" name="kind" value="incident"><span>Incident</span></label><label><input type="radio" name="kind" value="idee"><span>Idée</span></label></fieldset>'+field('Choisir ou créer','<select name="item"></select><span class="attach-caption" hidden></span>')+field('Titre à créer','<input name="title" maxlength="160">')+'<p class="sub">Le rattachement choisi remplacera le précédent pour ces tickets.</p><div class="page-actions"><button type="button">Annuler</button><button class="primary">Rattacher</button></div></form>';
 const f=dialog.querySelector('form'),kind=f.elements.namedItem('kind'),item=f.elements.namedItem('item'),title=f.elements.namedItem('title');
 kind.value=preview.problems?'incident':'idee';
 function toggle(){const caption=f.querySelector('.attach-caption');caption.hidden=!item.value||item.value==='new';caption.textContent=caption.hidden?'':item.selectedOptions[0].textContent;title.parentElement.hidden=item.value!=='new';title.required=item.value==='new'}
 function options(){
  const items=collections[kind.value];item.innerHTML='<option value="">Choisir…</option><option value="new">Créer '+(kind.value==='idee'?'une idée':'un incident')+'…</option>'+items.map((it,n)=>opt(String(n),it.title+' · '+it.apps.map(i=>data[i].name).join(', '),'')).join('');item.required=true;toggle()
 }
 options();f.querySelectorAll('[name=kind]').forEach(radio=>radio.onchange=options);item.onchange=toggle;
 dialog.onclose=()=>dialog.remove();f.querySelector('button').onclick=()=>dialog.close();
 f.onsubmit=async e=>{
  e.preventDefault();if(!await writeView('rattacher',{selection,token:preview.token,kind:kind.value,fiche:item.value==='new'?0:Number(item.value),title:title.value.trim()},f))return;
  resetSelected();dialog.close();onAttached?.();await render();

 };
 openPopup(dialog)
}

let period=0,activity=sessionStorage.getItem('mt-parc-activite-nom')||'',query='',ticketActivity='',ticketApp='',ticketKind='',page=0,scope='',back='#tickets';
const selected=(a,b)=>a===b?' selected':'';
const opt=(v,l,x)=>'<option value="'+esc(v)+'"'+selected(v,x)+'>'+esc(l)+'</option>';
const hero=(title,desc)=>'<section class="hero"><h1>'+esc(title)+'</h1><p>'+esc(desc)+'</p><div class="art" aria-hidden="true"><div class="stub"></div></div></section>';
const stat=(n,s)=>'<div class="card"><span>'+s+'</span><strong>'+n+'</strong></div>';
const panel=(s)=>'<section class="panel">'+s+'</section>';
const table=(heads,rows)=>'<div class="scroll"><table><thead><tr>'+heads.map(h=>'<th>'+h+'</th>').join('')+'</tr></thead><tbody>'+rows+'</tbody></table></div>';
const btn=(text,action)=>'<button data-action="'+action+'">'+esc(text)+'</button>';
const periods=['Cette nuit','7 derniers jours','30 derniers jours'];
const level=a=>{let n=a.counts[period];return !n?0:n>=(a.sav||points(a)>=20?5:15)?3:n>=(a.sav||points(a)>=10?2:6)?2:1};
const badge=a=>'<span class="badge '+['zero','low','mid','high'][level(a)]+'" title="'+['Aucun','Faible','Intermédiaire','Élevé'][level(a)]+'">'+a.counts[period]+'</span>';
const defaults={reach:10,threshold:50000,sav:10,watch:5};
const rules=()=>({...defaults,brands:Object.fromEntries(Object.values(groups).map(b=>[b.nom,b.points_par_application])),...state.priorityRules});

const fmt=n=>n.toLocaleString('fr-FR');
function factors(a){const r=rules();return [['Activité '+a.brand,r.brands[a.brand]||0],['Diffusion',a.downloads>=r.threshold?r.reach:0],['SAV renforcé',a.premium?r.sav:0],['Attention manuelle',state.watch?.[data.indexOf(a)]?r.watch:0]]}
const points=a=>factors(a).reduce((s,f)=>s+f[1],0);
const support=a=>a.premium?'SAV renforcé':a.sav?'SAV':'Selon disponibilité';
const pigments=['#75429a','#cb6b51','#488577','#c28c2d','#8190b6'];
const scoreCompare=(a,b)=>points(b)-points(a)||b.counts[period]-a.counts[period]||a.name.localeCompare(b.name);
function explain(a){return factors(a).filter(f=>f[1]).map(f=>esc(f[0])+' +'+f[1]).join(' · ')||'Aucun point attribué'}
const visitKey=storage+':atelier-visite';
let currentVisit=null;
function beginVisit(){
 if(currentVisit)return currentVisit;
 currentVisit=ticketUI.request(atelierPath+'/visite',{atelier:true,body:{}}).then(v=>{
  sessionStorage.setItem(visitKey,JSON.stringify(v));
 }).finally(()=>{currentVisit=null});
 return currentVisit;
}
function recentFeedback(previous){
 const updates=metrics.feedback||[];
 const rows=updates.map(t=>'<li><a href="#ticket/'+t.id+'"><b>'+esc(data[t.app].name)+' · #'+t.id+'</b> '+esc(t.subject)+'</a><small>'+esc(new Date(utcDate(t.enregistre_le)).toLocaleString('fr-FR'))+'</small><p>'+esc(returnLabels[returnCode[t.geste]]||t.texte||'')+'</p></li>').join('');
 return '<h3>Retours sur des tickets existants · '+(updates[0]?.total||0)+'</h3>'+(rows?'<ul class="recent-feedback">'+rows+'</ul>':'<p class="sub">Aucun nouveau retour.</p>')
}
function lastActivity(t){return Date.parse(utcDate(t.derniere_activite))}
function visitSummary(){
 if(!sessionStorage.getItem(visitKey))return '';
 const {previous}=JSON.parse(sessionStorage.getItem(visitKey));
 if(!previous){const first=JSON.parse(sessionStorage.getItem(visitKey)).current;return '<section class="visit-summary"><h2>Depuis ton premier passage</h2>'+recentFeedback(first)+'</section>'}
 const recent=metrics.recent||[],total=recent.reduce((n,x)=>n+x.n,0);
 const apps=[...new Set(recent.map(t=>t.app))];
 return '<section class="visit-summary"><h2>Depuis ta dernière connexion</h2><small>'+esc(new Date(Number(previous.at)).toLocaleString('fr-FR'))+'</small><p>'+total+' nouveau'+(total>1?'x tickets':' ticket')+'</p>'+apps.map(i=>'<a href="#tickets/'+i+'/depuis/'+previous.lastId+'">'+esc(data[i].name)+' · '+recent.find(t=>t.app===i).n+'</a>').join(' ')+recentFeedback(previous)+'</section>'
}
function loginPage(){return '<article class="client-card"><header><h1>Mon atelier</h1></header><section class="client-fields"><button id="quitter-atelier">Se déconnecter</button></section></article>'}
function morningCards(most,lead){
 if(!lead)return panel('<p>Aucun ticket sur cette période.</p>');
 const reason=fmt(points(lead))+' points · '+explain(lead);
 function card(a,label,reason){return panel('<small>'+label+'</small><h2>'+esc(a.name)+'</h2><a class="morning-count" href="#tickets/'+data.indexOf(a)+'/periode/'+period+'">'+fmt(a.counts[period])+' tickets</a><p>'+esc(a.brand)+' · '+esc(support(a))+'</p><p>'+reason+'</p>')}
 return '<div class="dashgrid morning">'+(most===lead?card(lead,'Plus gros volume et première priorité',reason):card(most,'Plus gros volume','Le plus grand nombre de témoignages sur la période.')+card(lead,'Première priorité',reason))+'</div>'
}
const searchText=value=>String(value??'').normalize('NFD').replace(/[\u0300-\u036f]/g,'').trim().toLocaleLowerCase('fr');
function atelierResults(raw,remote={cards:[],tickets:[]}){
 const q=searchText(raw);if(!q)return '';
 const matches=[];
 function add(kind,title,route,context=''){
  const name=searchText(title);
  if(name.includes(q))matches.push({kind,title,route,context,rank:name===q?0:name.startsWith(q)?1:2})
 }
 data.forEach((a,i)=>add('Application',a.name,'application/'+i,a.brand));
 Object.keys(groups).forEach(name=>add('Activité',name,'activite/'+groups[name].id));
 remote.cards.forEach(r=>add(r.nature==='idee'?'Idée':'Incident',r.titre,r.nature+'/'+r.id));
 remote.tickets.forEach(t=>matches.push({kind:'Ticket',title:t.subject,route:'ticket/'+t.id,context:'#'+t.id,rank:3}));
 matches.sort((a,b)=>a.rank-b.rank);
 return matches.slice(0,12).map(m=>'<a href="#'+m.route+'"><small>'+m.kind+'</small> <strong>'+esc(m.title)+'</strong> '+esc(m.context)+'</a>').join('')||(q?'Aucun résultat.':'')
}
let searchReady=Promise.resolve();
document.addEventListener('input',e=>{
 if(e.target.id!=='atelier-search')return;const field=e.target,q=field.value.trim(),box=$('atelier-results');
 box.innerHTML=atelierResults(q);
 searchReady=q?readView('recherche',{q}).then(results=>{if(field.isConnected&&field.value.trim()===q)box.innerHTML=atelierResults(q,results)}).catch(()=>{}):Promise.resolve();
});
document.addEventListener('keydown',async e=>{if(e.target.id==='atelier-search'&&e.key==='Enter'){e.preventDefault();await searchReady;$('atelier-results')?.querySelector('a')?.click()}});
function atelierSearch(){return '<div class="atelier-search"><input type="search" id="atelier-search" aria-label="Rechercher dans l’atelier" placeholder="Rechercher une application, une activité, un incident, une idée ou un ticket…"><div id="atelier-results"></div></div>'}
const statsFilter={range:'7',activity:'',app:'',start:'',end:''};
function localDay(d){
 return d.getFullYear()+'-'+String(d.getMonth()+1).padStart(2,'0')+'-'+String(d.getDate()).padStart(2,'0')
}
function trendPanel(daily){
 const dates=[...daily.keys()].sort(),title='<h2>Tendance des tickets reçus</h2>';
 if(!dates.length)return panel(title+'<p>Aucun ticket daté sur cette période.</p>');
 const first=Date.parse(dates[0]),last=Date.parse(dates.at(-1)),day=86400000;
 const span=(last-first)/day+1,unit=span<=45?'jour':span<=180?'semaine':span<=1460?'mois':'année';
 const values=new Map();
 function keyOf(ms){
  const d=new Date(ms);
  if(unit==='semaine')d.setUTCDate(d.getUTCDate()-(d.getUTCDay()+6)%7);
  if(unit==='mois'||unit==='année')d.setUTCDate(1);
  if(unit==='année')d.setUTCMonth(0);
  return d.toISOString().slice(0,10)
 }
 for(const [date,count] of daily){const key=keyOf(Date.parse(date));values.set(key,(values.get(key)||0)+count)}
 const series=[],end=keyOf(last);
 for(const d=new Date(keyOf(first));d.toISOString().slice(0,10)<=end;){
  const key=d.toISOString().slice(0,10);series.push([key,values.get(key)||0]);
  if(unit==='année')d.setUTCFullYear(d.getUTCFullYear()+1);else if(unit==='mois')d.setUTCMonth(d.getUTCMonth()+1);else d.setUTCDate(d.getUTCDate()+(unit==='semaine'?7:1))
 }
 const peak=Math.max(1,...series.map(v=>v[1])),dateLabel=str=>new Date(str).toLocaleDateString('fr-FR',{day:'numeric',month:'short',year:'numeric',timeZone:'UTC'});
 const points=series.map(([d,n],i)=>({x:series.length===1?260:40+450*i/(series.length-1),y:135-110*n/peak,d,n}));
 const line=points.map(p=>p.x+','+p.y).join(' ');
 return panel(title+'<p>Par '+unit+' · du '+dateLabel(dates[0])+' au '+dateLabel(dates.at(-1))+'</p><svg viewBox="0 0 510 155" role="img" aria-label="Tickets reçus par '+unit+', maximum '+peak+'"><path d="M37 25H490 M37 135H490" stroke="#ded7e2"/><g fill="#584c60" font-size="12"><text x="0" y="29">'+peak+'</text><text x="0" y="139">0</text></g><polyline points="'+line+'" fill="none" stroke="#66508a" stroke-width="3"/>'+points.map(p=>'<circle cx="'+p.x+'" cy="'+p.y+'" r="3" fill="#66508a"><title>'+dateLabel(p.d)+' · '+p.n+' tickets</title></circle>').join('')+'</svg><div class="trend-axis"><small>'+dateLabel(series[0][0])+'</small><small>'+dateLabel(series.at(-1)[0])+'</small></div><small>Du premier au dernier ticket reçu dans la période sélectionnée.</small>')
}
let statsExport=null;
function downloadReport(blob,name){
 const url=URL.createObjectURL(blob),a=document.createElement('a');a.href=url;a.download=name;document.body.append(a);a.click();a.remove();setTimeout(()=>URL.revokeObjectURL(url),60000)
}
function csvCell(value){
 let s=String(value??'');if(/^\s*[=+@-]/.test(s))s="'"+s;
 return '"'+s.replaceAll('"','""')+'"'
}
function saveCsv(rows,name){downloadReport(new Blob(['\uFEFF',rows.map(r=>r.map(csvCell).join(';')).join('\r\n')],{type:'text/csv;charset=utf-8'}),name+'.csv')}
document.addEventListener('click',async e=>{
 const action=e.target.closest('[data-export]')?.dataset.export;if(!action)return;
 if(action==='tickets'||action==='detail'){
  const list=action==='tickets',params=list?filterParams():scopeStats();
  const response=await mtWeb.request(atelierPath+'/'+(list?'export':'export-stats'),{method:'POST',headers:{'X-Atelier':'1','Content-Type':'application/json'},body:JSON.stringify(params),cache:'no-store'});
  if(!response.ok){alert('Export indisponible.');return}
  downloadReport(await response.blob(),list?'my-tickets-selection.csv':statsExport.name+'-detail.csv');return;
 }
 const d=statsExport;if(!d)return;
 if(action==='png')statsPresentation.picture(d);
 if(action==='pdf')window.print();
 if(action==='summary')saveCsv(statsPresentation.summary(d),d.name);

});
function statsPage(){
 const f=statsFilter,now=new Date(),first=new Date(now);
 first.setDate(now.getDate()-(f.range==='custom'?7:Number(f.range))+1);
 const start=f.range==='custom'?f.start:localDay(first),end=f.range==='custom'?f.end:localDay(now);
 const dateInput=(label,id,value)=>supportDateField(label,id,value,true);
 const controls='<div class="ticket-tools stats-controls"><select aria-label="Période" id="statsRange">'+[['1','Aujourd’hui'],['7','7 derniers jours'],['30','30 derniers jours'],['custom','Dates au choix']].map(([v,l])=>opt(v,l,f.range)).join('')+'</select>'+(f.range==='custom'?dateInput('Du','statsStart',start)+dateInput('Au','statsEnd',end):'')+appSelectors('stats',f.activity,f.app)+'</div>';
 statsExport=null;
 const heading=hero('Statistiques','Tickets reçus et travail effectué')+controls;
 if(!start||!end||start>end)return heading+panel('Choisis une date de début antérieure ou égale à la date de fin.');
 const source={...statsView,
  work:statsView.work.map(row=>({...row,action:actionCode[row.geste]})),
  balance:statsView.balance.map(row=>({...row,status:({clos:'closed',ecarte:'ignored'})[row.status]||'todo'}))};
 return heading+statsPresentation.report(start,end,f,source);
}
document.addEventListener('click',e=>{
 const item=e.target.closest('button[data-stats-level]');if(!item)return;
 if(location.hash.startsWith('#statistiques/'))history.replaceState(history.state,'','#statistiques');
 const level=item.dataset.statsLevel;statsFilter[level]=item.dataset.value;
 if(level==='activity')statsFilter.app='';
 render()
});
document.addEventListener('change',e=>{
 const field={statsRange:'range','sav-date-statsStart':'start','sav-date-statsEnd':'end',statsActivity:'activity',statsApp:'app'}[e.target.id];if(!field)return;
 if(!e.target.reportValidity())return;
 statsFilter[field]=['start','end'].includes(field)?e.target.parentNode.querySelector('[type=date]').value:e.target.value;
 if(location.hash.startsWith('#statistiques/'))history.replaceState(history.state,'','#statistiques');
 if(field==='activity')statsFilter.app='';
 if(field==='range'&&statsFilter.range==='custom'&&!statsFilter.start){const d=new Date();statsFilter.end=localDay(d);d.setDate(d.getDate()-6);statsFilter.start=localDay(d)}
 render()
},true);
function dashboard(){
 const active=data.filter(a=>a.counts[period]>0).sort(scoreCompare),lead=active[0],most=data.filter(Boolean).sort((a,b)=>b.counts[period]-a.counts[period])[0];
 const totals=Object.keys(groups).map((b,i)=>({brand:b,color:pigments[i%pigments.length],n:data.filter(a=>a.brand===b).reduce((s,a)=>s+a.counts[period],0)}));
 const total=totals.reduce((s,b)=>s+b.n,0);let cursor=0;
 const gradient=totals.map(b=>{const start=cursor;cursor+=100*b.n/(total||1);return b.color+' '+start+'% '+cursor+'%'}).join(',');
 const bars=active.slice(0,5).map(a=>'<a class="barrow" href="#application/'+data.indexOf(a)+'"><span>'+esc(a.name)+'</span><span class="track"><span style="width:'+100*points(a)/Math.max(1,points(lead))+'%"></span></span><b>'+points(a)+' pts</b></a>').join('');
 return '<div class="dashhead"><h1>Vue d’ensemble</h1><select id="period" aria-label="Période">'+periods.map((x,i)=>opt(i,x,period)).join('')+'</select></div>'+atelierSearch()+morningCards(most,lead)+visitSummary()+'<div class="dashgrid">'+panel('<div class="bar"><h2>Priorités du parc</h2>'+btn('Régler les points','rules')+'</div><p class="sub">Applications avec des retours · '+periods[period]+'</p>'+bars)+panel('<h2>Tickets par activité</h2><div class="donutwrap"><div class="donut" style="background:conic-gradient('+gradient+')"><div><strong>'+fmt(total)+'</strong><span>tickets</span></div></div><div class="legend">'+totals.map(b=>'<button data-brand="'+esc(b.brand)+'"><i style="background:'+b.color+'"></i>'+esc(b.brand)+' <b>'+fmt(b.n)+'</b></button>').join('')+'</div></div>')+'</div>'
}
function ruleFields(){const r=rules(),number=(title,name,value,min=0)=>field(title,'<input required type="number" step="1" min="'+min+'" max="4294967295" name="'+esc(name)+'" value="'+value+'">');return Object.keys(groups).map(b=>number(b+' · points','brand-'+b,r.brands[b])).join('')+number('Diffusion · seuil de téléchargements','threshold',r.threshold,1)+number('Diffusion · points','reach',r.reach)+number('SAV renforcé · points','sav',r.sav)+number('Attention manuelle · points','watch',r.watch)}
document.addEventListener('click',e=>{const t=e.target.closest('button');if(t?.dataset.brand){activity=t.dataset.brand;query='';sessionStorage.setItem('mt-parc-activite-nom',activity);sessionStorage.removeItem('mt-parc-recherche');location.hash='parc'}if(t?.dataset.action==='rules'){$('dt').textContent='Barème de priorité';$('fields').innerHTML=ruleFields();$('error').textContent='';openPopup($('dialog'))}});

function activityURL(name){return '#activite/'+groups[name].id}
function logoImage(kind,id,css){
 const ref=kind==='app'?data[id]?.logo_ref:groups[id]?.logo_ref;
 return ref?'<img class="'+css+'" src="'+esc(mtWeb.logo(ref))+'" alt="">':'';
}
function home(){let list=data.filter(a=>(!activity||a.brand===activity)&&a.name.toLowerCase().includes(query.toLowerCase())).sort((a,b)=>level(b)-level(a)||points(b)-points(a)||b.counts[period]-a.counts[period]||a.name.localeCompare(b.name));return hero('Parc applicatif','Les retours de tes applications, activité par activité.')+'<div class="stats">'+stat(list.length,'Applications affichées')+stat(list.reduce((s,a)=>s+a.counts[period],0),'Tickets reçus')+stat(list.filter(a=>level(a)===3).length,'Compteurs rouges')+'</div>'+panel('<div class="bar"><h2>Applications</h2><input id="query" type="search" aria-label="Rechercher une application" placeholder="Rechercher une appli" value="'+esc(query)+'"><select id="activity" aria-label="Activité">'+opt('','Toutes les activités',activity)+Object.keys(groups).map(x=>opt(x,x,activity)).join('')+'</select><select id="period" aria-label="Période">'+periods.map((x,i)=>opt(i,x,period)).join('')+'</select></div>'+table(['Application','Activité','Support','Téléchargements','Priorité','Tickets'],list.map(a=>'<tr><td>'+appLink(a)+'</td><td>'+esc(a.brand)+'</td><td>'+support(a)+'</td><td>'+fmt(a.downloads)+'</td><td>'+points(a)+' pts</td><td><a href="#tickets/'+data.indexOf(a)+'/periode/'+period+'">'+badge(a)+'</a></td></tr>').join(''))+(list.length?'':'Aucun résultat.'))}
const supportLevels=['Selon disponibilité','SAV','SAV renforcé'];
const today=()=>{const d=new Date();return [d.getFullYear(),String(d.getMonth()+1).padStart(2,'0'),String(d.getDate()).padStart(2,'0')].join('-')};
const frDate=d=>d?d.split('-').reverse().join('/'):'À l’origine';
const appFields=[['description','Présentation'],['url','Page de l’application'],['notes','Notes personnelles']];
const releaseFields=[['summary','Résumé de la publication'],['changes','Nouveautés et correctifs'],['url','Lien de la publication'],['notes','Notes de recette']];
function infoFields(fields,values={}){
 return fields.map(([k,label])=>field(label,k==='url'?'<input type="url" name="url" placeholder="https://…" value="'+esc(values[k]||'')+'">':'<textarea name="'+k+'" rows="3">'+esc(values[k]||'')+'</textarea>')).join('')
}
function infoRead(fields,values={}){
 const set=fields.filter(([k])=>values[k]);
 if(!set.length)return '<p class="sub">Aucun détail renseigné.</p>';
 return '<dl class="facts">'+set.map(([k,label])=>'<dt>'+label+'</dt><dd>'+(k==='url'&&/^https?:\/\//i.test(values[k])?'<a href="'+esc(values[k])+'" target="_blank" rel="noopener">'+esc(values[k])+'</a>':esc(values[k]))+'</dd>').join('')+'</dl>'
}
function pageSettings(i){return data[i].connected.page}
let flowDraft,trail=[];
function flowFor(i){if(data[i]?.connected)return data[i].connected.parcours;return state.flows?.[i]||{first:'',questions:[]}}
function flowEditor(i){
 flowDraft=structuredClone(flowFor(i));
 return hero('Parcours de signalement',data[i].name)+panel('<form id="flow-editor" class="client-fields"><div id="flow-fields"></div><p id="flow-error" role="status"></p><div class="page-actions"><button class="primary">Enregistrer le parcours</button><a href="#appli/'+i+'">Annuler</a></div></form>')
}
function flowFields(){
 const qs=flowDraft.questions,options=(v,empty)=>opt('',empty,v)+qs.map((q,n)=>opt(q.id,(n+1)+' · '+q.text,q.id===v?q.id:'')).join('');
 $('flow-fields').innerHTML=field('Première question','<select data-start>'+options(flowDraft.first,'Message libre uniquement')+'</select>')+qs.map((q,k)=>'<fieldset data-q="'+k+'"><legend>Question '+(k+1)+'</legend>'+field('Question posée','<input required data-title value="'+esc(q.text)+'">')+field('Présentation des réponses','<select data-display>'+[['','Automatique'],['list','Liste déroulante'],['buttons','Boutons']].map(([v,l])=>opt(v,l,q.display||'')).join('')+'</select>')+q.answers.map((a,j)=>'<div class="flow-answer" data-a="'+j+'">'+field('Réponse '+(j+1),'<input required data-answer value="'+esc(a.text)+'">')+field('Puis proposer','<select data-next>'+options(a.next||'','Fin du parcours')+'</select>')+'<button type="button" data-edit="remove-answer" aria-label="Retirer la réponse '+(j+1)+'">Retirer</button></div>').join('')+'<div class="page-actions"><button type="button" data-edit="add-answer">Ajouter une réponse</button><button type="button" data-edit="remove-question">Retirer cette question</button></div></fieldset>').join('')+'<button type="button" data-edit="add-question">Ajouter une question</button>';
}
function editFlow(i){
 const f=$('flow-editor');flowFields();
 f.oninput=e=>{
  const el=e.target,q=flowDraft.questions[el.closest('[data-q]')?.dataset.q],a=q?.answers[el.closest('[data-a]')?.dataset.a];
  if(el.hasAttribute('data-display'))q.display=el.value;
  if(el.hasAttribute('data-title'))q.text=el.value;
  if(el.hasAttribute('data-answer'))a.text=el.value;
  if(el.hasAttribute('data-next'))a.next=el.value;
  if(el.hasAttribute('data-start'))flowDraft.first=el.value
 };
 f.onchange=e=>{if(e.target.hasAttribute('data-title')){const qs=flowDraft.questions;for(const option of f.querySelectorAll('option[value]')){const k=qs.findIndex(q=>q.id===option.value);if(k>=0)option.textContent=(k+1)+' · '+qs[k].text}}};
 f.onclick=e=>{
  const op=e.target.dataset.edit;if(!op)return;
  const qs=flowDraft.questions,k=+e.target.closest('[data-q]')?.dataset.q,q=qs[k];
  if(op==='add-question'){const id=crypto.randomUUID();if(!qs.length)flowDraft.first=id;qs.push({id,text:'',answers:[{text:''}]})}
  if(op==='remove-question'){qs.splice(k,1);if(flowDraft.first===q.id)flowDraft.first=qs[0]?.id||'';qs.forEach(x=>x.answers.forEach(a=>{if(a.next===q.id)a.next=''}))}
  if(op==='add-answer')q.answers.push({text:''});
  if(op==='remove-answer')q.answers.splice(+e.target.closest('[data-a]').dataset.a,1);
  flowFields()
 };
 f.onsubmit=async e=>{
  e.preventDefault();const qs=flowDraft.questions,seen=new Set(),active=new Set();
  function cycle(q){if(active.has(q.id))return true;if(seen.has(q.id))return false;active.add(q.id);for(const a of q.answers){const dest=qs.find(x=>x.id===a.next);if(dest&&cycle(dest))return true}active.delete(q.id);seen.add(q.id);return false}
  if(qs.some(q=>!q.text.trim()||!q.answers.length||q.answers.some(a=>!a.text.trim()))){$('flow-error').textContent='Chaque question a besoin d’un texte et d’au moins une réponse.';return}
  if(qs.some(cycle)){$('flow-error').textContent='Une réponse ramène à une question précédente. Choisis une autre suite.';return}
  saveConnectedSetting(i,'parcours',flowDraft,f)
 }
}
function helpSettings(id){
 return state.helpArticles?.[id]||{title:issues[id].title,body:'',os:'',version:'',trigger:'',keywords:''}
}
function helpAdmin(id){
 const apps=issues[id].apps,h=helpSettings(id),saved=state.helpArticles?.[id];
 const matchesRelease=i=>data[i].pub.some(p=>(!h.os||p.os===h.os)&&(!h.version||p.version===h.version));
 const matchesAnswer=i=>!h.trigger||flowFor(i).questions.some(q=>q.answers.some(r=>JSON.stringify([q.id,r.text])===h.trigger));
 const app=apps.find(i=>matchesRelease(i)&&matchesAnswer(i))??apps.find(matchesAnswer)??apps[0],a=data[app];
 const platforms=[...new Set(apps.flatMap(i=>data[i].platforms))],versions=[...new Set(apps.flatMap(i=>data[i].pub.map(p=>p.version)))];
 const triggers=apps.flatMap(i=>flowFor(i).questions.flatMap(q=>q.answers.map(r=>opt(JSON.stringify([q.id,r.text]),data[i].name+' · '+q.text+' → '+r.text,h.trigger)))).join('');
 const href=mtWeb.support.href+'?'+new URLSearchParams({app,os:h.os,version:h.version,type:'0'});
 return panel('<h2>Fiche d’aide</h2>'+(saved?'<p>'+esc(h.title)+'</p><p><a href="'+esc(href)+'">Essayer côté client · '+esc(a.name)+'</a></p>':'')+'<details><summary>'+(saved?'Modifier la fiche':'Créer une fiche d’aide')+'</summary><form id="article-editor" class="client-fields">'+field('Titre','<input required name="title" value="'+esc(h.title)+'">')+field('Réponse à montrer au client','<textarea required name="body">'+esc(h.body)+'</textarea>')+field('Plateforme','<select name="os">'+opt('','Toutes',h.os)+platforms.map(os=>opt(os,os,h.os)).join('')+'</select>')+field('Version concernée','<select name="version">'+opt('','Toutes',h.version)+versions.map(v=>opt(v,v,h.version)).join('')+'</select>')+field('Proposer après cette réponse','<select name="trigger">'+opt('','Chat uniquement',h.trigger)+triggers+'</select>')+field('Expressions reconnues par le robot (séparées par des virgules)','<input name="keywords" value="'+esc(h.keywords)+'">')+'<button class="primary">Publier la fiche d’aide</button></form></details>')
}

function ticketPagePanel(name,welcome,pageHref,flowHref,publicHref) {
 return panel('<h2>Page de tickets</h2><p>'+esc(welcome)+'</p><div class="page-actions"><a href="'+esc(pageHref)+'">Personnaliser la page</a><a href="'+esc(flowHref)+'">Construire le parcours</a><a class="open-public" href="'+esc(publicHref)+'">Ouvrir depuis '+esc(name)+' ↗</a></div>');
}

function pageEditor(i){
 const c=pageSettings(i);
 return hero('Page de tickets',data[i].name)+'<form id="page-editor" class="panel client-fields">'+field('Mot d’accueil','<textarea required name="welcome" maxlength="400">'+esc(c.welcome)+'</textarea>')+field('Symbole','<input required name="symbol" maxlength="8" value="'+esc(c.symbol)+'">')+field('Couleur','<input type="color" name="color" value="'+esc(c.color)+'">')+'<div class="page-actions"><button class="primary">Enregistrer</button><a href="#appli/'+i+'">Annuler</a></div></form>'
}

function appTicketOverview(i){
 const app=data[i],base='#tickets/'+i+'/periode/'+period;
 const linked=new Map((metrics.links||[]).filter(r=>r.id).map(r=>[r.nature+'/'+r.id,r.n]));
 const loose=(metrics.links||[]).find(r=>!r.id)?.n||0;
 function group(kind,label){
  const entries=[...linked].filter(([path])=>path.startsWith(kind+'/')).sort((a,b)=>b[1]-a[1]);
  return '<section><h3>'+label+'</h3>'+ (entries.length?entries.map(([path,n])=>'<a href="'+base+'/lies/'+path+'">'+esc(metrics.links.find(r=>r.nature+'/'+r.id===path).titre)+' <b>'+n+'</b></a>').join(''):'<small>Aucun ticket rattaché</small>')+'</section>'
 }
 return panel('<div class="bar"><h2>'+esc(periods[period])+' sur '+esc(app.name)+'</h2><a href="#tickets/'+i+'/tous">Tous les tickets de '+esc(app.name)+'</a></div><div class="app-groups">'+group('incident','Incidents')+group('idee','Idées')+'<section><h3>Sans rattachement</h3><a href="'+base+'/libres">'+loose+' ticket'+(loose>1?'s':'')+'</a></section></div><a href="'+base+'">Voir les '+app.counts[period]+' tickets de la période</a>')
}
function applicationSheet(name, subtitle, overview, settings) {
 return hero(name,subtitle)+overview+'<div class="app-settings">'+settings+'</div>';
}

function appSelectors(prefix,activityValue,appValue){
 const compare=(a,b)=>a.localeCompare(b,'fr');
 const activities=Object.keys(groups).sort(compare);
 const apps=data.map((a,i)=>({a,i})).filter(({a})=>a.brand===activityValue).sort((x,y)=>compare(x.a.name,y.a.name));
 const activityControl='<select id="'+prefix+'Activity" aria-label="Activité">'+opt('','Toutes les activités',activityValue)+activities.map(b=>opt(b,b,activityValue)).join('')+'</select>';
 const appControl='<select id="'+prefix+'App" aria-label="Application"'+(apps.length?'':' disabled')+'>'+opt('',activityValue?'Toutes les applications':'Choisir une activité',appValue)+apps.map(({a,i})=>opt(String(i),a.name,appValue)).join('')+'</select>';
 return activityControl+(activityValue?appControl:'')
}
let ticketOS='',ticketSeries='',ticketVersion='';
function releaseControls(app){
 if(!app)return '';
 const publications=app.pub.filter(p=>!ticketOS||p.os===ticketOS);
 const choices=(id,label,all,items,value)=>'<select id="'+id+'" aria-label="'+label+'">'+opt('',all,value)+[...new Set(items.filter(Boolean))].sort((a,b)=>a.localeCompare(b,'fr',{numeric:true})).map(x=>opt(x,x,value)).join('')+'</select>';
 return '<div class="bar"><span class="sub">Publication</span>'+choices('ticketOS','Plateforme','Toutes les plateformes',app.platforms,ticketOS)+choices('ticketSeries','Série','Toutes les séries',publications.map(p=>p.series),ticketSeries)+choices('ticketVersion','Version','Toutes les versions',publications.filter(p=>!ticketSeries||p.series===ticketSeries).map(p=>p.version),ticketVersion)+'</div>'
}
const workLog=new Map();
let workFilter='todo';
const workNames={todo:'À traiter',closed:'Clos',ignored:'Écarté'},actions={reply:'Répondre',close:'Clore',answerClose:'Répondre et clore',ignore:'Écarter',restore:'Remettre à traiter'};
function indexWork(batch){for(const id of batch.ids){const log=workLog.get(id)||[];log.push(batch);log.sort((a,b)=>a.at.localeCompare(b.at));workLog.set(id,log)}}
function workStatus(t,until=null){
 const current=until?t.events.filter(e=>Date.parse(e.at)<until).at(-1)?.status:t.traitement;
 return ({clos:'closed',ecarte:'ignored',nouvelle_precision:'new'})[current]||'todo'
}
function workLabel(t){const s=workStatus(t);return s==='new'?'À traiter · Nouvelle précision':workNames[s]}
function audienceText(n,remises){
 const boxes=n+' boîte'+(n>1?'s':'')+' avec suivi par e-mail';
 return remises>n?boxes+' · '+remises+' courriels prévus, séparés par activité':boxes
}
async function handleWork(action,ids,notice=null){
 const selection=notice?{filter:{scope:(notice.kind||'incident')+'/'+notice.index},notice:{kind:notice.kind||'incident',index:notice.index,key:notice.key||null,revision:recordView.card.revision}}:selectionSpec(ids);
 let preview=await postView('selection',{selection});if(!preview.total)return;

 const dialog=document.createElement('dialog');document.body.append(dialog);
 const reply=['answerClose','reply'].includes(action);
 const fromList=reply&&!notice&&key==='tickets';
 let selectionSummary='';
 if(fromList){
  selectionSummary='<p>Ta réponse apparaîtra sur <strong>'+preview.total+' tickets</strong> · '+audienceText(preview.emails,preview.remises)+'</p><details class="reply-selection"><summary>Voir les tickets concernés</summary><ul></ul></details>';
 }
 dialog.className='work-dialog';
 dialog.setAttribute('aria-labelledby','work-heading');
 const title=notice?'Prévenir les demandeurs':actions[action];
 const submit=notice?'Publier sur les tickets':actions[action];
 const count=preview.total+' ticket'+(preview.total>1?'s':'');
 const audience=fromList?selectionSummary:'<p>'+count+(reply?' · '+audienceText(preview.emails,preview.remises):'')+'</p>';
 dialog.innerHTML='<form class="client-fields"><header class="work-head"><button type="button" aria-label="Annuler" title="Annuler">×</button><h2 id="work-heading">'+esc(title)+'</h2><button class="primary" type="submit" aria-label="'+esc(submit)+'" title="'+esc(submit)+'">✓</button></header>'+audience+(reply?field('Message sur le lien privé','<textarea autofocus required name="message" rows="8"></textarea>'):action==='ignore'?field('Motif interne (facultatif)','<textarea autofocus name="message"></textarea>'):'')+'<p role="status"></p></form>';
 const f=dialog.querySelector('form');dialog.onclose=()=>dialog.remove();f.querySelector('[type=button]').onclick=()=>dismissPopup(dialog);
 const requestId=crypto.randomUUID(),recipients=f.querySelector('.reply-selection');
 if(recipients){
  const show=async offset=>{
   const part=await postView('destinataires',{selection,offset});const ul=recipients.querySelector('ul');
   ul.insertAdjacentHTML('beforeend',part.tickets.map(t=>'<li>#'+t.id+' · '+esc(data[t.app].name)+' · '+esc(t.subject)+'</li>').join(''));
   recipients.querySelector('button')?.remove();
   if(offset+part.tickets.length<part.total){const next=document.createElement('button');next.type='button';next.textContent='Voir la suite';next.onclick=()=>show(offset+part.tickets.length);recipients.append(next);}
  };
  recipients.ontoggle=()=>{if(recipients.open&&!recipients.querySelector('li'))show(0)};
 }
 f.onsubmit=async e=>{
  e.preventDefault();if(f.inert)return;const text=f.elements.message?.value.trim()||'';
  if(reply&&!text){f.elements.message.focus();return}
  const batch={ids:{length:preview.total}};
  f.inert=true;
  try{
   await postView('envois',{id:requestId,selection,token:preview.token,action,text});
   forgetView();dialog.close();await render();
  }catch(error){preview=await postView('selection',{selection});f.querySelector('[role=status]').textContent=error.message+' · '+preview.total+' tickets · '+audienceText(preview.emails,preview.remises);return}finally{f.inert=false}
  if(fromList){
   const feedback=document.createElement('p');feedback.setAttribute('role','status');
   feedback.className='reply-feedback';
   $('view').querySelector('.ticket-tools')?.before(feedback);
   feedback.textContent=batch.ids.length===1?'Réponse ajoutée au ticket.':'Réponse ajoutée aux '+batch.ids.length+' tickets.';
  }
 };
 if(notice)f.elements.message.value=notice.message;

 openPopup(dialog)
}

const ticketSizes=[10,15,25,50,100,200];

let visibleTicketIds=[],ticketFiltersOpen=false;
function closeActionMenus(event){
 for(const menu of document.querySelectorAll('.more-actions[open]')){
  if(event.type==='keydown'){
   if(event.key!=='Escape'||document.querySelector('dialog[open]'))return;
   event.preventDefault();menu.open=false;menu.querySelector('summary').focus();
  }else if(!menu.contains(event.target)||event.target.closest('button[data-work]')){
   menu.open=false;
   if(menu.contains(event.target))menu.querySelector('summary').focus();
  }
 }
}
document.addEventListener('click',closeActionMenus,true);
document.addEventListener('keydown',closeActionMenus);
function selectionBar(){
 if(!selectionSize())return '';
 const work=k=>'<button data-work="'+k+'">'+actions[k]+'</button>';
 const expand=visibleTicketIds.every(id=>isPicked(id))&&selectionSize()<listTotal;
 return '<div class="ticket-tools picked"><strong role="status">'+selectionTotal()+'</strong>'+(!allSelected&&selectedTickets.size===2?btn('Comparer','compare-tickets'):'')+work('reply')+btn('Étiqueter','tag-selection')+btn('Rattacher','attach-selection')+'<details class="more-actions"><summary>Autres actions</summary><div class="action-menu">'+['answerClose','close','ignore','restore'].map(work).join('')+'</div></details>'+(expand?btn('Sélectionner tous les résultats ('+listTotal+')','select-results'):'')+btn('Désélectionner tout','clear-results')+'</div>'
}
function selectionTotal(){const n=selectionSize();return n+' ticket'+(n>1?'s sélectionnés':' sélectionné')}
async function quickRead(ids){
 const items=installThreads(await readView('fils',{ids:ids.join(',')}));
 if(!items.length||items.length>2)return;
 const dialog=document.createElement('dialog');dialog.className='quick-read'+(items.length===2?' compare':'');
 dialog.setAttribute('aria-labelledby','quick-title');
 const cards=items.map(t=>'<article><small>Ticket #'+t.id+' · '+esc(kinds[t.type])+'</small><h3>'+esc(t.subject)+'</h3><div class="read-meta">'+esc([data[t.app].name,t.os,t.version].filter(Boolean).join(' · '))+'</div><p class="ticket-quote">'+esc(t.body||t.subject)+'</p>'+(t.responses||[]).map(r=>'<p><strong>'+esc(r.question)+'</strong><br>'+esc(r.answer)+'</p>').join('')+ticketNotes(t)+'<p class="sub">'+esc(t.author)+' · '+esc(workLabel(t))+'</p>'+(targetOf(t)?'<p>Rattachement · '+linkCell(t)+'</p>':items.length===2?'<p>Aucun rattachement</p>':'')+ '<div data-read-tags="'+t.id+'"></div><a href="#ticket/'+t.id+'">Ouvrir la fiche nº '+t.id+'</a></article>').join('');
 dialog.innerHTML='<header><h2 id="quick-title">'+(items.length===2?'Comparer les tickets':'Aperçu du ticket')+'</h2><button autofocus>Fermer</button></header><div class="read-cards">'+cards+'</div>'+(items.length===2?'<footer class="page-actions"><button type="button" data-tag-pair>Étiqueter les deux…</button><button type="button" class="primary" data-attach-pair>Rattacher les deux…</button></footer>':'');
 function refreshTags(rows){
  for(const node of dialog.querySelectorAll('[data-read-tags]')){
   const id=Number(node.dataset.readTags);
   const tags=rows.find(t=>t.id===id)?.tags||[];
   node.innerHTML=tags.length?tagChips(id,tags):'';
  }
 }
 refreshTags(items);
 const tagPair=dialog.querySelector('[data-tag-pair]');
 if(tagPair)tagPair.onclick=()=>editTags(ids,async()=>{
  const result=await postView('destinataires',{selection:{ids}});
  refreshTags(result.tickets.map(decorate));
 });
 const attachPair=dialog.querySelector('[data-attach-pair]');
 if(attachPair)attachPair.onclick=()=>openAttachment(items.map(t=>t.id),()=>dialog.close());
 document.body.append(dialog);dialog.querySelector('button').onclick=()=>dialog.close();dialog.querySelectorAll('a').forEach(a=>a.onclick=()=>dialog.close());dialog.onclose=()=>dialog.remove();openPopup(dialog)
}
function ticketList(){
 const app=ticketApp!==''?data[+ticketApp]:null;
 const size=state.ticketPageSize,pages=Math.ceil(listTotal/size);page=Math.max(0,Math.min(page,pages-1));
 const begin=(page*size)%200,filtered=tickets;
 const cols=[['',t=>'<input type="checkbox" aria-label="Sélectionner le ticket '+t.id+'" data-ticket-select="'+t.id+'" '+(isPicked(t.id)?'checked':'')+'>'],['Ticket',t=>'<div class="ticket-subject"><a href="#ticket/'+t.id+'"><small>#'+t.id+'</small> <b>'+esc(t.subject)+'</b></a><button type="button" class="peek" data-action="peek-ticket" data-id="'+t.id+'" aria-label="Aperçu du ticket '+t.id+'" title="Aperçu du ticket"><i aria-hidden="true"></i></button></div>']];
 const activityTimes=new Map(filtered.map(t=>[t.id,lastActivity(t)]));
 cols.push(['Âge',t=>receivedTime(t,true)],['Dernière activité',t=>{const at=activityTimes.get(t.id);return at?'<time title="'+receptionFormat.format(at)+'" datetime="'+new Date(at).toISOString()+'">'+ticketAge(at)+'</time>':'—'}]);
 cols.push(['Application',t=>'<span class="list-app">'+(logoImage('app',t.app,'mini-logo')||icon(data[t.app]))+esc(data[t.app].name)+'</span>']);
 if(ticketKind==='')cols.push(['Type',t=>'<span role="img" aria-label="'+kinds[t.type]+'" title="'+kinds[t.type]+'" class="kind-symbol '+(t.type?'idea':'problem')+'">'+(t.type?'✦':'!')+'</span>']);
 if(!ticketOS||!ticketVersion)cols.push([ticketOS?'Version':ticketVersion?'Plateforme':'Publication',t=>[ticketOS?'':t.os,ticketVersion?'':t.version].filter(Boolean).map(esc).join(' · ')]);
 if(app)cols.push(['Demandeur',t=>esc(t.author)]);
 cols.push(['Traitement',workLabel]);
 cols.push(['Étiquettes',t=>tagChips(t.id)]);
 cols.push(['Rattachement',linkCell]);
 const rows=filtered.slice(begin,begin+size).map(t=>'<tr'+(isPicked(t.id)?' class="ticket-picked"':'')+'>'+cols.map(([,value])=>'<td>'+value(t)+'</td>').join('')+'</tr>').join('');
 visibleTicketIds=filtered.slice(begin,begin+size).map(t=>t.id);
 const pager='<div class="ticket-tools ticket-pager"><span>'+ (listTotal?page*size+1:0)+'–'+Math.min(listTotal,(page+1)*size)+' sur '+listTotal+'</span><label>Tickets par page <select data-page-size>'+ticketSizes.map(v=>opt(v,v,size)).join('')+'</select></label><button data-action="prev" '+(page?'':'disabled')+'>Précédent</button><button data-action="next" '+(page+1<pages?'':'disabled')+'>Suivant</button></div>';
 const headers=cols.map(c=>c[0]);headers[0]='<input type="checkbox" aria-label="Sélectionner la page" data-page-check '+(visibleTicketIds.every(id=>isPicked(id))?'checked':'')+'>';
 const chips=[['work-filter',workNames[workFilter]],['ticketKind',ticketKind!==''&&kinds[ticketKind]],['tag-filter',tagFilter],['only-unlinked',onlyUnlinked&&'Sans rattachement'],['ticketOS',ticketOS],['ticketSeries',ticketSeries],['ticketVersion',ticketVersion]].filter(([,v])=>v).map(([id,v])=>'<button class="filter-chip" data-remove-filter="'+id+'" aria-label="Retirer le filtre '+esc(v)+'">'+esc(v)+' ×</button>').join('');
 const primary='<div class="ticket-tools"><input type="search" aria-label="Rechercher par objet, application ou numéro" placeholder="Objet, application ou nº de ticket…" id="subjectQuery" value="'+esc(subjectQuery)+'"><select id="period" aria-label="Période">'+(route.endsWith('/tous')?'<option selected value="all">Toutes les dates</option>':'')+periods.map((x,i)=>opt(i,x,route.endsWith('/tous')?-1:period)).join('')+'</select>'+appSelectors('ticket',ticketActivity,ticketApp)+'<button data-action="toggle-ticket-filters" aria-expanded="'+ticketFiltersOpen+'">Filtres</button><button data-export="tickets">Exporter la liste en CSV</button></div>';
 const filters='<div class="ticket-tools secondary-filters" '+(ticketFiltersOpen?'':'hidden')+'><select id="ticketKind" aria-label="Type">'+opt('','Tous les types',ticketKind)+kinds.map((x,i)=>opt(String(i),x,ticketKind)).join('')+'</select><select aria-label="Traitement" id="work-filter">'+opt('','Tous les traitements',workFilter)+Object.entries(workNames).map(([v,l])=>opt(v,l,workFilter)).join('')+'</select><label><input id="only-unlinked"  type="checkbox" '+(onlyUnlinked?'checked':'')+'> Sans rattachement</label><select aria-label="Filtrer par étiquette" id="tag-filter">'+opt('','Toutes les étiquettes',tagFilter)+tagNames().map(n=>opt(n,n,tagFilter)).join('')+'</select>'+releaseControls(app)+'</div>';
 return hero('Tickets','Les mots laissés au bureau des plaintes.')+panel((scope?dossierReturn(scope):'')+'<h2>'+listTotal+' tickets</h2>'+primary+filters+'<div class="ticket-tools">'+chips+(scope?btn('Retirer le filtre des témoignages liés','unScope'):'')+'</div>'+pager+selectionBar()+(rows?table(headers,rows):'<p>Aucun ticket pour cette sélection.</p>')+pager)

}

const returnLabels={working:'Ça remarche pour moi',persistent:'J’ai toujours le problème',recurred:'Le problème est revenu'};
function ticketEntries(t){return t.entries||[]}
function lastReturn(entries){return entries.filter(n=>Object.hasOwn(returnLabels,n.change)).at(-1)?.change}
function ticketNotes(t){
 const entries=ticketEntries(t),last=lastReturn(entries);
 if(!entries.length)return '';
 return (last?'<p><strong>Dernier retour</strong> · '+returnLabels[last]+'</p>':'')+'<h3>'+(last?'Historique des retours':'Précisions ajoutées')+'</h3>'+entries.map(n=>'<article class="ticket-note"><small>'+esc(new Date(n.at).toLocaleString('fr-FR',{dateStyle:'long',timeStyle:'short'}))+'</small><p>'+esc(returnLabels[n.change]||n.text)+'</p></article>').join('')
}
function incidentReturns(records){
 const groups=new Map();
 for(const t of records){
  const entries=ticketEntries(t),status=lastReturn(entries)||'';
  if(!groups.has(status))groups.set(status,[]);
  groups.get(status).push({ticket:t,note:entries.filter(e=>e.text).at(-1)?.text})
 }
 const cards=[['working','Rétabli'],['persistent','Problème persistant'],['recurred','Problème revenu'],['','Sans confirmation']].map(([status,label])=>{
  const rows=groups.get(status)||[],summary='<strong>'+(recordView.counts.find(r=>(returnCode[r.retour]||'')===status)?.n||0)+'</strong><span>'+label+'</span>';
  if(!rows.length)return '<div>'+summary+'</div>';
  if(rows.length===1)return '<div><a href="#ticket/'+rows[0].ticket.id+'" title="Ouvrir le ticket nº '+rows[0].ticket.id+'">'+summary+'</a></div>';
  return '<div><details><summary>'+summary+'</summary><ul>'+rows.map(({ticket,note})=>'<li><a href="#ticket/'+ticket.id+'">#'+ticket.id+' · '+esc(ticket.subject)+'</a><small>'+esc(ticket.author)+'</small>'+(note?'<p>'+esc(note)+'</p>':'')+'</li>').join('')+'</ul></details></div>'
 });
 return '<div class="response-metrics">'+cards.join('')+'</div>'
}

function mailPref(t){return t?.pref}
function contactLink(ref,label='Ouvrir la fiche contact'){
 return '<a href="#contacts/'+esc(ref)+'">'+esc(label)+'</a>'
}
let contactQuery='',contactActivity='',contactApp='';
function contactView(){
 if(arg){
  const entries=contactsView.tickets||[];
  const back='<p><a href="#contacts">Tous les contacts</a></p>';
  if(!entries.length)return panel('Contact introuvable.'+back);
  const rows=entries.map(t=>'<tr><td><a href="#ticket/'+t.id+'">#'+t.id+' · '+esc(t.subject)+'</a></td><td>'+appLink(data[t.app])+'</td><td>'+(t.actif?'Activé':'Désactivé')+'</td></tr>').join('');
  return hero(entries[0].libelle,'Contact · Adresse confirmée')+panel(back+'<h2>'+entries.length+' ticket'+(entries.length>1?'s':'')+'</h2>'+table(['Ticket','Application','Suivi par e-mail'],rows));
 }
 const found=contactsView.contacts||[],rows=found.map(r=>'<tr><td>'+contactLink(r.ref,r.libelle)+'</td><td>'+r.n+'</td></tr>').join('');
 const filters='<div class="ticket-tools"><input id="contactQuery" type="search" aria-label="Rechercher une adresse e-mail" placeholder="Rechercher une adresse e-mail…" value="'+esc(contactQuery)+'">'+appSelectors('contact',contactActivity,contactApp)+'</div>';
 return hero('Contacts','Les adresses confirmées et leurs tickets.')+panel(filters+'<h2>'+found.length+' contact'+(found.length>1?'s':'')+'</h2>'+(rows?table(['Adresse','Tickets'],rows):contactQuery?'<p>Aucun contact pour cette recherche.</p>':'<p>Aucune adresse confirmée pour le moment.</p>'))

}

function ticketContact(t){
 const pref=mailPref(t);
 const status={active:'Suivi activé pour ce ticket',pending:'Adresse en attente de confirmation',off:'Suivi désactivé pour ce ticket'};
 return '<section class="case-card case-message"><h2>Contact</h2><strong>'+esc(t.author)+'</strong>'+(pref?'<p style="overflow-wrap:anywhere">'+(pref.verified?contactLink(pref.ref):'')+'</p><p>'+esc(status[pref.status]||'')+'</p>':'<p>Aucun suivi actif pour ce ticket.</p>')+btn('Remplacer le lien privé','rotation-privee')+'</section>'
}
function ticketConversation(t,client=false){
 const questions=t.responses?.length?'<details class="ticket-answers"><summary>Réponses au parcours ('+t.responses.length+')</summary><dl>'+t.responses.map(x=>'<dt>'+esc(x.question)+'</dt><dd>'+esc(x.answer)+'</dd>').join('')+'</dl></details>':'';
 const visitor=client?'Toi':t.author;
 const events=ticketEntries(t).map(e=>({at:e.at,who:visitor,text:returnLabels[e.change]||e.text,side:'visitor'}));
 for(const e of workLog.get(t.id)||[]){
  const reply=['reply','answerClose'].includes(e.action);
  if(client&&!reply)continue;
  events.push({at:e.at,who:reply?(client?'Équipe '+data[t.app].name:'Atelier'):'Traitement interne',text:e.text,side:reply?'atelier':'internal',action:client||e.action==='reply'?'':actions[e.action]})
 }
 events.sort((a,b)=>Date.parse(a.at)-Date.parse(b.at));
 events.unshift({at:t.receivedAt,who:visitor,text:t.body||t.subject,side:'visitor',extra:questions});
 return '<ol class="atelier-thread">'+events.map(e=>'<li class="'+e.side+'"><div><b>'+esc(e.who)+'</b> · <small>'+(e.at?esc(new Date(e.at).toLocaleString('fr-FR')):'Date inconnue')+'</small></div>'+(e.action?'<small>'+esc(e.action)+'</small>':'')+(e.text?'<p>'+esc(e.text)+'</p>':'')+(e.extra||'')+'</li>').join('')+'</ol>'
}
function ticket(id){
 const t=tickets.find(t=>t.id===Number(id));if(!t)return home();
 const labels=tagsFor(t.id),target=targetOf(t);
 const header='<header class="case-header ticket-heading"><div class="case-meta"><a href="'+esc(back)+'">‹ '+(back.startsWith('#contacts/')?'Retour au contact':back.startsWith('#incident/')?'Retour à l’incident':back.startsWith('#idee/')?'Retour à l’idée':'Revenir aux tickets')+'</a><small>Ticket #'+t.id+'</small><span>'+esc(workLabel(t))+'</span></div><h1>'+esc(t.subject)+'</h1><div class="case-apps">'+appLink(data[t.app])+'<span>'+esc(kinds[t.type])+'</span><span>'+esc([t.os,t.version].filter(Boolean).join(' · '))+'</span></div></header>';
 const other=['closed','ignored'].includes(workStatus(t))?['restore']:['answerClose','close','ignore'];
 const controls='<div class="ticket-decisions"><button class="primary" data-work="reply">Répondre</button><details class="more-actions"><summary>Autres actions</summary><div class="action-menu">'+other.map(k=>'<button data-work="'+k+'">'+actions[k]+'</button>').join('')+'</div></details></div>';
 const message=panel('<h2>Conversation</h2>'+ticketConversation(t)+controls);
 const classify=panel('<h2>Classement</h2><div class="ticket-class"><strong>Étiquettes</strong><div>'+(labels.length?tagChips(t.id):'')+btn(labels.length?'Modifier les étiquettes':'Ajouter une étiquette','tag-ticket')+'</div></div><div class="ticket-class"><strong>Rattachement</strong><div>'+(target?linkCell(t):'')+btn(target?'Modifier le rattachement':'Rattacher…','attach-ticket')+'</div></div>');
 return '<div class="ticket-sheet">'+header+'<div class="case-grid"><div>'+message+'</div><div>'+ticketContact(t)+'</div><div>'+classify+'</div></div></div>'
}

function itemEditor(index,isIdea=false){
 const kind=isIdea?'idee':'incident',items=collections[kind],lanes=isIdea?state.lists:state.states,positions=isIdea?state.ideas:state.inc;
 const item=items[index],editing=!!item;
 const dialog=document.createElement('dialog');
 dialog.className='attach-dialog';document.body.append(dialog);
 const apps=Object.keys(groups).map(brand=>{
  const choices=data.map((app,id)=>({app,id})).filter(({app})=>app.brand===brand)
   .map(({app,id})=>'<label><input type="checkbox" name="apps" value="'+id+'" '+(item?.apps.includes(id)?'checked':'')+'> '+esc(app.name)+'</label>').join('');
  return '<div><strong>'+esc(brand)+'</strong>'+choices+'</div>'
 }).join('');
 const lane=editing?(positions[index]??index%3):0;
 dialog.innerHTML='<form class="client-fields"><h2>'+(isIdea?(editing?'Modifier l’idée':'Nouvelle idée'):(editing?'Modifier l’incident':'Nouvel incident'))+'</h2>'+field('Titre','<input required maxlength="160" name="title" value="'+esc(item?.title||'')+'">')+field('Description','<textarea rows="3" name="description">'+esc(item?.description||'')+'</textarea>')+ (isIdea?field('Idée de','<select name="author">'+['','David','GPTouille','Codex','Dot','Utilisateur'].map(name=>opt(name,name||'À préciser',editing?(item.author||''):'David')).join('')+'</select>'):'')+field(isIdea?'Liste':'État','<select name="lane">'+lanes.map((name,n)=>opt(n,name,lane)).join('')+'</select>')+'<fieldset class="incident-apps"><legend>Applications concernées</legend>'+apps+'</fieldset><span role="status"></span><div class="page-actions"><button type="button">Annuler</button><button class="primary">'+(editing?'Enregistrer':isIdea?'Créer l’idée':'Créer l’incident')+'</button></div></form>';
 const form=dialog.querySelector('form');
 dialog.onclose=()=>dialog.remove();
 form.querySelector('button').onclick=()=>dialog.close();
 form.onsubmit=async e=>{
  e.preventDefault();const fields=new FormData(form),title=fields.get('title').trim(),description=fields.get('description').trim();
  const apps=fields.getAll('apps').map(Number);
  if(!title||!apps.length){form.querySelector('[role=status]').textContent=!title?'Donne un titre.':'Choisis au moins une application.';return}
  const result=await writeView('fiche',{id:editing?index:0,kind,revision:item?.revision,op:'info',title,description,apps,author:fields.get('author')||'',lane:Number(fields.get('lane'))},form);
  if(!result)return;dialog.close();if(editing)render();else location.hash=kind+'/'+result.id;

 };
 openPopup(dialog)
}
let incidentActivity='',incidentApp='',incidentQuery='';
function matchesIncident(item){
 const normalize=value=>value.normalize('NFD').replace(/[\u0300-\u036f]/g,'').toLocaleLowerCase('fr');
 return normalize(item.title).includes(normalize(incidentQuery.trim()))&&item.apps.some(id=>
  (!incidentActivity||data[id].brand===incidentActivity)&&(incidentApp===''||String(id)===incidentApp))
}
function cardApps(item){
 const ids=item.apps,first=ids.find(id=>String(id)===incidentApp)??ids.find(id=>data[id].brand===incidentActivity)??ids[0];
 return esc(data[first].name)+(ids.length>1?' · +'+(ids.length-1)+(ids.length===2?' appli':' applis'):'')
}
function incidentFilters(){
 return '<div class="ticket-tools"><input id="incidentQuery" type="search" aria-label="Rechercher par titre" placeholder="Rechercher par titre…" value="'+esc(incidentQuery)+'">'+appSelectors('incident',incidentActivity,incidentApp)+'</div>'
}
const ideaView={author:'',app:'',activity:'',sort:''};
function ideaApps(item){
 return item.apps.filter(id=>(!ideaView.activity||data[id].brand===ideaView.activity)&&(!ideaView.app||String(id)===ideaView.app))
}
function ideaToolbar(){
 const select=(key,label,values)=>'<label>'+label+' <select data-idea-view="'+key+'">'+values.map(([v,l])=>opt(v,l,ideaView[key])).join('')+'</select></label>';
 const apps=data.map((a,i)=>[String(i),a.name,a.brand]).filter(a=>!ideaView.activity||a[2]===ideaView.activity).sort((a,b)=>a[1].localeCompare(b[1],'fr'));
 const authors=['David','GPTouille','Codex','Dot','Utilisateur','À préciser'];
 return '<div class="ticket-tools">'+select('author','Auteur',[['','Tous'],...authors.map(v=>[v,v])])+select('activity','Activité',[['','Toutes'],...Object.keys(groups).sort().map(v=>[v,v])])+select('app','Application',[['','Toutes'],...apps])+select('sort','Trier par',[['','Ordre initial'],['author','Auteur'],['app','Application'],['activity','Activité'],['title','Titre']])+'</div>'
}
function ideaSortKey(item){
 if(ideaView.sort==='author')return item.author||'À préciser';
 if(ideaView.sort==='title')return item.title;
 const names=ideaApps(item).map(id=>ideaView.sort==='activity'?data[id].brand:data[id].name);
 return names.sort(collator.compare)[0]||''
}
function board(isIdea){const items=isIdea?ideas:issues, lanes=isIdea?state.lists:state.states,values=isIdea?state.ideas:state.inc;return hero(isIdea?'Idées':'Incidents',isIdea?'Les évolutions demandées, rangées dans tes listes.':'Les perturbations en cours et les rétablissements.')+(isIdea?ideaToolbar():incidentFilters())+'<div class="bar compact"><h2>'+(isIdea?'Mes listes':'Mes états')+'</h2>'+(isIdea?btn('Nouvelle idée','new-idea'):btn('Nouvel incident','new-incident'))+btn(isIdea?'Ajouter une liste':'Ajouter un état','lane')+'</div><div class="board">'+lanes.map((l,n)=>{let subset=items.map((item,i)=>({item,i})).filter(({i,item})=>(values[i]??(i%3))===n&&(isIdea?(!ideaView.author||ideaView.author===(item.author||'À préciser'))&&ideaApps(item).length:matchesIncident(item)));if(isIdea&&ideaView.sort)subset.sort((a,b)=>collator.compare(ideaSortKey(a.item),ideaSortKey(b.item))||collator.compare(a.item.title,b.item.title));return '<section class="lane"><h3>'+esc(l)+' · '+subset.length+'</h3>'+subset.map(({item,i})=>'<article class="note"><small>'+(isIdea?esc(data[ideaApps(item)[0]].name)+(item.apps.length>1?' · +'+(item.apps.length-1):'')+(item.author?' · '+esc(item.author):''):cardApps(item))+'</small><h3><a href="#'+(isIdea?'idee':'incident')+'/'+i+'">'+esc(item.title)+'</a></h3><div class="sub">'+item.total+' tickets liés</div><select aria-label="Déplacer '+esc(item.title)+'" data-move="'+i+'">'+lanes.map((s,j)=>opt(j,s,n)).join('')+'</select></article>').join('')+(subset.length?'':'<p class="sub">Aucun élément</p>')+'</section>'}).join('')+'</div>'}

let lastImpactRemoval=null;
function impactPanel(index){
 const rows=state.incidentVersions?.[index]||[];
 const body=rows.map((r,n)=>'<tr><td>'+esc(data[r.app].name)+'</td><td>'+esc(r.os)+'</td><td>'+esc(r.affected)+'</td><td>'+esc(r.fixed||'À préciser')+'</td><td><button data-action="incident-version" data-row="'+n+'">Modifier</button> <button data-action="remove-impact" data-row="'+n+'">Retirer</button></td></tr>').join('');
 return panel('<div class="bar"><h2>Versions touchées et corrigées</h2>'+btn('Ajouter une version touchée','incident-version')+'</div>'+(lastImpactRemoval?.index===index?'<div class="page-actions"><span role="status">Version '+esc(lastImpactRemoval.record.affected)+' retirée.</span>'+btn('Annuler le retrait','undo-impact')+'</div>':'')+(body?table(['Application','Plateforme','Version touchée','Corrigé en',''],body):'<p>Aucune version renseignée.</p>'))
}
function impactEditor(index,row){
 const rows=state.incidentVersions?.[index]||[],prior=rows[row],apps=issues[index].apps;
 const dialog=document.createElement('dialog');dialog.className='attach-dialog';document.body.append(dialog);
 dialog.innerHTML='<form class="client-fields"><h2>'+ (prior?'Modifier les versions':'Ajouter une version touchée')+'</h2>'+field('Application','<select name="app">'+apps.map(id=>opt(id,data[id].name,prior?.app??apps[0])).join('')+'</select>')+field('Plateforme','<select name="os" required></select>')+field('Version touchée','<select name="affected" required></select>')+field('Corrigé en','<select name="fixed"></select>')+'<p role="status"></p><div class="page-actions"><button type="button">Annuler</button><button class="primary">Enregistrer</button></div></form>';
 const f=dialog.querySelector('form'),{app,os,affected,fixed}=f.elements;
 const choices=(values,value)=>values.map(v=>opt(v,v,value)).join('');
 function platforms(value){os.innerHTML=choices(data[+app.value].platforms,value)}
 function versions(){return [...new Set(data[+app.value].pub.filter(p=>p.os===os.value).map(p=>p.version))]}
 function fixes(value){fixed.innerHTML=opt('','À préciser',value)+choices(versions().filter(v=>v!==affected.value),value)}
 function releases(value,fix){affected.innerHTML=opt('','Choisir une version',value)+choices(versions(),value);fixes(fix);f.querySelector('[role=status]').textContent=versions().length?'':'Aucune publication pour cette plateforme.'}
 platforms(prior?.os);releases(prior?.affected||'',prior?.fixed||'');
 app.onchange=()=>{platforms();releases('','')};os.onchange=()=>releases('','');affected.onchange=()=>fixes(fixed.value);
 f.querySelector('button').onclick=()=>dialog.close();dialog.onclose=()=>dialog.remove();
 f.onsubmit=async e=>{
  e.preventDefault();const record={app:+app.value,os:os.value,affected:affected.value,fixed:fixed.value};
  const editions=data[record.app].pub.filter(p=>p.os===record.os);
  record.affectedId=editions.find(p=>p.version===record.affected).id;
  record.fixedId=editions.find(p=>p.version===record.fixed)?.id||null;
  if(rows.some((r,i)=>i!==row&&r.app===record.app&&r.os===record.os&&r.affected===record.affected)){f.querySelector('[role=status]').textContent='Cette version touchée figure déjà sur la fiche.';return}
  const updated=rows.slice();updated[prior?row:rows.length]=record;(state.incidentVersions??={})[index]=updated;if(!await saveVersions('incident',index))return;dialog.close();render()
 };
 openPopup(dialog)
}
function saveVersions(kind,id){
 return writeView('fiche',{op:'versions',id,kind,revision:collections[kind][id].revision,versions:(kind==='idee'?state.ideaReleases:state.incidentVersions)[id]});
}
function noticeHistory(index,kind='incident'){
 const entries=new Set();
 for(const log of workLog.values())for(const entry of log)if(entry[kind]===index)entries.add(entry);
 return [...entries].sort((a,b)=>a.at.localeCompare(b.at))
}
function noticeCoverage(index){
 const history=noticeHistory(index),last=history.at(-1),key=last&&(last.noticeKey||last.at),sent=new Map();
 for(const entry of history)if((entry.noticeKey||entry.at)===key)for(const id of entry.ids)sent.set(id,entry.at);
 return {last,key,sent}
}
function notifyIncident(index,newOnly=false){
 const rows=linked(issues[index]);
 const fixes=(state.incidentVersions?.[index]||[]).filter(r=>r.fixed);
 const lines=fixes.map(r=>data[r.app].name+' ('+r.os+') : le problème signalé en version '+r.affected+' est corrigé en '+r.fixed+'.');
 const mixed=new Set([...rows,...fixes].map(t=>data[t.app].brand)).size>1;
 const message=mixed?'Bonjour,\n\nUne mise à jour concerne ton signalement. Merci pour ton retour !':lines.length?'Bonjour,\n\n'+lines.join('\n')+'\n\nMerci pour votre signalement !':'';
 const coverage=noticeCoverage(index);
 const recipients=newOnly?rows.filter(t=>!coverage.sent.has(t.id)):rows;
 handleWork('reply',recipients.map(t=>t.id),{index,message:newOnly&&!mixed?coverage.last?.text||message:message,key:newOnly?coverage.key:null})
}
function noticeControl(index,records){
 if(!records.length)return '<p>Aucun ticket rattaché pour le moment.</p>';
 const {last,sent}=noticeCoverage(index);
 if(!last)return '<p>Aucun message publié.</p>';
 const pending=records.filter(t=>!sent.has(t.id)).length;
 const recipients=records.map(t=>'<li><a href="#ticket/'+t.id+'">#'+t.id+' · '+esc(t.author)+'</a> · '+(sent.has(t.id)?'Publié le '+esc(new Date(sent.get(t.id)).toLocaleString('fr-FR')):'À prévenir')+'</li>').join('');
 return '<p class="delivery-count"><strong>'+(records.length-pending)+' / '+records.length+'</strong> tickets avec réponse publiée · '+pending+' à prévenir</p><progress aria-label="Tickets avec réponse publiée" max="'+records.length+'" value="'+(records.length-pending)+'"></progress><p class="note-date">Dernier message · '+esc(new Date(last.at).toLocaleDateString('fr-FR'))+'</p><blockquote class="detailtext">'+esc(last.text)+'</blockquote><details><summary>Voir les destinataires</summary><ul>'+recipients+'</ul></details><div class="page-actions">'+btn('Nouveau message à tous','notify-incident')+'</div>'
}
function incidentSummary(i,records){
 const versions=state.incidentVersions?.[i]||[];
 const {last,sent}=noticeCoverage(i);
 const pending=records.filter(t=>!sent.has(t.id));
 const fixes=versions.map(r=>'<p><strong>'+esc(r.fixed?'Corrigé en '+r.fixed:'Correctif à préciser')+'</strong><br>'+esc(data[r.app].name)+' · '+esc(r.os)+' · version touchée '+esc(r.affected)+'</p>').join('');
 const people=pending.map(t=>'<li><a href="#ticket/'+t.id+'">'+esc(t.author)+' · #'+t.id+'</a></li>').join('');
 return '<div class="fix-summary"><section class="case-card"><h2>Version corrigée</h2>'+(fixes||'<p>Aucune version renseignée.</p>')+'</section><section class="case-card"><h2>À prévenir</h2><strong>'+pending.length+' ticket'+(pending.length>1?'s':'')+'</strong><p>'+(last?'Suivi du dernier message publié.':'Première annonce aux demandeurs.')+'</p>'+(people?'<details><summary>Voir qui reste à prévenir</summary><ul>'+people+'</ul></details>'+btn(last?'Prévenir uniquement les nouveaux':'Prévenir les demandeurs',last?'notify-new':'notify-incident'):'')+'</section></div>'
}
function incidentSheet(i,item,records,lane){
 const header='<header class="case-header"><div class="case-meta"><a href="#incidents">‹ Incidents</a><span>'+esc(state.states[lane])+'</span></div><h1>'+esc(item.title)+'</h1>'+(item.description?'<p class="detailtext">'+esc(item.description)+'</p>':'')+'<div class="case-apps">'+item.apps.map(id=>appLink(data[id])).join('')+btn('Modifier l’incident','edit-incident')+'</div></header>';
 const testimony='<section class="case-card testimony"><h2>Témoignages</h2><p class="case-volume"><strong>'+records.length+'</strong> tickets liés · '+new Set(records.map(t=>t.pref?.verified?t.pref.ref:t.id)).size+' demandeurs</p><div id="incident-returns">'+incidentReturns(records)+'</div>'+(records.length?btn('Consulter les tickets liés','linked'):'<p>Aucun ticket lié.</p>')+'</section>';
 return '<div class="incident-sheet">'+header+incidentSummary(i,records)+'<div class="case-grid"><div>'+testimony+impactPanel(i)+'</div><div><section class="case-card case-message"><h2>Messages aux demandeurs</h2>'+noticeControl(i,records)+'</section>'+helpAdmin(i)+'</div></div></div>'
}
function ideaReleaseKey(r){return String(r.publication)}
function releaseAudience(index,r){
 const key=ideaReleaseKey(r);
 return linked(ideas[index]).filter(t=>!(workLog.get(t.id)||[]).some(e=>e.idee===index&&e.noticeKey===key))
}
function ideaReleasePanel(index){
 const rows=state.ideaReleases?.[index]||[];
 const entries=rows.map((r,n)=>{
  const pending=releaseAudience(index,r).length;
  const sent=recordView.coverage.find(x=>x.edition===ideaReleaseKey(r)),delivered=sent?.tickets||0;
  const summary=delivered+' ticket'+(delivered>1?'s':'')+' avec réponse publiée · '+audienceText(sent?.emails||0);
  return '<div class="page-actions"><strong>'+esc(data[r.app].name)+' · '+esc(r.os)+' · '+esc(r.version)+'</strong><span>'+ summary+'</span>'+(pending?'<button data-action="announce-idea" data-row="'+n+'">Prévenir les demandeurs ('+pending+')</button>':'')+'</div>'
 }).join('');
 return panel('<div class="bar"><h2>Publications</h2>'+btn('Publiée dans…','idea-release')+'</div>'+(entries||'<p>Aucune publication renseignée.</p>'))
}
function ideaReleaseEditor(index){
 const saved=state.ideaReleases?.[index]||[],choices=[];
 const groups=ideas[index].apps.map(app=>data[app].platforms.map(os=>{
  const versions=[...new Set(data[app].pub.filter(p=>p.os===os).map(p=>p.version))];
  const options=versions.map(version=>{
   const row={app,os,version,publication:data[app].pub.find(p=>p.os===os&&p.version===version).id};
   if(saved.some(r=>ideaReleaseKey(r)===ideaReleaseKey(row)))return '';
   choices.push(row);return opt(String(choices.length-1),version,'')
  }).join('');
  return options?'<optgroup label="'+esc(data[app].name+' · '+os)+'">'+options+'</optgroup>':''
 }).join('')).join('');
 const dialog=document.createElement('dialog');dialog.className='attach-dialog';document.body.append(dialog);
 dialog.innerHTML='<form class="client-fields"><h2>Publiée dans…</h2>'+field('Publication','<select name="release" required><option value="">Choisir une publication</option>'+groups+'</select>')+(choices.length?'':'<p>Aucune autre publication disponible pour ces applications.</p>')+'<div class="page-actions"><button type="button">Annuler</button><button class="primary" '+(choices.length?'':'disabled')+'>Enregistrer</button></div></form>';
 const form=dialog.querySelector('form');form.querySelector('button').onclick=()=>dialog.close();dialog.onclose=()=>dialog.remove();
 form.onsubmit=async e=>{e.preventDefault();const row=choices[form.elements.release.value];if(!row)return;(state.ideaReleases??={})[index]=[...saved,row];if(!await saveVersions('idee',index))return;dialog.close();render()};
 openPopup(dialog)
}
function announceIdea(index,n){
 const row=state.ideaReleases[index][n];
 const mixed=linked(ideas[index]).some(t=>data[t.app].brand!==data[row.app].brand);
 const message=mixed?'Bonjour,\n\nVoici des nouvelles de ta suggestion. Merci pour ton idée !':'Bonjour,\n\nVotre suggestion « '+ideas[index].title+' » est disponible dans '+data[row.app].name+' sur '+row.os+', à partir de la version '+row.version+'.\n\nMerci pour votre idée !';
 handleWork('reply',releaseAudience(index,row).map(t=>t.id),{kind:'idee',index,key:ideaReleaseKey(row),message})
}
function itemDetail(isIdea,i){
 const item=(isIdea?ideas:issues)[i];if(!item)return home();
 const records=linked(item),lane=(isIdea?state.ideas:state.inc)[i]??i%3;
 if(!isIdea)return incidentSheet(i,item,records,lane);
 const header='<header class="case-header"><div class="case-meta"><a href="#idees">‹ Retour aux idées</a><span>'+esc(state.lists[lane])+'</span></div><h1>'+esc(item.title)+'</h1><p>Idée de '+esc(item.author||'source à préciser')+'</p><div class="case-apps">'+item.apps.map(id=>appLink(data[id])).join('')+btn('Modifier l’idée','edit-idea')+'</div></header>';
 const testimony=records.length?'<p>'+records.length+' tickets liés · '+new Set(records.map(t=>t.pref?.verified?t.pref.ref:t.id)).size+' demandeurs</p>'+btn('Consulter les tickets liés','linked'):'<p>Aucun ticket lié.</p>';
 return header+'<div class="case-grid"><div>'+(item.description?panel('<h2>Description</h2><p class="detailtext">'+esc(item.description)+'</p>'):'')+ideaReleasePanel(i)+'</div><div>'+panel('<h2>Témoignages</h2>'+testimony)+'</div></div>'
}
function dossierReturn(path){
 const [kind,id]=path.split('/'),item=collections[kind]?.[id];
 return item?'<p><a href="#'+esc(path)+'">‹ Retour à '+(kind==='idee'?'l’idée':'l’incident')+' « '+esc(item.title)+' »</a></p>':''
}

let route='',key='',arg='',prior='';
const sorts=new Map(), collator=new Intl.Collator('fr',{numeric:true,sensitivity:'base'});
let subjectQuery='';
function sortValue(value){
 const v=value.replace(/^[◷◇✳▦✿◈◉❖]/,'').trim(), date=v.match(/^(\d{2})\/(\d{2})\/(\d{4})$/);
 if(date)return date[3]+date[2]+date[1];
 if(/^[\d\s]+(?: pts)?$/.test(v))return v.replace(/\s|pts/g,'');
 if(v==='À l’origine'||v==="À l'origine")return '';
 return v
}
function setupTables(container=document.querySelector('#view')){
 const box=document.querySelector('[data-page-check]');if(box)box.indeterminate=!box.checked&&visibleTicketIds.some(id=>isPicked(id));
 container.querySelectorAll('table').forEach((table,index)=>{
 const id=key==='tickets'?'tickets':route+'|'+index, order=sorts.get(id);
 Array.from(table.tHead.rows[0].cells).forEach((th,col)=>{
 const name=th.textContent.trim();if(!name)return;
 const button=document.createElement('button');button.className='sorthead';button.textContent=name;button.setAttribute('aria-label',name);th.replaceChildren(button);
 button.onclick=()=>{sorts.set(id,{name,dir:order?.name===name?-order.dir:1});
 if(container.id!=='view'){setupTables(container);th.querySelector('button').focus();return}
 page=0;render();
 Array.from(document.querySelectorAll('#view table')[index].querySelectorAll('th button')).find(b=>b.textContent===name)?.focus()};
 if(order?.name!==name){th.removeAttribute('aria-sort');return}
 th.setAttribute('aria-sort',order.dir===1?'ascending':'descending');
 if(key==='tickets')return;
 const body=table.tBodies[0];Array.from(body.rows).sort((a,b)=>order.dir*collator.compare(sortValue(a.cells[col].textContent),sortValue(b.cells[col].textContent))).forEach(row=>body.append(row))
 })
 })
}
function paint(){
 const top=({activite:'activites',application:applicationOrigin(arg)?'parc':'activites',sortie:'parc','regler-page':'activites','regler-parcours':'activites',ticket:'tickets',incident:'incidents',idee:'idees'})[key]||key;
 document.body.classList.toggle('public-page',key==='connexion');
 $('nav').innerHTML=Object.entries(labels).map(([k,l],i)=>'<a href="#'+k+'" class="'+(k===top?'active':'')+'"><i aria-hidden="true">'+['◉','▦','▧','▤','◈','✦','▥','○','▥'][i]+'</i>'+l+'</a>').join('')+'';
 $('crumb').textContent='Mon atelier  /  '+(labels[top]||labels.parc);
 $('crumb').nextElementSibling.hidden=true;
 const view=$('view');
 const loader={
  activites:el=>loadActivities(el,null),activite:el=>loadActivities(el,arg),
  application:el=>loadApplication(el,arg||''),appli:el=>loadApplication(el,arg||''),
  'regler-page':el=>loadConnectedEditor(el,key,arg),'regler-parcours':el=>loadConnectedEditor(el,key,arg),
  sortie:el=>loadSupport(el,key,(arg||'').split('?')[0],{origin:applicationOrigin(arg)}),
  archives:el=>loadSupport(el,key,'',{archivePublications:true})
 };
 if(Object.hasOwn(loader,key)){
  const el=document.createElement('div');el.id=({archives:'connected-support',sortie:'connected-support',application:'api-application',activite:'api-activites',activites:'api-activites'})[key]||'connected-editor';el.setAttribute('role','status');view.replaceChildren(el);return loader[key](el);
 }
 const views={dashboard,connexion:loginPage,parc:home,tickets:ticketList,ticket:()=>ticket(+arg),incidents:()=>board(false),idees:()=>board(true),incident:()=>itemDetail(false,+arg),idee:()=>itemDetail(true,+arg),contacts:contactView,statistiques:statsPage};
 view.innerHTML=Object.hasOwn(views,key)?views[key]():home();
 if($('quitter-atelier'))$('quitter-atelier').onclick=mtWeb.logout;
 setupTables();
 if(key==='statistiques')bindSupportDates(view);
 if($('article-editor'))$('article-editor').onsubmit=async e=>{
  e.preventDefault();const h=Object.fromEntries(new FormData(e.target));if(!h.title.trim()||!h.body.trim())return;
  if(await writeView('fiche',{op:'article',id:+arg,kind:'incident',revision:issues[+arg].revision,article:h},e.target))render();
 };
}
let ticketReturn=null;
function rememberTicketList(link){
 ticketReturn={route,y:window.scrollY,x:window.scrollX,tableX:document.querySelector('#view .scroll')?.scrollLeft||0,ids:[...selectedTickets],opened:link};
}
document.addEventListener('click',event=>{
 const link=event.target.closest('a[href^="#ticket/"]');
 if(key==='tickets'&&link&&!event.ctrlKey&&!event.metaKey&&!event.shiftKey&&!event.altKey){
  rememberTicketList(link.hash)
 }
},true);
if('scrollRestoration' in history)history.scrollRestoration='manual';
let activityTrip=null;
document.addEventListener('click',e=>{
 const a=e.target.closest('#view table a[href]');
 if(key!=='activite'||!a||e.ctrlKey||e.metaKey||e.shiftKey||e.altKey)return;
 const destination=a.hash.slice(1);
 if(!/^(application|tickets)\//.test(destination))return;
 activityTrip={origin:route,destination,period,x:scrollX,y:scrollY,tableX:a.closest('.scroll')?.scrollLeft||0};
 history.replaceState({...history.state,activityTrip},'')
},true);
async function go(){
 if(location.hash.startsWith('#contacts/')&&!/^#contacts\/[a-f0-9]{32}$/.test(location.hash))
    history.replaceState(null,'',location.pathname+'#contacts');
 lastImpactRemoval=null;prior=route;route=location.hash.slice(1)||'dashboard';[key,arg]=route.split('/');const opening=key==='ticket'&&prior.split('/')[0]==='tickets';
 if(key==='statistiques')statsPresentation.openLink(route);
 const returning=key==='tickets'&&prior.startsWith('ticket/')&&ticketReturn?.route===route;
 if(opening&&ticketReturn?.opened!=='#'+route){rememberTicketList('#'+route);ticketReturn.route=prior}
 if(returning){selectedTickets.clear();for(const id of ticketReturn.ids)selectedTickets.add(id)}
 else if(!opening){resetSelected();onlyUnlinked=false;ticketReturn=null}
 if(key==='tickets'&&!returning){listLots.clear();listSignature='';tagFilter='';subjectQuery='';ticketApp=arg&&/^\d+$/.test(arg)?arg:'';ticketActivity=ticketApp!==''?(data[+ticketApp]?.brand||''):'';page=0;ticketOS=ticketSeries=ticketVersion='';ticketKind='';scope=route.includes('/lies/')?route.split('/lies/')[1]:'';workFilter=scope?'':'todo';if(scope)period=2;if(route.endsWith('/tous')){period=2;workFilter=''}if(route.endsWith('/libres'))onlyUnlinked=true;if(route.includes('/periode/')||route.includes('/depuis/')){workFilter='';period=route.includes('/depuis/')?2:Number(route.split('/')[3])||0;const [,type]=route.split('/type/');if(type==='0'||type==='1')ticketKind=type}}if(key==='ticket')back=opening||prior.startsWith('contacts/')||prior.startsWith('incident/')||prior.startsWith('idee/')?'#'+prior:'#tickets';
 if(activityTrip&&route!==activityTrip.origin&&route!==activityTrip.destination&&!(activityTrip.destination.startsWith('tickets/')&&key==='ticket'))activityTrip=null;
 const trip=history.state?.activityTrip||activityTrip;
 const resume=trip&&route===trip.origin;
 if(resume)period=trip.period;
 if(key==='tickets' && !returning && arg?.startsWith('filtre?')){
  const p=new URLSearchParams(arg.split('?')[1]);ticketApp=p.get('application')||'';ticketActivity=data[+ticketApp]?.brand||'';period=2;workFilter='';
 }
 if(key==='dashboard'&&!sessionStorage.getItem(visitKey))await beginVisit();
 if(['dashboard','parc','activite','application','appli'].includes(key)){anchor=new Date().toISOString().slice(0,23).replace('T',' ');if(prior&&['activite','application','appli','activites','parc'].includes(key))hydrateCatalog(await readView('catalogue'));}
 const currentRoute=route;await render();if(route!==currentRoute)return;
 if(trip&&route===trip.destination&&key==='tickets'){
  const link=document.createElement('a');link.className='activity-back';link.href='#'+trip.origin;link.textContent='‹ Retour à '+(Object.values(groups).find(b=>String(b.id)===trip.origin.slice(9))?.nom||'l’activité');$('view').prepend(link)
 }
 if(resume){
  const link=Array.from(document.querySelectorAll('#view table a')).find(a=>a.hash==='#'+trip.destination);
  link?.focus({preventScroll:true});const wrap=link?.closest('.scroll');if(wrap)wrap.scrollLeft=trip.tableX;
  window.scrollTo(trip.x,trip.y);activityTrip=null;history.replaceState({...history.state,activityTrip:null},'')
 }else if(returning){
  const saved=ticketReturn;ticketReturn=null;
  const table=document.querySelector('#view .scroll');if(table)table.scrollLeft=saved.tableX;
  document.querySelector('#view a[href="'+saved.opened+'"]')?.focus({preventScroll:true});
  window.scrollTo(saved.x,saved.y)
 }else window.scrollTo(0,0)}
window.onhashchange=async()=>{await pendingSave;await go()};
window.addEventListener('focus',()=>{if(!saving&&!document.querySelector('dialog[open],#flow-editor,#page-editor,details[open] #article-editor'))refreshView()});
document.oninput=e=>{if(e.target.id==='contactQuery'||e.target.id==='incidentQuery'||e.target.id==='subjectQuery'){const inputId=e.target.id;if(inputId==='contactQuery')contactQuery=e.target.value;else if(inputId==='incidentQuery')incidentQuery=e.target.value;else subjectQuery=e.target.value;const cursor=e.target.selectionStart;page=0;render();$(inputId).focus();$(inputId).setSelectionRange(cursor,cursor)}else if(e.target.id==='query'){const {value,selectionStart,selectionEnd,selectionDirection}=e.target;query=value;sessionStorage.setItem('mt-parc-recherche',value);render();const field=$('query');field.focus({preventScroll:true});field.setSelectionRange(selectionStart,selectionEnd,selectionDirection)}};
document.onchange=async e=>{let t=e.target;if(t.id==='contactActivity'){contactActivity=t.value;contactApp='';render();return}if(t.id==='contactApp'){contactApp=t.value;render();return}if(t.dataset.ideaView){ideaView[t.dataset.ideaView]=t.value;if(t.dataset.ideaView==='activity')ideaView.app='';render();return}if(t.id==='incidentActivity'){incidentActivity=t.value;incidentApp='';render();return}if(t.id==='incidentApp'){incidentApp=t.value;render();return}if(t.hasAttribute('data-page-check')||t.hasAttribute('data-ticket-select')){const ids=t.hasAttribute('data-page-check')?visibleTicketIds:[+t.dataset.ticketSelect];for(const id of ids){if(allSelected){if(t.checked)excluded.delete(id);else excluded.add(id)}else if(t.checked)selectedTickets.add(id);else selectedTickets.delete(id)}render();return}if(t.hasAttribute('data-page-size')){const size=Number(t.value);if(ticketSizes.includes(size)){state.ticketPageSize=size;sessionStorage.setItem('mt-ticket-size',String(size))}}else if(t.id==='work-filter')workFilter=t.value;else if(t.id==='tag-filter')tagFilter=t.value;else if(t.id==='only-unlinked')onlyUnlinked=t.checked;else if(t.id==='activity'){activity=t.value;sessionStorage.setItem('mt-parc-activite-nom',activity)}else if(t.id==='period'){period=+t.value;if(key==='tickets'&&route.endsWith('/tous')){location.hash='tickets/'+arg+'/periode/'+period;return}}else if(t.id==='ticketActivity'){ticketActivity=t.value;ticketApp=ticketOS=ticketSeries=ticketVersion=''}else if(t.id==='ticketApp'){ticketApp=t.value;ticketOS=ticketSeries=ticketVersion=''}else if(t.id==='ticketOS'){ticketOS=t.value;ticketSeries=ticketVersion=''}else if(t.id==='ticketSeries'){ticketSeries=t.value;ticketVersion=''}else if(t.id==='ticketVersion')ticketVersion=t.value;else if(t.id==='ticketKind')ticketKind=t.value;else if(t.hasAttribute('data-move')){const kind=key==='idees'?'idee':'incident',id=+t.dataset.move;if(!await writeView('fiche',{op:'lane',kind,id,revision:collections[kind][id].revision,lane:+t.value}))return}else return;page=0;render()};
function field(n,input){return '<label>'+n+input+'</label>'}
document.onclick=async e=>{if(e.target.dataset.removeFilter){const field=$(e.target.dataset.removeFilter);if(field.type==='checkbox')field.checked=false;else field.value='';field.dispatchEvent(new Event('change',{bubbles:true}));return}if(e.target.dataset.action==='toggle-ticket-filters'){ticketFiltersOpen=!ticketFiltersOpen;render();return}if(e.target.dataset.work){handleWork(e.target.dataset.work,key==='ticket'?[+arg]:[...selectedTickets]);return}const control=e.target.closest('[data-action]');let action=control?.dataset.action;if(!action)return;if(action==='peek-ticket'){quickRead([Number(control.dataset.id)]);return}if(action==='compare-tickets'){quickRead([...selectedTickets]);return}if(action==='idea-release'){ideaReleaseEditor(+arg);return}if(action==='announce-idea'){announceIdea(+arg,+e.target.dataset.row);return}if(action==='notify-incident'||action==='notify-new'){notifyIncident(+arg,action==='notify-new');return}if(action==='remove-impact'){const pos=Number(e.target.dataset.row);const [record]=state.incidentVersions[+arg].splice(pos,1);lastImpactRemoval={index:+arg,pos,record};if(await saveVersions('incident',+arg))render();return}if(action==='undo-impact'&&lastImpactRemoval?.index===+arg){const {record,pos}=lastImpactRemoval,rows=state.incidentVersions[+arg];if(!rows.some(r=>r.app===record.app&&r.os===record.os&&r.affected===record.affected))rows.splice(pos,0,record);lastImpactRemoval=null;if(await saveVersions('incident',+arg))render();return}if(action==='incident-version'){impactEditor(+arg,Number(e.target.dataset.row));return}if(['new-incident','edit-incident','new-idea','edit-idea'].includes(action)){itemEditor(action.startsWith('edit')?Number(arg):undefined,action.endsWith('idea'));return}if(action==='select-results'||action==='clear-results'){resetSelected();allSelected=action==='select-results';render();return}if(action==='tag-selection'||action==='tag-ticket'){editTags(action==='tag-ticket'?[+arg]:[...selectedTickets]);return}if(action==='attach-ticket'||action==='attach-selection'){openAttachment(action==='attach-ticket'?[+arg]:[...selectedTickets]);return}if(action==='prev'||action==='next'){page+=action==='prev'?-1:1;render();return}if(action==='linked'){location.hash='tickets/lies/'+key+'/'+arg;return}if(action==='unScope'){scope='';location.hash='tickets';render();return}if(action==='lane'){$('dt').textContent=key==='idees'?'Nouvelle liste':'Nouvel état';$('fields').innerHTML=field('Nom','<input required name="name">');$('error').textContent='';openPopup($('dialog'))}};
$('cancel').onclick=()=>$('dialog').close();
$('form').onsubmit=async e=>{e.preventDefault();let f=Object.fromEntries(new FormData(e.target));if(key==='dashboard'){const brands=Object.fromEntries(Object.keys(groups).map(b=>[b,Number(f['brand-'+b])]));state.priorityRules={brands,threshold:+f.threshold,reach:+f.reach,sav:+f.sav,watch:+f.watch}}else{let lanes=key==='idees'?state.lists:state.states;let n=f.name.trim();if(!n||lanes.includes(n)){$('error').textContent='Choisis un nom distinct.';return}lanes.push(n)}const name=key==='dashboard'?'priorityRules':key==='idees'?'lists':'states';if(!await writeView('regle',{name,value:state[name]}))return;if(key==='dashboard')hydrateCatalog(await readView('catalogue'));$('dialog').close();render()};
anchor=new Date().toISOString().slice(0,23).replace('T',' ');hydrateCatalog(window.atelierInitial);delete window.atelierInitial;go();

document.addEventListener('click',async e=>{
 if(!e.target.closest('[data-action=rotation-privee]')||key!=='ticket')return;
 if(!confirm('As-tu vérifié la demande indépendamment de ce lien ? Le lien actuel sera révoqué.'))return;
 const host=e.target.closest('section');
 try{
  const result=await postView('rotation',{id:Number(arg),verification:true});
  if(!host.isConnected)return;
  const link=document.createElement('a');
  link.href=mtWeb.support.href+'#suivi/'+result.nouveau;
  link.textContent='Nouveau lien privé (affiché une seule fois)';
   const copy=document.createElement('button');copy.textContent='Copier le lien';
   copy.onclick=async()=>{try{await navigator.clipboard.writeText(link.href);copy.textContent='Lien copié'}catch{link.textContent=link.href}};
  host.replaceChildren(link,copy);
 }catch(error){host.textContent=error.message}
});

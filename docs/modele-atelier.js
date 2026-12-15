/* Chaque vue charge son jeu de données. Le lot de liste survit à la lecture d’un fil. */
const atelierPath='/api/atelier/tickets/atelier';
const readView=(path,params={})=>['liste','contacts','recherche','statistiques'].includes(path)?postView(path,params):ticketUI.request(atelierPath+'/'+path+'?'+new URLSearchParams(params),{atelier:true});
const postView=(path,body)=>ticketUI.request(atelierPath+'/'+path,{atelier:true,body});
const utcDate=value=>value.replace(' ','T')+'Z';
const actionCode={clore:'close',ecarter:'ignore',rouvrir:'restore',reponse:'reply',repondre_clore:'answerClose'};
const returnCode={retabli:'working',persistant:'persistent',revenu:'recurred'};
let pendingSave=Promise.resolve(),saving=false,viewKey='',generation=0,requestKey='',inFlight;
let metrics={},recordView={},contactsView={},statsView={};
let anchor='',listSignature='',listTotal=0,listLots=new Map(),allSelected=false,excluded=new Set();
function forgetView(){generation++;requestKey=viewKey='';listLots.clear();}
function writeView(path,body,form=document.querySelector('dialog[open] form')){
 if(saving)return Promise.resolve(false);
 saving=true;if(form)form.inert=true;
 pendingSave=postView(path,body).then(result=>{forgetView();return result}).catch(e=>{
  const box=form||document.querySelector('#view');const p=box.querySelector('[role=status],[role=alert]')||box.appendChild(document.createElement('p'));p.textContent=e.message;return false;
 }).finally(()=>{saving=false;if(form)form.inert=false});
 return pendingSave;
}
function hydrateCatalog(v){
 for(const a of v.activities)groups[a.nom]=a;
 for(const a of v.apps){
  const support=v.policies.filter(p=>p.app===a.id),old=data[a.id];
  data[a.id]={...a,name:a.nom,pub:old?.pub||[],platforms:old?.platforms||[],counts:old?.counts||[0,0,0],sav:support.some(p=>p.niveau!=='Selon disponibilité'),premium:support.some(p=>p.niveau==='SAV renforcé')};
  state.watch[a.id]=!!a.watch;
 }
 Object.assign(state,v.settings);
}
function setPubs(pubs,ids){
 for(const i of ids){const a=data[i];if(!a)continue;a.pub=pubs.filter(p=>p.app===i);a.platforms=[...new Set(a.pub.map(p=>p.os))];}
}
function setCards(cards,kind){
 collections[kind].length=0;
 for(const r of cards){collections[kind][r.id]=r;(kind==='incident'?state.inc:state.ideas)[r.id]=r.lane;}
}
function decorate(t){
 return {...t,author:t.author||'Demandeur anonyme',receivedAt:Date.parse(utcDate(t.depose_le)),entries:[],responses:[],tags:t.tags?JSON.parse(t.tags):[]};
}
function installThreads(v){
 const details=new Map(v.details.map(r=>[r.id,r]));
 const out=v.tickets.map(raw=>{
  const t=decorate(raw),d=details.get(t.id);workLog.delete(t.id);
  t.rang=d.rang;t.responses=d.choix?JSON.parse(d.choix):[];
  if(t.suivi!=='off')t.pref={ref:d.ref,email:d.email,verified:t.suivi==='active',status:t.suivi};
  for(const m of v.events.filter(m=>m.ticket_id===t.id)){
   const at=utcDate(m.enregistre_le);
   if(m.numero===1)t.body=m.texte;
   else if(actionCode[m.geste])indexWork({ids:[t.id],at,text:m.texte,notification:m.notification,action:actionCode[m.geste]});
   else t.entries.push({at,text:m.texte||'',change:returnCode[m.geste]});
  }
  return t;
 });return out;
}
function filterParams(){
 const order=sorts.get('tickets');
 return {app:ticketApp,activity:ticketActivity,suivi:ticketSuivi,kind:ticketKind,os:ticketOS,series:ticketSeries,version:ticketVersion,query:subjectQuery,work:workFilter,tag:tagFilter,
  loose:onlyUnlinked?1:0,scope,period:route.endsWith('/tous')||route.startsWith('tickets/lies/')||route.includes('/depuis/')?'':period,anchor,
  includeMoved:route.includes('/periode/')?0:1,since:route.includes('/depuis/')?Number(route.split('/')[3]):0,sort:order?.name||'Âge',dir:order?.dir||1};
}
function selectionSpec(ids){
 return key==='tickets'&&allSelected?{filter:filterParams(),exclude:[...excluded]}:{ids};
}
const selectionSize=()=>allSelected?listTotal-excluded.size:selectedTickets.size;
const isPicked=id=>allSelected?!excluded.has(id):selectedTickets.has(id);
function resetSelected(){selectedTickets.clear();allSelected=false;excluded.clear();}
function setRecord(v){
 recordView=v;const r=v.card,k=r.nature,id=r.id;collections[k][id]=r;(k==='idee'?state.ideas:state.inc)[id]=r.lane;
 (k==='idee'?state.ideaReleases:state.incidentVersions)[id]=v.versions;state.helpArticles[id]=v.article;
 for(const f of v.flows)state.flows[f.app]=JSON.parse(f.contenu);
 const rows=v.linked.map(t=>({...t,nature:k,fiche:id,author:t.author||'Demandeur anonyme',pref:t.ref?{ref:t.ref,verified:true}:null,entries:[{change:returnCode[t.retour],text:t.note||''}]}));
 tickets.splice(0,tickets.length,...rows);workLog.clear();
 const byId=new Map();
 for(const n of v.notices){
  if(!byId.has(n.id))byId.set(n.id,{[k]:id,ids:[],noticeKey:n.edition,text:n.texte,at:utcDate(n.cree_le)});
  byId.get(n.id).ids.push(n.ticket_id);
 }
 byId.forEach(indexWork);
}
function scopeStats(){
 const f=statsFilter,now=new Date(),start=new Date(now);start.setDate(now.getDate()-Number(f.range)+1);
 return {start:f.range==='custom'?f.start:localDay(start),end:f.range==='custom'?f.end:localDay(now),activity:f.activity,app:f.app};
}
function viewRequest(){
 const id=Number((arg||'').split('?')[0]);
 if(['dashboard','parc','activite','application','appli'].includes(key)){
  const mark=key==='dashboard'?JSON.parse(sessionStorage.getItem(visitKey)||'null'):null,visit=mark?.previous||mark?.current;
  const f={period,anchor,...(key==='activite'?{activity:Object.values(groups).find(g=>g.id===id)?.nom||''}:{}),...(['appli','application'].includes(key)?{app:id}:{}),...(visit?{visit:visit.lastId,at:visit.at}:{})};
  return ['compteurs',f];
 }
 if(key==='tickets'){
  const f=filterParams(),size=state.ticketPageSize;
  return ['liste',{...f,offset:Math.floor(page*size/200)*200,end:Math.floor(((page+1)*size-1)/200)*200}];
 }
 if(key==='ticket')return ['fils',{ids:id,contact:1}];
 if(key==='incidents'||key==='idees')return ['tableau',{kind:key==='incidents'?'incident':'idee'}];
 if(key==='incident'||key==='idee')return ['fiche',{id,kind:key}];
 if(key==='contacts')return ['contacts',{ref:arg||'',q:arg?'':contactQuery,app:arg?'':contactApp,activity:arg?'':contactActivity}];
 if(key==='statistiques'){const f=scopeStats();if(f.start&&f.end&&f.start<=f.end)return ['statistiques',f];}
 if(key==='archives')return ['publications',{}];
 return ['',{}];
}
async function loadView(name,f,stamp){
 let v;
 if(name==='liste'){
  const {offset,end,...filter}=f,signature=JSON.stringify({...filter,anchor:''});
  if(signature!==listSignature){
   const sameScope=listSignature&&JSON.stringify({...JSON.parse(listSignature),sort:filter.sort,dir:filter.dir})===signature;
   if(!sameScope)resetSelected();
   listLots.clear();listSignature=signature;
  }
  const parts=[];
  for(let n=offset;n<=end;n+=200){
   const part=listLots.get(n)||await readView(name,{...filter,offset:n});if(stamp!==generation)return;
   listLots.set(n,part);if(listLots.size>3)listLots.delete(listLots.keys().next().value);parts.push(part);
  }
  listTotal=parts[0].total;tickets.splice(0,tickets.length,...parts.flatMap(p=>p.tickets.map(decorate)));
  if(ticketApp&&ticketFiltersOpen&&!data[ticketApp].pub.length){
   const pubs=await readView('publications',{apps:ticketApp});if(stamp===generation)setPubs(pubs.pubs,[+ticketApp]);
  }
  if(ticketFiltersOpen){const tags=await readView('tags');if(stamp===generation)state.tagNames=tags.tags;}
  return;
 }
 if(!name)return;
 v=await readView(name,f);if(stamp!==generation)return;
 if(name==='compteurs'){
  metrics=v;data.forEach(a=>{a.counts[period]=0;a.types=[0,0]});
  for(const c of v.counts){const a=data[c.app];a.counts[period]+=c.n;a.types[c.type]+=c.n;}
 }else if(name==='fils'){contactsView={};tickets.splice(0,tickets.length,...installThreads(v));}
 else if(name==='tableau')setCards(v.cards,f.kind);
 else if(name==='fiche'){if(v.canonical){location.replace('#'+f.kind+'/'+v.canonical);return;}setRecord(v);const pubs=await readView('publications',{apps:v.card.apps.join(',')});if(stamp===generation)setPubs(pubs.pubs,v.card.apps);}
 else if(name==='contacts')contactsView=v;
 else if(name==='statistiques')statsView=v;
 else if(name==='publications')setPubs(v.pubs,data.filter(Boolean).map(a=>a.id));
}
function render(){
 const [name,f]=viewRequest(),signature=JSON.stringify([route,name,f,key==='tickets'&&ticketFiltersOpen]);
 if(viewKey===signature){if(requestKey&&requestKey!==signature){generation++;requestKey='';}return paint();}
 if(requestKey===signature)return inFlight;
 const stamp=++generation;requestKey=signature;
 inFlight=loadView(name,f,stamp).then(()=>{
  if(stamp!==generation)return;
  if(name==='liste'&&page>Math.max(0,Math.ceil(listTotal/state.ticketPageSize)-1)){page=Math.max(0,Math.ceil(listTotal/state.ticketPageSize)-1);requestKey='';return render();}
  viewKey=signature;requestKey='';
  const active=document.activeElement,field=active?.id,selection=active?.type==='search'?active.selectionStart:null;
  const result=paint();
  if(selection!==null&&$(field)){const el=$(field);el.focus({preventScroll:true});el.setSelectionRange(selection,selection);}
  return result;
 }).catch(e=>{if(stamp===generation){requestKey=viewKey='';$('view').textContent=e.message;}});
 return inFlight;
}
async function refreshView(){
 forgetView();anchor=new Date().toISOString().slice(0,23).replace('T',' ');
 if(['dashboard','activites','activite','parc','application','appli'].includes(key)){const c=await readView('catalogue');hydrateCatalog(c);}
 return render();
}

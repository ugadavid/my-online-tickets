// Présentation commune à la maquette et à l’Atelier connecté.
const vueTickets=(()=>{
 const icons={plus:'M5 12h14M12 5v14',left:'M15 5l-7 7 7 7',right:'M9 5l7 7-7 7',open:'M14 4h6v6M20 4L10 14M10 5H5a2 2 0 0 0-2 2v12a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2v-5',copy:'M9 9h12v12H9zM5 15H3V3h12v2'}
 const icon=k=>'<svg class="ui" aria-hidden="true" viewBox="0 0 24 24"><path d="'+icons[k]+'"/></svg>'

const suivis={active:'Suivi actif',pending:'En attente de confirmation',off:'Sans suivi'};
 function etat(t){
  const pref=mailPref(t);
  return t.suivi||(pref?.verified?'active':pref?.status==='pending'?'pending':'off');
 }
 function badge(t){
  const state=etat(t);
  return '<span class="mt-badge '+state+'">'+({active:'Actif',pending:'En attente',off:'Sans suivi'})[state]+'</span>';
 }
 function demandeur(t){
  return !t.author||t.author==='Demandeur anonyme'?'anonyme':t.author;
 }
 function filtre(){
  return '<label>Suivi <select id="ticketSuivi">'+opt('','Tous les suivis',ticketSuivi)+
   Object.entries(suivis).map(([v,label])=>opt(v,label,ticketSuivi)).join('')+'</select></label>';
 }
 function tableau(headers,rows){
  const classFor=name=>({Suivi:'suivi',Demandeur:'auteur',Application:'appli'})[name]||'';
  const heads=headers.map(h=>'<th class="'+classFor(h)+'">'+h+'</th>').join('');
  return '<div class="scroll tablebox'+(ticketFiltersOpen?' selection':'')+'"><table><thead><tr>'+heads+'</tr></thead><tbody>'+rows+'</tbody></table></div>';
 }
 function ligne(cols,t,picked){
  return '<tr data-go="'+t.id+'"'+(picked?' class="ticket-picked"':'')+'>'+cols.map(([name,value])=>{
   const css=({Suivi:'suivi',Demandeur:'auteur',Application:'appli'})[name]||'';
   return '<td class="'+css+'">'+value(t)+'</td>';
  }).join('')+'</tr>';
 }
 function navigation(position,total){
  if(position<0||position>=total)return '';
  const arrow=(step,txt)=>'<button data-step="'+step+'" '+(position+step<0||position+step>=total?'disabled':'')+' aria-label="Ticket '+txt.toLowerCase()+'">'+(step<0?icon('left'):'')+txt+(step>0?icon('right'):'')+'</button>';
  return '<div role="group" aria-label="Parcourir les tickets" class="browse">'+arrow(-1,'Précédent')+'<output>'+(position+1)+' sur '+total+'</output>'+arrow(1,'Suivant')+'</div>';
 }
 function adresse(ref,email){
  if(!email)return '';
  return '<div class="contact-email"><a title="Ouvrir la fiche contact" href="#contacts/'+esc(ref)+'">'+esc(email)+'</a><button type="button" aria-label="Copier l’adresse" title="Copier l’adresse" data-address>'+icon('copy')+'</button></div>';
 }
 function contact(t,pref,email){
  const actions='<div class="private"><button class="inlineAct open" data-private="open">'+icon('open')+'Voir le fil client</button>'+
   '<button class="inlineAct" data-private="copy" aria-label="Copier le lien privé" title="Copier le lien privé">'+icon('copy')+'</button>'+
   '<button class="replace" data-action="rotation-privee">Remplacer le lien privé</button></div>';
  return '<section class="case-card case-message"><h2>Contact</h2><strong>'+esc(t.author||'Demandeur anonyme')+'</strong>'+pastilleSuivi(pref)+
    (pref?.verified?adresse(pref.ref,email):'')+(t.lien_disponible===0?'<p>Ce ticket a expiré.</p>':actions)+'</section>';
 }
 function classement(t,labels,target){
  const pair='<div class="pair"><button data-action="tag-ticket">'+icon('plus')+'Étiquette</button><button data-action="attach-ticket">'+icon('plus')+'Rattachement</button></div>';
  return panel('<h2>Classement</h2>'+pair+'<div class="added">'+(labels.length?tagChips(t.id):'')+(target?linkCell(t):'')+'</div>');
 }
 return {etat,badge,demandeur,filtre,tableau,ligne,navigation,contact,adresse,classement,suivis};
})();
let ticketSuivi='';

// Garder uniquement les numéros des blocs consultés. La liste de départ reste intacte.
function parcoursTicket(id){
 const origin=ticketReturn;
 if(!origin)return '';
 const pos=origin.positions.get(id);
 return pos===undefined?'':vueTickets.navigation(pos,origin.total);
}
function memoriserBloc(origin,offset,rows){
 rows.forEach((t,i)=>{
  origin.numbers.set(offset+i,t.id);
  origin.positions.set(t.id,offset+i);
 });
}
document.addEventListener('click',async e=>{
 const row=e.target.closest('.tablebox tr[data-go]');
 if(row&&!e.target.closest('a,button,input,label,select')&&!window.getSelection().toString()){
  row.querySelector('a[href^="#ticket/"]').click();
  return;
 }
 const button=e.target.closest('.browse button[data-step]');
 if(!button||button.disabled)return;
 const origin=ticketReturn;
 if(!origin||origin.busy)return;
 const start=location.hash,pos=origin.positions.get(Number(arg))+Number(button.dataset.step);
 if(!Number.isInteger(pos)||pos<0||pos>=origin.total)return;
 origin.busy=true;
 try{
  if(!origin.numbers.has(pos)){
   const offset=Math.floor(pos/200)*200;
   const part=await origin.fetchBlock(offset);
   if(origin!==ticketReturn||start!==location.hash)return;
   memoriserBloc(origin,offset,part.tickets);
  }
  const id=origin.numbers.get(pos);
  if(!id||id===Number(arg))throw Error();
  location.hash='ticket/'+id;
 }catch{
  messageAtelier('Impossible de retrouver ce ticket. Reviens à la liste pour l’actualiser.');
 }finally{origin.busy=false}
});

let finMessageAtelier;
function messageAtelier(text){
 let el=document.getElementById('mt-info-copie');
 if(!el){
  el=document.createElement('div');el.id='mt-info-copie';el.setAttribute('role','status');
  document.body.append(el);
 }
 clearTimeout(finMessageAtelier);el.textContent=text;
 finMessageAtelier=setTimeout(()=>{el.textContent=''},5200);
}
function copieManuelle(value,label){
 const d=document.createElement('dialog');
 d.className='mt-rotation';
 d.setAttribute('aria-labelledby','copie-titre');
 d.innerHTML='<h2 id="copie-titre">Copie manuelle</h2><p>La copie automatique est indisponible. Utilise Ctrl+C ou le menu Copier.</p>'+
  '<label>'+label+'<input type="text" readonly autocomplete="off" spellcheck="false"></label><footer><button>Fermer</button></footer>';
 const field=d.querySelector('input');field.value=value;
 function close(){
  window.removeEventListener('pagehide',close);
  field.value='';d.close();d.replaceChildren();d.remove();
 }
 d.oncancel=close;d.querySelector('button').onclick=close;
 window.addEventListener('pagehide',close,{once:true});
 document.body.append(d);d.showModal();field.focus();field.select();
}
async function copierValeur(value,address){
 try{
  await navigator.clipboard.writeText(value);
  messageAtelier(address?'Adresse copiée.':'Lien privé copié.');
 }catch{copieManuelle(value,address?'Adresse confirmée':'Lien privé actuel')}
}
document.addEventListener('click',async e=>{
 const button=e.target.closest('button[data-private],button[data-address]');
 if(!button||button.disabled)return;
 if(button.hasAttribute('data-address')){
  const email=button.parentElement.querySelector('a')||document.querySelector('#view h1');
  if(email)await copierValeur(email.textContent,true);
  return;
 }
 const open=button.dataset.private==='open',id=Number(arg);
 let tab;
 button.disabled=true;
 try{
  if(open){
   // Réserver l’onglet pendant le geste utilisateur, avant la lecture asynchrone.
   tab=window.open('about:blank','_blank');
   if(!tab||tab.closed){messageAtelier('Onglet bloqué. Autorise les nouvelles fenêtres ou copie le lien privé.');return}
   tab.opener=null;
   tab.sessionStorage.clear();
   tab.document.title='Assistance';
   tab.document.body.textContent='Ouverture du fil client…';
  }
  const link=await lireLienClient(id);
  if(open){
   if(!tab.closed)tab.location.replace(link);
  }else await copierValeur(link,false);
 }catch(error){
  if(tab&&!tab.closed)tab.close();
  messageAtelier([401,403].includes(error.status)?'Session expirée. Reconnecte-toi à l’Atelier.':
   [404,409,410].includes(error.status)?'Le lien privé de ce ticket est indisponible.':'Lecture impossible. Vérifie la connexion. Le lien n’a pas été modifié.');
 }finally{button.disabled=false}
});

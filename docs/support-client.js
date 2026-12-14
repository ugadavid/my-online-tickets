/* Adaptateur de la carte de la maquette pour le catalogue public. */
const $=id=>document.getElementById(id);
const esc=value=>String(value??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const field=(label,control)=>'<label>'+label+control+'</label>';
const opt=(value,label,current)=>'<option value="'+esc(value)+'"'+(value===current?' selected':'')+'>'+esc(label)+'</option>';
const data={};
let trail=[],arg='';
const flowFor=i=>data[i].parcours;
const pageSettings=i=>data[i].page;
function matchingHelp(i,text=''){
 const f=$('client-ticket');
 if(!f||f.elements.type.value!=='0')return [];
 const norm=s=>s.toLocaleLowerCase('fr').normalize('NFD').replace(/[\u0300-\u036f]/g,'').replace(/[^a-z0-9]+/g,' ').trim();
 const words=' '+norm(text)+' ';
 return (data[i]?.articles||[]).filter(h=>(!h.os||h.os===f.elements.os.value)&&(!h.version||h.version===f.elements.version.value)&&(trail.some(t=>JSON.stringify([t.id,t.answer])===h.trigger)||(h.keywords||'').split(',').some(k=>norm(k)&&words.includes(' '+norm(k)+' '))))

}
function articleCards(articles){return articles.map(h=>'<details class="help-card"><summary>'+esc(h.title)+'</summary><p>'+esc(h.body)+'</p></details>').join('')}
function showHelp(i){const slot=$('help-slot');if(slot){const articles=matchingHelp(i);slot.innerHTML=articles.length?'<strong>Une aide pour ce problème</strong>'+articleCards(articles):''}}
function logoImage(kind,id,css) {
    const app=Object.values(data)[0];
    const ref=kind==='app'?app.logo_ref:app.logo_activite;
    return ref?'<img class="'+css+'" src="'+esc(mtWeb.logo(ref))+'" alt="">':'';
}
function renderSupport(root,app,path,request) {
    const i=app.id;
    data[i]={...app,name:app.nom,brand:app.activite,platforms:[...new Set(app.publications.map(p=>p.plateforme))],
        pub:app.publications.map(p=>({os:p.plateforme,version:p.version}))};
    arg=location.search;
    root.innerHTML=publicPage(i);
    const form=$('client-ticket'),f=form.elements;
    if(typeof mtWeb!=='undefined')mtWeb.inform(form,'ticket');
    f.body.maxLength=6000;
    guideClient(i);ticketChat(i);
    clientVersions(i,new URLSearchParams(location.search).get('version'));
    $('client-os').onchange=()=>{clientVersions(i,'');showHelp(i)};
    $('client-version').onchange=()=>showHelp(i);
    const status=form.appendChild(document.createElement('p'));
    status.setAttribute('role','alert');
    form.onsubmit=async e=>{
        e.preventDefault();
        if(form.inert)return;
        const publication=app.publications.find(p=>p.plateforme===f.os.value&&p.version===f.version.value);
        if(!publication){$('client-tech').open=true;status.textContent='Choisis une plateforme et sa version.';f.os.focus();return}
        const title=f.subject.value.trim()||trail[0]?.answer||f.body.value.trim().slice(0,160);
        const text=f.body.value.trim()||title;
        if(!title){status.textContent='Choisis une réponse ou écris quelques mots.';return}
        form.inert=true;
        try {
            const result=await request(path,{secret:app.secret,body:{publication:Number(publication.id),objet:title.slice(0,160),texte:text,
                type:f.type.value==='1'?'nouveaute':'dysfonctionnement',revision:app.revision,choix:trail.map(t=>t.index)}});
            root.querySelector('.ticket-chat')?.remove();
            const receipt=document.createElement('section');
            receipt.className=form.className;form.replaceWith(receipt);
            receipt.innerHTML='<h2>Merci pour ton message !</h2><p>Ton ticket nº '+Number(result.id)+' a bien été reçu.</p><p>Garde ce lien pour relire ton message ou ajouter une précision.</p><div class="page-actions"><a id="follow-link">Retrouver mon ticket</a><button type="button" id="copy-follow">Copier mon lien privé</button></div><span id="copy-status" role="status"></span>'+mailSlot()+'<a href="'+esc(location.pathname+location.search)+'">Laisser un autre message</a>';
            const link=$('follow-link');link.href=mtWeb.support.href+'#suivi/'+app.secret;
            $('copy-follow').onclick=async()=>{try{await navigator.clipboard.writeText(link.href);$('copy-status').textContent='Lien copié.'}catch{$('copy-status').textContent=link.href}};
            await bindPrivateMail(app.secret);
        } catch(error){status.textContent=error.message} finally {form.inert=false}
    };
}

function mailSlot(){return '<div id="ticket-mail-pref" class="mail-pref"></div>'}
async function bindPrivateMail(secret,confirmation='') {
    const box=$('ticket-mail-pref');if(!box)return;
    const pref=await ticketUI.request('/api/public/mail',{secret});if(!box.isConnected)return;
    const active=pref.status==='active',pending=pref.status==='pending';
    box.innerHTML='<details><summary>'+(active?'Notifications par e-mail activées':pending?'Confirmer mon adresse':'Me prévenir par e-mail pour ce ticket')+'</summary><div class="mail-controls">'+(pending||active?'<p>'+esc(pref.email)+'</p>'+(pending?'<p>Un e-mail de confirmation a été demandé. Ouvre son lien pour activer le suivi.</p>':'')+'<button type="button" data-mail="stop">'+(pending?'Annuler la demande':'Désactiver pour ce ticket')+'</button>':'<label>Adresse e-mail <input type="email" required maxlength="254"></label><button type="button" data-mail="request">Demander la confirmation</button>')+'<span role="status"></span></div></details>';
    if(typeof mtWeb!=='undefined')mtWeb.inform(box.querySelector('.mail-controls'),active||pending?'manage':'mail');
    box.onclick=async e=>{
        const action=e.target.dataset.mail;if(!action||box.inert)return;
        const input=box.querySelector('input');if(input&&!input.reportValidity())return;
        box.inert=true;
        try{
            const r=await ticketUI.request('/api/public/mail',{secret,body:{action,email:input?.value}});
            await bindPrivateMail(secret,r.confirmation);box.querySelector('details').open=true;
        }catch(error){box.querySelector('[role=status]').textContent=error.message}finally{box.inert=false}
    };
}
function privateCard(t, draft, notice, date, labels) {
    const i=t.application_id;
    data[i]={name:t.application};
    const logo=t.logo_ref?'<img class="client-app-logo" src="'+esc(mtWeb.logo(t.logo_ref))+'" alt="">':'<span class="client-icon">'+esc(t.apparence.symbol)+'</span>';
    const answers=t.reponses.length?'<details class="ticket-answers"><summary>Réponses au parcours ('+t.reponses.length+')</summary><dl>'+t.reponses.map(r=>'<dt>'+esc(r.question)+'</dt><dd>'+esc(r.answer)+'</dd>').join('')+'</dl></details>':'';
    const conversation=t.fil.map((m,n)=>'<li class="'+(m.auteur==='demandeur'?'visitor':'atelier')+'"><div><b>'+esc(m.auteur==='demandeur'?'Toi':'Équipe '+t.application)+'</b> · <small>'+esc(date(m.enregistre_le))+'</small></div><p>'+esc(m.texte??labels[m.geste])+'</p>'+(n===0?answers:'')+'</li>').join('');
    return '<article class="client-card" style="'+clientColors(t.apparence.color)+'"><header>'+logo+'<div><h1>'+esc(t.application)+'</h1><small>Ticket nº '+Number(t.id)+'</small></div></header><section class="client-fields"><h2>'+esc(t.objet)+'</h2><small>'+esc(t.plateforme+' · '+t.version)+'</small><button type="button" class="jump-exchange" '+(t.fil.length<2?'hidden':'')+'>Aller au dernier échange</button><ol class="atelier-thread">'+conversation+'</ol><div class="mt-controls" id="client-returns"></div><details '+(draft?'open':'')+'><summary>Ajouter une précision</summary><form id="note-form">'+field('Ta précision','<textarea required name="note" rows="3" maxlength="6000"></textarea>')+'<button class="primary">Ajouter à mon ticket</button></form></details><p role="alert">'+esc(notice)+'</p>'+mailSlot()+'</section></article>';
}

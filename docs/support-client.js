/* Adaptateur de la carte de la maquette pour le catalogue public. */
const $=id=>document.getElementById(id);
const esc=value=>String(value??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const field=(label,control)=>'<label>'+label+control+'</label>';
const opt=(value,label,current)=>'<option value="'+esc(value)+'"'+(value===current?' selected':'')+'>'+esc(label)+'</option>';
const data=[];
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
    const app=kind==='app'?data[id]:Object.values(data).find(a=>a.brand===id);
    const ref=kind==='app'?app.logo_ref:app.logo_activite;
    return ref?'<img class="'+css+'" src="'+esc(mtWeb.logo(ref))+'" alt="">':'';
}
function renderSupport(root,app,path,request) {
    const i=app.id;data.length=0;trail=[];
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
            if(!root.isConnected)return;
            root.querySelector('.ticket-chat')?.remove();
            const receipt=document.createElement('section');
            receipt.className=form.className;form.replaceWith(receipt);
            receipt.innerHTML='<h2>Merci pour ton message !</h2><p>Ton ticket nº '+Number(result.id)+' a bien été reçu.</p><p>Garde ce lien pour relire ton message ou ajouter une précision.</p><div class="page-actions"><a id="follow-link">Retrouver mon ticket</a><button type="button" id="copy-follow">Copier mon lien privé</button></div><span id="copy-status" role="status"></span>'+mailSlot()+'<a href="'+esc(location.pathname+location.search)+'">Laisser un autre message</a>';
            if(!root.isConnected)return;
            const link=$('follow-link');link.href=mtWeb.support.href+'#suivi/'+app.secret;
            $('copy-follow').onclick=async()=>{try{await navigator.clipboard.writeText(link.href);$('copy-status').textContent='Lien copié.'}catch{$('copy-status').textContent=link.href}};
            bindPrivateMail(app.secret,app);
        } catch(error){status.textContent=error.message} finally {form.inert=false}
    };
}

function mailSlot(){return '<div id="ticket-mail-pref" class="mail-pref"></div>'}
function bindPrivateMail(secret,profile,status='off'){
    const box=$('ticket-mail-pref');if(!box)return;
    gestionSuivi(box,profile,{status,demandes:profile.demandes},async(action,email,renvoi)=>{
        if(action==='etat')return ticketUI.request('/api/public/mail',{secret});
        return ticketUI.request('/api/public/mail',{secret,body:{action,email,renvoi}});
    });
}
function privateCard(t,draft,notice,labels){
    const i=t.application_id;
    data.length=0;data[i]={...t,name:t.application,brand:t.activite};
    const messages=t.fil.map(m=>({team:m.auteur==='demandeur'?null:t.application,text:m.texte??labels[m.geste],
        at:m.enregistre_le.replace(' ','T').slice(0,23)+'Z'}));
    return filClient({id:t.id,app:t.application,brand:t.activite,profile:t,style:t.apparence,
        appLogo:logoImage('app',i,''),brandLogo:logoImage('activity',t.activite,''),subject:t.objet,os:t.plateforme,
        version:t.version,messages,answers:t.reponses,problem:t.type_ticket==='dysfonctionnement',last:t.dernier_retour,draft,notice});
}

// Fil partagé par la maquette et la page publique. Les deux adaptateurs fournissent les données.
const iconesFil=`<svg style="position:absolute;width:0;height:0" aria-hidden="true"><defs>
<g id="mt-icon-tick"><circle cx="12" cy="12" r="9"/><path d="m8 12 3 3 5-6"/></g><g id="mt-icon-alert"><circle cx="12" cy="12" r="9"/><path d="M12 7v6m0 3v.2"/></g>
<path id="mt-icon-down" d="m6 9 6 6 6-6"/><path id="mt-icon-next" d="m9 6 6 6-6 6"/>
<g id="mt-icon-lock"><rect x="5" y="10" width="14" height="11" rx="3"/><path d="M8 10V7a4 4 0 0 1 8 0v3M12 15v2"/></g>
<g id="mt-icon-pen"><path d="m4 16 13-13 4 4-13 13-5 1zM14 6l4 4"/></g>
<g id="mt-icon-mail"><rect x="2" y="5" width="20" height="14" rx="3"/><path d="m3 7 9 6 9-6"/></g>
<g id="mt-icon-chain"><path d="m9 15 6-6M9 10l-4 4a4 4 0 0 0 5.7 5.7l4-4M15 14l4-4a4 4 0 0 0-5.7-5.7l-4 4"/></g>
<g id="mt-icon-trash"><path d="M3 6h18M9 6V3h6v3m-10 0 1 15h12l1-15m-9 4v7m4-7v7"/></g></defs></svg>`;
function iconeFil(id){
    return '<svg aria-hidden="true" class="'+(id==='down'?'arrow':'')+'" viewBox="0 0 24 24"><use href="#mt-icon-'+id+'"/></svg>';
}

function lienFil(url,label){
    return '<a class="link" target="_blank" rel="noopener noreferrer" href="'+esc(url)+'">'+label+'</a>';
}
function echangesFil(messages,answers){
    const fmt=new Intl.DateTimeFormat('fr-FR',{day:'numeric',month:'short',year:'numeric',hour:'2-digit',minute:'2-digit',timeZone:'Europe/Paris'});
    const questions=answers?.length?'<details><summary>'+iconeFil('down')+' Réponses au parcours ('+answers.length+')</summary>'+
        answers.map(r=>'<p>'+esc(r.question)+' '+esc(r.answer)+'</p>').join('')+'</details>':'';
    return messages.map(({at,team,text},i)=>{
        const date=at?fmt.format(new Date(at)).replace(', ',' à ').replace(/(\d\d):(\d\d)/,'$1 h $2'):'Date inconnue';
        return '<div class="msg'+(team?' team':'')+'"'+(i===messages.length-1?' id="last" tabindex="-1"':'')+'>'+
            '<div class="row"><b>'+esc(team?'Équipe '+team:'Toi')+'</b><time>'+esc(date)+'</time></div><p>'+esc(text)+'</p>'+(i?'':questions)+'</div>';
    }).join('');
}
function retoursFil(last){
    const labels={retabli:'Ça remarche pour moi',persistant:'J’ai toujours le problème',revenu:'Le problème est revenu'};
    const choices=last==='retabli'?['revenu']:['retabli',last==='revenu'?'revenu':'persistant'];
    return choices.map(code=>'<button type="button" class="'+(code==='retabli'?'green':'orange')+'" data-return="'+code+
        '" aria-pressed="'+(code===last)+'" '+(code===last?'disabled':'')+'>'+iconeFil(code==='retabli'?'tick':'alert')+' '+labels[code]+'</button>').join('');
}
function allerAuDernier(){
    const a=document.getElementById('jump-exchange');
    a.hidden=document.querySelectorAll('.mt-fil .msg').length<2;
    a.onclick=e=>{
        e.preventDefault();
        const last=document.getElementById('last');
        last.focus({preventScroll:true});last.scrollIntoView({block:'center'});
    };
}
function filClient({id,app,brand,profile,style,appLogo,brandLogo,subject,os,version,messages,answers,problem,last,draft,notice}){
    const color=style?.color;
    const accent=/^#[\da-f]{6}$/i.test(color)&&color.toLowerCase()!=='#583961'?' style="background:linear-gradient(120deg,#24172a,'+color+',#352438)"':'';
    const privacy=profile.confidentialite||'confidentialite.html';
    return `<div class="mt-fil">${iconesFil}<article><header${accent}>${appLogo||esc(style?.symbol||'✦')}<div><h1>${esc(app)}</h1><small>Ticket nº ${Number(id)}</small></div><span>${iconeFil('lock')} Fil privé</span></header>
<div class="body">
<div class="row"><div><h2>${esc(subject)}</h2><small>${esc([os,version&&'Version '+version].filter(Boolean).join(' · '))}</small></div><a id="jump-exchange" href="#last">Aller au dernier échange</a></div>
<div class="thread" id="private-replies">${echangesFil(messages,answers)}</div>
${problem?'<div class="center" id="client-returns">'+retoursFil(last)+'</div>':''}
<p role="status" id="feedback">${esc(notice||'')}</p>
<details id="reply" ${draft?'open':''}><summary>${iconeFil('pen')} Ajouter une précision ${iconeFil('down')}</summary><form id="note-form"><label for="text">Ta précision</label><textarea id="text" name="note" rows="3" maxlength="6000" required placeholder="Que se passe-t-il de ton côté ?"></textarea><small>Évite les données sensibles. ${esc(brand)} utilise ce message pour le support et l’amélioration de ${esc(app)}. Conservation jusqu’à 12 mois après le dernier échange utile. ${lienFil(privacy,'Confidentialité et droits')}</small><button class="prime">Ajouter à mon ticket</button></form></details>
<p role="alert"></p><div id="ticket-mail-pref"></div>
</div><footer>${brandLogo}<span>Une application ${esc(brand)}</span>${lienFil(privacy,'Confidentialité')}${lienFil(profile.mentions||'mentions-legales.html','Mentions légales')}</footer></article></div>`;
}

function confirmerSuivi(box,op,brand){
    const actions={
        stop:['Arrêter les e-mails de ce ticket ?','Ton adresse sera retirée de ce ticket. Ton lien privé restera valable et tes autres tickets garderont leurs réglages.','Arrêter les e-mails'],
        rotation:['Remplacer le lien privé ?','Tu pourras confirmer par e-mail sous 24 h. Le lien actuel restera valable jusqu’à ta confirmation.','Demander le remplacement'],
        effacement:['Oublier ton adresse chez '+brand+' ?','Après confirmation par e-mail, tu ne recevras plus de notifications pour tes tickets '+brand+'. Tes conversations resteront disponibles avec leurs liens privés.','Demander l’effacement']
    };
    const [title,desc,yes]=actions[op];
    const dialog=document.createElement('dialog');
    dialog.setAttribute('aria-labelledby','mt-title');
    dialog.setAttribute('aria-describedby','mt-desc');
    dialog.innerHTML=`<h2 id="mt-title">${esc(title)}</h2><p id="mt-desc">${esc(desc)}</p><div class="row"><button type="button" autofocus>Annuler</button><button type="button" class="prime">${esc(yes)}</button></div>`;
    box.append(dialog);
    return new Promise(resolve=>{
        dialog.querySelector('button').onclick=()=>dialog.close();
        dialog.querySelector('.prime').onclick=()=>dialog.close('oui');
        dialog.onclose=()=>{dialog.remove();resolve(dialog.returnValue==='oui')};
        dialog.showModal();
    });
}

function pastilleSuivi(pref){
    const active=pref?.verified&&pref.status==='active',pending=pref?.status==='pending';
    return '<p><span class="mt-badge '+(active?'active':pending?'pending':'')+'">'+
        (active?'Suivi actif':pending?'En attente de confirmation':'Sans suivi')+'</span></p>';
}
function annonceEnvoi({total,sansSuivi,remises},group=false){
    if(total===1&&!group)return sansSuivi?'Visible dans le fil privé uniquement':'Notification par e-mail prévue';
    return total+' ticket'+(total>1?'s':'')+' · '+sansSuivi+' sans suivi actif · '+remises+
        (remises>1?' courriels prévus':' courriel prévu')+' après regroupement par adresse et activité';
}
function pastilleEnvoi(code){
    const states={
        sans_suivi:['Fil uniquement','Aucun suivi actif à la publication.'],
        en_attente:['En attente','Courriel en file, prochaine tentative possible.'],
        accepte:['Envoi accepté','Le service d’envoi a accepté le message. Réception et lecture inconnues.'],
        annule:['Envoi annulé','Notification abandonnée avant remise.'],
        echec:['Échec définitif','Le service a abandonné l’envoi à la suite d’une erreur définitive.']
    };
    if(!Object.hasOwn(states,code))return '';
    const [label,detail]=states[code];
    return ` <details class="mt-envoi"><summary class="mt-badge ${code}" title="${detail}">${label}</summary><span>${detail}</span></details>`;
}

// Ce dialogue vit en dehors de la vue qui se recharge au retour au premier plan.
function remplacerLien(id,demander){
    if(document.querySelector('.mt-rotation'))return;
    const modal=document.createElement('dialog');
    modal.className='mt-rotation';
    modal.setAttribute('aria-labelledby','mt-rotate-title');
    modal.innerHTML=`<h2 id="mt-rotate-title">Remplacer le lien privé · Ticket nº ${Number(id)}</h2>
<p>Vérifie l’identité du demandeur par un moyen indépendant du lien. L’ancien lien sera immédiatement révoqué. Après remplacement, tu pourras ouvrir ou copier le nouveau lien depuis Contact.</p>
<label><input type="checkbox"> J’ai effectué cette vérification indépendante.</label>
<div role="status"></div><footer><button autofocus>Annuler</button><button class="primary" disabled>Remplacer le lien</button></footer>`;
    document.body.append(modal);
    const check=modal.querySelector('input'),status=modal.querySelector('[role=status]');
    const [cancel,confirm]=modal.querySelectorAll('button');
    let started=false;
    function close(){
        window.removeEventListener('pagehide',close);
        modal.querySelectorAll('input').forEach(input=>input.value='');
        modal.close();modal.replaceChildren();modal.remove();
    }
    cancel.onclick=close;
    modal.oncancel=e=>{e.preventDefault();if(!started)close()};
    window.addEventListener('pagehide',close,{once:true});
    check.onchange=()=>confirm.disabled=!check.checked;
    confirm.onclick=async()=>{
        if(started||!check.checked)return;
        started=true;cancel.disabled=true;confirm.remove();
        modal.querySelector('label').remove();modal.querySelector('p').remove();
        status.textContent='Remplacement en cours…';
        try{
            const link=await demander();
            if(!modal.isConnected)return;
            status.innerHTML=`<p>Ancien lien révoqué. Le nouveau lien est aussi disponible dans Contact.</p>
<label>Nouveau lien privé<input type="text" readonly autocomplete="off" spellcheck="false"></label>
<button class="primary">Copier le lien</button><p role="status"></p>`;
            const input=status.querySelector('input'),copy=status.querySelector('button'),feedback=status.querySelector('[role=status]');
            input.value=link;
            copy.onclick=async()=>{
                try{
                    await navigator.clipboard.writeText(input.value);
                    feedback.textContent='Lien copié.';
                }catch{
                    input.focus();input.select();
                    feedback.textContent='Copie automatique indisponible. Copie le texte sélectionné avec Ctrl+C ou le menu Copier.';
                }
            };
            copy.focus();
        }catch(error){
            status.textContent=error.status>=400&&error.status<500?
                'Demande refusée. Vérifie ta session et le numéro du ticket avant de reprendre la vérification.':
                'Réponse perdue. L’ancien lien a pu être révoqué. Vérifie la connexion et la demande avant de procéder à un nouveau remplacement. Aucun renvoi automatique.';
        }finally{
            cancel.disabled=false;cancel.textContent='Fermer';
        }
    };
    modal.showModal();
}

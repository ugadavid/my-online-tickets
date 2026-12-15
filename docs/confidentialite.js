// Commandes partagées entre le reçu, le fil privé et leur simulation.
function elementSuivi(tag,text,css){
    const node=document.createElement(tag);
    if(text)node.textContent=text;
    if(css)node.className=css;
    return node;
}
function montrerEtat(node){
    node.tabIndex=-1;
    node.focus({preventScroll:true});
    node.scrollIntoView({block:'nearest'});
}
function delaiCourrier(n){
    return n>=60?Math.floor(n/60)+' min '+n%60+' s':n+' s';
}
function gestionSuivi(box,profile,state,send,simulation=false,focus=''){
    const {status,demandes={}}=state;
    const active=status==='active',pending=status==='pending';
    const title=active?'Notifications par e-mail activées':pending?'Confirmer mon adresse':'Me prévenir par e-mail pour ce ticket';
    box.innerHTML='<details><summary></summary><div class="mail-controls"></div></details>';
    const details=box.querySelector('details'),body=box.querySelector('.mail-controls');
    const fil=!!box.closest('.mt-fil');
    details.open=fil||!!focus;
    if(fil){
        details.id='settings';
        const badge=active?'E-mails activés':pending?'Confirmation en attente':'E-mails désactivés';
        box.querySelector('summary').innerHTML=iconeFil('lock')+' Suivi et confidentialité <span id="state" class="'+(active?'':pending?'pending':'off')+'">'+badge+'</span>'+iconeFil('down');
    }else box.querySelector('summary').textContent=title;
    const brand=profile.activite;
    const labels={
        request:['Demande de suivi enregistrée','Ouvre le courriel pour activer le suivi de ce ticket. Le lien est valable 24 h. Sans confirmation, ta demande sera supprimée sous 48 h.'],
        effacement:['Demande d’effacement enregistrée','Vérifie ta demande par courriel sous 24 h. Elle concerne tous tes suivis chez '+brand+'. Rien ne sera retiré avant ta confirmation. Tes conversations resteront disponibles.'],
        rotation:['Demande de remplacement enregistrée','Ouvre le courriel de vérification sous 24 h. Ton lien privé actuel reste valable jusqu’à ta confirmation.']
    };
    function line(text){const p=elementSuivi('p',text);body.append(p);return p}
    function button(container,op,text,css){
        const b=elementSuivi('button',text,css);b.type='button';b.dataset.mail=op;container.append(b);return b;
    }
    function timer(button,seconds,label,done){
        // Une seule échéance fondée sur le délai serveur, même si les timers ont été suspendus.
        const until=Date.now()+seconds*1000;
        const lifecycle=new AbortController();
        const options={signal:lifecycle.signal};
        let wake;
        function tick(){
            clearTimeout(wake);
            if(!button.isConnected){lifecycle.abort();return}
            const n=Math.max(0,Math.ceil((until-Date.now())/1000));
            button.disabled=n>0;
            button.textContent=n?label+' dans '+delaiCourrier(n):label;
            if(n)wake=setTimeout(tick,1000);
            else{lifecycle.abort();done?.()}
        }
        document.addEventListener('visibilitychange',tick,options);
        window.addEventListener('pageshow',tick,options);
        window.addEventListener('focus',tick,options);
        tick();
    }
    function notice(op,caption,slot=body){
        const current=demandes[op];
        if(!current){button(body,op,caption,op==='request'?'primary':'');return}
        const card=elementSuivi('section','','mail-result');
        const text=elementSuivi('div');
        const heading=elementSuivi('h3',labels[op][0]);
        text.append(heading,elementSuivi('p',labels[op][1]));
        if(current.attente)text.append(elementSuivi('p','Courriel en attente d’envoi. La demande est conservée.','mail-delay'));
        card.append(text);slot.append(card);
        const b=button(card,op,'Renvoyer le courriel','mail-retry');
        b.dataset.resend='1';b.setAttribute('aria-live','off');
        timer(b,current.reste,'Renvoyer le courriel');
        if(simulation)button(card,'preuve-'+op,fil?'Ouvrir le courriel':'Simuler l’ouverture du courriel','primary');
        if(focus===op){text.setAttribute('role','status');montrerEtat(text);card.scrollIntoView({block:'nearest'})}
    }
    if(!pending&&(!fil||!active)){
        const info=line(active?'Chaque ticket a son propre suivi. Arrêter les e-mails conserve le lien privé.':
            'En confirmant, tu acceptes les notifications de ce seul ticket. Retrait à tout moment. La confirmation est valable 24 h. Sans confirmation, ta demande est supprimée sous 48 h.');
        info.className='mt-notice';
        const help=elementSuivi('a','Mes droits');help.target='_blank';help.rel='noopener noreferrer';
        help.href=profile.droits||'confidentialite.html#droits';
        if(!active&&profile.confidentialite){help.href=profile.confidentialite.split('#')[0]+'#suivi';help.textContent='Mes e-mails'}
        info.append(' ',help);
    }
    if(active){
        const grid=elementSuivi('div','','grid');
        const stop=elementSuivi('div'),rotate=elementSuivi('div');
        grid.append(stop,rotate);body.append(grid);
        button(stop,'stop','','mail').innerHTML=iconeFil('mail')+' Arrêter les e-mails';
        stop.append(elementSuivi('p','Ton adresse sera retirée de ce ticket. Ton lien privé restera valable.'));
        if(demandes.rotation)notice('rotation','',rotate);
        else{
            button(rotate,'rotation','').innerHTML=iconeFil('chain')+' Remplacer le lien privé';
            rotate.append(elementSuivi('p','Tu recevras un e-mail pour confirmer le changement de lien.'));
        }
        if(demandes.effacement)notice('effacement','');
        else button(body,'effacement','','wide').innerHTML=iconeFil('trash')+'<span>Oublier mon adresse chez '+esc(brand)+'<small>Cela concerne tous tes tickets '+esc(brand)+'. Tu gardes tes conversations.</small></span>'+iconeFil('next');
    }else if(pending){
        notice('request','Demander la confirmation');
        button(body,'annulation','Annuler la demande');
        button(body,'corriger','Corriger l’adresse saisie');
        if(fil)line('Pour remplacer un lien sans adresse confirmée, contacte le support.');
    }else{
        if(status==='expired')line('La confirmation a expiré. Tu peux renouveler ta demande.');
        body.insertAdjacentHTML('beforeend','<label>Adresse e-mail <input type="text" inputmode="email" autocomplete="email" required maxlength="254"></label>');
        notice('request',fil?'Activer les e-mails':'Demander la confirmation');
        line('Pour remplacer un lien sans adresse confirmée, contacte le support. Une vérification indépendante sera nécessaire.');
    }
    if(simulation&&!fil&&(active||pending)){
        const links=elementSuivi('details');
        links.append(elementSuivi('summary',active?'Simuler les liens d’une notification':'Simuler le lien d’annulation du courriel'));
        if(active){
            button(links,'preuve-arret','Arrêter les e-mails');

        }else button(links,'preuve-annulation','Ouvrir le lien d’annulation');
        body.append(links);
    }
    if(fil){
        const rights=profile.droits||'confidentialite.html#droits';
        body.insertAdjacentHTML('beforeend','<p class="help">Lien perdu ou autre demande ? '+lienFil(rights,'Exercer mes droits')+'</p>');
    }else line('Pour effacer le dossier, exercer un droit plus large ou signaler une perte d’accès, contacte le responsable via « Exercer mes droits ».');
    const input=body.querySelector('input');
    if(input)input.onkeydown=e=>{if(e.key==='Enter'){e.preventDefault();body.querySelector('[data-mail=request]').click()}};
    if(focus==='corriger')input.focus();
    if(['stop','oubli','annulation'].includes(focus)){
        const result=line(focus==='annulation'?'Demande annulée.':'Suivi arrêté. Ton adresse a été retirée de ce ticket. Ton lien privé reste valable.');
        result.setAttribute('role','status');montrerEtat(result);
    }
    let busy=false;
    box.onclick=async e=>{
        const trigger=e.target.closest('button[data-mail]');
        if(!trigger||trigger.disabled||busy||e.detail>1||!body.isConnected)return;
        const op=trigger.dataset.mail,resend=trigger.dataset.resend==='1';
        if(op==='corriger'){gestionSuivi(box,profile,{status:'off'},send,simulation,op);return}
        if(op==='request'&&!resend){
            const email=input.value.trim();
            input.setCustomValidity(/^[^\s@]+@[a-z0-9.-]+\.[a-z]{2,}$/i.test(email)?'':'Vérifie ton adresse e-mail.');
            if(!input.reportValidity())return;
        }
        if(['stop','rotation','effacement'].includes(op)&&!resend){
            busy=true;
            const proceed=await confirmerSuivi(box,op,brand);
            busy=false;
            if(!proceed||!body.isConnected)return;
        }
        busy=true;
        if(op!=='etat')body.querySelectorAll('.mail-issue').forEach(node=>node.remove());
        const caption=trigger.textContent;
        trigger.disabled=true;
        const progress=elementSuivi('div',labels[op]?'Envoi de la demande en cours…':'Vérification en cours…','mail-progress');
        progress.setAttribute('role','status');
        if(op==='etat')trigger.closest('.mail-issue').replaceWith(progress);
        else trigger.after(progress);
        trigger.hidden=true;
        try{
            const next=await send(op,input?.value.trim(),resend);
            if(!body.isConnected||next===undefined)return;
            if(next.neutre){
                progress.textContent='Si cette demande est possible, tu recevras un lien de vérification. Aucun changement avant confirmation.';
                montrerEtat(progress);return;
            }
            gestionSuivi(box,profile,next,send,simulation,op);
        }catch(error){
            if(!body.isConnected)return;
            progress.classList.add('mail-issue');
            if(error.status===429){
                progress.textContent=op==='request'?'Ton ticket est bien enregistré. Tu pourras redemander le suivi par e-mail à la fin du délai.':
                    'Aucune nouvelle demande enregistrée. Tu pourras réessayer à la fin du délai.';
                trigger.hidden=false;timer(trigger,error.reste||0,resend?'Renvoyer le courriel':caption,()=>{
                    if(error.reste>0)progress.textContent='Tu peux maintenant refaire ta demande. Aucun renvoi automatique.';
                });
            }else if(!error.status||error.status<400||error.status>=500){
                progress.textContent='Connexion interrompue. Le résultat est incertain. Vérifie l’état avant toute nouvelle demande.';
                button(progress,'etat','Vérifier l’état');
            }else{
                progress.textContent=error.message;
                trigger.disabled=false;trigger.hidden=false;trigger.textContent=caption;
                if(error.status===409)button(progress,'etat','Vérifier l’état');
            }
            montrerEtat(progress);
        }finally{busy=false}
    };
}

// Un résultat appartient à une seule entrée de l’historique. Il n’autorise aucune opération.
const usagesGestion=['confirmation','annulation','arret','oubli','effacement','rotation'];
function finGestion(root,relire=true){
    const usage=relire&&history.state?.mtSucces;
    carteGestion(root,usagesGestion.includes(usage)?{usage,mode:'done'}:{mode:'sansLien'});
}

// La maquette et le support affichent la même carte. Le navigateur ne déduit jamais
// la marque d’un lien périmé. Une nouvelle lecture est toujours sans effet.
function carteGestion(root,{profile,usage,mode='ready',logo,validate,reload,link,back}){
    const brand=profile?.activite;
    const actions={
        confirmation:['Confirmer mon adresse','Je souhaite recevoir par e-mail les réponses à ce ticket. Je peux arrêter les notifications depuis mon fil privé.','Activer le suivi de ce ticket','Suivi activé','Tu recevras les nouvelles de ce ticket. Garde ton lien privé d’origine pour relire les échanges.'],
        annulation:['Annuler la demande','La demande de suivi en attente sera retirée.','Annuler la demande','Demande annulée','Ton ticket reste accessible avec ton lien privé.'],
        arret:['Arrêter les e-mails','Ton adresse sera retirée de ce ticket. Tu garderas ton lien de lecture. Un message déjà remis ne peut être rappelé.','Arrêter les e-mails de ce ticket','Suivi arrêté','Le lien privé reste utilisable.'],
        oubli:['Oublier mon adresse','Le suivi sera retiré de ce ticket. Le fil reste accessible par ton lien privé.','Oublier mon adresse sur ce ticket','Adresse retirée','Le contenu de ton ticket et son lien privé restent disponibles.'],
        effacement:['Oublier mon adresse chez '+brand,'Cette action retire ton adresse de tous les suivis de '+brand+'. Tes conversations restent disponibles. Pour supprimer aussi leur contenu, contacte le responsable.','Confirmer le retrait chez '+brand,brand?'Adresse retirée chez '+brand:'Effacement confirmé','Les notifications de ces suivis sont arrêtées. Tes conversations restent disponibles.'],
        rotation:['Remplacer le lien privé','Ton ancien lien cessera de fonctionner à la confirmation. Garde ton nouveau lien pour toi.','Remplacer le lien privé','Lien privé remplacé','L’ancien lien est révoqué. Conserve le nouveau avant de quitter cette page. Il ne sera affiché qu’une seule fois.']
    };
    const [title,detail,submit,done,after]=Object.hasOwn(actions,usage)?actions[usage]:[];
    const sansLien=mode==='sansLien',expired=mode==='expired'||sansLien,down=mode==='offline',ok=mode==='done',waiting=mode==='loading';
    const tips={
        confirmation:'Le suivi est peut-être déjà activé. Vérifie son état avec le lien privé d’origine de ton ticket.',
        rotation:'Si tu as déjà remplacé ton lien, utilise le nouveau. En cas de perte, contacte le support.',
        effacement:'Vérifie l’état du suivi avec ton lien privé d’origine. Un retrait confirmé conserve les conversations.',
        suivi:'Utilise le dernier lien privé que tu as reçu ou contacte le support de ton application.'
    };
    const label=sansLien?'Comment retrouver ton ticket ?':
        expired?'Ce lien n’est plus utilisable':down?'Connexion interrompue':waiting?'Vérification du lien…':ok?done:title;
    const message=sansLien?'Pour retrouver ta conversation, ouvre le lien privé d’origine que tu as reçu au dépôt de ton ticket. Si tu l’as remplacé, utilise le plus récent.':
        ok&&usage==='rotation'&&!link?'Ton ancien lien ne fonctionne plus. Utilise le nouveau lien privé que tu as conservé. Si tu l’as perdu, contacte le support de ton application.':
        expired?(Object.hasOwn(tips,usage)?tips[usage]:'Ce lien est expiré, annulé ou déjà utilisé. Vérifie l’état du suivi avec ton lien privé d’origine.'):
        down?'Le résultat ne peut pas être vérifié pour le moment. Réessayer vérifie le lien sans confirmer de demande.':
        waiting?'Cette lecture ne change rien à ton suivi.':ok?after:detail;
    const article=elementSuivi('article','','client-card action-card');
    const header=elementSuivi('header');
    const badge=elementSuivi('span','✦','action-mark');badge.setAttribute('aria-hidden','true');
    if(logo){
        const image=elementSuivi('img','','client-brand-logo');image.alt='';image.src=logo;image.onerror=()=>image.replaceWith(badge);header.append(image);
    }else header.append(badge);
    const identity=elementSuivi('div');
    identity.append(elementSuivi('h1',brand||'Assistance'));
    if(usage==='confirmation'&&profile?.numero)identity.append(elementSuivi('p',profile.application+' · Ticket nº '+profile.numero));
    header.append(identity);
    const fields=elementSuivi('section','','client-fields');
    const kind=sansLien?'Lien privé nécessaire':expired?'Lien indisponible':down?'Service indisponible':ok?'Terminé':waiting?'Un instant':'Vérification';
    const tag=elementSuivi('span',kind,'action-tag '+(expired?'expired':mode));
    const heading=elementSuivi('h2',label);fields.append(tag,heading,elementSuivi('p',message));
    if(expired||down)fields.setAttribute('role','alert');
    if(!ok&&!expired&&!waiting){
        const b=elementSuivi('button',down?'Réessayer':submit,'primary');
        b.type='button';b.onclick=()=>{if(b.disabled)return;b.disabled=true;b.textContent='Vérification en cours…';(down?reload:validate)()};
        fields.append(b);
    }
    if(ok&&link){
        const a=elementSuivi('a','Ouvrir mon nouveau lien privé');a.href=link;fields.append(a);
    }
    if(ok||expired){
        if(back){const b=elementSuivi('button','Retour à la simulation');b.onclick=back;fields.append(b)}
        else fields.append(elementSuivi('p','Tu peux fermer cet onglet.','action-close'));
    }
    article.append(header,fields);root.replaceChildren(article);
    if(!waiting)montrerEtat(heading);
}

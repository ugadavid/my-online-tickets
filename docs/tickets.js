const ticketUI=(()=>{
    const h=value=>String(value??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
    const labels={dysfonctionnement:'Dysfonctionnement',nouveaute:'Demande de nouveauté',a_traiter:'À traiter',nouvelle_precision:'À traiter · Nouvelle précision',clos:'Clos',ecarte:'Écarté',
        retabli:'Ça remarche pour moi',persistant:'J’ai toujours le problème',revenu:'Le problème est revenu',clore:'Clore',rouvrir:'Remettre à traiter',repondre_clore:'Répondre et clore',reponse:'Répondre'};
    const date=v=>new Intl.DateTimeFormat('fr-FR',{dateStyle:'long',timeStyle:'medium',timeZone:'Europe/Paris'}).format(new Date(v.replace(' ','T').slice(0,23)+'Z'));
    const alertBox='<p role="alert"></p>';
    const action=(text,attrs='')=>'<button type="button" '+attrs+'>'+h(text)+'</button>';
    const options=(rows,value,label)=>rows.map(r=>'<option value="'+h(value(r))+'">'+h(label(r))+'</option>').join('');
    const box=content=>'<section class="mt-box">'+content+'</section>';
    const head=(title,desc,logo='')=>'<header class="mt-head">'+(logo?'<img alt="" src="'+h(mtWeb.logo(logo))+'">':'')+'<h1>'+h(title)+'</h1>'+h(desc)+'</header>';
    async function request(url,{secret,body,atelier=false}={}) {
        const headers={};
        if(secret)headers.Authorization='Bearer '+secret;
        if(atelier)headers['X-Atelier']='1';
        if(body)headers['Content-Type']='application/json';
        let response, data;
        try {
            response=await mtWeb.request(url,{headers,method:body?'POST':'GET',body:body?JSON.stringify(body):undefined,cache:'no-store'});
            data=await response.json();
        } catch {
            const error=new Error('Connexion interrompue.');
            error.status=response?.status||0;throw error;
        }
        if(!response.ok){const e=new Error(data.erreur||'Lecture indisponible.');e.status=response.status;e.reste=Number(data.reste||response.headers.get('Retry-After'))||0;throw e}
        return data;
    }
    function failure(root,e){root.innerHTML=box('<p role="alert">'+h(e.message)+'</p>'+action('Réessayer'));root.querySelector('button').onclick=()=>location.reload()}
    async function publicApp(root,id){
        const path='/api/public/applications/'+encodeURIComponent(id);
        const app=await request(path);
        if(!root.isConnected)return;
        if(typeof mtWeb!=='undefined')await mtWeb.activityNotice(root,app);
        if(root.isConnected)renderSupport(root,app,path,request);
    }
    function listHash(params){return '#tickets/filtre?'+params.toString()}
    async function list(root,params){
        const activity=params.get('activite')||'',app=params.get('application')||'';
        const [activities,apps,data]=await Promise.all([request('/api/activites'),activity?request('/api/activites/'+encodeURIComponent(activity)+'/applications'):[],request('/api/atelier/tickets?'+params,{atelier:true})]);
        if(!root.isConnected)return;
        root.innerHTML=head('Tickets',data.total+' ticket'+(data.total===1?'':'s'))+box('<div class="mt-filters"><label>Activité<select name="activite" aria-label="Activité"><option value="">Toutes les activités</option>'+options(activities,x=>x.id,x=>x.nom)+'</select></label>'
            +'<label>Application<select name="application" aria-label="Application" '+(!activity?'disabled':'')+'><option value="">Toutes les applications</option>'+options(apps,x=>x.id,x=>x.nom)+'</select></label></div>')
            +box(data.tickets.length?'<div class="mt-table"><table><thead><tr>'+['Ticket','Application','Publication','Reçu le','Dernière activité','Traitement'].map(s=>'<th>'+s+'</th>').join('')+'</tr></thead><tbody>'
            +data.tickets.map(t=>'<tr><td><a href="#dossier/'+t.id+'?'+h(params)+'">#'+t.id+' · '+h(t.objet)+'</a></td><td>'+h(t.application)+'</td><td>'+h(t.plateforme+' · '+t.version)+'</td><td>'+date(t.depose_le)+'</td><td>'+date(t.derniere_activite)+'</td><td>'+labels[t.traitement]+'</td></tr>').join('')+'</tbody></table></div>':'<p>Aucun ticket pour cette sélection.</p>');
        const a=root.querySelector('[name=activite]'),p=root.querySelector('[name=application]');a.value=activity;p.value=app;
        function change(name,value){params.delete('page');if(name==='activite')params.delete('application');if(value)params.set(name,value);else params.delete(name);location.hash=listHash(params)}
        a.onchange=()=>change('activite',a.value);p.onchange=()=>change('application',p.value);
        const current=Number(params.get('page')||1);
        for(const [n,title] of [[current-1,'Précédent'],[current+1,'Suivant']])if(n>=1&&(n-1)*20<data.total){const link=document.createElement('a');const q=new URLSearchParams(params);q.set('page',n);link.href=listHash(q);link.textContent=title;root.append(link,' ')}
    }
    let onReturn;
    window.addEventListener('focus',()=>onReturn?.());
    document.addEventListener('visibilitychange',()=>{if(!document.hidden)onReturn?.()});
    async function thread(root,{secret,id,params},draft='',notice='',accept=()=>true){
        const priv=Boolean(secret),path=priv?'/api/public/suivi':'/api/atelier/tickets/'+encodeURIComponent(id);
        const auth={secret,atelier:!priv};
        const t=await request(path,auth);if(!root.isConnected || !accept(t))return;
        const summary=t.application+' · '+t.plateforme+' · '+t.version;
        if(priv) {
            if(typeof mtWeb!=='undefined')await mtWeb.activityNotice(root,t);
            if(!root.isConnected)return;
            root.classList.remove('mt-ticket');
            root.innerHTML=privateCard(t,draft,notice,date,labels);
            if(typeof mtWeb!=='undefined')mtWeb.inform(root.querySelector('#note-form'),'note');
            root.querySelector('.jump-exchange').onclick=()=>root.querySelector('.atelier-thread li:last-child').scrollIntoView();
            bindPrivateMail(secret,t,t.suivi);
            ticketChat(t.application_id,{id:t.id,type:t.type_ticket==='nouveaute'?1:0});
        } else {
            root.innerHTML='<a href="'+h(listHash(params))+'">‹ Revenir aux tickets</a>'+head(t.objet,'Ticket nº '+t.id+' · '+summary)
                +box('<div>'+labels[t.type_ticket]+' · '+labels[t.traitement]+'</div><div class="mt-meta">Reçu le '+date(t.depose_le)+' · Dernière activité le '+date(t.derniere_activite)+'</div>')
                +(t.reponses?.length?box('<h2>Réponses choisies</h2><dl>'+t.reponses.map(r=>'<dt>'+h(r.question)+'</dt><dd>'+h(r.answer)+'</dd>').join('')+'</dl>'):'')
                +box('<h2>Conversation</h2><ol>'+t.fil.map(m=>{
                    const who=m.auteur==='demandeur'?'Demandeur anonyme':(m.nom_auteur||'Atelier');
                    return '<li class="mt-entry '+(m.auteur==='demandeur'?'':'atelier')+'"><strong>'+h(who)+'</strong> · <time>'+date(m.enregistre_le)+'</time><p>'+h(m.texte??labels[m.geste])+'</p></li>';
                }).join('')+'</ol>')+box('<h2>Répondre</h2><form><label>Votre réponse<textarea required maxlength="6000"></textarea></label><div class="mt-actions"><button class="mt-primary" value="reponse">Répondre</button><button value="repondre_clore">Répondre et clore</button></div></form><div class="mt-actions mt-controls"></div><p role="alert">'+h(notice)+'</p>');
        }
        const form=root.querySelector('form'),area=form.querySelector('textarea');area.value=draft;
        onReturn=()=>{
            if(!form.isConnected || root.inert || area.value)return;
            thread(root,{secret,id,params},'','',fresh=>form.isConnected && !root.inert && !area.value && fresh.dernier_numero!==t.dernier_numero)
                .catch(()=>{}); // Le fil déjà affiché reste lisible hors connexion.
        };
        const buttons=priv?(t.type_ticket!=='dysfonctionnement'?[]:t.dernier_retour==='retabli'?['revenu']:['retabli',...(t.dernier_retour==='revenu'?[]:['persistant'])]):[t.traitement==='clos'?'rouvrir':'clore'];
        for(const k of buttons){const btn=document.createElement('button');btn.textContent=labels[k];btn.disabled=k===t.dernier_retour;btn.onclick=()=>send(k,false);root.querySelector('.mt-controls').append(btn)}
        const refresh=(text,msg)=>thread(root,{secret,id,params},text,msg);
        async function send(geste,withText){
            if(root.inert)return;root.inert=true;
            try{
                await request(path,{...auth,body:{rang:t.dernier_numero,geste,...(withText?{texte:area.value}:{})}});
                await refresh(withText?'':area.value,'');
            }catch(err){
                const msg=root.querySelector('[role=alert]');msg.textContent=err.message;
                if(err.status===409){try{await refresh(area.value,err.message)}catch{msg.textContent='Relecture indisponible. Votre brouillon est conservé.'}}
            }finally{root.inert=false}
        }
        form.onsubmit=e=>{e.preventDefault();send(e.submitter?.value||(priv?'precision':'reponse'),true)};
    }
    function workshop(root,key,arg){
        const [id,query='']=(arg||'').split('?');const params=new URLSearchParams(query);
        (key==='dossier'?thread(root,{id,params}):list(root,params)).catch(e=>failure(root,e));
    }
    function publicPage(){
        if(!MT_API){const main=document.querySelector('#mt-public');if(main)main.innerHTML='<article class="client-card"><header><h1>Assistance</h1></header><section class="client-fields"><p>Le support attend le raccordement de l’API OVH.</p></section></article>';return;}
        const main=document.querySelector('#mt-public');if(!main)return;
        if(typeof mtWeb!=='undefined')mtWeb.selectNotice();
        const root=document.createElement('div');main.replaceChildren(root);
        const action=/^#([a-z]+)\/([a-f0-9]{64})$/.exec(location.hash);
        if(action&&usagesGestion.includes(action[1])){
            mtWeb.manage(root,action[1],action[2],request).catch(e=>{if(root.isConnected)failure(root,e)});
            return;
        }
        const match=/^#suivi\/([a-f0-9]{64})$/.exec(location.hash);
        root.classList.toggle('mt-ticket',!!match);
        if(location.hash && !match){carteGestion(root,{usage:location.hash.slice(1).split('/')[0],mode:'expired'});return}
        const app=new URLSearchParams(location.search).get('app');
        if(!match&&!/^[1-9]\d*$/.test(app||'')){
            finGestion(root,!location.search);return;
        }
        (match?thread(root,{secret:match[1]}):publicApp(root,app))
            .catch(e=>typeof mtWeb!=='undefined'?mtWeb.unavailable(root,match?'suivi':'application',e,publicPage):failure(root,e));
    }
    window.addEventListener('DOMContentLoaded',publicPage);window.addEventListener('hashchange',publicPage);
    window.addEventListener('pageshow',e=>{if(e.persisted)publicPage()});
    return {workshop,request};
})();

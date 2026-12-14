'use strict';
const mtWeb=(()=>{
    const support=new URL('support.html',location.href);
    const key='my-online-tickets:atelier';
    function endpoint(){
        if (!MT_API) throw new Error('Le support attend le raccordement de l’API OVH.');
        const url=new URL(MT_API);
        if (url.protocol!=='https:'||url.search||url.hash||url.username||url.password) throw new Error('Adresse HTTPS de l’API invalide.');
        return url.href.replace(/\/$/,'');
    }
    function logo(reference){
        return /^logos\/uploads\/[a-f0-9]{32}\.(?:png|jpeg|webp)$/.test(reference)?endpoint()+'/'+reference:'';
    }
    async function request(path,options={}){
        if (!path.startsWith('/api/')) throw new Error('Route API inconnue.');
        const headers=new Headers(options.headers);
        const stored=sessionStorage.getItem(key);
        const manager=!path.startsWith('/api/public/')&&path!=='/api/session';
        if(manager&&stored)headers.set('Authorization','Bearer '+stored);
        const response=await fetch(endpoint()+path,{...options,headers,cache:'no-store',credentials:'omit',referrerPolicy:'no-referrer',redirect:'error'});
        if(manager&&stored&&response.status===401){sessionStorage.removeItem(key);location.reload();}
        return response;
    }
    async function session(){
        if(sessionStorage.getItem(key))return;
        document.body.classList.add('public-page');
        const view=document.getElementById('view');
        view.innerHTML='<article class="client-card"><header><h1>Mon atelier</h1></header><form class="client-fields"><h2>Connexion</h2><label>Identifiant<input name="login" autocomplete="username" required></label><label>Mot de passe<input name="password" type="password" autocomplete="current-password" required></label><p role="status"></p><button class="primary">Se connecter</button></form></article>';
        const form=view.querySelector('form'),status=form.querySelector('[role=status]');
        if(!MT_API){status.textContent='L’atelier attend le raccordement de l’API OVH.';form.querySelector('button').disabled=true;}
        await new Promise(resolve=>{form.onsubmit=async e=>{
            e.preventDefault();form.inert=true;
            try {
                const response=await request('/api/session',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify(Object.fromEntries(new FormData(form)))});
                const data=await response.json();if(!response.ok)throw new Error(data.erreur||'Connexion refusée.');
                sessionStorage.setItem(key,data.session);form.reset();resolve();
            }catch(error){status.textContent=error.message;}finally{form.inert=false;}
        };});
    }
    async function logout(){
        try{await request('/api/deconnexion',{method:'POST'});}finally{sessionStorage.removeItem(key);location.replace(new URL('./',location.href));}
    }
    // Une page par activité, sans répertoire de marques dans le front.
    // Les liens sont toujours relatifs au dossier du site Pages.
    let noticePath='';
    const verified=new Set();
    function selectNotice(path='',name='') {
        noticePath=path;
        document.title=name?'Assistance · '+name:'Assistance';
        const nav=document.querySelector('.mt-legal');
        if(!nav)return;
        for(const a of nav.querySelectorAll('a')){
            if(!a.dataset.original)a.dataset.original=a.getAttribute('href');
            const original=a.dataset.original;
            const section=original.includes('#droits')?'droits':
                original.startsWith('mentions-legales')?'mentions-legales':'confidentialite';
            a.setAttribute('href',path?path+'#'+section:original);
        }
    }
    async function activityNotice(root,record) {
        let activity=record.activite;
        if(!activity && /^[1-9][0-9]*$/.test(String(record.application_id))){
            // Le fil MT-017 ne renvoie que l’identifiant d’application.
            // La lecture publique ne reçoit jamais le jeton du ticket.
            try {
                const r=await request('/api/public/applications/'+record.application_id,{signal:AbortSignal.timeout(4000)});
                if(r.ok){
                    const app=await r.json();
                    if(String(app.id)===String(record.application_id))activity=app.activite;
                }
            }catch{ /* Le fil reste accessible en cas de panne du catalogue. */ }
        }
        if(!root.isConnected)return;
        const name=typeof activity==='string'?activity.trim():'';
        const slug=name.toLowerCase();
        if(!/^[a-z][a-z0-9-]{0,62}$/.test(slug))return;
        const path=slug+'/index.html';
        if(!verified.has(path)){
            try{
                const r=await fetch(new URL(path,support),{method:'HEAD',credentials:'omit',
                    redirect:'error',referrerPolicy:'no-referrer',signal:AbortSignal.timeout(3500)});
                if(!r.ok||!r.headers.get('Content-Type')?.toLowerCase().includes('text/html'))return;
                verified.add(path);
            }catch{return}
        }
        if(root.isConnected)selectNotice(path,name);
    }
    function inform(container,context) {
        const messages = {
            ticket: 'David Subileau (EI) utilise ta demande pour assurer le support et améliorer ses applications. E-mail facultatif. Évite les données sensibles. Conservation jusqu’à 12 mois après le dernier échange utile.',
            note: 'Ta précision rejoint le fil privé. Évite les données sensibles. Le dossier est conservé jusqu’à 12 mois après le dernier échange utile.',
            mail: 'Seul ce ticket est concerné. En confirmant, tu acceptes ses notifications. Tu peux les arrêter dans le fil à tout moment. Sans confirmation, ta demande est supprimée sous 48 h. Suivi limité à 12 mois après le dernier échange utile.',
            manage: 'Garde ton lien privé. Il permet aussi de gérer le suivi. L’arrêt des notifications conserve le lien et peut laisser ton adresse visible dans le fil.'
        };
        const notice=document.createElement('p');
        notice.className='mt-notice';
        const link=document.createElement('a');
        link.target='_blank';
        link.rel='noopener noreferrer';
        link.href=(noticePath||'confidentialite.html')+(context==='manage'?'#droits':context==='mail'?'#suivi':'#ticket');
        link.textContent=context==='manage'?'Faire effacer mon adresse':'Confidentialité et droits';
        notice.append(messages[context]+' ',link);
        const send=container.querySelector('button.primary');
        if (context==='ticket' && send) send.before(notice);
        else container.prepend(notice);
    }
    function confirmAddress(root,submit) {
        root.innerHTML='<article class="client-card"><header><h1>Confirmer le suivi</h1></header><section class="client-fields"><h2>Confirmer mon adresse</h2><p>Je souhaite recevoir par e-mail les réponses à ce ticket. Je peux arrêter les notifications depuis mon lien privé à tout moment.</p><button class="primary" type="button">Activer le suivi de ce ticket</button><p role="status"></p></section></article>';
        const button=root.querySelector('button'), status=root.querySelector('[role=status]');
        button.onclick=async()=>{
            if(button.disabled || !root.isConnected)return;
            button.disabled=true;
            try {
                await submit();
                if(!root.isConnected)return;
                root.querySelector('section').innerHTML='<h2>Adresse confirmée</h2><p>Le suivi est activé pour ce ticket. Tu peux fermer cet onglet et retrouver le fil avec le lien privé que tu as reçu au dépôt.</p>';
                history.replaceState(null,'',location.pathname+location.search);
            } catch(error) {
                status.textContent=error.message+' Si nécessaire, demande un nouveau lien depuis ton ticket.';
                button.disabled=false;
            }
        };
    }
    return {request,session,logout,logo,support,selectNotice,activityNotice,inform,confirmAddress};
})();

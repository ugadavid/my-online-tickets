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
        if(manager&&stored&&response.status===401){
            sessionStorage.removeItem(key);
            sessionStorage.setItem('mt-session-expiree','1');location.reload();
        }
        return response;
    }
    async function session(){
        if(location.search||location.hash.startsWith('#contacts/')&&!/^#contacts\/[a-f0-9]{32}$/.test(location.hash))
            history.replaceState(null,'',location.pathname+(location.hash.startsWith('#contacts')?'#contacts':location.hash));
        if(sessionStorage.getItem(key))return;
        document.body.classList.add('public-page');
        const view=document.getElementById('view');
        view.innerHTML='<article class="client-card"><header><h1>Mon atelier</h1></header><form class="client-fields"><h2>Connexion</h2><label>Identifiant<input name="login" autocomplete="username" required></label><label>Mot de passe<input name="password" type="password" autocomplete="current-password" required></label><p role="status"></p><button class="primary">Se connecter</button></form></article>';
        const form=view.querySelector('form'),status=form.querySelector('[role=status]');
        if(sessionStorage.getItem('mt-session-expiree')){
            sessionStorage.removeItem('mt-session-expiree');
            status.textContent='Session expirée. Reconnecte-toi à l’Atelier.';
        }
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
    let current=null;
    function selectNotice(profile=null) {
        current=profile;
        document.title=profile?.activite?'Assistance · '+profile.activite:'Assistance';
        const nav=document.querySelector('.mt-legal');
        if(!nav)return;
        for(const link of nav.querySelectorAll('a')){
            if(!link.dataset.original)link.dataset.original=link.getAttribute('href');
            const original=link.dataset.original;
            const key=original.includes('#droits')?'droits':original.startsWith('mentions-legales')?'mentions':'confidentialite';
            link.href=profile?.[key]||original;
        }
    }
    function activityNotice(root,record){
        if(root.isConnected)selectNotice(record);
    }
    function inform(container,context){
        const notice=document.createElement('p');
        notice.className='mt-notice';
        const link=document.createElement('a');
        link.target='_blank';link.rel='noopener noreferrer';
        link.href=(current?.confidentialite||'confidentialite.html').split('#')[0]+'#ticket';
        link.textContent='Confidentialité et droits';
        notice.append('L’éditeur utilise ton message pour le support et l’amélioration de l’application. Évite les données sensibles. Adresse facultative. Conservation jusqu’à 12 mois après le dernier échange utile. ',link);
        container.prepend(notice);
    }
    function unavailable(root,usage,error,again){
        if(!root.isConnected)return;
        selectNotice();
        const final=[400,401,403,404,410,422].includes(error.status);
        carteGestion(root,{usage,mode:final?(usage==='application'?'sansLien':'expired'):'offline',reload:again});
    }
    async function manage(root,usage,secret,api){
        const path='/api/public/'+usage;
        const reload=()=>manage(root,usage,secret,api);
        const failure=error=>unavailable(root,usage,error,reload);
        selectNotice();
        carteGestion(root,{usage,mode:'loading'});
        try{
            const profile=await api(path,{secret});
            if(!root.isConnected)return;
            selectNotice(profile);
            const view={usage,profile,logo:logo(profile.logo_activite)};
            carteGestion(root,{...view,validate:async()=>{
                try{
                    const result=await api(path,{secret,body:{}});
                    if(!root.isConnected)return;
                    // Cette entrée d’historique ne conserve que le geste terminé.
                    history.replaceState({mtSucces:usage},'',location.pathname);
                    const link=result.nouveau?support.href+'#suivi/'+result.nouveau:null;
                    carteGestion(root,{...view,mode:'done',link});
                }catch(e){failure(e)}
            }});
        }catch(e){failure(e)}
    }
    return {request,session,logout,logo,support,selectNotice,activityNotice,inform,manage,unavailable};
})();

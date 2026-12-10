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
    return {request,session,logout,logo,support};
})();

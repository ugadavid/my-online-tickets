// Le catalogue en mémoire fournit le titre de la fiche entre les deux clics.
// Une ouverture directe de la fiche recharge le catalogue depuis l’API.
let activityCatalog = [];

async function readActivityRows(url) {
    const response = await mtWeb.request(url, {cache: 'no-store'});
    if (!response.ok) throw new Error('Lecture indisponible');
    return response.json();
}

function quantity(value, label) {
    return value + ' ' + label + (value > 1 ? 's' : '');
}

function activityCards(activities) {
    const cards = activities.map((activity, index) => {
        const color = pigments[index % pigments.length];
        return `<a class="activity-card" style="--accent:${color}" href="#activite/${Number(activity.id)}">
            <span class="logo-tools">${logoSlot(activity)}</span>
            <small>${quantity(activity.nombre_applications, 'application')}</small>
            <h2>${esc(activity.nom)}</h2>
            <span>${quantity(activity.points_par_application, 'point')} par application</span>
        </a>`;
    });
    return hero('Activités', 'Les activités du parc et les points attribués à leurs applications.')
        + '<div class="bar foot"><h2>Mes activités</h2><button class="create-activity">Créer une activité</button></div>'
        + (cards.length ? '<div class="activity-grid">' + cards.join('') + '</div>' : panel('Aucune activité.'));
}

async function loadActivities(target, id) {
    const back = '<p><a href="#activites">Toutes les activités</a></p>';
    target.textContent = 'Chargement…';
    try {
        if (id === null || !activityCatalog.some(a => String(a.id) === id)) {
            const activities = await readActivityRows('/api/activites');
            if (!target.isConnected) return;
            activityCatalog = activities;
        }
        if (id === null) {
            target.innerHTML = activityCards(activityCatalog);
            target.querySelector('.create-activity').onclick = () => editRecord('activite');
            target.querySelectorAll('.activity-card .logo-initial').forEach((slot, index) => {
                const activity = activityCatalog[index];
                showLogo(slot, activity.logo_ref, activity.nom);
            });
            return;
        }
        const activity = activityCatalog.find(a => String(a.id) === id);
        if (!activity) {
            target.innerHTML = panel('Activité introuvable.') + back;
            return;
        }
        const apps = await readActivityRows('/api/activites/' + activity.id + '/applications');
        if (!target.isConnected) return;
        const periodChoice='<select id="period" aria-label="Période des tickets">'+periods.map((label,i)=>opt(i,label,period)).join('')+'</select>';
        const rows=apps.map(row=>data[row.id]).filter(Boolean).map(a=>{
         const index=data.indexOf(a),[problems,ideas]=a.types||[0,0],base='#tickets/'+index+'/periode/'+period;
         function counter(n,label,kind,css){
          const url=base+(kind===null?'':'/type/'+kind);
          const title=n+' '+label+' · '+a.name+' · '+periods[period];
          return '<td><a class="activity-count '+css+'" href="'+url+'" aria-label="'+esc(title)+'" title="'+esc(title)+'">'+fmt(n)+'</a></td>'
         }
         return '<tr><td>'+appLink(a)+'</td><td>'+esc(support(a))+'</td>'+counter(problems+ideas,'tickets',null,'')+counter(problems,'signalements de dysfonctionnement',0,'problem-count')+counter(ideas,'demandes de nouveauté',1,'idea-count')+'<td>'+fmt(a.downloads)+'</td><td>'+points(a)+' pts</td></tr>'
        }).join('');
        target.innerHTML = hero(activity.nom, quantity(apps.length, 'application') + ' dans le parc')
            + panel('<div class="bar"><h2>Applications</h2>'+periodChoice+'<button class="create-app">Ajouter une application</button></div>' + (rows ? table(['Application','SAV','Total tickets','Dysfonctionnements','Nouveautés','Téléchargements','Score total'], rows) : '<p>Aucune application rattachée pour le moment.</p>'))
            + panel('<div class="bar"><h2>Priorité de l’activité</h2><button class="edit-record">Modifier l’activité</button></div><p>' + quantity(activity.points_par_application, 'point') + ' par application</p>')
            + panel('<h2>Logo de ' + esc(activity.nom) + '</h2><div class="logo-tools">' + logoSlot(activity) + '<button class="edit-logo">Modifier le logo</button></div>')
            + back;
        setupTables(target);
        if(!activity.envoi_autorise)target.querySelector('.edit-record').closest('div').insertAdjacentHTML('afterend',
            activity.editeur?'<p role="status">Envois suspendus. Vérifie l’identité du support et son autorisation côté hébergement.</p>':'<p role="status">Envois suspendus. Renseigne la dénomination de l’éditeur avec la mention EI dans la configuration privée.</p>');
        showLogo(target.querySelector('.logo-initial'), activity.logo_ref, activity.nom);
        target.querySelector('.create-app').onclick = () => editRecord('application', {}, activity.id);
        target.querySelector('.edit-record').onclick = target.querySelector('.edit-logo').onclick = () => editRecord('activite', activity);
    } catch {
        if (!target.isConnected) return;
        target.innerHTML = panel('<p role="alert">Lecture indisponible.</p><button type="button">Réessayer</button>')
            + (id === null ? '' : back);
        target.querySelector('button').onclick = () => loadActivities(target, id);
    }
}

// La provenance voyage dans le fragment avec la fiche et ses éditeurs.
// Une ouverture directe conserve le retour historique vers l’activité parente.
function applicationOrigin(argument) {
    return new URLSearchParams((argument || '').split('?')[1]).get('depuis')==='parc' ? '?depuis=parc' : '';
}

function connectedApplication(app, config, origin) {
    const back=origin?'<a class="activity-back" href="#parc">‹ Retour au parc applicatif</a>'
        :'<a class="activity-back" href="#activite/'+app.activite_id+'">‹ Retour à '+esc(app.activite_nom)+'</a>';
    const details=infoRead(appFields,{description:app.presentation,url:app.url_application,notes:app.notes_personnelles});
    const info=panel('<div class="bar"><h2>Informations de l’application</h2><button class="edit-record">Modifier les informations</button></div>'+details);
    const logo=panel('<h2>Logo de '+esc(app.nom)+'</h2><div class="logo-tools">'+logoSlot(app)+'<button class="edit-logo">Modifier le logo</button></div>');
    const priority=panel('<div class="bar"><h2>Priorité</h2><button class="edit-priority">'+(app.attention_manuelle?'Retirer l’attention manuelle':'Signaler une attention particulière')+'</button></div><p>'+esc(app.activite_nom)+' · '+quantity(app.points_par_application,'point')+' par application</p><p>'+fmt(app.telechargements_cumules)+' téléchargements cumulés</p><p role="alert"></p>');
    let overview='',page='';
    if(config) {
        const pub=config.publications[0];
        const query=new URLSearchParams({app:app.id,type:'0',os:pub?.plateforme||'',version:pub?.version||''});
        const link=mtWeb.support.href+'?'+query;
        page=ticketPagePanel(app.nom,config.page.welcome,'#regler-page/'+app.id+origin,'#regler-parcours/'+app.id+origin,link);
        if(config.contact)page+=panel('<h2>Identité du support</h2><p>'+esc(config.activite)+' · '+esc(config.contact)+'</p><a href="#activite/'+app.activite_id+'">Modifier l’activité</a>');
        overview=appTicketOverview(app.id);
    }
    const platforms=[...new Set(config?.publications.map(p=>p.plateforme)||[])];
    return back+applicationSheet(app.nom,[app.activite_nom,...platforms].join(' · '),overview,info+logo+page+priority+'<div class="support-panels"></div>');
}

async function loadApplication(target, argument) {
    const id=argument.split('?')[0],origin=applicationOrigin(argument);
    const back=origin?'<p><a href="#parc">Retour au parc applicatif</a></p>':'<p><a href="#activites">Toutes les activités</a></p>';
    target.textContent='Chargement…';
    try {
        const response=await mtWeb.request('/api/applications/'+encodeURIComponent(id),{cache:'no-store'});
        if(!target.isConnected)return;
        if(response.status===404 || response.status===400) {
            target.innerHTML=panel(response.status===404?'Application introuvable.':'Identifiant invalide.')+back;
            return;
        }
        if(!response.ok)throw new Error('Lecture indisponible');
        const app=await response.json();
        const config=await ticketUI.request('/api/atelier/tickets/reglages/'+app.id,{atelier:true});
        if(!target.isConnected)return;
        target.innerHTML=connectedApplication(app,config,origin);
        loadSupport(target.querySelector('.support-panels'),'application',app.id,{origin});
        showLogo(target.querySelector('.logo-initial'),app.logo_ref,app.nom);
        for(const button of target.querySelectorAll('.edit-record,.edit-logo'))button.onclick=()=>editRecord('application',app);
        const watch=target.querySelector('.edit-priority');
        watch.onclick=async()=>{
            watch.disabled=true;
            try {
                const response=await mtWeb.request('/api/applications/'+app.id,{method:'POST',headers:{'X-Atelier':'1'},
                    body:new URLSearchParams({attention_manuelle:app.attention_manuelle?'0':'1'})});
                if(!response.ok)throw new Error();
                if(target.isConnected)await loadApplication(target,argument);
            } catch {
                watch.closest('.panel').querySelector('[role=alert]').textContent='Modification indisponible. Réessayez.';
                watch.disabled=false;
            }
        };
    } catch {
        if(!target.isConnected)return;
        target.innerHTML=panel('<p role="alert">Lecture indisponible.</p><button>Réessayer</button>')+back;
        target.querySelector('button').onclick=()=>loadApplication(target,argument);
    }
}

async function loadConnectedEditor(target, route, argument) {
    const id=argument.split('?')[0],origin=applicationOrigin(argument);
    try {
        const config=await ticketUI.request('/api/atelier/tickets/reglages/'+encodeURIComponent(id),{atelier:true});
        if(!target.isConnected)return;
        const slot='db-'+config.id;
        data[slot]={name:config.nom,connected:config,origin};
        const flow=route==='regler-parcours';
        target.innerHTML=flow?flowEditor(slot):pageEditor(slot);
        const form=target.querySelector('form');
        form.querySelector('a').href='#application/'+config.id+origin;
        if(flow)editFlow(slot);
        else form.onsubmit=e=>{
            e.preventDefault();
            saveConnectedSetting(slot,'page',Object.fromEntries(new FormData(form)),form);
        };
    } catch(error){target.textContent=error.message}
}
async function saveConnectedSetting(slot,rubrique,contenu,form) {
    if(form.inert)return;
    const id=data[slot].connected.id;
    form.inert=true;
    try {
        await ticketUI.request('/api/atelier/tickets/reglages/'+id,{atelier:true,body:{rubrique,contenu}});
        if(form.isConnected)location.hash='application/'+id+data[slot].origin;
    } catch(error) {
        const status=form.querySelector('[role=status]')||form.appendChild(document.createElement('p'));
        status.setAttribute('role','status');
        status.textContent=error.message;
    } finally {form.inert=false}
}

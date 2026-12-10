function supportDateField(label, key, iso, required = false) {
    const id = 'sav-date-' + key;
    return '<div class="sav-date"><label for="' + id + '">' + esc(label) + '</label><div class="sav-date-controls">'
        + '<input id="' + id + '" name="' + key + '" type="text" placeholder="JJ/MM/AAAA" maxlength="10"'
        + (required ? ' required' : '') + ' value="' + (iso ? esc(frDate(iso)) : '') + '">'
        + '<button type="button" aria-label="Calendrier · ' + esc(label) + '">📅</button>'
        + '<input type="date" tabindex="-1" aria-hidden="true" value="' + esc(iso || '') + '"></div></div>';
}

function bindSupportDates(container) {
    for (const control of container.querySelectorAll('.sav-date-controls')) {
        const text = control.querySelector('input[type=text]');
        const picker = control.querySelector('input[type=date]');
        const sync = () => {
            const parts = /^(\d{2})\/(\d{2})\/([1-9]\d{3})$/.exec(text.value);
            picker.value = parts ? parts[3] + '-' + parts[2] + '-' + parts[1] : '';
            text.setCustomValidity(text.value && !picker.value ? 'Saisir une date valide au format JJ/MM/AAAA.' : '');
        };
        text.addEventListener('input', sync);
        control.querySelector('button').onclick = () => picker.showPicker();
        picker.onchange = () => {
            text.value = picker.value ? frDate(picker.value) : '';
            text.dispatchEvent(new Event('input', {bubbles:true}));
            text.dispatchEvent(new Event('change', {bubbles:true}));
        };
    }
}

function savScope(platform, series) {
    if (platform && series) return platform + ' · série ' + series;
    if (platform) return 'Plateforme · ' + platform;
    if (series) return 'Série · ' + series;
    return 'Par défaut · application entière';
}

function savPeriod(policy) {
    return 'Du ' + frDate(policy.debut) + (policy.fin ? ' au ' + frDate(policy.fin) + ' inclus' : ' · sans fin prévue');
}

function savSummary(pub) {
    if (!pub.engagement_id) return '<span>Aucun engagement applicable à cette date.</span>';
    return '<strong>' + esc(pub.niveau) + '</strong> · ' + esc(savScope(pub.sav_plateforme, pub.sav_serie))
        + (pub.promesse ? '<p>' + esc(pub.promesse) + '</p>' : '')
        + '<small>' + esc(savPeriod(pub)) + '</small>';
}

function savHistory(rows, archive, appRoute = 'application') {
    if (!rows.length) return archive ? 'Aucun engagement échu.' : 'Aucun engagement renseigné.';
    const heads = [...(archive ? ['Application'] : []), 'Périmètre', 'Niveau', 'Promesse', 'Prise d’effet', 'Fin incluse'];
    if (!archive) heads.push('');
    return table(heads, rows.map(e => '<tr>' + (archive ? '<td><a href="#'+appRoute+'/' + e.application_id + '">' + esc(e.application_nom) + '</a></td>' : '')
        + [savScope(e.plateforme,e.serie),e.niveau,e.promesse || '—',frDate(e.debut),e.fin ? frDate(e.fin) : '—'].map(v=>'<td>'+esc(v)+'</td>').join('')
        + (archive ? '' : '<td><button data-policy="' + e.id + '">Modifier</button></td>') + '</tr>').join(''));
}

async function loadSupport(target, page, id, source = {}) {
    const read = source.read || readActivityRows;
    const appRoute = source.appRoute || 'application';
    const releaseRoute = source.releaseRoute || 'sortie';
    const origin=source.origin || '';
    const dayKey = source.dayKey || 'mt-support-day';
    const edit = (kind,app,record,choices,done) => supportForm(kind,app,record,choices,done,source.persist,source.platforms?.(app));
    const day = sessionStorage.getItem(dayKey) || today();
    const query = '?date=' + encodeURIComponent(day);
    const dateField = supportDateField('SAV au','evaluation',day,true);
    const reload = () => loadSupport(target,page,id,source);
    target.textContent = 'Chargement…';
    try {
        if (page === 'archives') {
            const rows = await read('/api/archives' + query);
            if (!target.isConnected) return;
            target.innerHTML = hero('Archives','Engagements de support arrivés à échéance.')
                + panel('<div class="bar"><h2>Engagements échus</h2>' + dateField + '</div>' + savHistory(rows,true,appRoute));
            if(source.archivePublications){
                const pubs=data.filter(Boolean).flatMap(app=>app.pub.filter(p=>p.date<=day).map(p=>({...p,nom:app.name}))).sort((a,b)=>b.date.localeCompare(a.date)||b.id-a.id);
                target.insertAdjacentHTML('beforeend',panel('<h2>Publications</h2>'+table(['Application','Plateforme','Version','Publiée le'],pubs.map(p=>'<tr><td>'+esc(p.nom)+'</td><td>'+esc(p.os)+'</td><td><a href="#sortie/'+p.id+'">'+esc(p.version)+'</a></td><td>'+frDate(p.date)+'</td></tr>').join(''))));
            }
        } else if (page === 'sortie') {
            const pub = await read('/api/publications/' + encodeURIComponent(id) + query);
            if (!target.isConnected) return;
            target.innerHTML = hero(pub.application_nom + ' · ' + pub.version,
                pub.plateforme + ' · ' + frDate(pub.publiee_le) + (pub.serie ? ' · Série ' + pub.serie : ''))
                + panel('<div class="bar"><h2>Détails de la publication</h2><button class="edit-release">Modifier les détails</button></div>'
                    + infoRead(releaseFields,{summary:pub.resume,changes:pub.changements,url:pub.url_publication,notes:pub.notes})+'<span role="alert"></span>')
                + panel('<div class="bar"><h2>Support applicable</h2>' + dateField + '</div>' + savSummary(pub))
                + '<p><a href="#'+appRoute+'/' + pub.application_id + origin + '">Retour à ' + esc(pub.application_nom) + '</a></p>';
            target.querySelector('.edit-release').onclick = async () => {
                try {
                    const choices = await read('/api/applications/'+pub.application_id+'/publications'+query);
                    if (target.isConnected) edit('publication',pub.application_id,pub,choices,()=>{location.hash=appRoute+'/'+pub.application_id+origin});
                } catch { target.querySelector('[role=alert]').textContent='Lecture indisponible. Réessayez.'; }
            };
        } else {
            const base = '/api/applications/' + id;
            const [pubs, policies] = await Promise.all([read(base+'/publications'+query),read(base+'/engagements')]);
            if (!target.isConnected) return;
            const latestDefault = policies.find(e=>!e.plateforme && !e.serie && e.debut<=day);
            const current = latestDefault && (!latestDefault.fin || latestDefault.fin>=day) ? latestDefault : null;
            target.innerHTML = panel('<div class="bar"><h2>Engagements de support</h2><button class="new-policy">Définir un engagement</button></div>'
                + '<p>Par défaut · <strong>' + esc(current?.niveau || source.initialLevel?.(id) || 'Aucun engagement applicable') + '</strong></p>'
                + '<details><summary>Historique des engagements (' + policies.length + ')</summary>' + savHistory(policies,false) + '</details>')
                + panel('<div class="bar"><h2>Publications</h2>' + dateField + '<button class="new-release">Ajouter une publication</button></div>'
                    + (pubs.length ? table(['Plateforme','Version','Série','Publiée le','Support applicable',''],pubs.map(p=>'<tr><td>'+esc(p.plateforme)
                        +'</td><td><a class="release-link" href="#'+releaseRoute+'/'+p.id+origin+'">'+esc(p.version)+'</a></td><td>'+esc(p.serie || '—')
                        +'</td><td>'+frDate(p.publiee_le)+'</td><td>'+savSummary(p)+'</td><td><button data-release="'+p.id+'">Modifier</button></td></tr>').join('')) : '<p>Aucune publication enregistrée.</p>'))
                + '<p><a href="#archives">Archives des engagements</a></p>';
            target.querySelector('.new-release').onclick = () => edit('publication',id,{},pubs,reload);
            target.querySelector('.new-policy').onclick = () => edit('engagement',id,{},pubs,reload);
            target.querySelectorAll('[data-release]').forEach(button => {
                button.onclick = () => edit('publication',id,pubs.find(p=>String(p.id)===button.dataset.release),pubs,reload);
            });
            target.querySelectorAll('[data-policy]').forEach(button => {
                button.onclick = () => edit('engagement',id,policies.find(e=>String(e.id)===button.dataset.policy),pubs,reload);
            });
        }
        setupTables(target);
        bindSupportDates(target);
        target.querySelector('[name=evaluation]').onkeydown = event => {
            if (event.key === 'Enter') event.target.blur();
        };
        target.querySelector('[name=evaluation]').onchange = e => {
            if (!e.target.reportValidity()) return;
            const iso = e.target.parentNode.querySelector('[type=date]').value;
            if (iso === today()) sessionStorage.removeItem(dayKey);
            else sessionStorage.setItem(dayKey,iso);
            reload();
        };
    } catch {
        if (!target.isConnected) return;
        target.innerHTML = panel('<p role="alert">Lecture indisponible.</p><button>Réessayer</button>');
        target.querySelector('button').onclick = reload;
    }
}

function supportForm(kind, appId, record, releases, saved, persist = writeSupport, platforms) {
    const pub = kind === 'publication';
    const title = pub ? (record.id ? 'Modifier la publication' : 'Ajouter une publication') : record.id ? 'Modifier l’engagement' : 'Définir un engagement';
    const dialog = document.createElement('dialog');
    dialog.setAttribute('aria-labelledby','support-title');
    const input = (label,key,attrs='',value=record[key] || '') => field(label,'<input name="'+key+'" '+attrs+' value="'+esc(value)+'">');
    const area = (label,key) => field(label,'<textarea rows="2" name="'+key+'">'+esc(record[key] || '')+'</textarea>');
    const suggestions = (key) => '<datalist id="suggest-'+key+'">'+[...new Set(releases.map(p=>p[key]).filter(Boolean))]
        .map(v=>'<option value="'+esc(v)+'"></option>').join('')+'</datalist>';
    const scopeSelect = (label,key,all) => {
        const values = [...new Set([...releases.map(p=>p[key]),record[key],...(key==='plateforme' ? platforms || [] : [])].filter(Boolean))];
        return field(label,'<select aria-label="'+label+'" name="'+key+'">'+(all ? opt('',all,record[key] || '') : '')
            + values.sort(collator.compare).map(v=>opt(v,v,record[key])).join('')+'</select>');
    };
    const platform = record.id || platforms?.length ? scopeSelect('Plateforme','plateforme') :
        input('Plateforme','plateforme','maxlength="80" list="suggest-plateforme" required') + suggestions('plateforme');
    const scope = pub ? platform + input('Série (facultative)','serie','maxlength="80" list="suggest-serie"') + suggestions('serie')
        : scopeSelect('Plateforme','plateforme','Toutes les plateformes') + scopeSelect('Série','serie','Toutes les séries');
    const end = supportDateField('Fin incluse (facultative)','fin',record.fin);
    const fields = pub ? scope + input('Version','version','required maxlength="80"')
        + supportDateField('Publiée le','publiee_le',record.publiee_le || today(),true)
        + area('Résumé de la publication','resume') + area('Nouveautés et correctifs','changements')
        + input('Lien de la publication','url_publication','type="url"') + area('Notes de recette','notes')
        : scope + field('Niveau de support','<select name="niveau">'+supportLevels.map(s=>opt(s,s,record.niveau || 'SAV')).join('')+'</select>')
        + supportDateField('Prise d’effet','debut',record.debut || today(),true) + end + area('Promesse de support','promesse');
    dialog.innerHTML = '<form class="client-fields"><header class="work-head"><button type="button" aria-label="Annuler">×</button><h2 id="support-title">'
        + title + '</h2><button class="primary" aria-label="Enregistrer">✓</button></header>'+fields+'<p role="alert"></p></form>';
    document.body.append(dialog);
    const form=dialog.querySelector('form'), message=form.querySelector('[role=alert]');
    form.addEventListener('input',()=>{message.textContent=''});
    form.querySelector('[aria-label=Annuler]').onclick=()=>dismissPopup(dialog);
    dialog.onclose=()=>dialog.remove();
    bindSupportDates(form);
    form.onsubmit=async event=>{
        event.preventDefault();
        if (dialog.dataset.saving) return;
        const data=new FormData(form);
        for (const text of form.querySelectorAll('.sav-date-controls [type=text]')) {
            data.set(text.name,text.parentNode.querySelector('[type=date]').value);
        }
        if (data.get('fin') && data.get('fin') < (data.get('debut') || record.debut)) {
            message.textContent='La fin précède la prise d’effet.'; return;
        }
        for (const [k,v] of data) {
            if ((form.elements[k].required && !v.trim()) || new TextEncoder().encode(v).length>65535) {
                message.textContent='Champ vide ou trop long.'; return;
            }
        }
        if (data.get('url_publication') && !/^https?:\/\//i.test(data.get('url_publication'))) {message.textContent='URL HTTP ou HTTPS attendue.';return;}
        const collection=pub?'publications':'engagements';

        dialog.dataset.saving='1'; form.inert=true;
        try {
            const error = await persist(collection,appId,record.id,data);
            if (error) { message.textContent=error; return; }
            dialog.close(); saved();
        } catch {message.textContent='Enregistrement indisponible. Réessayez.';}
        finally {delete dialog.dataset.saving;form.inert=false;}
    };
    openPopup(dialog);
}

async function writeSupport(collection, appId, id, fields) {
    const url = '/api/applications/' + appId + '/' + collection + (id ? '/' + id : '');
    const response = await mtWeb.request(url,{method:'POST',headers:{'X-Atelier':'1'},body:fields});
    const result = await response.json();
    return response.ok ? '' : result.erreur;
}

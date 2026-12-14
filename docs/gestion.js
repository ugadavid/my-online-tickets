function logoSlot(record) {
    return '<span class="logo-initial" aria-label="Initiale">' + esc(Array.from(record.nom)[0] || '…') + '</span>';
}

function showLogo(slot, reference, name) {
    if (!reference) return;
    const url=mtWeb.logo(reference);if(!url)return;
    const image = new Image();
    image.alt = 'Logo de ' + name;
    image.className = 'logo-preview';
    image.onload = () => slot.replaceWith(image);
    image.src = url;
}

function editRecord(kind, record = {}, parentId = null) {
    const activity = kind === 'activite';
    const edit = Boolean(record.id);
    const title = edit ? 'Modifier ' + record.nom : activity ? 'Créer une activité' : 'Ajouter une application';
    const dialog = document.createElement('dialog');
    dialog.setAttribute('aria-labelledby', 'record-title');
    const numberField = (key, label) => field(label, `<input name="${key}" type="number" min="0" max="4294967295" step="1" required value="${Number(record[key] || 0)}">`);
    dialog.innerHTML = '<form class="client-fields"><header class="work-head"><button type="button" aria-label="Annuler">×</button>'
        + '<h2 id="record-title">' + esc(title) + '</h2><button class="primary" aria-label="Enregistrer">✓</button></header>'
        + field(activity ? 'Nom de l’activité' : 'Nom de l’application', '<input name="nom" required maxlength="80" value="' + esc(record.nom || '') + '">')
        + (activity ? numberField('points_par_application', 'Points par application') :
            field('Présentation', '<textarea name="presentation">' + esc(record.presentation || '') + '</textarea>')
            + field('Page de l’application', '<input type="url" name="url_application" value="' + esc(record.url_application || '') + '">')
            + field('Notes personnelles', '<textarea name="notes_personnelles">' + esc(record.notes_personnelles || '') + '</textarea>')
            + numberField('telechargements_cumules', 'Téléchargements cumulés')
            + field('Attention manuelle', '<input type="checkbox" name="attention_manuelle"' + (record.attention_manuelle ? ' checked' : '') + '>'))
        + '<fieldset><legend>Logo</legend><div class="logo-tools"><span class="preview"></span>'
        + '<label class="logo-picker">Choisir une image<input name="logo" type="file" accept="image/png,image/jpeg,image/webp"></label>'
        + '<button type="button" class="remove-logo">Retirer le logo</button></div><small>PNG, JPEG ou WebP · 2 Mio maximum</small></fieldset>'
        + '<p role="alert"></p></form>';
    document.body.append(dialog);
    const form = dialog.querySelector('form');
    const identity=activity?supportEditor(form,record.identite,
        data.filter(a=>a?.brand===record.nom).map(a=>a.name),record.envoi_autorise,record.editeur):null;
    const controls = form.elements;
    const preview = form.querySelector('.preview');
    const input = controls.logo;
    const remove = form.querySelector('.remove-logo');
    const message = form.querySelector('[role=alert]');
    let removing = false;
    let previewUrl = '';
    function resetPreview() {
        URL.revokeObjectURL(previewUrl);
        previewUrl = '';
        preview.innerHTML = logoSlot({nom: controls.nom.value});
        if (!removing) showLogo(preview.firstChild, record.logo_ref, record.nom);
        remove.hidden = !record.logo_ref || removing;
    }
    resetPreview();
    input.onchange = () => {
        removing = false;
        resetPreview();
        input.setCustomValidity('');
        const file = input.files[0];
        if (!file) return;
        if (!['image/png','image/jpeg','image/webp'].includes(file.type) || file.size > 2097152) {
            input.setCustomValidity('Choisissez une image PNG, JPEG ou WebP de 2 Mio maximum.');
            message.textContent = input.validationMessage;
            return;
        }
        message.textContent = '';
        const image = new Image();
        image.className = 'logo-preview';
        image.alt = 'Aperçu du logo';
        previewUrl = URL.createObjectURL(file);
        input.setCustomValidity('Lecture de l’image en cours.');
        image.onload = image.onerror = () => {
            if (input.files[0] !== file) return;
            const ok = image.naturalWidth > 0 && image.naturalWidth * image.naturalHeight <= 16000000;
            input.setCustomValidity(ok ? '' : 'Image illisible ou supérieure à 16 mégapixels.');
            message.textContent = input.validationMessage;
            if (ok) preview.replaceChildren(image);
        };
        image.src = previewUrl;
        remove.hidden = false;
    };
    remove.onclick = () => {
        removing = true;
        input.value = '';
        input.setCustomValidity('');
        message.textContent = '';
        resetPreview();
    };
    form.querySelector('[aria-label=Annuler]').onclick = () => dismissPopup(dialog);
    dialog.onclose = () => { URL.revokeObjectURL(previewUrl); dialog.remove(); };
    form.onsubmit = async event => {
        event.preventDefault();
        if (dialog.dataset.saving) return;
        const data = new FormData();
        for (const control of form.querySelectorAll('input[name]:not([type=file]), textarea[name]')) {
            const value = control.type === 'checkbox' ? String(Number(control.checked)) : control.value.trim();
            if (control.name === 'nom' && !value) { message.textContent = 'Le nom est obligatoire.'; return; }
            if (control.name === 'url_application' && value && !/^https?:\/\//i.test(value)) { message.textContent = 'Indiquez une URL en http ou https.'; return; }
            if (new TextEncoder().encode(value).length > 65535) { message.textContent = 'Texte trop long.'; return; }
            if (!edit || value !== String(record[control.name] ?? '')) data.set(control.name, value);
        }
        const profile=identity?.();
        if(identity&&(profile||record.identite))data.set('identite',JSON.stringify(profile));
        if (input.files.length) data.set('logo', input.files[0]);
        if (removing) data.set('retirer_logo', '1');
        const url = activity ? '/api/activites' + (edit ? '/' + record.id : '') :
            edit ? '/api/applications/' + record.id : '/api/activites/' + parentId + '/applications';
        dialog.dataset.saving = '1';
        form.inert = true;
        message.textContent = 'Enregistrement…';
        try {
            const response = await mtWeb.request(url, {method:'POST', headers:{'X-Atelier':'1'}, body:data});
            const result = await response.json();
            if (!response.ok) { message.textContent = result.erreur; return; }
            dialog.close();
            activityCatalog = [];
            const hash = '#' + (activity ? 'activite' : 'application') + '/' + result.id + (!activity && edit ? applicationOrigin(arg) : '');
            if (location.hash === hash) render(); else location.hash = hash;
        } catch {
            message.textContent = 'Enregistrement indisponible. Réessayez.';
        } finally {
            delete dialog.dataset.saving;
            form.inert = false;
        }
    };
    openPopup(dialog, () => removing);
}

// Formulaire partagé par la maquette et l’atelier. L’aperçu reste en mémoire.
const cheminLettre=new URL('courriel.html',document.currentScript.src);
let lectureLettre;
function supportEditor(form,profile,applications,enabled,editeur){
    const box=document.createElement('fieldset');
    box.className='support-identity';
    const initial=profile||{};
    const fields=[
        ['contact','Adresse de contact','email',254],
        ['expediteur','Nom public de l’expéditeur','text',100],
        ['signature','Signature','textarea',500],
        ['confidentialite','Confidentialité','url',1024],
        ['droits','Exercer mes droits','url',1024],
        ['mentions','Mentions légales','url',1024]
    ];
    const controls={};
    box.innerHTML='<legend>Identité du support</legend>';
    for(const [key,label,type,max] of fields){
        const row=document.createElement('label');
        const el=document.createElement(type==='textarea'?'textarea':'input');
        if(type!=='textarea')el.type=type;
        el.maxLength=max;el.value=initial[key]||'';el.dataset.identity=key;
        if(type==='url')el.pattern='https://.+';
        row.append(label,el);box.append(row);controls[key]=el;
        if(key==='signature'){
            el.placeholder='L’équipe {{application}} · {{activite}}';
            const help=document.createElement('small');
            help.textContent='Variables disponibles : {{application}}, {{activite}}, {{contact_activite}}.';
            box.append(help);
        }
        if(key==='confidentialite'){
            const button=document.createElement('button');
            button.type='button';button.textContent='Utiliser cette page pour les trois rubriques';
            button.onclick=()=>{
                const url=secure(el.value);
                if(!url){el.reportValidity();return}
                for(const [field,anchor] of [['confidentialite','confidentialite'],['droits','droits'],['mentions','mentions-legales']]){
                    url.hash=anchor;controls[field].value=url.href;
                }
                update();
            };
            box.append(button);
        }
    }
    function secure(value){
        try{
            const u=new URL(value);
            if(u.protocol==='https:'&&!u.username&&!u.password&&!/[\r\n]/.test(value))return u;
        }catch{}
        return null;
    }
    const notice=document.createElement('small');
    const details=document.createElement('details');
    details.innerHTML='<summary>Aperçu du courriel et des liens</summary><div class="support-preview"></div>';
    const target=details.lastChild;
    const sample=document.createElement('select');
    const names=applications.length?applications:['Ton application'];
    for(const name of names)sample.add(new Option(name,name));
    if(names.length>1){
        const label=document.createElement('label');
        label.append('Application de l’aperçu',sample);target.before(label);
    }
    box.append(notice,details);
    const anchor=form.querySelector('p[role=alert],#error');
    if(form.querySelector('#fields'))form.querySelector('#fields').append(box);
    else if(anchor)anchor.before(box);else form.append(box);
    function values(){
        return Object.fromEntries(fields.map(([k])=>[k,controls[k].value.trim()]));
    }
    function update(){
        const p=values(), used=Object.values(p).some(Boolean);
        for(const [key,,type] of fields){
            const el=controls[key];el.required=used;
            el.setCustomValidity(type==='url'&&el.value&&!secure(el.value)?'Indique une adresse HTTPS sans identifiants.':'');
        }
        if(/[{}]/.test(p.signature.replace(/\{\{(application|activite|contact_activite)\}\}/g,'')))
            controls.signature.setCustomValidity('Variable de signature inconnue.');
        const name=(form.elements.nom||form.elements.namedItem('name'))?.value||'';
        const app=sample.value;
        const signature=p.signature.replaceAll('{{application}}',app).replaceAll('{{activite}}',name).replaceAll('{{contact_activite}}',p.contact).replace(/[^\S\r\n]+/g,' ').trim()||'L’équipe '+name;
        notice.textContent=!editeur?'Envois suspendus. Dénomination professionnelle de l’éditeur à compléter dans la configuration privée.':
            enabled===false||!used||p.contact!==initial.contact||p.expediteur!==initial.expediteur
            ?'L’envoi nécessite un profil complet et un expéditeur autorisé pour cette activité.':'';
        if(!details.open||!template)return;
        const subject=app+' · Du nouveau sur le ticket nº 57';
        const info=document.createElement('p');info.style.whiteSpace='pre-line';
        info.textContent='Exemple · '+subject+'\n'+p.expediteur+' · Répondre à '+p.contact;
        const frame=document.createElement('iframe');
        frame.title='Aperçu de la réponse par courriel';
        frame.setAttribute('sandbox','allow-same-origin allow-popups allow-popups-to-escape-sandbox');
        frame.style='display:block;width:100%;border:0;height:620px;border-radius:12px';
        frame.onload=()=>{
            if(!frame.isConnected)return;
            frame.contentDocument.querySelectorAll('a').forEach(a=>{
                if(a.getAttribute('href')==='#'||a.protocol==='mailto:')a.onclick=e=>e.preventDefault();
                else {a.target='_blank';a.rel='noopener noreferrer'}
            });
            frame.style.height=frame.contentDocument.body.offsetHeight+'px';
        };
        const html=value=>String(value??'').replaceAll('&','&amp;').replaceAll('<','&lt;').replaceAll('>','&gt;').replaceAll('"','&quot;');
        const tokens={activite:html(name),titre:html(app)+' · Ticket nº 57',objet:html(subject),
            nouvelle:'L’équipe '+html(app)+' a répondu à ton ticket. Tu peux lire la réponse et ajouter une précision dans le fil.',
            action:'Lire la réponse',destination:'#',precision:'Tu reçois cet e-mail parce que tu as activé le suivi de ce ticket. Garde le lien du fil pour toi.',
            secondaires:['Arrêter les e-mails de ce ticket','Faire oublier mon adresse'].map(label=>'<a style="display:inline-block;margin:4px 16px 4px 0;color:#593965;font-size:14px" href="#">'+label+'</a>').join(''),
            signature:html(signature).replaceAll('\n','<br>'),editeur:html(editeur||'Éditeur à renseigner'),contact:html(p.contact)};
        for(const [key] of fields.slice(3))tokens[key]=html(secure(p[key])?.href||'#');
        frame.srcdoc=template.replace(/\{\{(\w+)\}\}/g,(_,key)=>tokens[key]||'');
        target.replaceChildren(info,frame);
    }
    let template;
    details.ontoggle=async()=>{
        if(!details.open)return;
        try{
            lectureLettre??=fetch(cheminLettre,{credentials:'omit'}).then(r=>{if(!r.ok)throw Error();return r.text()});
            template=await lectureLettre;update();
        }catch{lectureLettre=null;target.textContent='Aperçu indisponible. Ferme et rouvre cet aperçu pour réessayer.'}
    };
    form.oninput=update;update();
    return ()=>Object.values(values()).some(Boolean)?values():null;
}

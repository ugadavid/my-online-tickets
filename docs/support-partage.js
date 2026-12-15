// Rendu et gestes partagés entre les écrans de démonstration et la page connectée.
function clientColors(value){
 const color=/^#[0-9a-f]{6}$/i.test(value)?value:'#583961';
 const [r,g,b]=color.slice(1).match(/../g).map(hex=>{
  const c=parseInt(hex,16)/255;
  return c<=0.04045?c/12.92:((c+0.055)/1.055)**2.4
 });
 const luminance=.2126*r+.7152*g+.0722*b;
 const lightContrast=1.05/(luminance+.05);
 const ink=lightContrast>=(luminance+.05)/.05?'#fff':'#000';
 return '--accent:'+color+';--accent-ink:'+ink+';--accent-link:'+(lightContrast>=4.5?color:'#32283a')
}
function guideClient(i){
 const f=$('client-ticket'),flow=flowFor(i),box=document.createElement('section');
 box.className='guide';$('write-free').before(box);trail=[];
 let current=flow.first,writing=false;
 const message=$('free-message'),tech=$('client-tech'),send=f.querySelector('button.primary');
 function reveal(){
  const hasText=!!(f.elements.body.value.trim()||f.elements.subject.value.trim());
  tech.hidden=!trail.length&&!hasText;
  send.hidden=!trail.length&&!hasText
 }
 function draw(focus=false){
  const guided=f.elements.type.value==='0'&&!!flow.first;
  const q=guided&&flow.questions.find(x=>x.id===current);
  const review=trail.map((x,n)=>'<div class="response"><div><small>'+esc(x.question)+'</small><strong>'+esc(x.answer)+'</strong></div><button type="button" data-edit-choice="'+n+'">Modifier</button></div>').join('');
  let question='';
  if(q){
   const list=q.display==='list'||(!q.display&&q.answers.length>4);
   const choices=list?'<select aria-label="'+esc(q.text)+'"><option value="">Choisir une réponse…</option>'+q.answers.map((a,n)=>opt(String(n),a.text,'')).join('')+'</select>':q.answers.map((a,n)=>'<button type="button" data-choice="'+n+'">'+esc(a.text)+'</button>').join('');
   question='<fieldset><legend tabindex="-1">'+esc(q.text)+'</legend>'+choices+'</fieldset>'
  }
  box.hidden=!guided;
  box.innerHTML=(trail.length?'<h3>Tes réponses</h3>'+review:'')+question+'<div id="help-slot" aria-live="polite"></div>';showHelp(i);
  function choose(n){const a=q.answers[n];trail.push({index:n,id:q.id,question:q.text,answer:a.text});current=a.next||'';draw(true)}
  box.querySelectorAll('[data-choice]').forEach(b=>b.onclick=()=>choose(+b.dataset.choice));
  const select=box.querySelector('select');if(select)select.onchange=()=>{if(select.value!=='')choose(+select.value)};
  box.querySelectorAll('[data-edit-choice]').forEach(b=>b.onclick=()=>{const n=+b.dataset.editChoice;current=trail[n].id;trail.splice(n);draw(true)});
  message.hidden=!!q&&!writing;
  $('write-free').hidden=!message.hidden;
  f.querySelectorAll('[data-intent]').forEach(b=>b.setAttribute('aria-pressed',String(b.dataset.intent===f.elements.type.value)));
  reveal();
  if(focus)(q?box.querySelector('legend'):f.elements.body).focus()
 }
 f.querySelectorAll('[data-intent]').forEach(b=>b.onclick=()=>{if(f.elements.type.value===b.dataset.intent)return;f.elements.type.value=b.dataset.intent;trail=[];current=flow.first;writing=false;draw()});
 $('write-free').onclick=()=>{writing=true;draw();f.elements.body.focus()};
 message.oninput=reveal;draw()
}
function publicPage(i){
 const a=data[i],c=pageSettings(i),params=new URLSearchParams(arg.split('?')[1]);
 const os=a.platforms.includes(params.get('os'))?params.get('os'):'';
 return '<article class="client-card" style="'+clientColors(c.color)+'"><header>'+ (logoImage('app',i,'client-app-logo')||'<span class="client-icon">'+esc(c.symbol)+'</span>')+'<div><h1>'+esc(a.name)+'</h1></div></header><form class="client-fields" id="client-ticket"><p>'+esc(c.welcome)+'</p>'+'<input type="hidden" name="type" value="'+(params.get('type')==='1'?'1':'0')+'"><div class="intents" role="group" aria-label="Je souhaite"><button type="button" data-intent="0">Signaler un problème</button><button type="button" data-intent="1">Proposer une idée</button></div><button type="button" id="write-free">Écrire directement mon message</button><div id="free-message">'+field('Objet','<input maxlength="160" name="subject">')+field('Ton message','<textarea name="body" rows="4"></textarea>')+'</div><details id="client-tech"><summary>Plateforme et version</summary><div class="release-pair">'+field('Plateforme','<select id="client-os" name="os">'+opt('','Choisir…',os)+a.platforms.map(p=>opt(p,p,os)).join('')+'</select>')+field('Version','<select id="client-version" name="version"></select>')+'</div><details><summary>Où trouver ma version ?</summary><p>Consulte la rubrique « À propos » de l’application ou ses informations dans les paramètres de ton appareil.</p></details></details><button class="primary">Envoyer mon ticket</button></form><footer class="client-signature">'+logoImage('activity',a.brand,'client-brand-logo')+'<span>Une application '+esc(a.brand)+'</span></footer></article>'
}
function clientVersions(i,version){
 const os=$('client-os').value,versions=[...new Set(data[i].pub.filter(p=>p.os===os).map(p=>p.version))];
 $('client-version').disabled=!os;
 $('client-version').innerHTML=opt('','Choisir…','')+versions.map(v=>opt(v,v,version)).join('');
 if(versions.includes(version))$('client-version').value=version
}
function ticketChat(i,ticket=null){
 const app=data[i], f=ticket?$('note-form'):$('client-ticket'),widget=document.createElement('div');
 widget.className='ticket-chat';
 widget.innerHTML='<button class="chat-launch" type="button" aria-expanded="false" aria-controls="chat-panel" aria-label="Ouvrir l’aide à la rédaction"><span aria-hidden="true">🤖</span></button><section id="chat-panel" role="dialog" aria-label="Aide à la rédaction" hidden><div class="chat-head"><span aria-hidden="true">🤖</span><strong>Un coup de main ?<small>'+esc(app.name)+'</small></strong><button type="button" aria-label="Fermer le chat">×</button></div><div class="chat-scroll"><div class="chat-log" role="log" aria-live="polite"></div><div class="chat-help"></div><div class="chat-review" hidden></div></div><form class="chat-compose"><label>Ta réponse<textarea rows="2" required maxlength="3000"></textarea></label><div><button class="primary">Répondre</button> <button type="button" class="review-draft">Relire le brouillon</button></div></form></section>';
 (ticket?f.closest(".mt-fil").parentNode:f.parentNode).append(widget);
 const panel=widget.querySelector('section'),launch=widget.querySelector('.chat-launch'),compose=widget.querySelector('form'),input=compose.querySelector('textarea'),review=widget.querySelector('.chat-review'),scroll=widget.querySelector('.chat-scroll'),log=widget.querySelector('.chat-log');
 let notes=[],snapshot='';
 function say(text,who='robot'){const p=document.createElement('p');p.className='bubble '+who;p.textContent=text;log.append(p);scroll.scrollTop=scroll.scrollHeight}
 function offerHelp(text){const articles=matchingHelp(i,text);widget.querySelector('.chat-help').innerHTML=articles.length?'<p class="bubble">Cette fiche pourrait t’aider.</p>'+articleCards(articles):''}
 function original(){if(ticket)return f.elements.note.value.trim();return f.elements.body.value.trim()||f.elements.subject.value.trim()||trail[0]?.answer||''}
 function promptFor(text){
  if((ticket?String(ticket.type):f.elements.type.value)==='1')return 'Dans quelle situation cette idée te serait-elle utile ?';
  if(/son|entend|écout|audio|prononc/i.test(text))return 'Qu’entends-tu exactement à ce moment-là ?';
  return 'Que faisais-tu dans '+app.name+' juste avant ?'
 }
 function close(){panel.hidden=true;launch.hidden=false;launch.setAttribute('aria-expanded','false');launch.focus()}
 function open(){
  const key=ticket?JSON.stringify([ticket.id,original()]):JSON.stringify([f.elements.subject.value,f.elements.body.value,f.elements.type.value,trail]);
  if(key!==snapshot){snapshot=key;notes=[];log.replaceChildren();review.hidden=true;compose.hidden=false;input.value='';
   const base=original();say(ticket?'Quelle précision veux-tu ajouter à ton ticket sur '+app.name+' ?':base?'Je reprends ton brouillon : « '+base+' ». '+promptFor(base):f.elements.type.value==='1'?'Qu’aimerais-tu pouvoir faire dans '+app.name+' ?':'Raconte-moi ce qui s’est passé dans '+app.name+'.');
  }
  offerHelp([original(),...notes].join(' '));panel.hidden=false;launch.hidden=true;launch.setAttribute('aria-expanded','true');(review.hidden?input:review.querySelector('input,textarea')).focus()
 }
 function preview(){
  const pending=input.value.trim();if(pending){notes.push(pending);say(pending,'human');input.value=''}
  if(ticket){
   const text=[original(),...notes].filter(Boolean).join('\n\n');if(!text){input.focus();return}
   compose.hidden=true;review.hidden=false;
   review.innerHTML=field('Ta précision','<textarea rows="4">'+esc(text)+'</textarea>')+'<button type="button" class="primary">Reprendre dans ma précision</button>';
   review.querySelector('button').onclick=()=>{f.closest('details').open=true;f.elements.note.value=review.querySelector('textarea').value;snapshot='';close();f.elements.note.focus()};review.querySelector('textarea').focus();return
  }
  const subject=f.elements.subject.value.trim()||trail[0]?.answer||notes[0]||original();
  if(!subject){say('Écris quelques mots pour commencer le brouillon.');input.focus();return}
  const body=[f.elements.body.value.trim(),...notes].filter(Boolean).join('\n\n');
  compose.hidden=true;review.hidden=false;
  review.innerHTML='<h3>Ton brouillon</h3>'+field('Objet','<input maxlength="160" value="'+esc(subject.slice(0,160))+'">')+field('Message','<textarea rows="4">'+esc(body)+'</textarea>')+'<button type="button" class="primary">Reprendre dans mon ticket</button>';
  review.querySelector('button').onclick=()=>{
   const title=review.querySelector('input').value.trim(),message=review.querySelector('textarea').value.trim();
   if(!title&&!message&&!trail.length){review.querySelector('input').focus();return}
   if($('free-message').hidden)$('write-free').click();
   f.elements.subject.value=title;f.elements.body.value=message;f.elements.body.dispatchEvent(new Event('input',{bubbles:true}));snapshot='';close();f.elements.body.focus()
  };
  review.querySelector('input').focus();scroll.scrollTop=scroll.scrollHeight
 }
 launch.onclick=open;widget.querySelector('.chat-head button').onclick=close;
 widget.onkeydown=e=>{if(e.key==='Escape'&&!panel.hidden)close()};
 compose.onsubmit=e=>{e.preventDefault();const text=input.value.trim();if(!text)return;notes.push(text);say(text,'human');offerHelp(notes.join(' '));input.value='';
  if(notes.length>=2||original())preview();else{say(promptFor(text));input.focus()}
 };
 widget.querySelector('.review-draft').onclick=preview
}

/* EduProf — connexion du Prof IA à Claude
   Deux façons de joindre l'IA, essayées dans cet ordre :
   1. Page ouverte sur claude.ai : la capacité « sample » de claude.ai.
   2. Site lancé avec son serveur (server.js) : le serveur appelle l'API Claude
      avec votre clé, qui reste secrète côté serveur et n'apparaît jamais dans la page.
   Sans l'un ou l'autre, le Prof IA est simplement désactivé et le reste du site fonctionne. */
'use strict';

/* Appelle le serveur EduProf et lit la réponse au fur et à mesure (streaming).
   Même forme que la capacité claude.ai : iaServeur(messages ou texte, {modelTier, onText}) -> {text} */
async function iaServeur(input,opts={}){
  const messages=typeof input==='string'?[{role:'user',content:input}]:input;
  let r;
  try{
    r=await fetch('/api/ia',{method:'POST',headers:{'Content-Type':'application/json'},
      body:JSON.stringify({messages,niveau:opts.modelTier==='default'?'complet':'rapide'}),signal:opts.signal});
  }catch(e){throw {code:'unavailable',message:'Serveur injoignable'}}
  if(!r.ok)throw {code:r.status===429?'rate_limited':'unavailable',message:'Erreur '+r.status};
  const lecteur=r.body.getReader(),dec=new TextDecoder();let text='';
  for(;;){
    const {done,value}=await lecteur.read();if(done)break;
    const morceau=dec.decode(value,{stream:true});text+=morceau;
    if(text.includes('\u0000ERREUR'))throw {code:'unavailable',message:'Erreur du service IA'};
    if(opts.onText)opts.onText({text,delta:morceau});
  }
  text+=dec.decode();
  return {text,truncated:false};
}

/* Trouve l'IA disponible ; renvoie null si aucune. */
async function chargerIA(){
  if(window.claude&&typeof window.claude.use==='function'){
    try{const a=await window.claude.use('sample');if(a)return a}catch(e){}
  }
  if(location.protocol==='http:'||location.protocol==='https:'){
    try{const r=await fetch('/api/statut',{cache:'no-store'});if(r.ok){const j=await r.json();if(j&&j.ia)return iaServeur}}catch(e){}
  }
  return null;
}

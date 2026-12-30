const $ = id => document.getElementById(id);
const Recognition = window.SpeechRecognition || window.webkitSpeechRecognition;
const directory = {
  en:{reception:'Reception is on the ground floor.',library:'The library is on the second floor.',canteen:'The canteen is on the first floor.',unknown:'I have no information about that. Ask about reception, the library or the canteen.'},
  hi:{reception:'रिसेप्शन भूतल पर है।',library:'पुस्तकालय दूसरी मंज़िल पर है।',canteen:'कैंटीन पहली मंज़िल पर है।',unknown:'मुझे इसकी जानकारी नहीं है। कृपया रिसेप्शन, पुस्तकालय या कैंटीन के बारे में पूछें।'},
  mr:{reception:'रिसेप्शन तळमजल्यावर आहे.',library:'ग्रंथालय दुसऱ्या मजल्यावर आहे.',canteen:'कॅन्टीन पहिल्या मजल्यावर आहे.',unknown:'मला त्याची माहिती नाही. कृपया रिसेप्शन, ग्रंथालय किंवा कॅन्टीनबद्दल विचारा.'}
};
const keywords = {reception:['reception','रिसेप्शन','स्वागत'],library:['library','लाइब्रेरी','पुस्तकालय','ग्रंथालय'],canteen:['canteen','कैंटीन','कॅन्टीन','उपहारगृह']};
const labels = {reception:'Reception: ground',library:'Library: floor 2',canteen:'Canteen: floor 1',unknown:'Info unavailable'};
let recognition = null, replyLabel = '', busy = false, turns = [];
function mode(value, text) {
  $('face').dataset.mode=value; $('status').textContent=value.toUpperCase()+' · '+text;
  if(value==='listening') sendRelay('listen');
  if(value==='thinking') sendRelay('think');
  if(value==='speaking' && text==='Reply ready') sendRelay('say:'+ $('reply').value);
}
function findTopic(text) {
  const q=text.toLowerCase();
  return Object.keys(keywords).find(k=>keywords[k].some(word=>q.includes(word))) || 'unknown';
}
function setBusy(value) { busy=value; $('generate').disabled=value; $('listen').disabled=value || !Recognition; }
if (!Recognition) { $('listen').disabled=true; mode('idle','Speech recognition unavailable; type a question'); }
$('listen').onclick=()=>{
  if (!Recognition || recognition || busy) return;
  if ('speechSynthesis' in window) window.speechSynthesis.cancel();
  const r=new Recognition(); let gotResult=false;
  recognition=r; r.lang=$('lang').value; r.continuous=false;
  r.onstart=()=>{mode('listening','Microphone on'); $('stop').disabled=false;};
  r.onresult=e=>{gotResult=true; $('question').value=Array.from(e.results).map(x=>x[0].transcript).join(' ');};
  r.onerror=e=>mode('idle','Microphone: '+e.error);
  r.onend=()=>{
    recognition=null; $('stop').disabled=true;
    if ($('face').dataset.mode==='listening') mode('idle','Review your question');
    if(gotResult && $('auto').checked) $('generate').click();
  };
  try {r.start();} catch(e) {recognition=null; mode('idle','Could not start microphone');}
};
$('stop').onclick=()=>{if(recognition) recognition.stop();};
$('engine').onchange=()=>{$('engineNote').textContent=$('engine').value==='cloud'?'Cloud mode sends your question to OpenAI via the Netlify function. It requires an API key and may incur charges.':'Local mode uses example campus locations and needs no AI key.';};
$('generate').onclick=async()=>{
  const question=$('question').value.trim(), lang=$('lang').value.slice(0,2);
  if(!question) {mode('idle','Enter or speak a question first'); return;}
  if(recognition) {mode('listening','Stop the microphone before requesting a reply'); return;}
  if ('speechSynthesis' in window) window.speechSynthesis.cancel();
  setBusy(true); mode('thinking','Preparing reply'); $('reply').value=''; $('speak').disabled=true;
  try {
    const topic=findTopic(question); let reply;
    if($('engine').value==='cloud') {
      const res=await fetch('/.netlify/functions/reply',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({question,lang,turns})});
      const data=await res.json(); if(!res.ok) throw new Error(data.error || 'Cloud request failed');
      reply=data.reply;
      replyLabel=/^[\x20-\x7E]+$/.test(reply) ? reply.slice(0,21) : 'Response ready';
      turns=[...turns,{role:'user',content:question},{role:'assistant',content:reply}].slice(-6);
    } else { reply=directory[lang][topic]; replyLabel=labels[topic]; }
    if(!reply) throw new Error('Empty response');
    $('reply').value=reply; $('speak').disabled=false; mode('speaking','Reply ready');
    if($('auto').checked) $('speak').click();
  } catch(e) {mode('idle',e.message || 'Request failed');}
  finally {setBusy(false);}
};
$('reset').onclick=()=>{
  if(busy) return;
  if(recognition) recognition.abort();
  if('speechSynthesis' in window) window.speechSynthesis.cancel();
  turns=[]; replyLabel=''; $('question').value=''; $('reply').value='';
  $('speak').disabled=true; mode('idle','New conversation'); sendRelay('idle');
};
$('speak').onclick=()=>{
  if(!('speechSynthesis' in window)) {mode('idle','Speech output unavailable');return;}
  const u=new SpeechSynthesisUtterance($('reply').value); u.lang=$('lang').value;
  window.speechSynthesis.cancel(); u.onstart=()=>mode('speaking','Playing reply');
  u.onend=()=>mode('idle','Playback finished'); u.onerror=()=>mode('idle','Speech output unavailable');
  window.speechSynthesis.speak(u);
};
$('silence').onclick=()=>{if('speechSynthesis' in window) window.speechSynthesis.cancel(); mode('idle','Playback stopped');};

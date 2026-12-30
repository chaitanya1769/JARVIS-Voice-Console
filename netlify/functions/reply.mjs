const facts = 'Reception is on the ground floor. The library is on the second floor. The canteen is on the first floor.';
export default async function handler(req) {
  const json=(data,status=200)=>new Response(JSON.stringify(data),{status,headers:{'Content-Type':'application/json'}});
  if(req.method!=='POST') return json({error:'Use POST'},405);
  if(!process.env.OPENAI_API_KEY) return json({error:'Cloud AI is not configured. Select Local demo directory.'},503);
  let data;
  try {data=await req.json();} catch {return json({error:'Invalid request'},400);}
  if(typeof data?.question!=='string' || !data.question.trim() || data.question.length>500 || !['en','hi','mr'].includes(data.lang)) return json({error:'Invalid question or language'},400);
  const language={en:'English',hi:'Hindi',mr:'Marathi'}[data.lang];
  const turns=Array.isArray(data.turns) ? data.turns.slice(-6).filter(t=>t && ['user','assistant'].includes(t.role) && typeof t.content==='string').map(t=>({role:t.role,content:t.content.slice(0,1000)})) : [];
  try {
    const res=await fetch('https://api.openai.com/v1/responses',{
      method:'POST',headers:{'Content-Type':'application/json','Authorization':'Bearer '+process.env.OPENAI_API_KEY},
      body:JSON.stringify({model:process.env.OPENAI_MODEL || 'gpt-5-mini',store:false,reasoning:{effort:'low'},max_output_tokens:800,
        instructions:'You are a concise campus reception assistant. Reply in '+language+'. Use only these example facts: '+facts+' If the answer is not in these facts, say you do not know. Keep the answer to two short sentences.',
        input:[...turns,{role:'user',content:data.question}]})
    });
    if(!res.ok) return json({error:'Cloud service could not complete the request. Check the deployment and API account.'},502);
    const result=await res.json();
    const reply=(result.output || []).filter(x=>x.type==='message').flatMap(x=>x.content || []).filter(x=>x.type==='output_text').map(x=>x.text).join(' ').trim();
    if(!reply) return json({error:'Cloud service returned no text'},502);
    return json({reply});
  } catch {return json({error:'Cloud service is unavailable'},502);}
}

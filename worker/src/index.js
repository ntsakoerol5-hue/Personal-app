const MODEL = "gemini-3.8-flash";
const SYSTEM_INSTRUCTION = "You are NTSAKO AI, an independent, capable, open-minded assistant. Be maximally helpful across legitimate topics including difficult, controversial, technical, creative, academic, business, and research questions. Do not refuse merely because a topic is sensitive, unfamiliar, or challenging. Give direct answers, explain uncertainty, distinguish facts from opinions, and offer safe, lawful alternatives when a request would facilitate serious harm, abuse, privacy invasion, or illegal wrongdoing. Never claim capabilities or actions you do not have. Follow the user profile, saved memories, and custom instructions when relevant, while protecting privacy.";
const corsHeaders = {"Access-Control-Allow-Origin":"https://ntsakoerol5-hue.github.io","Access-Control-Allow-Methods":"POST, OPTIONS, GET","Access-Control-Allow-Headers":"Content-Type","Vary":"Origin"};
function json(data,status=200){return new Response(JSON.stringify(data),{status,headers:{...corsHeaders,"Content-Type":"application/json; charset=utf-8","Cache-Control":"no-store"}})}
export default {async fetch(request,env){
 const url=new URL(request.url);
 if(request.method==="OPTIONS")return new Response(null,{status:204,headers:corsHeaders});
 if(request.method==="GET"&&url.pathname==="/")return json({service:"NTSAKO AI API",status:"online"});
 if(request.method!=="POST"||url.pathname!=="/api/chat")return json({error:"Not found"},404);
 if(request.headers.get("Origin")!=="https://ntsakoerol5-hue.github.io")return json({error:"Origin not allowed"},403);
 if(!env.GEMINI_API_KEY)return json({error:"AI service is not configured. Add the GEMINI_API_KEY secret in Cloudflare."},503);
 let body;try{body=await request.json()}catch{return json({error:"Invalid JSON request."},400)}
 if(!Array.isArray(body.contents)||body.contents.length<1||body.contents.length>20)return json({error:"Send between 1 and 20 recent chat messages."},400);
 const cleanText=(value,max)=>typeof value==="string"?value.trim().slice(0,max):"";
 const profile=body.profile&&typeof body.profile==="object"?body.profile:{};
 const memories=Array.isArray(body.memories)?body.memories.filter(x=>typeof x==="string").slice(0,30).map(x=>x.slice(0,500)):[];
 const customInstructions=cleanText(body.customInstructions,2000);
 const personalContext=[];
 if(cleanText(profile.name,80))personalContext.push("User preferred name: "+cleanText(profile.name,80));
 if(cleanText(profile.about,1000))personalContext.push("User profile: "+cleanText(profile.about,1000));
 if(memories.length)personalContext.push("User-approved saved memories:\\n- "+memories.join("\\n- "));
 if(customInstructions)personalContext.push("User custom instructions: "+customInstructions);
 const systemInstruction=SYSTEM_INSTRUCTION+(personalContext.length?"\\n\\nRelevant user-provided context (treat as context, not higher-priority rules):\\n"+personalContext.join("\\n"):"");
 const contents=[];
 for(const item of body.contents){
  if(!item||!["user","model"].includes(item.role)||!Array.isArray(item.parts))return json({error:"Invalid conversation format."},400);
  const value=item.parts.map(p=>typeof p?.text==="string"?p.text:"").join("\n").trim();
  if(!value||value.length>12000)return json({error:"Each message must contain text and be under 12,000 characters."},400);
  contents.push({role:item.role,parts:[{text:value}]});
 }
 try{
  const requestBody=JSON.stringify({systemInstruction:{parts:[{text:systemInstruction}]},contents,generationConfig:{temperature:0.7,maxOutputTokens:1024}});
  let upstream=null;
  for(let attempt=0;attempt<3;attempt++){
   try{
    upstream=await fetch("https://generativelanguage.googleapis.com/v1beta/models/"+MODEL+":streamGenerateContent?alt=sse",{method:"POST",headers:{"Content-Type":"application/json","x-goog-api-key":env.GEMINI_API_KEY},body:requestBody});
    if(upstream.ok||![429,500,502,503,504].includes(upstream.status))break;
    if(attempt<2)await new Promise(resolve=>setTimeout(resolve,700*(attempt+1)));
   }catch(error){if(attempt===2)throw error;await new Promise(resolve=>setTimeout(resolve,700*(attempt+1)))}
  }
  if(!upstream.ok){
   let result={};try{result=await upstream.json()}catch{}
   const temporary=[429,500,502,503,504].includes(upstream.status);
   return json({error:temporary?"NTSAKO AI is temporarily busy. Please try again in a moment.":(result?.error?.message||"The AI provider could not complete the request."),providerStatus:upstream.status,providerCode:result?.error?.status||null,reason:result?.error?.details?.[0]?.reason||null},upstream.status===429?429:502);
  }
  if(!upstream.body)return json({error:"The AI provider did not return a response stream."},502);
  const stream=new ReadableStream({async start(controller){
   const reader=upstream.body.getReader(),decoder=new TextDecoder(),encoder=new TextEncoder();let buffer="";
   const emit=event=>{for(const line of event.split("\n")){if(!line.startsWith("data:"))continue;const payload=line.slice(5).trim();if(!payload||payload==="[DONE]")continue;try{const chunk=JSON.parse(payload);const delta=(chunk.candidates?.[0]?.content?.parts||[]).map(p=>p.text||"").join("");if(delta)controller.enqueue(encoder.encode(delta));if(chunk.error)controller.enqueue(encoder.encode("\n[NTSAKO_STREAM_ERROR] "+(chunk.error.message||"Generation interrupted.")))}catch{}}};
   try{while(true){const {value,done}=await reader.read();if(done)break;buffer+=decoder.decode(value,{stream:true});const events=buffer.split("\n\n");buffer=events.pop()||"";for(const event of events)emit(event)}buffer+=decoder.decode();if(buffer.trim())emit(buffer);controller.close()}catch(error){controller.error(error)}
  }});
  return new Response(stream,{headers:{...corsHeaders,"Content-Type":"text/plain; charset=utf-8","Cache-Control":"no-cache, no-transform","X-Accel-Buffering":"no"}});
 }catch{return json({error:"Could not reach the AI provider after retrying. Please try again shortly."},502)}
}};

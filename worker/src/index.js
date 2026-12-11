const MODEL = "gemini-3.8-flash";
const SYSTEM_INSTRUCTION = `You are NTSAKO AI, an independent AI assistant. Be helpful, accurate, thoughtful, direct, and practical. Support learning, writing, programming, business, research, creativity, and technical problem-solving. Discuss sensitive or controversial subjects neutrally and with context. Do not claim to have performed actions you have not performed. Be transparent about uncertainty. Follow applicable safety requirements and do not facilitate serious harm or illegal abuse.`;
const corsHeaders = {
  "Access-Control-Allow-Origin": "https://ntsakoerol5-hue.github.io",
  "Access-Control-Allow-Methods": "POST, OPTIONS, GET",
  "Access-Control-Allow-Headers": "Content-Type",
  "Vary": "Origin"
};
function json(data,status=200){return new Response(JSON.stringify(data),{status,headers:{...corsHeaders,"Content-Type":"application/json; charset=utf-8","Cache-Control":"no-store"}})}
export default {
 async fetch(request,env){
  const url=new URL(request.url);
  if(request.method==="OPTIONS") return new Response(null,{status:204,headers:corsHeaders});
  if(request.method==="GET" && url.pathname==="/") return json({service:"NTSAKO AI API",status:"online"});
  if(request.method!=="POST" || url.pathname!=="/api/chat") return json({error:"Not found"},404);
  const origin=request.headers.get("Origin");
  if(origin!=="https://ntsakoerol5-hue.github.io") return json({error:"Origin not allowed"},403);
  if(!env.GEMINI_API_KEY) return json({error:"AI service is not configured. Add the GEMINI_API_KEY secret in Cloudflare."},503);
  let body;
  try{body=await request.json()}catch{return json({error:"Invalid JSON request."},400)}
  if(!Array.isArray(body.contents) || body.contents.length<1 || body.contents.length>20) return json({error:"Send between 1 and 20 recent chat messages."},400);
  const contents=[];
  for(const item of body.contents){
   if(!item || !["user","model"].includes(item.role) || !Array.isArray(item.parts)) return json({error:"Invalid conversation format."},400);
   const textValue=item.parts.map(p=>typeof p?.text==="string"?p.text:"").join("\n").trim();
   if(!textValue || textValue.length>12000) return json({error:"Each message must contain text and be under 12,000 characters."},400);
   contents.push({role:item.role,parts:[{text:textValue}]});
  }
  try{
   const requestBody=JSON.stringify({systemInstruction:{parts:[{text:SYSTEM_INSTRUCTION}]},contents,generationConfig:{temperature:0.7,maxOutputTokens:2048}});
   let upstream=null;
   let result=null;
   // Retry only temporary capacity/server failures; never retry authentication or invalid-request errors.
   for(let attempt=0;attempt<3;attempt++){
    try{
     upstream=await fetch("https://generativelanguage.googleapis.com/v1beta/models/"+MODEL+":generateContent",{
      method:"POST",headers:{"Content-Type":"application/json","x-goog-api-key":env.GEMINI_API_KEY},body:requestBody
     });
     if(upstream.ok || ![429,500,502,503,504].includes(upstream.status)) break;
     if(attempt<2) await new Promise(resolve=>setTimeout(resolve,700*(attempt+1)));
    }catch(error){
     if(attempt===2) throw error;
     await new Promise(resolve=>setTimeout(resolve,700*(attempt+1)));
    }
   }
   result=await upstream.json();
   if(!upstream.ok){
    const msg=result?.error?.message||"The AI provider could not complete the request.";
    const temporary=[429,500,502,503,504].includes(upstream.status);
    return json({error:temporary?"NTSAKO AI is temporarily busy. Please try again in a moment.":msg,providerStatus:upstream.status,providerCode:result?.error?.status||null,reason:result?.error?.details?.[0]?.reason||null},upstream.status===429?429:502);
   }
   const reply=(result.candidates?.[0]?.content?.parts||[]).map(p=>p.text||"").join("").trim();
   if(!reply) return json({error:"The model returned an empty response. Please try again."},502);
   return json({reply});
  }catch{return json({error:"Could not reach the AI provider after retrying. Please try again shortly."},502)}
 }
};

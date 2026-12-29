// Same-origin gateway: the shared LoH service validates Firebase ID tokens and Eden membership.
module.exports=async function handler(req,res){
 res.setHeader("Cache-Control","private, no-store");
 res.setHeader("X-Content-Type-Options","nosniff");
 if(!["GET","POST"].includes(req.method))return res.status(405).json({ok:false,error:"Method not allowed."});
 const view=String(req.query?.view||"");
 if(req.method==="GET"&&view==="status"&&process.env.PWNZ_MANAGED_FEED_ENABLED!=="true")return res.status(200).json({ok:true,enabled:false,mode:"disabled"});
 const enabled=process.env.PWNZ_MANAGED_FEED_ENABLED==="true"&&Boolean(process.env.PWNZ_SHARED_FIREBASE_PROJECT_ID)&&process.env.PWNZ_SHARED_FIREBASE_PROJECT_ID===process.env.PWNZ_FIREBASE_PROJECT_ID;
 if(!enabled)return res.status(503).json({ok:false,error:"PwnZ social release is not enabled."});
 const url=new URL("https://light-of-hope-site.vercel.app/api/pwnz-social");
 let headers={Accept:"application/json"},body;
 if(req.method==="GET"){
  if(!["status","feed","comments"].includes(view))return res.status(400).json({ok:false,error:"Invalid view."});
  url.searchParams.set("view",view);
  if(view==="feed"&&req.query.latest==="1")url.searchParams.set("latest","1");
  if(view==="comments"){const id=String(req.query?.id||"");if(!/^[A-Za-z0-9_-]{1,128}$/.test(id))return res.status(400).json({ok:false,error:"Invalid post."});url.searchParams.set("id",id);}
 }else{
  const auth=String(req.headers.authorization||"");
  if(!/^Bearer [A-Za-z0-9._-]{20,4096}$/.test(auth))return res.status(401).json({ok:false,error:"Sign in required."});
  if(!["account","publish","remove-post","heart","follow","comment","remove-comment","report"].includes(req.body?.action))return res.status(400).json({ok:false,error:"Invalid action."});
  body=JSON.stringify(req.body);if(Buffer.byteLength(body)>10000)return res.status(413).json({ok:false,error:"Request too large."});
  headers={...headers,Authorization:auth,"Content-Type":"application/json"};
 }
 try{
  const upstream=await fetch(url,{method:req.method,headers,...(body?{body}:{}),redirect:"error",signal:AbortSignal.timeout(12000)});
  const result=await upstream.json().catch(()=>null);
  if(!result||typeof result.ok!=="boolean")return res.status(502).json({ok:false,error:"Social service is not available."});
  if(upstream.ok&&req.method==="GET"&&view==="feed"&&req.query.latest!=="1")res.setHeader("Cache-Control","public, s-maxage=30, stale-while-revalidate=15");
  return res.status(upstream.status).json(result);
 }catch{return res.status(502).json({ok:false,error:"Social service temporarily unavailable."});}
};

module.exports=async function handler(req,res){
 res.setHeader("Cache-Control","private, no-store");
 const body=req.body||{};
 if(req.method!=="POST"||!["quote","submit","thread"].includes(body.action)||body.target?.kind!=="pwnz"||JSON.stringify(body).length>4096)return res.status(400).json({error:"Invalid request."});
 try{
 const response=await fetch("https://light-of-hope-site.vercel.app/api/hi-creator",{method:"POST",redirect:"error",headers:{"Content-Type":"application/json",Authorization:req.headers.authorization||""},body:JSON.stringify(body)});
 return res.status(response.status).json(await response.json());
 }catch{return res.status(503).json({error:"Unable to confirm Lightchain response."})}
};

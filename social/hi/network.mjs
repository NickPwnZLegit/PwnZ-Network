const pages={community:"Gaming feed",social:"Profile and creator applications",onboarding:"Getting started",arena:"Gaming arena",live:"Twitch and livestreams",tokens:"PwnZ token",ecosystem:"Ecosystem",members:"Players",messenger:"Messenger",profile:"Profile"};
let cache;
async function index(){
 const results=await Promise.allSettled(Object.entries(pages).map(async ([path,title])=>{
   const url="/"+path+"/";
   const r=await fetch(url,{credentials:"omit",redirect:"error"});
   if(!r.ok)throw Error();
   // Parse static public copy only. Never read the viewer's live DOM or messages.
   const source=await r.text();
   const doc=new DOMParser().parseFromString(source,"text/html");
   return [...doc.querySelectorAll("main p,main li,main details summary")].filter(e=>!e.closest("form,[hidden],dialog,template")).map(e=>({label:title,text:e.textContent.trim().replace(/\s+/g," ").slice(0,550),url})).filter(r=>r.text.length>20);
 }));
 const rows=results.flatMap(r=>r.value||[]);
 try{
  const url="/docs/PWNZ-NETWORK-WHITEPAPER-v0.1.md";
  const r=await fetch(url,{credentials:"omit",redirect:"error"});
  const text=await r.text();
  if(r.ok&&text.startsWith("# PwnZ.live Network"))for(const p of text.split("\n")){
   if(p.length>45&&!p.startsWith("#"))rows.push({label:"Draft whitepaper · proposed features",url,text:p.replaceAll("**","").slice(0,600)});
  }
 }catch{}
 return rows;
}
export function rank(question,rows){
 const ignore=new Set("what who where when why how does did can the is are this that for about and with you your pwnz tell please from have into get".split(" "));
 const words=s=>[...new Set(s.toLowerCase().match(/[a-z0-9]+/g)||[])].filter(w=>w.length>2&&!ignore.has(w)).map(w=>w.replace(/s$/,""));
 const terms=words(question);
 if(!terms.length&&/pwnz/i.test(question))terms.push("gaming","network");
 return rows.map(row=>{
  const body=words(row.text),title=words(row.label);
  const score=terms.reduce((s,t)=>s+(body.includes(t)?3:0)+(title.includes(t)?1:0),0);
  return {...row,score:score-(row.label.startsWith("Draft")?1:0)};
 }).filter(r=>r.score>=2).sort((a,b)=>b.score-a.score).slice(0,4);
}
export async function networkAnswers(question){
 const rows=await (cache??=index());
 if(!rows.length)cache=null;
 return rank(question,rows);
}

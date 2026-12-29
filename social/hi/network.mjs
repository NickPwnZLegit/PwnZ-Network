const pages={community:"Video preview",social:"Gaming feed and creator applications","arena-lab":"Orbit Shield and clip preview","research/arena-emulator":"Beacon Run retro emulator","research/arena-emulator/workshop":"Local creator map workshop",onboarding:"Getting started",arena:"Gaming arena",live:"Twitch and livestreams",tokens:"PwnZ token",ecosystem:"Ecosystem",members:"Players",messenger:"Messenger",profile:"Profile"};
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
 // Only public-facing paragraphs from the project documents. Omit internal
 // runbooks, historic contract addresses and old deployment instructions.
 const docs=[
  ["ECOSYSTEM_RELEASE_HISTORY_2026-11-01_TO_2026-11-11","Historical release notes · November 2026",/^Earlier PwnZ/],
  ["PWNZ-NETWORK-WHITEPAPER-v0.1","Draft whitepaper · proposed features",/^([A-Z]|\*\*)/],
  ["LIGHTCHAIN-PARTNERSHIP-BRIEF","Draft overview · exploratory",/^(PwnZ.live is building|The Light of Hope project focuses)/],
  ["LIGHTCHAIN-FIRST-PWNZ-TOKEN-MIGRATION","Token roadmap · proposal",/^- PwnZ gamers/],
  ["PWNZ_GAMERTAG_EARLY_ACCESS","Gamertag policy · early access",/^Creator decision/],
  ["PWNZ_SOCIAL_VIDEO_CREATOR_RELEASE_GATES_2026-11-19","Video roadmap · proposed features",/^- (Local gameplay|Video posts support|Members create)/]
 ];
 const sources=await Promise.allSettled(docs.map(async ([file,label,allowed])=>{
  const url="/docs/"+file+".md";
  const r=await fetch(url,{credentials:"omit",redirect:"error"});
  const text=await r.text();
  if(!r.ok||!text.startsWith("# "))return [];
  return text.split("\n").filter(p=>p.length>45&&allowed.test(p)&&!/(0x[a-fA-F0-9]{40}|@|https?:|\x60)/.test(p))
    .map(p=>({label,url,text:p.replaceAll("**","").slice(0,650)}));
 }));
 rows.push(...sources.flatMap(s=>s.value||[]));
 return rows;
}
export function rank(question,rows){
 const ignore=new Set("what who where when why how does did can the is are this that for about and with you your pwnz tell please from have into get".split(" "));
 const words=s=>[...new Set(s.toLowerCase().match(/[a-z0-9]+/g)||[])].filter(w=>w.length>2&&!ignore.has(w)).map(w=>w.replace(/s$/,""));
 const terms=words(question);
 if(/^(what is pwnz|what.s pwnz|about pwnz|tell me about pwnz|pwnz)[?.!]*$|\b(mission|purpose)\b/i.test(question.trim())){
  const intro=rows.find(r=>r.text.startsWith("PwnZ.live is a browser-first"));
  if(intro)return [intro,...rows.filter(r=>r.text.startsWith("PwnZ.live is building"))];
 }
 if(!terms.length&&/pwnz/i.test(question))terms.push("gaming","network");
 if(terms.includes("gamertag"))terms.push("eden");
 if(terms.includes("livestream"))terms.push("twitch");
 if(terms.includes("emulator"))terms.push("retro","beacon");
 if(terms.includes("mp4"))terms.push("clip","preview");
 return rows.map(row=>{
  const body=words(row.text),title=words(row.label);
  const score=terms.reduce((s,t)=>s+(body.includes(t)?3:0)+(title.includes(t)?1:0),0);
  return {...row,score:score+(score>=3&&!row.url?.startsWith("/docs/")?3:0)-(row.label.startsWith("Draft")?1:0)};
 }).filter(r=>r.score>=2).sort((a,b)=>b.score-a.score).slice(0,4);
}
export async function networkAnswers(question){
 const rows=await (cache??=index());
 if(!rows.length)cache=null;
 return rank(question,rows);
}

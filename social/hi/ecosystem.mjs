import {publicExcerpts} from "./publicExcerpts.mjs";
const root="https://www.light-of-hope.net/#/",game="https://pwnz.live/";
const guides=[
 ["Test HOPE · member demo","Members share one free test balance across Light of Hope and PwnZ. A published social post uses 0.01 test HOPE and a comment uses 0.001. Each 1 HOPE pack refills for free. These simulated units have no cash value and cannot pay for AIVM.",root+"give-hope"],
 ["Give Hope · personal feed","Give Hope shows public personal posts. Guests can read the feed. Sign in with your Eden RealID and current agreement to comment.",root+"give-hope"],
 ["Show Empathy · creator feed","Show Empathy brings together approved creator and Alliance posts. Choose a realm to follow music, authors, poetry or art.",root+"show-empathy"],
 ["Content Creators · directory","Open Content Creators for approved pages. Artists, musicians, writers and poets each have a separate directory. An approval belongs to its own realm.",root+"creators"],
 ["Music · Symphony of Light","Find approved musicians, songs, releases and music videos in Symphony of Light.",root+"symphony-of-light"],
 ["Authors · Chronicles of Light","Visit Chronicles of Light for author profiles, books and previews. Select Published works on an author’s page to open the Reading Room.",root+"chronicles-of-light"],
 ["Art · Canvas of Light","Canvas of Light is the directory for visual artists and artwork.",root+"canvas-of-light"],
 ["Poetry · Verses of Light","Verses of Light is the home of poems, spoken word and poet profiles.",root+"verses-of-light"],
 ["Light of Hope · post headers","Choose My header in Community Feed. Styles unlock after 3, 10, 25 and 50 published posts. Likes, comments and pending submissions do not count.",root+"give-hope"],
 ["Hope Intelligence · free HI","Free HI uses published sources and can answer questions about the current post, Light of Hope, PwnZ and EdenNetwork. It does not need a wallet.",root+"creators"],
 ["Lightchain AIVM · creator questions","Paid creator questions require a separate mainnet wallet confirmation and enough prepaid LCAI for the quoted job. The answer goes to a human reviewer before public display.","https://docs.lightchain.ai/docs/developer-api/accept-per-call-payments"],
 ["PwnZ · Gaming Feed","Open the PwnZ Gaming Feed to browse community posts. Existing gamers with an Eden RealID, a verified Gamertag and a current agreement can post. Links require review.",game+"social/?view=feed#feed"],
 ["PwnZ · Twitch live","Use Live streams to watch a Twitch channel. Enter its username or channel URL. The broadcaster must be live. Smaller screens offer a direct Twitch link.",game+"live/"],
 ["PwnZ · retro emulator","Play Beacon Run in the free Retro Lab emulator. Its map workshop lets you test original maps locally. It does not publish games or enter tournaments.",game+"research/arena-emulator/"],
 ["PwnZ · MP4 clip preview","Preview an MP4 or WebM clip on your device in the Orbit Shield and Clip Lab. The local player does not publish the video.",game+"arena-lab/"],
 ["PwnZ · Gamertag and sign in","Use your existing Eden RealID account at PwnZ. Your PwnZ Gamertag is your gaming name. New Gamertag registration is gated separately from the feed.",game+"social/"],
 ["Hope Labs · research","Hope Labs is the research space for the Light of Hope network. Research into identity and safety does not establish that biometric verification is active.","https://hope-labs-research.vercel.app/"],
 ["Light of Hope · community support","Find food and supply projects in the Pantry. For reading and educational resources, open the Library.",root+"pantry"],
 ["Light of Hope · Library","The Library is the community space for reading, education and shared resources.",root+"library"],
 ["Light of Hope · remembrance","Stones of Rememberance is the memorial space for public dedications.",root+"stones-of-rememberance"]
];
const skip=new Set("the how who can why when use you and for are this with where what which that have about does from tell into could would will please show give hope light pwnz eden network more some get find join".split(" "));
const normal=s=>s.toLowerCase().replace(/eden\s*real\s*id|real\s*id/g,"realid").replace(/eden\s*network/g,"eden").replace(/game\s*r\s*tag/g,"gamertag").replace(/hope intelligence|\bhi\b/g,"intelligence").replace(/light\s*vault/g,"lightvault").replace(/\b(?:voting|votes|voters?)\b/g,"vote").replace(/\b(?:writers?|novels?)\b/g,"author").replace(/\b(?:musicians?|songs?)\b/g,"music").replace(/\b(?:gaming|games?)\b/g,"game").replace(/\b(?:livestreams?|streaming)\b/g,"twitch");
const words=s=>new Set((normal(s).match(/[a-z0-9]+/g)||[]).filter(t=>t.length>2&&!skip.has(t)).map(t=>t.replace(/s$/,"")));
const entries=[...guides,...publicExcerpts].map(([label,text,url],i)=>({label,text,url,title:words(label),body:words(text),guide:i<guides.length}));
export function ecosystemAnswers(q){
 const query=normal(q.trim()),terms=words(q);
 const pwnz=/\bpwnz\b/.test(query),eden=/\b(eden|realid|dao)\b/.test(query),loh=/light of hope/.test(query);
 const mention=[pwnz&&"pwnz.live",eden&&"edennetwork.live",loh&&"light-of-hope.net"].filter(Boolean);
 const defined=/^(?:what(?: is|'s)|about|tell me about)?\s*(?:the )?(?:pwnz|light of hope|eden)[?!. ]*$/.test(query);
 if(defined)return entries.filter(r=>pwnz?r.text.startsWith("PwnZ.live is a browser-first"):eden?r.text.startsWith("EdenNetwork is the technology"):r.text.startsWith("Light Of Hope is an empathy-first")).slice(0,1);
 if(/give hope|show empathy|share love/.test(query))terms.add(query.includes("give hope")?"personal":query.includes("show empathy")?"empathy":"share");
 if(/(the )?ecosystem|three networks|entire network/.test(query)&&terms.size<3)return [entries.find(r=>r.text.startsWith("Light Of Hope is an empathy-first")),entries.find(r=>r.text.startsWith("EdenNetwork is the technology")),entries.find(r=>r.text.startsWith("PwnZ.live is a browser-first"))].filter(Boolean);
 if(!terms.size)return [];
 const ranked=[];
 for(const r of entries){
  const match=[...terms].filter(w=>r.body.has(w)||r.title.has(w));
  if(!match.length)continue;
  let score=match.reduce((s,t)=>s+(r.title.has(t)?5:0)+(r.body.has(t)?3:0),0);
  if(/test hope|demo hope|hope per (post|comment)/.test(query)&&r.label.startsWith("Test HOPE"))score+=25;
  if(mention.some(domain=>r.url.includes(domain)))score+=6;
  if(r.guide)score+=2;
  if(/give hope/.test(query)&&r.label.startsWith("Give Hope"))score+=10;
  if(/realid/.test(query)&&r.text.startsWith("Eden RealID is intended"))score+=8;
  if(/\b(dao|governance|poll|vote)\b/.test(query)&&r.url.includes("edennetwork.live/governance"))score+=6;
  if(/draft|plans|proposal/i.test(r.label))score--;
  ranked.push({label:r.label,text:r.text,url:r.url,score});
 }
 ranked.sort((a,b)=>b.score-a.score);
 return ranked.filter((r,i,a)=>r.score>=Math.max(4,a[0].score*.62)&&a.findIndex(x=>x.text===r.text)===i).slice(0,3).map(({label,text,url})=>({label,text,url}));
}

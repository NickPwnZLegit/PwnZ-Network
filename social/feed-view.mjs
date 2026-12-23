import {extractPwnzMediaCards,parsePwnzMediaLink} from "./external-media.mjs";
export function mediaForPost(post){
 const media=extractPwnzMediaCards(post?.body,3);
 for(const [value,prefix] of [[post?.youtubeId,"https://www.youtube.com/watch?v="],[post?.twitch,"https://www.twitch.tv/"]]){
  if(!value)continue;
  try{const link=parsePwnzMediaLink(prefix+value);if(link&&!media.some(m=>m.url===link.url))media.unshift(link);}catch{}
 }
 return media.slice(0,4);
}
export function filterGamingPosts(posts,mode,{uid=null,following=new Set()}={}){
 const list=Array.isArray(posts)?posts.filter(p=>p?.status==="published"):[];
 if(mode==="mine")return uid?list.filter(p=>p.authorUid===uid):[];
 if(mode==="following")return uid?list.filter(p=>following.has(p.authorUid)):[];
 if(mode==="clips")return list.filter(p=>mediaForPost(p).length);
 return list;
}

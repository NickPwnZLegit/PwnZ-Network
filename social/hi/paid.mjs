import {chainId,debit,same,lcai} from "./debit.js";
export function paid(panel,node,post,input){
 const {target}=post;
 if(!target)return;
 const button=text=>{const b=node("button",text);b.type="button";b.className="secondary-btn mini";return b};
 async function api(action,data={}){
  const token=await post.token?.();
  if(!token&&(action!=="thread"||target.kind==="pwnz"))throw Error("Sign in to continue.");
  const res=await fetch("/api/hi-creator",{method:"POST",headers:{"Content-Type":"application/json",...(token?{Authorization:"Bearer "+token}:{})},body:JSON.stringify({action,target,...data})});
  const result=await res.json();
  if(!res.ok||!result.ok)throw Error(result.error||"Service unavailable.");
  return result;
 }
 const quote=button("Lightchain AIVM · Check price"),review=node("div"),comments=button("View approved Q&A comments"),thread=node("div");
 review.setAttribute("role","status");
 panel.append(quote,review,comments,thread);
 comments.onclick=async()=>{
  thread.textContent="Loading…";
  try{
   const {items}=await api("thread");
   thread.textContent=items.length?"":"No approved answers yet.";
   for(const item of items)thread.append(node("strong",item.question),node("p","Lightchain AIVM · "+item.answer),node("small",item.labels.map((l,i)=>"["+(i+1)+"] "+l).join(" · ")));
  }catch(e){thread.textContent=e.message}
 };
 input.addEventListener("input",()=>{if(!quote.disabled)review.replaceChildren()});
 quote.onclick=async()=>{
  const question=input.value.trim(),wallet=window.ethereum;
  if(question.length<2){input.focus();review.textContent="Enter a question first.";return}
  quote.disabled=true;review.textContent="Checking mainnet and prepaid credit…";
  try{
   if(!await post.token?.())throw Error("Sign in before requesting a paid answer.");
   if(!wallet?.request)throw Error("Open this page in a wallet browser with Lightchain mainnet.");
   const check=async()=>{
    if(Number(await wallet.request({method:"eth_chainId"}))!==chainId)throw Error("Switch to Lightchain mainnet (9200).");
    return (await wallet.request({method:"eth_accounts"}))[0];
   };
   await wallet.request({method:"eth_requestAccounts"});
   const payer=await check();
   const q=await api("quote",{question,payer});
   if(!same(q.payer,payer)||input.value.trim()!==question)throw Error("Request a new price.");
   debit(q);
   const fee=lcai(q.offer.amount),pay=button("Authorize "+fee+" and submit");
   review.replaceChildren(node("p",q.creator+" · "+q.model+" · "+payer.slice(0,6)+"…"+payer.slice(-4)),node("strong",question),
    node("p","Your prepaid LCAI may be debited before an answer arrives. Lightchain receives this question and public sources. Your question and answer will appear publicly after review."),pay);
   pay.onclick=async()=>{
    pay.disabled=quote.disabled=input.disabled=true;
    let sent=false;
    try{
     if(!same(payer,await check())||input.value.trim()!==question)throw Error("Request a new quote.");
     const typed=debit(q);
     typed.types.EIP712Domain=["name","version","chainId","verifyingContract"].map((name,i)=>({name,type:["string","string","uint256","address"][i]}));
     const signature=await wallet.request({method:"eth_signTypedData_v4",params:[payer,JSON.stringify(typed)]});
     if(!same(payer,await check()))throw Error("Wallet changed.");
     sent=true;review.textContent="Waiting for Lightchain…";
     const result=await api("submit",{question,payer,signature,consent:true,id:q.id});
     review.replaceChildren(node("strong","Lightchain AIVM · "+result.fee+" · awaiting moderation"),node("p",result.answer),node("small","Job "+result.jobId+" · "+result.transaction));
    }catch(e){review.textContent=sent?"Check Lightchain history before retrying. Payment may have settled. "+e.message:e.message}
    finally{input.disabled=quote.disabled=false}
   };
  }catch(e){review.textContent=e.message}
  finally{quote.disabled=false}
 };
}

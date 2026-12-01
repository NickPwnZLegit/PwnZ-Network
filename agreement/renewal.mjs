// Canonical agreement text is copied unchanged from Light of Hope.
// All three sites read and write the same agreements/{Firebase UID} record.
import {AGREEMENT, getAgreementExpiryDate} from "./network-current.mjs";
import {doc,collection,setDoc,serverTimestamp,Timestamp} from "https://www.gstatic.com/firebasejs/12.19.0/firebase-firestore.js";
function el(tag,text,className){
 const node=document.createElement(tag);
 if(text!==undefined)node.textContent=text;
 if(className)node.className=className;
 return node;
}
export function showNetworkAgreement({container,db,user,onAccepted}){
 if(!container||!db||!user)throw Error("A signed-in member is required to renew the network agreement.");
 container.replaceChildren();
 const style=el("style");
 style.textContent=`
 .network-agreement{color:#eafaff;line-height:1.52;font:15px system-ui,sans-serif}
 .network-agreement .network-agreement-scroll{max-height:min(37vh,315px);min-height:200px;overflow-y:auto;overscroll-behavior:contain;border:1px solid #59728b;background:#071525;padding:13px;border-radius:12px;scrollbar-gutter:stable}
 .network-agreement .network-agreement-scroll article{margin:0 0 17px;padding-bottom:8px;border-bottom:1px solid #28435b}
 .network-agreement h3{font-size:1rem;margin:0 0 8px;color:#b4e8ff}
 .network-agreement .network-agreement-scroll p{font-size:.9rem;line-height:1.55;margin:5px 0}
 .network-agreement label{display:flex;gap:11px;align-items:flex-start;padding:13px 0}
 .network-agreement label input{width:22px;height:22px;flex-shrink:0;margin:0;accent-color:#62efba}
 .network-agreement button{display:block;width:100%;padding:13px;border:0;border-radius:11px;background:linear-gradient(100deg,#51a7f3,#65edaf);color:#082238;font:700 16px system-ui,sans-serif;cursor:pointer}
 .network-agreement button:disabled{opacity:.55;cursor:wait}
 .network-agreement .network-agreement-status{color:#c8f4dd;min-height:2em;font-weight:650}
 `;
 const box=el("section",undefined,"network-agreement");
 const title=el("h3","One community agreement · Light of Hope Network");
 const version=el("p","Official Light of Hope Community Rules Agreement · "+AGREEMENT.version+" · "+AGREEMENT.validityDays+" days");
 const intro=el("p","This same agreement covers Light of Hope, EdenNetwork and PwnZ. Acceptance updates one private account receipt, not three separate agreements. No new Eden RealID is created.");
 const scroll=el("div",undefined,"network-agreement-scroll");
 scroll.setAttribute("role","region");
 scroll.setAttribute("tabindex","0");
 scroll.setAttribute("aria-label","Full shared Community Rules Agreement; scroll to read");
 for(const section of AGREEMENT.sections){
  const article=el("article"),h=el("h3",section.title);article.append(h);
  for(const paragraph of section.paragraphs)article.append(el("p",paragraph));
  scroll.append(article);
 }
 const acknowledge=el("p",AGREEMENT.acknowledgement);
 const label=el("label"),check=el("input");check.type="checkbox";
 label.append(check,el("span","I have reviewed and agree to the full current Community Rules Agreement for Light of Hope, EdenNetwork and PwnZ."));
 const button=el("button","Accept / Renew for 30 Days");button.type="button";button.disabled=true;
 check.addEventListener("change",()=>button.disabled=!check.checked);
 const status=el("p","", "network-agreement-status");status.setAttribute("role","status");status.setAttribute("aria-live","polite");
 button.addEventListener("click",async()=>{
  if(!check.checked)return;
  button.disabled=true;status.textContent="Saving your shared agreement…";
  try{
   // Use the Firebase auth account's UID, never a user-entered Eden name.
   const uid=user.uid;
   const now=new Date();
   const receipt={
    uid,agreementId:AGREEMENT.id,agreementVersion:AGREEMENT.version,
    effectiveLabel:AGREEMENT.effectiveLabel,accepted:true,
    acceptedAt:serverTimestamp(),acceptedAtClient:Timestamp.fromDate(now),
    expiresAt:Timestamp.fromDate(getAgreementExpiryDate(now)),
    validityDays:AGREEMENT.validityDays,updatedAt:serverTimestamp()
   };
   await setDoc(doc(db,"agreements",uid),receipt,{merge:true});
   status.textContent="Agreement renewed for 30 days. Your account stays connected across the network.";
   // Keep a separate audit entry where the deployed rules permit it.
   // An audit failure must never falsely undo a successfully saved receipt.
   try{
    const history=doc(collection(db,"agreementHistory",uid,"acceptances"));
    await setDoc(history,{...receipt,historyRecordId:history.id});
   }catch{
    status.textContent="Shared agreement renewed. The optional history entry could not be confirmed.";
   }
   if(typeof onAccepted==="function")await onAccepted(receipt);
  }catch(error){
   status.textContent="Unable to renew: "+(error?.message||"Please retry on this account.");
   button.disabled=false;
  }
 });
 box.append(title,version,intro,scroll,acknowledge,label,button,status);
 container.append(style,box);
 return ()=>container.replaceChildren();
}

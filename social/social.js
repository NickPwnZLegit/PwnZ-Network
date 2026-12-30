import {askHI} from "./hi/ask.mjs";
import {showNetworkAgreement} from "../agreement/renewal.mjs";
import { initializeApp } from "https://www.gstatic.com/firebasejs/12.19.0/firebase-app.js";
import { getAuth, onAuthStateChanged, signInWithEmailAndPassword, createUserWithEmailAndPassword, signOut, setPersistence, browserLocalPersistence } from "https://www.gstatic.com/firebasejs/12.19.0/firebase-auth.js";
import { evaluatePwnzBadges } from "./badges.js";
import {parsePwnzMediaLink,extractPwnzMediaCards,safePwnzEmbedUrl} from "./external-media.mjs";
import {filterGamingPosts,mediaForPost} from "./feed-view.mjs";
import {validateClipMetadata,validateClipDuration,CLIP_DURATION_SECONDS} from "./clip-intake-policy.mjs";
import { getFirestore, doc, collection, getDoc, getDocs, runTransaction, addDoc, setDoc, deleteDoc, serverTimestamp, query, where, orderBy, limit, onSnapshot } from "https://www.gstatic.com/firebasejs/12.19.0/firebase-firestore.js";

const $ = id => document.getElementById(id);
let firebaseStartup=null;
let firebaseStartupError=null;
let agreementPanelUid=null;
let agreementPanelCleanup=null;
function syncRenewalPanel(){
 const host=$("network-agreement-renewal");
 if(!host)return;
 const required=Boolean(state.user&&state.db&&state.edenActive&&!state.verifiedEden);
 if(!required){if(agreementPanelCleanup)agreementPanelCleanup();agreementPanelCleanup=null;agreementPanelUid=null;return;}
 if(agreementPanelUid===state.user.uid)return;
 if(agreementPanelCleanup)agreementPanelCleanup();
 agreementPanelUid=state.user.uid;
 agreementPanelCleanup=showNetworkAgreement({container:host,db:state.db,user:state.user,onAccepted:async()=>{
   if(!state.user||state.user.uid!==agreementPanelUid)return;
   await checkEdenStatus();
   state.agreementCurrent=state.edenActive&&state.verifiedEden;
   renderSession();
   if(state.agreementCurrent)notice("Shared 30-day agreement renewed on PwnZ. It is now recognized across the Light of Hope network.");
   else notice("Receipt saved. Recheck your existing Eden account and membership activation.");
 }});
}
const escapeHTML = str => String(str ?? "").replace(/[&<>"']/g, c => ({ "&":"&amp;", "<":"&lt;", ">":"&gt;", '"':"&quot;", "'":"&#39;" }[c]));
const EDEN_AGREEMENT_VERSIONS=new Set(['v16-2026.08.27.1','ecosystem-2026.11.18.1']);
const handlePattern = /^[a-z][a-z0-9_]{2,23}$/; // Legacy display and lookup remain valid.
const newHandleAllowed = h => handlePattern.test(h) && (h.match(/[a-z]/g)||[]).length>=7;
const edenNamePattern = /^[A-Za-z0-9](?:[A-Za-z0-9 ._-]*[A-Za-z0-9])?$/;
const normalizeEdenName = name => String(name||"").normalize("NFKC").trim().replace(/\s+/g," ").toLowerCase();
let refreshAfterWrite=false,feedFilter="latest",feedStatus="loading",feedBusy=false,feedTimer=null,feedEpoch=0;
const state = {auth:null,db:null,user:null,profile:null,unsubscribe:null,posts:[],following:new Set(),verifiedEden:false,postCount:0,youtubeCount:0,authMode:"register",badgeStatsReady:false,agreementCurrent:false,edenActive:false,edenAgreementExpired:false,edenAgreementExpiryMs:0,renewalSignedOut:false,authAction:"signin",backendReady:false,applicationsReady:false,gamertagRegistrationReady:false,edenRegistrarReady:false,pairedRegistrationReady:false,edenLookup:"unchecked",edenName:"",displayIdentity:"eden"};
function notice(message){ $("notice").textContent=message; }
async function socialCall(action,fields={}){
 const user=state.user;if(!user||!state.backendReady||!state.profile||!state.agreementCurrent)throw Error("Verified Eden membership, Gamertag and current agreement required.");
 const token=await user.getIdToken();
 if(state.user?.uid!==user.uid)throw Error("Account changed.");
 const response=await fetch("/api/pwnz-social",{method:"POST",cache:"no-store",headers:{Authorization:"Bearer "+token,"Content-Type":"application/json"},body:JSON.stringify({action,...fields})});
 const data=await response.json().catch(()=>({}));if(!response.ok||!data.ok)throw Error(data.error||"Social service temporarily unavailable.");
 if(state.user?.uid!==user.uid)throw Error("Account changed.");return data;
}
async function publicSocial(view,id,latest=false){
 const q=new URLSearchParams({view,...(id?{id}:{}),...(latest?{latest:"1"}:{})});
 const response=await fetch("/api/pwnz-social?"+q);
 const data=await response.json().catch(()=>({}));if(!response.ok||!data.ok)throw Error(data.error||"Social service unavailable.");return data;
}
function loginStatus(message,kind="info"){
 const field=$("login-feedback");
 if(field){field.textContent=message;field.dataset.kind=kind;}
}
function explainAuthError(error){
 const code=String(error?.code||"");
 if(code==="auth/invalid-credential"||code==="auth/wrong-password"||code==="auth/user-not-found")return "This email and password were not accepted. Use your existing Light of Hope credentials, or reset your password on Light of Hope. No new Eden account is needed.";
 if(code==="auth/unauthorized-domain")return "Firebase has not authorized this website domain. An administrator must add pwnz.live to Authentication authorized domains.";
 if(code==="auth/network-request-failed")return "The connection to Firebase failed. Check your connection and try again.";
 if(code==="auth/too-many-requests")return "Too many sign-in attempts. Try again later or use the existing password recovery flow.";
 if(code==="auth/operation-not-allowed")return "Firebase email/password sign-in is disabled for this project.";
 return error?.message||"Sign-in could not be completed.";
}
// Client display setting only, per Firebase UID on this device. No auth impact.
function preferenceKey(uid){return "pwnz-display-choice-v1:"+uid;}
function readChoice(uid){try{return localStorage.getItem(preferenceKey(uid))==="pwnz"?"pwnz":"eden";}catch{return "eden";}}
function saveChoice(uid,v){try{localStorage.setItem(preferenceKey(uid),v);return true;}catch{return false;}}
function publicDisplayName(){
 if(!state.user)return "";
 const gamer=typeof state.profile?.handle==="string"&&handlePattern.test(state.profile.handle)?"@"+state.profile.handle:"";
 return state.displayIdentity==="pwnz"&&gamer?gamer:(state.edenActive&&state.edenName?state.edenName:"Eden account");
}
function getVideoId(url){try{const u=new URL(url), h=u.hostname.toLowerCase().replace(/^www\./,"");let id="";if(h==="youtu.be")id=u.pathname.split("/")[1]||"";else if(["youtube.com","m.youtube.com"].includes(h)){if(u.pathname==="/watch")id=u.searchParams.get("v")||"";else if(/^\/(shorts|embed|live)\//.test(u.pathname))id=u.pathname.split("/")[2]||"";}return /^[A-Za-z0-9_-]{11}$/.test(id)?id:null;}catch{return null;}}
function twitchName(raw){const v=String(raw||"").trim().replace(/^@/,"");return /^[A-Za-z0-9_]{3,25}$/.test(v)?v:"";}
async function init(){
 try{
  loginStatus("Connecting to secure Firebase email authentication…","pending");
  const response=await fetch("/api/pwnz-config",{cache:"no-store"});
  if(!response.ok)throw new Error("Configuration endpoint unavailable");
  const info=await response.json();
  if(!info.configured||!info.config){$("auth-panel").hidden=false; loginStatus("Firebase authentication is not configured. Please try again after the website configuration is restored.","error"); notice("Firebase authentication configuration is missing."); return;}
  state.backendReady=Boolean(info.feedReady);
  if(state.backendReady){try{const social=await publicSocial("status");state.backendReady=social.enabled===true;}catch{state.backendReady=false;}}
  if(state.backendReady&&$("notice").textContent==="Connecting to PwnZ Social…")notice("");
  state.applicationsReady=Boolean(info.applicationsReady);
  state.gamertagRegistrationReady=Boolean(info.gamertagRegistrationReady);
  state.edenRegistrarReady=Boolean(info.edenRegistrarReady);
  state.pairedRegistrationReady=Boolean(info.pairedRegistrationReady);
  // Initialize Authentication before configuring any optional social UI.
  // A non-critical profile-mode error must never prevent email/password sign-in.
  const app=initializeApp(info.config);
  state.auth=getAuth(app);
  loginStatus("Firebase email sign-in is ready. Use your existing Eden account credentials.","success");
  try{state.db=getFirestore(app);}catch(error){
    state.db=null;
    notice("Social data connection is unavailable. Email authentication remains available.");
  }
  try{chooseAuthMode(state.authMode);}catch(error){
    loginStatus("Firebase sign-in is ready; profile options could not load. Reload if this continues.","success");
  }
  // Keep the session on this device until logout or shared agreement expiry.
  try{await setPersistence(state.auth,browserLocalPersistence);}
  catch(error){
    // Some Android in-app browsers block persistent storage. Auth remains usable.
    notice("Persistent sign-in is unavailable in this browser; session-only authentication may apply.");
  }
  // Wait for Firebase to resolve the remembered session before rendering auth.
  onAuthStateChanged(state.auth,async user=>{
   feedEpoch++;
   if(user)$("auth-panel").hidden=true;
   else chooseAuthMode("eden");
   showTestHope(null);if($("share-eden"))$("share-eden").checked=false;state.user=user; state.profile=null; state.following=new Set();state.edenName="";state.displayIdentity=user?readChoice(user.uid):"eden";
   state.agreementCurrent=false;state.edenActive=false;state.verifiedEden=false;state.edenAgreementExpired=false;state.edenAgreementExpiryMs=0;state.edenLookup="unchecked";state.postCount=0;state.youtubeCount=0;state.badgeStatsReady=false;
   if(user){
     // Read only the signed-in user's own Eden and gamer profile even while
     // PwnZ posting/registration remains gated at the backend.
     await Promise.all([loadProfile(),checkEdenStatus()]);
     // Expired rules pause protected actions but never destroy the login session.
     // Remaining authenticated lets the member renew on this same website.
     state.renewalSignedOut=false;
     if(state.backendReady){await loadAgreement();await refreshBadgeProgress();}
   }
   state.agreementCurrent=state.edenActive?state.verifiedEden:state.agreementCurrent;
   renderSession(); if(state.backendReady)watchPosts();
   if(user&&state.edenActive&&!state.verifiedEden){
     notice("Your shared 30-day community agreement needs renewal. Review and accept it here to restore participation on all networks.");
     return;
   }
   if(!state.backendReady)notice(user?(state.gamertagRegistrationReady?"Signed in. Eden-linked Gamertag enrollment is available; posting and social features remain paused.":"Signed in. Gamertag registration and posting remain paused until their separate security gates are approved."):"Email sign-in is available. New member signup and PwnZ social features require their own release gates.");
  },error=>{
    loginStatus("Firebase could not restore your sign-in session: "+explainAuthError(error),"error");
    notice("Firebase sign-in session unavailable.");
  });
  // Long-lived browser sessions must enforce agreement expiry even without reload.
  window.setInterval(()=>{
   if(!state.user||!state.edenActive||!state.edenAgreementExpiryMs)return;
   if(Date.now()>=state.edenAgreementExpiryMs&&!state.edenAgreementExpired){
    state.agreementCurrent=false;state.verifiedEden=false;state.edenAgreementExpired=true;
    // Do not sign out. Restrict actions until the renewed receipt is verified.
    renderSession();
    notice("The agreement expired. Renew it in the panel on this page to restore community access.");
   }
  },30000);
 }catch(e){
   firebaseStartupError=explainAuthError(e);
   loginStatus("Sign-in service could not start: "+firebaseStartupError,"error");
   notice("Social connectivity unavailable. "+firebaseStartupError);
 }
}
async function loadAgreement(){
  // Only the shared Hope Network agreement grants PwnZ participation.
  // Historical PwnZ-only agreement records stay stored for migration.
  state.agreementCurrent=Boolean(state.edenActive&&state.verifiedEden);
}
function identityMessage(){
 if(!state.user)return "Choose an ecosystem account path above.";
 if(state.edenLookup==="unavailable")return "Signed in, but the Eden RealID status check could not be completed. No account was changed.";
 if(state.edenActive&&!state.gamertagRegistrationReady)return "✓ Existing Eden RealID recognized. PwnZ Gamertag registration is awaiting its separate security release.";
 if(state.edenActive&&!state.profile)return "✓ Eden RealID verified. Create your PwnZ Gamertag to activate your gaming profile; your Eden account stays the same.";
 if(!state.gamertagRegistrationReady)return "Firebase sign-in works. PwnZ Gamertag enrollment is paused; do not create another Eden RealID.";
 if(!state.edenActive)return "Signed in, but this account's existing Eden RealID is not yet verified here. Review or activate the original Light of Hope profile, then recheck. Do not register again.";
 return state.verifiedEden
  ?"✓ Eden RealID verified across the ecosystem. Your PwnZ Gamertag stays separate."
  :"✓ Eden RealID linked. Renew the current community agreement on Light of Hope before participating.";
}
function renderSession(){
 const signed=Boolean(state.user);
 $("auth-panel").hidden=signed; // Hide ALL signup/sign-in options once authenticated.
 $("profile-nav").hidden=!signed;
 if(!signed)selectProfileView(profileViewFromHash()==="feed"?"feed":"account");
 else if(location.hash==="#feed"||location.hash==="#identity-display-settings"||new URLSearchParams(location.search).get("view")==="feed"){selectProfileView(profileViewFromHash());history.replaceState(null,"",location.pathname+location.search);}
 $("renewal-signout-help").hidden=signed||!state.renewalSignedOut;
 $("eden-renewal").hidden=!(signed&&state.edenActive&&!state.verifiedEden);
 syncRenewalPanel();
 $("account-choices").hidden=signed;
 $("auth-help").hidden=signed;
 $("login-form").hidden=signed;$("signed-in").hidden=!signed;$("profile-form").hidden=!(signed&&state.backendReady&&state.agreementCurrent);
 $("compose").hidden=!(signed&&state.backendReady&&state.profile&&state.agreementCurrent);$("profile-display").hidden=!state.profile;
 $("signed-name").textContent=publicDisplayName();
 $("identity-display-settings").hidden=!(signed&&state.edenActive);
 $("resume-paired").hidden=!(signed&&!state.edenActive&&state.pairedRegistrationReady&&["missing-owner","missing-profile"].includes(state.edenLookup));
 const validGamertag=typeof state.profile?.handle==="string"&&handlePattern.test(state.profile.handle);
 $("display-eden-name").textContent=state.edenName||"Eden RealID active";
 $("display-gamer-name").textContent=validGamertag?"@"+state.profile.handle:"Not created yet";
 $("display-pwnz").disabled=!validGamertag;
 if(!validGamertag&&state.displayIdentity==="pwnz")state.displayIdentity="eden";
 $("display-choice").value=state.displayIdentity;
 $("display-settings-note").textContent="Eden RealID is your identity across all networks. A PwnZ Gamertag is a separate gaming name used only on PwnZ. This display choice is saved on this device until secure account-wide settings are released.";
 $("profile-role").textContent=state.profile?"Current role: PwnZ Member. Applications are reviewed, not automatically approved.":"";
 $("identity-state").textContent=identityMessage();
 $("identity-recovery").hidden=!signed||(state.gamertagRegistrationReady&&state.edenActive);
 $("identity-recovery-text").textContent=!state.gamertagRegistrationReady
  ?(state.edenActive?"Your Eden RealID is recognized. Gamertag registration requires the separate approved Eden-only Firestore gate.":"Your existing signed-in account is preserved. Enrollment is paused pending verified Eden ownership.")
  :(state.edenLookup==="unavailable"?"Eden verification is unavailable. Retry the check, without creating a new account."
   :"If your Eden RealID already exists on Light of Hope, review its activation or agreement there, then return using the same account.");
 renderBadges();
 if(state.profile){
  $("handle-current").textContent="@"+state.profile.handle;
  $("bio").value=state.profile.bio||"";$("twitch").value=state.profile.twitch||"";
  $("youtube").value=state.profile.youtube||"";
  $("handle-entry").hidden=true;
  $("role-application").hidden=!(signed&&state.applicationsReady&&state.edenActive&&state.agreementCurrent);
  $("role-availability").textContent=!state.applicationsReady?"Creator applications are paused while the independent approval service is verified.":!state.edenActive?"Activate your Eden RealID before applying.":!state.agreementCurrent?"Renew your 30-day Community Rules Agreement on Light of Hope to apply.":"Applications are open for verified Eden members. Your role remains PwnZ Member until reviewed.";
  $("profile-note").textContent=state.agreementCurrent?"Your PwnZ profile is ready, attached to your Eden account.":"Your Gamertag remains reserved. Renew your shared 30-day agreement on Light of Hope before participating."
 }else{
  $("handle-entry").hidden=!(signed&&state.gamertagRegistrationReady&&state.edenActive);
  $("role-application").hidden=true;
  $("role-availability").textContent="Create your PwnZ Gamertag under your Eden RealID to apply.";
  $("profile-note").textContent=signed?(!state.gamertagRegistrationReady
  ?"Gamertag registration is paused by the separate enrollment gate. Your Eden account is preserved."
  :state.edenLookup==="unavailable"?"Could not verify this account's Eden RealID. Recheck the connection."
  :state.edenActive?"Choose your PwnZ gamer name. It links to your Eden identity without replacing it."
  :"Review your existing Eden RealID on Light of Hope, then recheck here. Do not create a duplicate account."):"Sign in to create a PwnZ profile.";
 }
 const join=$("feed-join");join.textContent=!signed?"Sign in / Join":!state.agreementCurrent?"Review membership":!state.profile?"Create gaming profile":"My account";
 join.hidden=Boolean(signed&&state.profile&&state.agreementCurrent);
 if(!state.backendReady)feedStatus="paused";
 renderPosts();
}
async function loadProfile(){
 try{const snap=await getDoc(doc(state.db,"pwnzProfiles",state.user.uid));state.profile=snap.exists()?snap.data():null;}
 catch(e){notice("Profile read failed: "+e.message);}
}
async function checkEdenStatus(){
 if(!state.db||!state.user)return;
 try{
  const uid=state.user.uid;
  const [p,o,a]=await Promise.all([
   getDoc(doc(state.db,"profiles",uid)),
   getDoc(doc(state.db,"edenRealIdOwners",uid)),
   getDoc(doc(state.db,"agreements",uid))
  ]);
  const profile=p.exists()?p.data():null,owner=o.exists()?o.data():null,agreement=a.exists()?a.data():null;
  const active=Boolean(profile&&owner&&owner.uid===uid
    &&["active","grandfathered"].includes(owner.status)
    &&(profile.profileStatus==="active"||profile.edenRealIdStatus==="activated_v16"
      ||(owner.status==="grandfathered"&&owner.reservationType==="legacy-profile-migration"&&Number(profile.memberNumber)>0)));
  const expiry=agreement?.expiresAt?.toDate?.();
  state.edenAgreementExpiryMs=expiry instanceof Date?expiry.getTime():0;
  state.edenAgreementExpired=Boolean(active&&agreement?.accepted===true&&expiry instanceof Date&&expiry.getTime()<=Date.now());
  state.edenActive=active;
  state.edenName=active&&typeof owner.displayName==="string"&&owner.displayName.trim()
    ?owner.displayName.trim().slice(0,64)
    :active&&typeof profile.edenRealID==="string"?profile.edenRealID.trim().slice(0,64):"";
  state.edenLookup=active?"active":(!o.exists()?"missing-owner":!p.exists()?"missing-profile":"inactive");
  state.verifiedEden=Boolean(active&&agreement?.accepted===true
    &&EDEN_AGREEMENT_VERSIONS.has(agreement.agreementVersion)
    &&expiry instanceof Date&&expiry.getTime()>Date.now());
 }catch(e){state.edenActive=false;state.edenName="";state.verifiedEden=false;state.edenAgreementExpired=false;state.edenAgreementExpiryMs=0;state.edenLookup="unavailable";
  notice("Eden account verification could not be completed. Your PwnZ account was not changed.");}
}
function showTestHope(account){
 const box=$("hope-demo");
 const amount=account?.balanceMilli;
 box.hidden=!(state.profile&&state.user&&state.agreementCurrent&&Number.isSafeInteger(amount)&&amount>=0);
 $("hope-demo-amount").textContent=box.hidden?"":(amount/1000).toFixed(3);
}
$("hope-demo-refresh").addEventListener("click",refreshBadgeProgress);
async function refreshBadgeProgress(){
 if(!state.profile||!state.user||!state.backendReady||!state.agreementCurrent)return;
 try{const result=await socialCall("account");showTestHope(result.testHope);state.following=new Set(result.following||[]);state.postCount=result.postCount||0;state.youtubeCount=result.youtubeCount||0;state.badgeStatsReady=true;}
 catch{state.badgeStatsReady=false;notice("Activity badges and follows could not be verified. Try again later.");}
 renderBadges();
}
function renderBadges(){
 const host=$("badges");host.replaceChildren();
 const badgeList=evaluatePwnzBadges({hasProfile:Boolean(state.profile),
   postCount:state.postCount,followCount:state.following.size,
   youtubeCount:state.youtubeCount,verifiedEden:state.verifiedEden});
 badgeList.forEach(b=>{
  const card=document.createElement("div");card.className="badge-card"+(b.earned?" earned":"");
  const symbol=document.createElement("div");symbol.className="badge-symbol";symbol.textContent=b.symbol;
  const name=document.createElement("strong");name.textContent=b.name;
  const desc=document.createElement("small");desc.textContent=b.description;
  const status=document.createElement("span");status.className="badge-state";
  status.textContent=b.earned?"Earned":b.planned?"Future":"Locked";
  card.append(symbol,name,desc,status);host.append(card);
 });
 $("badges-note").textContent=state.profile
   ?(state.badgeStatsReady?"Cosmetic badges are calculated from actual community activity, not tokens or transferable NFTs.":"Member badge is active. Activity badges will appear after database indexing and verification.")
   :"Create your PwnZ profile to unlock your first badge.";
}
let profileView="account";
function selectProfileView(view){
 if(!["account","settings","creator","badges","feed"].includes(view))view="account";
 profileView=view;
 if(view==="feed")$("auth-panel").hidden=true;else if(!state.user&&state.auth)$("auth-panel").hidden=false;
 document.body.dataset.profileView=view;
 if(view==="feed"&&state.backendReady)void refreshFeed({force:true});
 document.querySelectorAll("[data-profile-view]").forEach(b=>b.setAttribute("aria-pressed",String(b.dataset.profileView===view)));
 document.querySelectorAll("[data-profile-area]").forEach(p=>p.classList.toggle("profile-section-off",p.dataset.profileArea!==view));
}
document.querySelectorAll("[data-profile-view]").forEach(b=>b.addEventListener("click",()=>selectProfileView(b.dataset.profileView)));
function profileViewFromHash(){return location.hash==="#feed"||new URLSearchParams(location.search).get("view")==="feed"?"feed":location.hash==="#identity-display-settings"?"settings":"account";}
selectProfileView(profileViewFromHash());
window.addEventListener("hashchange",()=>selectProfileView(profileViewFromHash()));
$("feed-join").addEventListener("click",()=>{selectProfileView("account");$(state.user?"profile-section":"auth-panel").scrollIntoView({block:"start",behavior:"smooth"});});
document.querySelectorAll("[data-feed-filter]").forEach(button=>button.addEventListener("click",()=>{feedFilter=button.dataset.feedFilter;renderPosts();}));
function chooseAuthMode(mode){
 state.authMode=mode;
 if(mode==="eden")state.authAction="signin";
 document.querySelectorAll("[data-auth-mode]").forEach(x=>{const selected=x.dataset.authMode===mode;x.setAttribute("aria-pressed",String(selected));x.querySelector(".choice-state").textContent=selected?"✓ SELECTED":"○ CHOOSE THIS";});
 $("account-mode-banner").dataset.mode=mode;
 $("account-mode-label").textContent=mode==="pwnz"?"✓ NEW ACCOUNT · CREATE BOTH NAMES":"✓ EXISTING MEMBER · SIGN IN";
 $("switch-account-mode").textContent=mode==="pwnz"?"Sign in instead":"New account instead";
 $("password").autocomplete=mode==="pwnz"?"new-password":"current-password";
 const creating=mode==="pwnz"&&state.authAction==="register";
 const newEden=$("new-eden-name");
 if(newEden)newEden.hidden=!creating;
 $("eden-realid").required=creating;
 $("new-pwnz-gamertag").required=creating;
 $("eden-realid").disabled=!creating;
 $("new-pwnz-gamertag").disabled=!creating;
 const existing=mode==="eden";
 $("existing-eden-verify").hidden=!existing;
 $("existing-eden-realid").required=existing;
 $("existing-eden-realid").disabled=!existing;
 $("paired-status").textContent=creating?(state.pairedRegistrationReady?"Both names must be confirmed together. Registration is available.":"New ecosystem registration is currently paused; existing Eden members can sign in and add a Gamertag."):"";
 $("new-account-warning").hidden=Boolean(state.user)||mode!=="pwnz"||state.authAction!=="register";
 if(mode==="eden"||state.authAction!=="register")$("no-existing-eden").checked=false;
 $("auth-submit").disabled=creating&&!state.pairedRegistrationReady;
 $("auth-submit").textContent=mode==="eden"?"Sign in with existing Eden account":state.authAction==="register"?"Create ecosystem account":"Sign in";
 $("auth-help").textContent=mode==="eden"
  ?"Already have an Eden RealID from Light of Hope, EdenNetwork or PwnZ? Use your existing email and password. Do not create another account or RealID."
  :(state.authAction==="register"
    ?"New PwnZ members choose their Eden RealID and PwnZ Gamertag together. Both names belong to one account, using email and password for current sign-in."
    :"Sign in to your existing transitional account. Your Eden identity remains the ecosystem anchor.");
}
document.querySelectorAll("[data-auth-mode]").forEach(x=>x.addEventListener("click",()=>{
 // A new member selecting the card must see dual-name registration immediately.
 if(x.dataset.authMode==="pwnz")state.authAction="register";
 chooseAuthMode(x.dataset.authMode);
 $("account-mode-banner").scrollIntoView({block:"start",behavior:"auto"});
}));
$("switch-account-mode").addEventListener("click",()=>{const next=state.authMode==="eden"?"pwnz":"eden";state.authAction=next==="pwnz"?"register":"signin";chooseAuthMode(next);$("account-mode-banner").scrollIntoView({block:"start",behavior:"auto"});});
async function refreshExistingEdenAccount(){
 if(!state.user||!state.db)return;
 const button=$("identity-recheck");if(button)button.disabled=true;
 try{
  await checkEdenStatus();
  if(state.backendReady)await loadAgreement();
  state.agreementCurrent=state.edenActive?state.verifiedEden:state.agreementCurrent;
  renderSession();
  notice(!state.gamertagRegistrationReady
   ?"Gamertag registration is still paused; your existing Eden account is unchanged."
   :state.edenLookup==="unavailable"?"Eden verification is temporarily unavailable."
   :state.edenActive?"Eden RealID recognized. Your Gamertag is available when the agreement is current."
   :"Eden RealID not verified here. Review the original Light of Hope profile, then recheck.");
 }finally{if(button)button.disabled=false;}
}
$("recheck-eden").addEventListener("click",refreshExistingEdenAccount);
$("identity-recheck").addEventListener("click",refreshExistingEdenAccount);
chooseAuthMode("eden");
$("display-choice").addEventListener("change",()=>{
 if(!state.user||!state.edenActive)return;
 const choice=$("display-choice").value;
 if(choice!=="eden" && !(choice==="pwnz"&&state.profile&&handlePattern.test(state.profile.handle))){
  $("display-choice").value="eden";return;
 }
 state.displayIdentity=choice;
 const saved=saveChoice(state.user.uid,choice);
 renderSession();
 notice(saved?"Display preference saved on this device.":"Display preference updated for this session; local storage was unavailable.");
});
async function loadFollowing(){return refreshBadgeProgress();}
async function refreshFeed({force=false,latest=false}={}){
 if(feedBusy&&latest){refreshAfterWrite=true;return;}
 if(feedBusy||!state.backendReady||(!force&&(profileView!=="feed"||document.hidden)))return;
 feedBusy=true;const epoch=feedEpoch;
 try{
  const data=await publicSocial("feed",null,latest);if(epoch!==feedEpoch)return;
  const next=Array.isArray(data.posts)?data.posts:[];
  const changed=JSON.stringify(next)!==JSON.stringify(state.posts)||feedStatus!=="ready";
  if(feedStatus==="error"&&$("notice").textContent==="Feed temporarily unavailable. Try again later.")notice("");
  state.posts=next;feedStatus="ready";if(changed)renderPosts();
 }catch{if(epoch===feedEpoch){feedStatus="error";renderPosts();notice("Feed temporarily unavailable. Try again later.");}}
 finally{feedBusy=false;if(refreshAfterWrite||feedEpoch!==epoch){const latest=refreshAfterWrite;refreshAfterWrite=false;void refreshFeed({force:true,latest});}}
}
function watchPosts(){
 if(feedTimer)clearInterval(feedTimer);
 if(profileView==="feed")void refreshFeed({force:true});
 feedTimer=setInterval(()=>void refreshFeed(),30000);
}
function renderPosts(){
 const host=$("posts");host.replaceChildren();
 if(!state.user&&["mine","following"].includes(feedFilter))feedFilter="latest";
 document.querySelectorAll("[data-feed-filter]").forEach(b=>{
  b.disabled=["mine","following"].includes(b.dataset.feedFilter)&&!state.user;
  b.setAttribute("aria-pressed",String(b.dataset.feedFilter===feedFilter));
 });
 const rows=filterGamingPosts(state.posts,feedFilter,{uid:state.user?.uid,following:state.following});
 if(!rows.length){const empty=document.createElement("div");empty.className="pwnz-feed-empty";
  empty.textContent=feedStatus==="loading"?"Connecting to the gaming feed…":feedStatus==="paused"?"Community posting and feed access are awaiting the existing social service release. You can still explore public gaming destinations.":feedStatus==="error"?"The gaming feed is temporarily unavailable.":feedFilter==="following"?"No posts from followed players in this loaded feed.":feedFilter==="clips"?"No video clips in this loaded feed.":feedFilter==="mine"?"No posts from your account in this loaded feed.":"No published gaming posts yet.";
  host.append(empty);return;
 }
 rows.forEach(post=>{
  const card=document.createElement("article");card.className="post";
  const top=document.createElement("div");top.className="post-top";
  const identity=document.createElement("div");identity.className="pwnz-post-identity";
  const avatar=document.createElement("span");avatar.className="pwnz-post-avatar";avatar.textContent=String(post.authorHandle||"P").slice(0,1).toUpperCase();avatar.setAttribute("aria-hidden","true");
  const meta=document.createElement("div");const handle=document.createElement("strong");const tag="@"+(post.authorHandle||"creator");
  handle.textContent=post.postHeader?.eden?"Eden RealID · "+post.postHeader.eden:tag;
  top.dataset.style=["sky","bloom","aurora","sunrise"].includes(post.postHeader?.style)?post.postHeader.style:"daylight";
  const time=document.createElement("small");const date=post.createdAtIso?new Date(post.createdAtIso):null;time.textContent=date instanceof Date&&!Number.isNaN(date.valueOf())?date.toLocaleDateString():"Gaming community";if(post.postHeader?.eden)time.textContent=tag+" · "+time.textContent;
  const realm=document.createElement("span");realm.className="post-realm";realm.textContent="PwnZ Gaming";
  meta.append(handle,time);identity.append(avatar,meta);top.append(identity,realm);
  const canFollow=state.user&&state.user.uid!==post.authorUid&&state.profile&&state.agreementCurrent;
  if(canFollow){
   const follow=document.createElement("button");follow.type="button";follow.className="mini";
   follow.textContent=state.following.has(post.authorUid)?"Following":"Follow";
   follow.addEventListener("click",async()=>{follow.disabled=true;try{const r=await socialCall("follow",{targetUid:post.authorUid,active:!state.following.has(post.authorUid)});if(r.active)state.following.add(post.authorUid);else state.following.delete(post.authorUid);renderBadges();renderPosts();}catch(e){notice(e.message);follow.disabled=false;}});
   top.append(follow);
  }
  const title=document.createElement("h3");title.textContent=post.title||"Creator update";
  const body=document.createElement("p");body.textContent=post.body||"";
  card.append(top,title,body);
  // A deliberate click opens an official allowlisted embed on PwnZ.
  // No third-party iframe or video is loaded until the viewer opts in.
  const linked=mediaForPost(post);
  for(const media of linked.slice(0,4)){
   const frame=document.createElement("section");frame.className="pwnz-video-card";
   const brand=document.createElement("strong");brand.textContent=media.provider.toUpperCase()+" video";
   const controls=document.createElement("div");controls.className="pwnz-video-actions";
   const play=document.createElement("button");play.type="button";play.className="mini";
   play.textContent="▶ Expand & play";
   const original=document.createElement("a");original.href=media.url;original.target="_blank";
   original.rel="noopener noreferrer";original.className="mini";
   original.textContent="Original link ↗";original.setAttribute("aria-label","Open original video on "+media.provider);
   const status=document.createElement("small");status.className="muted";
   status.textContent="Playback stays on PwnZ when the original provider allows embedding.";
   play.addEventListener("click",()=>{
    const prior=frame.querySelector("iframe");
    if(prior){const wrapper=prior.closest(".video");prior.remove();wrapper?.remove();play.textContent="▶ Expand & play";play.setAttribute("aria-expanded","false");return;}
    const url=safePwnzEmbedUrl(media,window.location.hostname);
    if(!url){status.textContent="This link cannot be embedded safely; open the original.";return;}
    const wrapper=document.createElement("div");wrapper.className="video";
    const iframe=document.createElement("iframe");
    iframe.src=url;iframe.title=media.provider+" embedded video";
    iframe.loading="lazy";iframe.referrerPolicy="strict-origin-when-cross-origin";
    iframe.allow="autoplay; encrypted-media; picture-in-picture; fullscreen";
    iframe.allowFullscreen=true;wrapper.append(iframe);frame.append(wrapper);
    play.textContent="■ Collapse & stop";play.setAttribute("aria-expanded","true");
   });
   play.setAttribute("aria-expanded","false");
   controls.append(play,original);
   if(media.provider==="twitch"){const live=document.createElement("a");live.className="mini";live.href="/live/?channel="+encodeURIComponent(media.twitch);live.textContent="Watch in PwnZ Live";controls.append(live);brand.textContent="Twitch channel";status.textContent="Stream availability depends on the broadcaster. Open PwnZ Live for the full viewer and chat.";} 
   frame.append(brand,controls,status);card.append(frame);
  }
  const actions=document.createElement("div");actions.className="post-actions";
  const comment=document.createElement("button");comment.type="button";comment.className="mini";comment.textContent="Comments";
  const commentsBox=document.createElement("div");commentsBox.hidden=true;commentsBox.className="comment-box";
  comment.setAttribute("aria-expanded","false");comment.addEventListener("click",()=>{commentsBox.hidden=!commentsBox.hidden;comment.setAttribute("aria-expanded",String(!commentsBox.hidden));if(!commentsBox.hidden)loadComments(post.id,commentsBox);});
  if(state.user&&state.profile&&state.agreementCurrent){
   const heart=document.createElement("button");heart.type="button";heart.className="mini";heart.textContent="♡ Heart";
   heart.setAttribute("aria-label","Toggle heart for this post");
   heart.addEventListener("click",async()=>{heart.disabled=true;try{const r=await socialCall("heart",{id:post.id});heart.textContent=r.active?"♥ Hearted":"♡ Heart";heart.setAttribute("aria-pressed",String(r.active));}catch(e){notice(e.message);}finally{heart.disabled=false;}});
   actions.append(heart);
  }
  actions.append(comment);
  if(state.backendReady&&state.agreementCurrent&&state.user?.uid===post.authorUid){const del=document.createElement("button");del.type="button";del.className="mini";del.textContent="Delete";del.addEventListener("click",async()=>{if(!confirm("Delete your post?"))return;try{await socialCall("remove-post",{id:post.id});state.posts=state.posts.filter(x=>x.id!==post.id);renderPosts();await refreshBadgeProgress();notice("Post removed.");}catch(e){notice(e.message);}});actions.append(del);}
  if(state.user&&state.profile&&state.agreementCurrent&&state.user.uid!==post.authorUid){const report=document.createElement("button");report.className="mini";report.type="button";report.textContent="Report";report.onclick=()=>reportContent("post",post.id,report);actions.append(report);}
  if(post.status==="published"){
   const media=/^[A-Za-z0-9_]{1,25}$/.test(post.twitch||"") ? "https://www.twitch.tv/"+post.twitch :
     /^[a-zA-Z0-9_-]{11}$/.test(post.youtubeId||"") ? "https://www.youtube.com/watch?v="+post.youtubeId : "";
   card.append(askHI({target:post.approvedCreator?{kind:"pwnz",category:"pwnz",id:post.id,creatorId:post.authorUid}:null,token:()=>state.user?.getIdToken(),key:"pwnz:"+post.authorUid,name:handle.textContent,title:post.title,body:post.body,media},async()=>{
    if(!state.user)return {};
    const profile=await getDoc(doc(state.db,"pwnzPublicProfiles",post.authorUid));
    return {bio:profile.data()?.bio};
   }));
  }
  card.append(actions,commentsBox);host.append(card);
 });
}
async function reportContent(targetKind,id,button){
 const reason=window.prompt("Why should this content be reviewed? (10–400 characters)");if(!reason||reason.trim().length<10||reason.length>400)return;
 button.disabled=true;try{const r=await socialCall("report",{targetKind,id,reason});notice(r.message||"Report sent privately.");}
 catch(e){notice(e.message);}finally{button.disabled=false;}
}
async function loadComments(postId,box){
 box.replaceChildren();
 const list=document.createElement("div");list.className="comment-list";list.textContent="Loading comments…";box.append(list);
 try{
  const result=await publicSocial("comments",postId);const comments=result.comments||[];
  list.replaceChildren();
  if(!comments.length)list.textContent="No comments yet.";
  comments.forEach(c=>{const entry=document.createElement("div");entry.className="comment";
   const name=document.createElement("strong");name.textContent="@"+(c.authorHandle||"member")+": ";
   const text=document.createElement("span");text.textContent=c.body||"";
   entry.append(name,text);
   if(state.backendReady&&state.agreementCurrent&&state.user?.uid===c.authorUid){const del=document.createElement("button");del.className="mini";del.type="button";del.textContent="Remove";del.addEventListener("click",async()=>{try{await socialCall("remove-comment",{id:c.id});await loadComments(postId,box);}catch(e){notice(e.message);}});entry.append(del);}
   if(state.user&&state.profile&&state.agreementCurrent&&state.user.uid!==c.authorUid){const report=document.createElement("button");report.className="mini";report.type="button";report.textContent="Report";report.onclick=()=>reportContent("comment",c.id,report);entry.append(report);}
   list.append(entry);
  });
  if(state.user&&state.profile&&state.agreementCurrent){
   const form=document.createElement("form");form.className="comment-form";
   const input=document.createElement("input");input.required=true;input.maxLength=500;input.placeholder="Write a comment (max 500)…";input.setAttribute("aria-label","Write a comment");
   const submit=document.createElement("button");submit.className="mini";submit.textContent="Reply";
   form.append(input,submit);
   form.addEventListener("submit",async e=>{e.preventDefault();const body=input.value.trim();if(!body||!state.user||!state.profile||!state.agreementCurrent)return;submit.disabled=true;try{await socialCall("comment",{id:postId,body});void refreshBadgeProgress();await loadComments(postId,box);}catch(e){notice(e.message);submit.disabled=false;}});
   box.append(form);
  }else{const p=document.createElement("p");p.textContent="Sign in and create your PwnZ profile to comment.";box.append(p);}
 }catch(e){list.textContent="Comments unavailable: "+e.message;}
}
async function reservePairedIdentity(edenName,gamerName){
 if(!state.user||!state.auth)throw new Error("Sign in to your original email account to complete your paired identity.");
 if(!state.pairedRegistrationReady)
  throw new Error("Paired registration is not yet enabled. Your email account remains saved.");
 const eden=String(edenName||"").trim(),gamer=String(gamerName||"").trim().toLowerCase();
 if(!newHandleAllowed(gamer))throw new Error("New PwnZ Gamertags require at least seven letters, up to 24 characters.");
 if(eden.length<3||eden.length>32||!edenNamePattern.test(eden)||!handlePattern.test(gamer))
  throw new Error("Both names are required: Eden RealID must be 3–32 allowed characters and PwnZ Gamertag must be 3–24 lowercase letters, numbers or underscores.");
 const token=await state.user.getIdToken(true);
 const response=await fetch("/api/eden-realid",{
  method:"POST",
  headers:{"Authorization":"Bearer "+token,"Content-Type":"application/json"},
  body:JSON.stringify({action:"reserve-activate-pwnz",requestedName:eden,requestedGamertag:gamer})
 });
 const result=await response.json().catch(()=>({}));
 if(!response.ok||!result.ok)
  throw new Error((result.message||result.error||"Paired registration failed.")+" Use your original email account to resume. Do not create another account.");
 await Promise.all([checkEdenStatus(),loadProfile()]);
 if(!state.edenActive||!state.profile||state.profile.handle!==gamer)
  throw new Error("The reservation response succeeded, but account confirmation is not available. Recheck the same account; do not sign up again.");
 renderSession();
 return result;
}
$("resume-paired-submit").addEventListener("click",async()=>{
 const button=$("resume-paired-submit");button.disabled=true;
 try{
  if(!state.user||state.edenActive||!["missing-owner","missing-profile"].includes(state.edenLookup))
   throw new Error("This account cannot begin another Eden identity.");
  await reservePairedIdentity($("resume-eden-realid").value,$("resume-pwnz-gamertag").value);
  notice("Both names activated under the same account. Complete the shared 30-day community agreement before participating.");
 }catch(error){notice(error.message);}
 finally{button.disabled=false;}
});
$("login-form").addEventListener("invalid",()=>loginStatus("Please complete the highlighted field before signing in.","error"),true);
$("login-form").addEventListener("submit",async e=>{
 e.preventDefault();
 if(!state.auth&&firebaseStartup)await firebaseStartup;
 if(!state.auth){
   loginStatus(firebaseStartupError
     ?"Firebase sign-in could not start: "+firebaseStartupError
     :"Firebase sign-in is still loading. Reload this page if it persists.","error");
   return;
 }
 loginStatus("Verifying your email and password securely…","pending");
 const email=$("email").value.trim(),pass=$("password").value;
 const creating=state.authMode==="pwnz"&&state.authAction==="register";
 const requestedEdenRealId=creating?$("eden-realid").value.trim():"";
 const confirmExistingEden=creating?"":$("existing-eden-realid").value.trim();
 const requestedGamerTag=creating?$("new-pwnz-gamertag").value.trim().toLowerCase():"";
 $("auth-submit").disabled=true;
 try{
   if(!creating&&!confirmExistingEden)throw new Error("Enter your existing Eden RealID.");
   if(creating&&!state.pairedRegistrationReady)throw new Error("New ecosystem registration is paused until both names can be reserved together. Existing Eden members can sign in normally.");
   if(creating&&(requestedEdenRealId.length<3||requestedEdenRealId.length>32||!edenNamePattern.test(requestedEdenRealId)))throw new Error("Choose a valid Eden RealID (3–32 characters, letters, numbers, spaces, periods, underscores or hyphens).");
   if(creating&&!newHandleAllowed(requestedGamerTag))throw new Error("New PwnZ Gamertags require at least seven letters, up to 24 characters.");
   if(creating&&!handlePattern.test(requestedGamerTag))throw new Error("Choose a PwnZ Gamertag (3-24 lowercase letters, numbers or underscores, starting with a letter).");
   if(creating&&!$("no-existing-eden").checked)throw new Error("Already have an Eden RealID? Choose Existing member and sign in. Only create a new account if you have never joined this ecosystem.");
   let credential;
   if(creating)credential=await createUserWithEmailAndPassword(state.auth,email,pass);
   else credential=await signInWithEmailAndPassword(state.auth,email,pass);
   loginStatus("Email authentication successful. Checking the existing Eden RealID and community agreement…","pending");
   if(creating){
     // Firebase Auth creates the UID, but neither identity name is finalized
     // until the single trusted Firestore transaction confirms BOTH.
     state.user=credential.user;
     await reservePairedIdentity(requestedEdenRealId,requestedGamerTag);
     notice("Both names are linked to one account. Next: accept the shared 30-day Hope Network community agreement before using member features.");
   }else{
     state.user=credential.user;
     await checkEdenStatus();
     if(state.edenAgreementExpired){
       // Successful Firebase sign-in must remain active so renewal is possible.
       notice("Email sign-in successful. Renew the shared agreement below to restore protected participation.");
     }
     if(state.edenActive&&normalizeEdenName(confirmExistingEden)!==normalizeEdenName(state.edenName)){
       await signOut(state.auth);
       throw new Error("The Eden RealID does not match this authenticated account. Confirm your registered name and sign in again.");
     }
     if(state.authMode==="eden"&&!state.edenActive)throw new Error("This account does not have an activated Eden RealID. Review your original Light of Hope profile; do not register again.");
     notice(state.edenActive?"Eden account verified. Create your PwnZ gamer name if this is your first visit.":"Signed in. Finish Eden RealID setup before creating a PwnZ profile.");
   }
   $("password").value="";
   loginStatus(state.edenAgreementExpired
     ?"Email sign-in successful. Your agreement needs renewal. Review it below without signing out."
     :"Sign-in successful. Your existing account is recognized.","success");
   renderSession();
 }catch(error){
   const message=explainAuthError(error);
   loginStatus(message,"error");
   notice(message);
 }finally{$("auth-submit").disabled=state.authAction==="register"&&!state.pairedRegistrationReady;}
});
$("logout").addEventListener("click",()=>state.auth&&signOut(state.auth).catch(e=>notice(e.message)));
async function createPwnzGamertag(rawHandle){
 if(!state.user||!state.db||state.profile||!state.gamertagRegistrationReady||!state.edenActive)
  throw new Error("An activated Eden RealID and approved Gamertag registration gate are required.");
 const uid=state.user.uid,handle=String(rawHandle||"").trim().toLowerCase();
 if(!newHandleAllowed(handle))throw new Error("New PwnZ Gamertags require at least seven letters, up to 24 characters.");
 if(!handlePattern.test(handle))throw new Error("Use 3-24 lowercase letters, numbers or underscores, starting with a letter.");
 // Only the shared server registrar may create these records and consume a slot.
 const token=await state.user.getIdToken(true);
 const response=await fetch("/api/eden-realid",{
  method:"POST",
  headers:{"Authorization":"Bearer "+token,"Content-Type":"application/json"},
  body:JSON.stringify({action:"reserve-pwnz-gamertag",requestedGamertag:handle})
 });
 const result=await response.json().catch(()=>({}));
 if(!response.ok||!result.ok)throw new Error(result.message||result.error||"Gamertag registration is unavailable. Keep your original account.");
 if(state.user?.uid!==uid)throw new Error("Session changed. Reopen your original account.");
 await loadProfile();
 if(state.user?.uid!==uid||state.profile?.handle!==handle||state.profile?.uid!==uid)
  throw new Error("Reservation confirmation unavailable. Recheck your original account.");
 if(state.backendReady)await refreshBadgeProgress();
 renderSession();
 notice("PwnZ Gamertag linked to your existing Eden RealID.");
}
$("reserve").addEventListener("click",async()=>{
 $("reserve").disabled=true;
 try{await createPwnzGamertag($("handle").value);}
 catch(error){notice("Gamertag registration unavailable: "+error.message);}
 finally{$("reserve").disabled=false;}
});
$("profile-form").addEventListener("submit",async e=>{
 e.preventDefault();if(!state.profile)return;
 const bio=$("bio").value.trim(),twitch=twitchName($("twitch").value),youtube=$("youtube").value.trim();
 if(bio.length>300){notice("Bio is too long.");return;}
 if($("twitch").value.trim()&&!twitch){notice("Enter a valid Twitch channel name.");return;}
 if(youtube){try{const u=new URL(youtube);if(u.protocol!=="https:"||!["youtube.com","www.youtube.com","youtu.be"].includes(u.hostname))throw 0;}catch{notice("Only HTTPS YouTube links are supported.");return;}}
 try{await runTransaction(state.db,async tx=>{const own=doc(state.db,"pwnzProfiles",state.user.uid),pub=doc(state.db,"pwnzPublicProfiles",state.user.uid);await Promise.all([tx.get(own),tx.get(pub)]);tx.update(own,{bio,twitch,youtube,updatedAt:serverTimestamp()});tx.update(pub,{bio,updatedAt:serverTimestamp()});});await loadProfile();renderBadges();notice("Public PwnZ profile updated.");}
 catch(e){notice("Profile save failed: "+e.message);}
});
// Local-only preview, with revocable object URL. Browser video metadata is
// informational and never grants remote upload or publication.
let previewObjectURL=null;
function resetClipPreview(){
 if(previewObjectURL){URL.revokeObjectURL(previewObjectURL);previewObjectURL=null;}
 const player=$("clip-preview-player");player.pause();player.removeAttribute("src");player.load();player.hidden=true;
}
$("clip-preview-input").addEventListener("change",()=>{
 resetClipPreview();
 const file=$("clip-preview-input").files?.[0];
 if(!file){$("clip-preview-status").textContent="Choose a gameplay MP4 or WebM file for a private preview.";return;}
 const check=validateClipMetadata(file);
 if(!check.ok){$("clip-preview-input").value="";$("clip-preview-status").textContent=check.error;return;}
 previewObjectURL=URL.createObjectURL(file);
 $("clip-preview-player").src=previewObjectURL;
 $("clip-preview-player").onloadedmetadata=()=>{
  if(!validateClipDuration($("clip-preview-player").duration)){
   resetClipPreview();$("clip-preview-input").value="";
   $("clip-preview-status").textContent="Only gameplay clips up to "+CLIP_DURATION_SECONDS+" seconds can be previewed.";return;
  }
  $("clip-preview-player").hidden=false;
  $("clip-preview-status").textContent="This video is previewing only on your device; it has not been uploaded or published.";
 };
 $("clip-preview-player").onerror=()=>{
  resetClipPreview();$("clip-preview-status").textContent="Your browser could not decode this video.";
 };
});
window.addEventListener("pagehide",resetClipPreview);
$("compose").addEventListener("submit",async e=>{
 e.preventDefault();if(!state.profile||!state.user||!state.backendReady||!state.agreementCurrent)return;
 const title=$("title").value.trim(),body=$("body").value.trim(),raw=$("video-url").value.trim();
 let youtubeId=null,twitch="",externalMedia="";
 if(raw){
  try{
   const media=parsePwnzMediaLink(raw);
   if(!media)throw Error("Empty media link");
   if(media.provider==="youtube")youtubeId=media.youtubeId;
   else if(media.provider==="twitch")twitch=media.twitch;
   else externalMedia=media.url;
  }catch(e){notice(e.message||"Share a valid public video link.");return;}
 }
 const finalBody=externalMedia?(body?body+"\n":"")+externalMedia:body;
 if(finalBody.length>4000){notice("The story and media URL exceed the 4,000 character limit.");return;}
 if(!title&&!finalBody&&!youtubeId&&!twitch){notice("Add text or a supported video link.");return;}
 const submit=$("post-submit");submit.disabled=true;
 try{
  const result=await socialCall("publish",{showEden:$("share-eden").checked,title:title.slice(0,140),body:finalBody,...(youtubeId?{youtubeId}:{}),...(twitch?{twitch}:{})});
  $("compose").reset();resetClipPreview();await refreshBadgeProgress();if(result.status==="pending"){notice("Your link is awaiting human review. It will appear after approval.");return;}await refreshFeed({force:true,latest:true});notice("Post published to the PwnZ Gaming Feed.");
 }catch(e){notice("Unable to publish: "+e.message);}finally{submit.disabled=false;}
});
$("role-application").addEventListener("submit",async e=>{
 e.preventDefault();if(!state.user||!state.profile||!state.edenActive||!state.agreementCurrent||!state.applicationsReady){notice("Creator applications require an active Eden RealID, PwnZ Gamertag, current 30-day agreement and enabled application review service.");return;}
 const roleRequested=$("role-request").value;
 const category=({gamer:"pwnz-gamer",game_creator:"pwnz-game-creator",original_game:"pwnz-original-game"})[roleRequested];
 const summary=$("role-summary").value.trim(),favoriteGames=$("role-favorite").value.trim();
 const uploadGames=$("role-upload").value.trim(),method=$("role-method").value;
 const eventIdeas=$("role-events").value.trim(),accessModel=$("role-access").value;
 const exampleLink=$("role-example").value.trim(),rightsConfirmed=$("role-rights").checked;
 if(!category||summary.length<20||!favoriteGames){notice("Complete your category and favorite games.");return;}
 if(roleRequested!=="gamer"&&!rightsConfirmed){notice("Game publishers must confirm they have rights to distribute all code and assets.");return;}
 if(exampleLink){try{const u=new URL(exampleLink);if(u.protocol!=="https:")throw 0;}catch{notice("Use an HTTPS portfolio link.");return;}}
 const submit=$("role-submit");submit.disabled=true;
 try{
  const token=await state.user.getIdToken();
  const response=await fetch("/api/pwnz-apply",{
    method:"POST",headers:{"Authorization":"Bearer "+token,"Content-Type":"application/json"},
    body:JSON.stringify({category,organizationName:state.profile.handle,purpose:summary,communityImpact:"Creating and supporting an interactive PwnZ gaming community",role:roleRequested,website:exampleLink,socialLinks:[],answers:{favoriteGames,contentPlan:summary,uploadGames,method,eventIdeas,accessModel,rightsConfirmed:rightsConfirmed?"yes":"no"}})
  });
  const result=await response.json().catch(()=>({}));
  if(!response.ok)throw Error(result.error||"Application service unavailable.");
  $("role-application").reset();notice("Application saved for administrator review. Email notification status: "+(result.notificationStatus||"unknown")+". Your role remains PwnZ Member.");
 }catch(error){notice("Application not submitted: "+error.message+". You must have a PwnZ profile and a verified email or activated Eden RealID.");}
 finally{submit.disabled=false;}
});

firebaseStartup=init();

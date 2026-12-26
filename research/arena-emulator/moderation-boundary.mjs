// Offline fixture policy only. Inputs are invented, not authenticated records.
const fixture=s=>typeof s==="string"&&/^fixture-[a-z0-9-]{1,60}$/.test(s);
const exact=(o,keys)=>o&&typeof o==="object"&&!Array.isArray(o)&&Object.keys(o).sort().join(",")===keys.slice().sort().join(",");
const result=(ok,reason)=>Object.freeze({syntheticOnly:true,wouldAllow:ok,reason,canHost:false,canPublish:false,canApprove:false,canAuthenticate:false,canMoveFunds:false});
export function rehearseModeratedHost(input){
 const deny=r=>result(false,r);
 if(!exact(input,["synthetic","now","creator","game","map","event","reviewServiceAvailable"])||input.synthetic!==true||!Number.isSafeInteger(input.now)||input.now<0||input.reviewServiceAvailable!==true)return deny("invalid-or-unavailable");
 const {creator,game,map,event,now}=input;
 const reviewed=(x,keys)=>exact(x,[...keys,"status","reviewer","reviewedAt","expiresAt","reviewedByHuman"])&&x.status==="approved"&&x.reviewedByHuman===true&&fixture(x.reviewer)&&x.reviewer!==creator?.id&&Number.isSafeInteger(x.reviewedAt)&&x.reviewedAt>=0&&x.reviewedAt<=now&&Number.isSafeInteger(x.expiresAt)&&x.expiresAt>now;
 if(!reviewed(creator,["id","activeNativeMember","gamertagActive","agreementCurrent"])||!fixture(creator.id)||creator.activeNativeMember!==true||creator.gamertagActive!==true||creator.agreementCurrent!==true)return deny("creator-not-approved");
 if(!reviewed(game,["id","revision","creatorId","technicalPass","rightsReviewed"])||!fixture(game.id)||!fixture(game.revision)||game.creatorId!==creator.id||game.technicalPass!==true||game.rightsReviewed!==true)return deny("game-not-approved");
 if(!reviewed(map,["id","revision","creatorId","gameId","gameRevision","technicalPass","rightsReviewed"])||!fixture(map.id)||!fixture(map.revision)||map.creatorId!==creator.id||map.gameId!==game.id||map.gameRevision!==game.revision||map.technicalPass!==true||map.rightsReviewed!==true)return deny("map-not-approved");
 if(!reviewed(event,["id","revision","creatorId","gameId","gameRevision","mapId","mapRevision","rulesRevision","requestedRulesRevision","freeEntry","unranked","prizesEnabled"])||!fixture(event.id)||!fixture(event.revision)||!fixture(event.rulesRevision)||event.requestedRulesRevision!==event.rulesRevision||event.creatorId!==creator.id||event.gameId!==game.id||event.gameRevision!==game.revision||event.mapId!==map.id||event.mapRevision!==map.revision||event.freeEntry!==true||event.unranked!==true||event.prizesEnabled!==false)return deny("event-not-approved");
 return result(true,"synthetic-human-approved-host-chain");
}

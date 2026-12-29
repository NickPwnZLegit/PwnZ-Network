// Shared by the signer and gateway. Pin both the EIP-712 domain and the service.
export const chainId=9200,network="eip155:9200";
export const registry="0xfB15F90298e4CcD7106E76fFB5e520315cC42B0b";
export const recipient="0x1250Fc88c86469DfA4BCd429c0a20d49F884df45";
export const facilitator="0x3e84c3957f1752A8e66D33649acCF3a6780C84Cd";
export const address=v=>typeof v==="string"&&/^0x[0-9a-f]{40}$/i.test(v);
export const same=(a,b)=>address(a)&&address(b)&&a.toLowerCase()===b.toLowerCase();
export function validOffer(o){
 return o?.scheme==="prepaid-debit"&&o.network===network&&same(o.asset,registry)&&same(o.payTo,recipient)&&
  same(o.extra?.facilitatorAddress,facilitator)&&o.extra?.name==="LightChain JobRegistry"&&o.extra?.version==="1"&&
  typeof o.amount==="string"&&/^[1-9][0-9]{0,76}$/.test(o.amount)&&Number.isInteger(o.maxTimeoutSeconds)&&o.maxTimeoutSeconds>0&&o.maxTimeoutSeconds<=600;
}
export function lcai(value){
 const n=BigInt(value),fraction=String(n%1000000000000000000n).padStart(18,"0").replace(/0+$/,"");
 return String(n/1000000000000000000n)+(fraction?"."+fraction:"")+" LCAI";
}
export function debit({offer,payer,nonce,deadline},now=Math.floor(Date.now()/1000)){
 if(!validOffer(offer)||!address(payer)||!/^0x[0-9a-f]{64}$/i.test(nonce)||
   !Number.isSafeInteger(deadline)||deadline<=now||deadline>now+offer.maxTimeoutSeconds)
   throw Error("Invalid or expired Lightchain quote. Request a new price.");
 return {
  domain:{name:"LightChain JobRegistry",version:"1",chainId,verifyingContract:registry},
  types:{DebitAuthorization:[
   {name:"payer",type:"address"},{name:"payTo",type:"address"},{name:"facilitator",type:"address"},
   {name:"maxAmount",type:"uint256"},{name:"deadline",type:"uint256"},{name:"nonce",type:"bytes32"}]},
  primaryType:"DebitAuthorization",
  message:{payer,payTo:recipient,facilitator,maxAmount:offer.amount,deadline:String(deadline),nonce}
 };
}

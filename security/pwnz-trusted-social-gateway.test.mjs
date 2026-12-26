import test from "node:test";
import assert from "node:assert/strict";
import {readFileSync} from "node:fs";
import {createRequire} from "node:module";
const require=createRequire(import.meta.url),handler=require("../api/pwnz-social.js");
function res(){return {headers:{},setHeader(k,v){this.headers[k]=v},status(code){this.code=code;return this},json(data){this.data=data;return this}}}
test("proxy fails closed with disabled release and no cloud call",async()=>{delete process.env.PWNZ_SOCIAL_BACKEND_ENABLED;let r=res();await handler({method:"GET",query:{view:"status"}},r);assert.equal(r.data.enabled,false);r=res();await handler({method:"POST",body:{action:"publish"},headers:{}},r);assert.equal(r.code,503);});
test("proxy rejects unauthorized writes and admin actions",async()=>{process.env.PWNZ_SOCIAL_BACKEND_ENABLED="true";process.env.PWNZ_SHARED_FIREBASE_PROJECT_ID="fixture";process.env.PWNZ_FIREBASE_PROJECT_ID="fixture";let r=res();await handler({method:"POST",body:{action:"publish"},headers:{}},r);assert.equal(r.code,401);r=res();await handler({method:"POST",body:{action:"review-report"},headers:{authorization:"Bearer "+ "a".repeat(40)}},r);assert.equal(r.code,400);});
test("social feed and member directory do not write directly to social collections",()=>{for(const file of ["social/social.js","members/members.js"]){const s=readFileSync(new URL("../"+file,import.meta.url),"utf8");assert.doesNotMatch(s,/(?:addDoc|setDoc|deleteDoc)\((?:collection|doc)\([^\n]*"pwnz(?:Posts|Comments|Follows|Hearts)"/);assert.match(s,/\/api\/pwnz-social/);}});

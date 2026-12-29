import test from "node:test";
import assert from "node:assert/strict";
import {rank} from "../social/hi/network.mjs";
test("prefer current site instructions and abstain on missing information",()=>{
 const current={label:"Profile",url:"/social/",text:"Link your Gamertag to Eden RealID."};
 const draft={label:"Draft whitepaper",url:"/docs/draft.md",text:"Proposed Gamertag for Eden."};
 assert.equal(rank("How do I get my Gamertag?",[draft,current])[0].url,"/social/");
 assert.equal(rank("unrelated algebra",[draft,current]).length,0);
});

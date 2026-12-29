import test from "node:test";
import assert from "node:assert/strict";
import {rank} from "../social/hi/network.mjs";
test("prefer current site instructions and abstain on missing information",()=>{
 const current={label:"Profile",url:"/social/",text:"Link your Gamertag to Eden RealID."};
 const draft={label:"Draft whitepaper",url:"/docs/draft.md",text:"Proposed Gamertag for Eden."};
 assert.equal(rank("How do I get my Gamertag?",[draft,current])[0].url,"/social/");
 assert.equal(rank("unrelated algebra",[draft,current]).length,0);
});
test("network overview does not mask PwnZ token questions",()=>{
 const rows=[{text:"PwnZ.live is a browser-first network.",label:"Draft",url:"/docs/draft.md"},{text:"The token roadmap.",label:"Tokens",url:"/tokens/"}];
 assert.equal(rank("What is PwnZ?",rows)[0],rows[0]);
 assert.equal(rank("PwnZ token",rows)[0].url,"/tokens/");
});

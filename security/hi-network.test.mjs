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

import {ecosystemAnswers as ask} from "../social/hi/ecosystem.mjs";
test("HI distinguishes the three public networks and cites live help or proposed features",()=>{
 for(const [q,domain] of [["What is PwnZ?","pwnz.live"],["Where are authors?","www.light-of-hope.net"],["How does Eden voting work?","edennetwork.live"],["How do I use Twitch?","pwnz.live"]]){
  const result=ask(q)[0];assert.equal(new URL(result.url).hostname,domain);assert.ok(result.text.length>25);
 }
 assert.equal(new Set(ask("What is the ecosystem?").map(r=>new URL(r.url).hostname)).size,3);
 assert.equal(ask("quasars and redshift").length,0);
 assert.match(ask("How are PwnZ and Eden connected?")[0].text,/Gamertag/);
 assert.match(ask("What does Eden do?")[0].text,/EdenNetwork/);
 assert.match(ask("What are the post fees?")[0].text,/0\.001/);
 assert.match(ask("Ask questions about a creator")[0].text,/Free HI/);
});

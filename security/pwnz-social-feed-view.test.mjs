import test from "node:test";
import assert from "node:assert/strict";
import {readFileSync} from "node:fs";
import {filterGamingPosts,mediaForPost} from "../social/feed-view.mjs";
const entries=[{id:"a",status:"published",authorUid:"a",body:"https://youtu.be/ABCDEFGHIJK"},{id:"b",status:"published",authorUid:"b",body:"hello"},{id:"c",status:"pending",authorUid:"a",body:"unapproved"}];
test("filter only published loaded posts, never query or expose pending content",()=>{
 assert.deepEqual(filterGamingPosts(entries,"latest").map(x=>x.id),["a","b"]);
 assert.deepEqual(filterGamingPosts(entries,"clips").map(x=>x.id),["a"]);
 assert.deepEqual(filterGamingPosts(entries,"mine",{uid:"a"}).map(x=>x.id),["a"]);
 assert.deepEqual(filterGamingPosts(entries,"following",{uid:"a",following:new Set(["b"])}).map(x=>x.id),["b"]);
 assert.deepEqual(filterGamingPosts(entries,"mine"),[]);
});
test("malformed legacy records cannot crash a card",()=>{assert.deepEqual(mediaForPost({youtubeId:"invalid",twitch:"invalid!",body:""}),[]);assert.equal(mediaForPost(entries[0]).length,1)});
test("gaming destination routes to live community UI while preserving vault",()=>{
 const route=readFileSync(new URL("../community/index.html",import.meta.url),"utf8");
 const html=readFileSync(new URL("../social/index.html",import.meta.url),"utf8");
 const js=readFileSync(new URL("../social/social.js",import.meta.url),"utf8");
 assert.match(route,/location\.replace\("\/social\/\?view=feed#feed"\)/);
 assert.match(html,/community\/\?vault=1/);
 assert.match(js,/if\(state\.backendReady\)watchPosts\(\)/);
 assert.match(js,/state\.profile&&state\.agreementCurrent/);
});

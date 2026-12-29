import test from 'node:test'
import assert from 'node:assert/strict'
import {evidence,answer} from '../../social/hi/hope.mjs'
import {creatorJob} from './lightchain.mjs'
const post={key:'creator:a',name:'River',body:'Streams on Fridays.'}
test('public sources only, preserve differences and abstain on gaps',()=>{
 const rows=evidence(post,{bio:'Streams on Sundays.',email:'private',website:'javascript:alert(1)'})
 assert.equal(answer('streams',rows).length,2)
 assert.deepEqual(answer('home address',rows),[])
 assert.equal(answer('profile',rows).length,2)
 assert.deepEqual(answer('links',rows),[])
 assert.ok(!JSON.stringify(rows).includes('private'))
})
test('stale, mismatched and unreviewed page excerpts excluded',()=>{
 const url='https://example.org/'
 const entry={creator:post.key,url,approved:true,reviewedAt:'2026-01-01',expiresAt:'2027-01-01',excerpt:'Painting'}
 for(const change of [{approved:false},{creator:'creator:b'},{url:'https://other.example'},{expiresAt:'2026-01-02'},{}]){
  const rows=evidence(post,{website:url},[{...entry,...change}],Date.parse('2026-06-01'))
  assert.equal(answer('painting',rows).length,Object.keys(change).length?0:1)
 }
})
const ask={postId:'post',question:'When?',consentToPublish:true}
const mock={demo:false,verifySession:async()=>({address:'0x'+'a'.repeat(40),chainId:9200}),
 readMainnetBalance:async()=>1n,publicEvidence:async()=>evidence(post),consumeApprovedPayment:async()=>true,
 transport:async()=>Response.json({choices:[{message:{content:'Fridays [2]'}}],lightchain:{job_id:12}}),
 reviewAndPublishComment:async pair=>pair}
test('disabled by default',()=>assert.rejects(creatorJob(ask),/disabled/))
test('deny no consent, wrong chain, empty balance, no payment and missing receipt',async()=>{
 await assert.rejects(creatorJob({...ask,consentToPublish:false},mock),/consent/)
 await assert.rejects(creatorJob(ask,{...mock,verifySession:async()=>({chainId:8200})}),/wallet/)
 await assert.rejects(creatorJob(ask,{...mock,readMainnetBalance:async()=>0n}),/LCAI/)
 await assert.rejects(creatorJob(ask,{...mock,consumeApprovedPayment:async()=>false}),/disabled/)
 await assert.rejects(creatorJob(ask,{...mock,transport:async()=>Response.json({})}),/Incomplete/)
})
test('mocked response is paired with question for original post, no wallet in comment',async()=>{
 const pair=await creatorJob(ask,mock)
 assert.equal(pair.jobId,'12')
 assert.equal(pair.postId,ask.postId)
 assert.equal(pair.question,ask.question)
 assert.equal(pair.answer,'Fridays [2]')
 assert.ok(!JSON.stringify(pair).includes('0x'))
})

# HI:Hope Intelligence

Light of Hope owns the social intelligence layer. PwnZ uses the same versioned module locally. Keep the two implementations and tests in sync. Creator Q&A is the first task. Keep any later identity and moderation tasks isolated from this context.

1. Resolve a creator from the published post or its original publisher. Only the post visible to the viewer and selected fields from a public profile are eligible. Never use private profile fields or comments.
2. Match public evidence in the browser. Keep conflicting excerpts separate. Fall back to an explicit gap when sources are missing. This adapts the evidence handling principle from Hope Labs Test 15. No synthetic model weights or automated enforcement are used.
3. To include a linked page, review the public text and add a scoped excerpt to reviewed.mjs. Use the exact creator key, HTTPS URL and ISO review and expiry dates. Remove withdrawn entries. The demo ships with no snapshots and does not crawl or train on websites.
4. Free questions stay in the browser. Profile lookups send the creator identifier only. No wallet, payment, inference or comment writes.

The server adapter is offline and has no public endpoint. Before any release of paid questions, implement signed session verification, trusted native balance reads on chain 9200, explicit per-question authorization with replay protection and billing reconciliation, model credentials, public-only server retrieval, moderation and idempotent comment storage. Display the question and labelled AI answer together on the original post with sources and job ID. Recheck visibility on publication and deletion. A positive balance alone never authorizes payment.

Run node --test server/hi/social.test.mjs. All inference calls in tests use injected fixtures.

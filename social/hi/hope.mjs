// HI social demo. Only pass the visible post and its matching public profile.
// Use exact excerpts and keep differing evidence separate. Never train on viewer input.
const clean = value => typeof value === 'string' ? value.trim().slice(0,4000) : ''
const stop = new Set('how why what where when are were the who creator this that their they with can from tell about does have has there for more please and you'.split(' '))
const words = s => new Set((s.toLowerCase().match(/[\p{L}\p{N}]+/gu)||[]).filter(w=>w.length>1 && !stop.has(w)))

export function safeLink(value) {
  try {
    const url = new URL(clean(value))
    if(url.protocol==='https:' && !url.username && !url.password) return url.href
  } catch {}
}
export function evidence(post, profile={}, reviewed=[], now=Date.now()) {
  const rows=[]
  function add(label, value, url) {
    for(const text of clean(value).split(/\n+|(?<=[.!?])\s+/).filter(Boolean).slice(0,50)){
      if(!rows.some(row=>row.text===text)) rows.push({label,text:text.slice(0,500),url})
    }
  }
  add('Creator', post.name)
  for(const field of ['bio','description','tagline','impact']) add('Profile', profile[field])
  add('Post',post.title)
  add('Post',post.body)
  const links = [...new Set([profile.website,...(Array.isArray(profile.socialLinks)?profile.socialLinks:[]),...(Array.isArray(profile.links)?profile.links:[]),post.media]
    .map(x=>safeLink(x?.url||x)).filter(Boolean))]
  for(const url of links) add('Link',url,url)
  // Only use reviewed snapshots still associated with this creator and URL.
  for(const item of reviewed) {
    const url=safeLink(item.url)
    if(post.key && item.creator===post.key && links.includes(url) && item.approved===true &&
       Date.parse(item.reviewedAt)<=now && Date.parse(item.expiresAt)>now) add('Official page',item.excerpt,url)
  }
  return rows
}

export function answer(question, rows) {
  const q=clean(question).toLowerCase().replace(/[?!.]+$/,'').trim()
  const intent=/^(who (is|are) (this creator|they|the creator)|about( the creator)?|bio|profile|tell me about (this creator|the creator|them))$/.test(q)
    ? ['Creator','Profile'] : /^(links?|website|official links?|where can i follow (them|this creator))$/.test(q)
    ? ['Link'] : /^(post|what is this post about|summarize this post)$/.test(q) ? ['Post'] : null
  if(intent) return rows.filter(r=>intent.includes(r.label)).slice(0,5)
  const terms=words(q)
  if(!terms.size) return []
  return rows.filter(row=>{
    const content=words(row.text)
    return [...terms].filter(term=>content.has(term)).length>=Math.ceil(terms.size*0.6)
  }).slice(0,4)
}

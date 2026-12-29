import {reviewedSources} from "./reviewed.mjs"
import {answer,evidence} from './hope.mjs'

export function askHI(post, loadProfile, reviewed=reviewedSources) {
  function node(tag,text) {
    const el=document.createElement(tag)
    if(text) el.textContent=text
    return el
  }
  const panel=node('details')
  panel.className='hi-ask'
  panel.style.cssText='margin:10px 0;padding:9px 12px;border:1px solid #89b5ff55;border-radius:14px;background:#616ed411;overflow-wrap:anywhere;text-align:left'
  const summary=node('summary','✦ HI:Hope Intelligence · Ask')
  summary.style.cssText='cursor:pointer;font-weight:600;font-size:.93rem'
  panel.append(summary)
  panel.addEventListener('toggle',()=>{
    if(!panel.open || panel.childElementCount>1) return
    const form=node('form'), input=node('input'), send=node('button','Ask')
    form.style.cssText='display:flex;gap:6px;margin:8px 0'
    input.style.cssText='flex:1;min-width:0;padding:9px;font:inherit'
    input.placeholder='Ask about this post or creator'
    input.setAttribute('aria-label',input.placeholder)
    input.required=true
    input.maxLength=300
    send.className='secondary-btn mini'
    form.append(input,send)
    const output=node('div')
    output.setAttribute('role','status')
    const shortcuts=node('div')
    shortcuts.style.cssText='display:flex;flex-wrap:wrap;gap:6px;margin:6px 0'
    for(const label of ['Profile','Post','Links']){
      const chip=node('button',label)
      chip.type='button'
      chip.className='secondary-btn mini'
      chip.onclick=()=>{ input.value=label; form.requestSubmit() }
      shortcuts.append(chip)
    }
    panel.append(node('small','Free creator Q&A · Only you see this demo. Mainnet Q&A is off. No charges.'),shortcuts,form,output)
    let request=0
    form.onsubmit=async event=>{
      event.preventDefault()
      event.stopPropagation()
      const question=input.value.trim()
      if(!question) return
      const id=++request
      output.textContent='Checking sources…'
      let profile,failed=false
      try { profile=await loadProfile?.() } catch { failed=true }
      if(id!==request || !panel.isConnected) return
      const matches=answer(question,evidence(post,profile||{},reviewed))
      output.replaceChildren(node('small',failed?'Profile unavailable. Showing post sources only.':'HI:Hope Intelligence · Source excerpts, not a creator reply'))
      if(!matches.length) output.append(node('p','I couldn’t find that in the available sources. Try Profile, Post or Links.'))
      for(const row of matches){
        const p=node('p')
        p.append(node('strong',row.label+' · '))
        if(row.url){
          const link=node('a',row.text)
          link.href=row.url
          link.target='_blank'
          link.rel='noopener noreferrer nofollow'
          p.append(link)
        } else p.append(row.text)
        output.append(p)
      }
    }
  })
  return panel
}

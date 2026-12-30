const el=id=>document.getElementById(id)
const set=(id,value)=>{el(id).textContent=value}
let from='USDC', to='NOCK', version=0, current, timer
const historyRows=[]
document.documentElement.classList.toggle('dark',matchMedia('(prefers-color-scheme: dark)').matches)
el('mode').onclick=()=>document.documentElement.classList.toggle('dark')
el('guide').onclick=()=>document.querySelector('dialog').showModal()
for(const [name,address] of [['Pool',pool],['NOCK',tokens.NOCK[0]],['USDC',tokens.USDC[0]]]){
  const a=document.createElement('a')
  a.href='https://basescan.org/address/'+address
  a.textContent=name+' · '+address
  a.target='_blank'
  a.rel='noopener noreferrer'
  el('addresses').append(a)
}
function reset(message='Get a fresh quote for this amount'){
  version++
  clearTimeout(timer)
  current=null
  walletUI.invalidate()
  for(const id of ['floor','block','impact','out','exact'])set(id,'—')
  el('trade').hidden=true
  el('trade').removeAttribute('href')
  el('refresh').disabled=false
  set('refresh','Get quote')
  set('status',message)
}
function route(){
  set('from',from)
  set('to',to)
  const label=t=>(t==='NOCK'?'Wrapped NOCK':t)+' on Base'
  set('send',label(from))
  set('receive',label(to))
  set('native',from==='NOCK'?'First bridge native NOCK to Base. Wait for the matching mint and check your spendable balance before quoting. A confirmed deposit alone is insufficient.':'This quote ends on Base. Receiving native NOCK requires a separate bridge withdrawal. Check the destination wallet, bridge fees and final delivery independently.')
}
route()
el('amount').oninput=()=>reset()
el('flip').onclick=()=>{
  const next=current?display(current.out,tokens[to][1]):''
  ;[from,to]=[to,from]
  el('amount').value=next
  reset()
  route()
  walletUI.balances()
}
function minimum(){
  if(current)set('floor',display(current.out*(10000n-BigInt(el('slip').value))/10000n,tokens[to][1])+' '+to)
}
el('slip').onchange=()=>{minimum();walletUI.invalidate()}
el('refresh').onclick=async()=>{
  const value=el('amount').value.trim()
  try{units(value,tokens[from][1])}catch(e){reset(e.message);return}
  reset('Checking Base and pool contracts…')
  const id=version
  const started=Date.now()
  el('refresh').disabled=true
  try{
    const result=await quote(from,value)
    if(id!==version)return
    if(Date.now()-started>=30000)return reset('Quote expired · Refresh to retry')
    current={...result,asset:from,input:units(value,tokens[from][1])}
    const amount=display(result.out,tokens[to][1])
    const [whole,fraction=""]=amount.split(".")
    const clipped=fraction.length>6
    set("out",clipped?(whole==="0"&&!Number(fraction.slice(0,6))?"<0.000001":"≈"+whole+"."+fraction.slice(0,6)):amount)
    set("exact",amount+" "+to)
    set('impact',result.impact===null?'Unavailable':(Number(result.impact)/100).toFixed(2)+'%')
    set('block',result.block)
    minimum()
    historyRows.unshift(value+' '+from+' → '+amount+' '+to+' · Block '+result.block)
    historyRows.length=Math.min(5,historyRows.length)
    el('history').replaceChildren(...historyRows.map(line=>{
      const p=document.createElement('p')
      p.textContent=line
      p.style.overflowWrap='anywhere'
      return p
    }))
    el('trade').href='https://aerodrome.finance/swap?from='+tokens[from][0]+'&to='+tokens[to][0]
    el('trade').hidden=false
    set('status','Estimate only · Expires 30s after request')
    set('refresh','Refresh quote')
    el('refresh').disabled=false
    timer=setTimeout(()=>reset('Quote expired · Refresh to retry'),30000-(Date.now()-started))
    current.deadline=started+30000
    walletUI.render()
  }catch{if(id===version)reset('Quote unavailable · Check the amount or retry later')}
}
function expire(event){
  if(current&&Date.now()>=current.deadline){
    event.preventDefault()
    reset('Quote expired · Refresh to retry')
  }
}
document.addEventListener('visibilitychange',expire)
el('trade').onclick=expire
el('close').onclick=()=>document.querySelector('dialog').close()
function selectPanel(check,bridge=false){
  el('bridgePanel').hidden=!bridge
  el('bridgeTab').setAttribute('aria-pressed',String(bridge))
  el('routePanel').hidden=check||bridge
  el('checkPanel').hidden=!check
  el('routeTab').setAttribute('aria-pressed',String(!check&&!bridge))
  el('checkTab').setAttribute('aria-pressed',String(check))
  if(check)el('lookup').focus()
}
el('bridgeTab').onclick=()=>selectPanel(false,true)
el('routeTab').onclick=()=>selectPanel(false)
el('checkTab').onclick=()=>selectPanel(true)
let lookupId=0
function clearLookup(){
  lookupId++
  set('results','')
  el('scan').hidden=true
  el('scan').removeAttribute('href')
  el('check').disabled=false
}
el('lookup').oninput=clearLookup
el('lookup').onkeydown=e=>{if(e.key==='Enter')el('check').click()}
el('check').onclick=async()=>{
  clearLookup()
  const key=el('lookup').value.trim()
  if(!(addressPattern.test(key)||hashPattern.test(key))||BigInt(key)===0n){
    set('results','Enter a Base address or transaction hash starting with 0x')
    return
  }
  const id=lookupId
  el('check').disabled=true
  set('results','Reading Base…')
  try{
    const lines=await inspectBase(key)
    if(id!==lookupId)return
    el('results').replaceChildren(...lines.map(line=>{
      const p=document.createElement('p')
      p.textContent=line
      return p
    }))
    el('scan').href='https://basescan.org/'+(hashPattern.test(key)?'tx/':'address/')+key
    el('scan').hidden=false
  }catch{
    if(id===lookupId)set('results','Base lookup unavailable. Check the input and retry.')
  }finally{
    if(id===lookupId)el('check').disabled=false
  }
}

const {JSDOM}=require('jsdom')
const {readFileSync}=require('node:fs')
const {test}=require('node:test')
const assert=require('node:assert/strict')
const {wallet,order}=require('./execution.test.cjs')
const E=require('./dist/execution.js')
const source=readFileSync('dist/index.html','utf8')
const scripts=source.match(/<script defer[^^<>]*><\/script>/g).join('')
const html=source.replace(/<script defer[^^<>]*><\/script>/g,'').replace('</body>',scripts+'</body>').replace(/<script defer src="([\w.]+)"><\/script>/g,(_,name)=>'<script>'+readFileSync('dist/'+name,'utf8')+'</script>')
function start(t,saved){
 const o=order(),p=wallet(o)
 const dom=new JSDOM(html,{url:'https://localhost/',runScripts:'dangerously',beforeParse(w){
  if(saved)w.localStorage.setItem('nexus.swap.pending.v1',JSON.stringify(saved))
  w.matchMedia=()=>({matches:false});w.ethereum=p
  w.HTMLDialogElement.prototype.showModal=function(){this.open=true}
  w.HTMLDialogElement.prototype.close=function(){this.open=false}
  w.AbortSignal=AbortSignal
  w.fetch=async(_,options)=>{
   const requests=JSON.parse(options.body)
   const results=requests.length===2?['0x2105','0x123']: [E.assets.USDC,E.assets.NOCK,6,16,o.out,1234567].map(n=>'0x'+E.word(n))
   return {ok:true,json:async()=>results.map((result,id)=>({jsonrpc:'2.0',id,result}))}
  }
 }})
 t.after(()=>dom.window.close())
 return {p,get:id=>dom.window.document.getElementById(id),w:dom.window}
}
test('UI separates connection, review, cancel and rejection',async t=>{
 const {p,get}=start(t)
 await get('connect').onclick()
 await get('refresh').onclick()
 assert.equal(get('review').hidden,false)
 await get('review').onclick()
 assert.equal(get('reviewDialog').open,true)
 assert.match(get('terms').textContent,/100 USDC/)
 get('cancelTrade').click()
 assert.equal(p.sent.length,0)
 await get('review').onclick()
 p.reject=true
 await get('confirmTrade').onclick()
 assert.equal(p.sent.length,1)
 assert.match(get('walletStatus').textContent,/declined/)
 assert.equal(get('review').hidden,true)
})
test('UI invalidates review when amount changes',async t=>{
 const {get,p}=start(t)
 await get('connect').onclick()
 await get('refresh').onclick()
 await get('review').onclick()
 get('amount').oninput()
 assert.equal(get('reviewDialog').open,false)
 await get('confirmTrade').onclick()
 assert.equal(p.sent.length,0)
})
test('UI records a pending transaction before waiting for its receipt',async t=>{
 const {get,p,w}=start(t)
 await get('connect').onclick()
 await get('refresh').onclick()
 p.allowance=order().input
 await get('review').onclick()
 assert.match(get('reviewTitle').textContent,/Swap on Base/)
 const promise=get('confirmTrade').onclick()
 await new Promise(resolve=>setImmediate(resolve))
 assert.equal(JSON.parse(w.localStorage.getItem('nexus.swap.pending.v1')).kind,'swap')
 assert.equal(get('review').hidden,true)
 assert.equal(p.sent.length,1)
 w.close()
})
test('wallet percentages use token units and clear the last quote',async t=>{
 const {get}=start(t)
 await get('connect').onclick()
 await get('refresh').onclick()
 get('parts').children[1].click()
 assert.equal(get('amount').value,'50')
 assert.equal(get('review').hidden,true)
 get('parts').children[3].click()
 assert.equal(get('amount').value,'100')
 get('connect').click()
 assert.equal(get('funds').hidden,true)
})
test('reload restores a pending hash and blocks another review',async t=>{
 const hash='0x'+'7'.repeat(64)
 const {get,p}=start(t,{hash,kind:'swap'})
 assert.equal(get('pending').hidden,false)
 assert.equal(get('receipt').href,'https://basescan.org/tx/'+hash)
 await get('connect').onclick()
 await get('refresh').onclick()
 assert.equal(get('review').hidden,true)
 assert.equal(p.sent.length,0)
})
test('an amount edited without an input event cannot reuse the old minimum',async t=>{
 const {get,p}=start(t)
 await get('connect').onclick()
 await get('refresh').onclick()
 get('amount').value='500'
 await get('review').onclick()
 assert.equal(get('reviewDialog').open,false)
 assert.equal(p.sent.length,0)
})
test('a pending transaction in another tab invalidates review',async t=>{
 const {get,p,w}=start(t)
 await get('connect').onclick()
 await get('refresh').onclick()
 await get('review').onclick()
 w.dispatchEvent(new w.StorageEvent('storage',{key:'nexus.swap.pending.v1',newValue:JSON.stringify({kind:'swap',hash:'0x'+'8'.repeat(64)})}))
 assert.equal(get('reviewDialog').open,false)
 assert.equal(get('pending').hidden,false)
 assert.equal(p.sent.length,0)
})

const {keccak256,AbiCoder}=require('ethers')
const assert=require('node:assert/strict')
const E=require('../dist/execution.js')
const wallet={request:async({method,params=[]})=>{
 const r=await fetch('http://127.0.0.1:19667',{method:'POST',body:JSON.stringify({jsonrpc:'2.0',id:1,method,params}),headers:{'content-type':'application/json'}})
 const reply=await r.json()
 if(reply.error)throw Error(method+' '+JSON.stringify(reply.error))
 return reply.result
}}
const rpc=(method,...params)=>wallet.request({method,params})
module.exports=async()=>{
 const info=await rpc('anvil_nodeInfo')
 assert.ok(info.forkConfig?.forkUrl==='http://127.0.0.1:19666','Expected a local disposable Anvil fork')
 console.log('Fork block',await rpc('eth_blockNumber'))
 const [account]=await rpc('eth_accounts')
 const bal=async asset=>BigInt(await rpc('eth_call',{to:E.assets[asset],data:E.data('70a08231',account)},'latest'))
 const slot=keccak256(AbiCoder.defaultAbiCoder().encode(['address','uint256'],[account,9]))
 await rpc('anvil_setStorageAt',E.assets.USDC,slot,'0x'+E.word(1000000000n))
 assert.equal(await bal('USDC'),1000000000n)
 for(const [asset,input] of [['USDC',100000000n],['NOCK',1000n*10n**16n]]){
 const to=asset==='USDC'?'NOCK':'USDC'
 const before=await bal(to), paid=await bal(asset)
 const result=await rpc('eth_call',{to:E.router,data:E.data('5509a1ac',input,64,1,E.assets[asset],E.assets[to],0,E.factory)},'latest')
 const out=BigInt('0x'+result.slice(-64))
 for(const kind of ['approve','swap']){
 const o=E.order(asset,input,out,50,account,Date.now()+30000)
 const review=await E.prepare(wallet,o)
 assert.equal(review.kind,kind)
 const hash=await E.send(wallet,o,review,()=>true)
 let receipt; for(let t=0;t<12 && !receipt;t++){await new Promise(r=>setTimeout(r,750));receipt=await rpc('eth_getTransactionReceipt',hash)}
 assert.equal(receipt.status,'0x1')
 console.log('PASS',asset,kind,receipt.gasUsed)
 }
 assert.equal(paid-await bal(asset),input)
 assert.equal(await bal(to)-before,out)
 assert.equal(BigInt(await rpc('eth_call',{to:E.assets[asset],data:E.data('dd62ed3e',account,E.router)},'latest')),0n)
 console.log('PASS',asset,'balances and allowance',out)
 }
}

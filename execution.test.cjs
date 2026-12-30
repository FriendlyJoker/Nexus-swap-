const E=require('./dist/execution.js'),B=require('./dist/bridge.js')
const test=require('node:test'),assert=require('node:assert/strict')
const a='0x'+'a'.repeat(40),hash='0x'+'1'.repeat(64)
const order=()=>E.order('USDC',100000000n,123456789n,50,a,Date.now()+30000)
const word=n=>'0x'+E.word(n)
const amounts=o=>'0x'+[32,2,o.input,o.out].map(E.word).join('')
function wallet(o){
 const p={chain:'0x2105',account:a,sent:[],balance:o.input,allowance:0n,price:amounts(o),pool:'0x85f1aa3a70fedd1c52705c15baed143e675cd626',
 async request({method,params}){
  if(method==='eth_accounts'||method==='eth_requestAccounts')return [p.account]
  if(method==='eth_chainId')return p.chain
  if(method==='eth_estimateGas')return '0x33000'
  if(method==='eth_sendTransaction'){p.sent.push(params[0]);if(p.reject)throw Object.assign(Error('declined'),{code:4001});return hash}
  if(method==='eth_call'){
   const response={'70a08231':word(p.balance),'dd62ed3e':word(p.allowance),'874029d9':word(p.pool),'5509a1ac':p.price,'095ea7b3':word(1),'cac88ea9':p.price}
   return response[params[0].data.slice(2,10)]
  }
  throw Error(method)
 }}
 return p
}
for(const [allowance,kind] of [[0n,'approve'],[1n,'reset'],[100000000n,'swap']])test(kind+' reviewed independently',async()=>{
 const o=order(),p=wallet(o);p.allowance=allowance
 const r=await E.prepare(p,o)
 assert.equal(p.sent.length,0);assert.equal(kind,r.kind)
 await E.send(p,o,r,()=>true)
 assert.equal(p.sent.length,1)
 assert.equal(p.sent[0].data,kind==='swap'?E.swap(o,r.deadline):E.approve(kind==='reset'?0n:o.input))
 assert.equal(p.sent[0].value,'0x0')
})
for(const [field,value] of Object.entries({account:'0x'+'c'.repeat(40),balance:0n,allowance:1n,chain:'0x1',pool:a,price:amounts({...order(),out:1n})}))
 test('stop after change to '+field,async()=>{
 const o=order(),p=wallet(o),r=await E.prepare(p,o)
 p[field]=value
 await assert.rejects(E.send(p,o,r,()=>true))
 assert.equal(p.sent.length,0)
})
test('reject expired, cancelled or altered review',async()=>{
 const o=order(),p=wallet(o),r=await E.prepare(p,o)
 await assert.rejects(E.send(p,o,r,()=>false))
 await assert.rejects(E.send(p,o,{...r,tx:{...r.tx,to:a}},()=>true))
 await assert.rejects(E.prepare(p,{...o,expires:Date.now()-1}))
 assert.equal(p.sent.length,0)
})
test('never retry a declined wallet request',async()=>{
 const o=order(),p=wallet(o),r=await E.prepare(p,o)
 p.reject=true
 await assert.rejects(E.send(p,o,r,()=>true))
 assert.equal(p.sent.length,1)
})
test('reject zero minimum and unknown slippage',()=>{
 assert.throws(()=>E.order('USDC',1n,1n,50,a,1))
 assert.throws(()=>E.order('NOCK',1n,100n,9999,a,1))
})
const d={nicks:65536,evmAddress:a,base:{txHash:hash,block:10,mintedNock:1}}
const event={transactionHash:hash,address:E.assets.NOCK,topics:[require('./dist/quote.js').transferTopic,word(0),word(a)],data:word(10n**16n)}
const receipt={status:'0x1',transactionHash:hash,blockNumber:'0xa',logs:[event]}
test('bridge receipt must have one exact matching mint',()=>{
 assert.equal(B.verify(d,receipt),10n**16n)
 for(const change of [{status:'0x0'},{logs:[event,event]},{logs:[{...event,removed:true}]},{logs:[{...event,address:E.assets.USDC}]},{logs:[{...event,data:word(1)}]},{blockNumber:'0xb'},{transactionHash:word(7)}])
 assert.equal(B.verify(d,{...receipt,...change}),null)
 assert.equal(B.verify({...d,evmAddress:E.router},receipt),null)
})
test('a confirmed deposit is distinct from a mint across pages',async()=>{
 const key='A'.repeat(55)
 let offset=0
 const read=async()=>({ok:true,json:async()=>({bridge:{baseChainId:8453,baseToken:E.assets.NOCK},deposits:[{txId:offset?key:'B'.repeat(55),base:null,confirmations:420}],pagination:{hasMore:offset===0,offset:offset++}})})
 assert.equal((await B.lookup(key,null,read)).base,null);assert.equal(offset,2)
 await assert.rejects(B.lookup(hash,null,read))
})
module.exports={wallet,order}

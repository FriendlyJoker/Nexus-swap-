const {units,display,quote}=require('./dist/quote.js')
const test=require('node:test')
const assert=require('node:assert/strict')
test('token precision round trips',()=>{
 for(const p of [6,16])for(const n of [1n,1000000n,900719925474099300000000n])
   assert.equal(units(display(n,p),p),n)
})
test('invalid input stops before RPC',()=>{
 for(const s of ['','0','1e5','-1','1.0000001','Infinity',' 3'])assert.throws(()=>units(s,6))
})
const rows=['833589fcd6edb6e08f4c7c32d4f71b54bda02913','9b5e262cf9bb04869ab40b19af91d2dc85761722','6','10','2710','65'].map(s=>'0x'+s.padStart(64,'0'))
const mock=(values=rows,chain='0x2105')=>async calls=>{
 if(calls.length===2)return [chain,'0x123']
 assert.ok(calls.every(c=>c[1][1]==='0x123'))
 return values
}
test('pins contract reads to one block',async()=>{
 assert.deepEqual(await quote('USDC','100',mock()),{block:'291',out:10000n,impact:100n})
})
test('rejects wrong chain, wrong tokens, precision, zero and partial reads',async()=>{
 await assert.rejects(quote('NOCK','10',mock(rows,'0x1')))
 for(const i of [0,1,2,3,4])await assert.rejects(quote('NOCK','10',mock(rows.with(i,'0x'+'0'.repeat(64)))))
 await assert.rejects(quote('USDC','100',mock(rows.slice(0,5))))
})
const {transfers,transferTopic}=require('./dist/quote.js')
const hash='0x'+'1'.repeat(64)
const zero='0x'+'0'.repeat(64)
const key='0x'+'0'.repeat(24)+'a'.repeat(40)
const log={transactionHash:hash,address:'0x9b5e262cf9bb04869ab40b19af91d2dc85761722',topics:[transferTopic,zero,key],data:'0x'+(10n**16n).toString(16).padStart(64,'0')}
const receipt={transactionHash:hash,blockNumber:'0xff',status:'0x1',logs:[log]}
test('identifies mints, burns and transfers',()=>{
 for(const [a,b,kind] of [[zero,key,'Mint'],[key,zero,'Burn'],[key,key,'Transfer']]){
  const lines=transfers({...receipt,logs:[{...log,topics:[transferTopic,a,b]}]},hash)
  assert.ok(lines[1].startsWith(kind+' · 1 NOCK'))
  assert.match(lines[2],/alone do not confirm/)
 }
})
test('ignores other contracts and removed logs',()=>{
 const lines=transfers({...receipt,logs:[{...log,removed:true},{...log,address:'0x'+'3'.repeat(40)}]},hash)
 assert.match(lines[1],/^No NOCK/)
})
test('missing and reverted receipts never show delivery',()=>{
 assert.match(transfers(null,hash)[0],/No receipt/)
 assert.match(transfers({...receipt,status:'0x0'},hash)[0],/reverted/)
})
test('rejects mismatched hashes and malformed transfer data',()=>{
 assert.throws(()=>transfers(receipt,zero))
 assert.throws(()=>transfers({...receipt,logs:[{...log,data:'0x1'}]},hash))
})

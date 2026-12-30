// Public, read-only historical fixtures. Check the index and the actual mint separately.
const bridge=require('./dist/bridge.js')
const {batch}=require('./dist/quote.js')
const assert=require('node:assert/strict')
;(async()=>{
 const key='7N1wiPgfCfA2KAxKzChV6PzAhcmmXCaRqmHyrnJUJnLBtTkrYLBsaKX'
 const d=await bridge.lookup(key,AbortSignal.timeout(30000))
 assert.equal(d.txId,key)
 const [chain,r]=await batch([['eth_chainId',[]],['eth_getTransactionReceipt',[d.base.txHash]]])
 assert.equal(chain,'0x2105')
 assert.equal(bridge.verify(d,r),1994049072265625000000n)
 console.log('Verified historical Base mint at',d.base.block)
 const other=await bridge.lookup('3FnPkgaHtBqLvkz5ZsJVSHxgdavookU5YAh7hu4wSWYtdPRPGMAUn9d',AbortSignal.timeout(30000))
 console.log('Second indexed deposit',other.confirmations,other.base?.txHash||'no match at time of query')
})()

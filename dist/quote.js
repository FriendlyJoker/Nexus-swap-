const pool = '0x85f1aa3a70fedd1c52705c15baed143e675cd626'
const tokens = {
  USDC: ['0x833589fcd6edb6e08f4c7c32d4f71b54bda02913', 6],
  NOCK: ['0x9b5e262cf9bb04869ab40b19af91d2dc85761722', 16]
}
function units(value, precision) {
  if (!/^\d{1,30}(\.\d*)?$/.test(value)) throw Error('Enter a positive decimal amount')
  const [whole, fraction=''] = value.split('.')
  if (fraction.length > precision) throw Error('Use up to '+precision+' decimal places')
  const result = BigInt(whole + fraction.padEnd(precision,'0'))
  if (!result) throw Error('Enter an amount above zero')
  return result
}
function display(value, precision) {
  const s = value.toString().padStart(precision+1,'0')
  return (s.slice(0,-precision)+'.'+s.slice(-precision)).replace(/0+$/,'').replace(/\.$/,'')
}
async function batch(requests) {
  try {return await requestBatch(requests)} catch (error) {
    if (error.name==="TimeoutError") throw error
    await new Promise(resolve=>setTimeout(resolve,650))
    return requestBatch(requests)
  }
}
async function requestBatch(requests) {
  const reply = await fetch('https://mainnet.base.org', {
    method:'POST', headers:{'Content-Type':'application/json'},
    signal:AbortSignal.timeout(12000),
    body:JSON.stringify(requests.map(([method,params],id)=>({jsonrpc:'2.0',id,method,params})))
  })
  if (!reply.ok) throw Error('Base unavailable')
  const rows = await reply.json()
  if (!Array.isArray(rows) || rows.length!==requests.length) throw Error('Incomplete response')
  return requests.map((_,id)=>{
    const item=rows.find(r=>r.id===id)
    if (!item || item.jsonrpc!=="2.0" || item.error || !("result" in item)) throw Error("Invalid RPC response")
    return item.result
  })
}
async function rpc(requests) {
  return (await batch(requests)).map(result=>{
    if (typeof result!=="string" || !/^0x[0-9a-f]{1,64}$/i.test(result)) throw Error("Invalid Base response")
    return result
  })
}
async function quote(asset, amount, read=rpc) {
  const [address,precision]=tokens[asset]
  const input=units(amount,precision)
  const [network,block]=await read([['eth_chainId',[]],['eth_blockNumber',[]]])
  if (network!=='0x2105'||BigInt(block)<=0n) throw Error('Check Base network')
  const call=(to,data)=>['eth_call',[{to,data:'0x'+data},block]]
  const word=n=>n.toString(16).padStart(64,'0')
  const price=n=>call(pool,'f140a35a'+word(n)+word(BigInt(address)))
  const sample=input>=100n?input/100n:input
  const rows=await read([call(pool,'0dfe1681'),call(pool,'d21220a7'),
    ...Object.values(tokens).map(([a])=>call(a,'313ce567')),price(input),price(sample)])
  if(rows.length!==6||rows.some(v=>!/^0x[0-9a-f]{64}$/i.test(v))) throw Error('Invalid contract response')
  const [a,b,d,e,out,small]=rows.map(BigInt)
  if(a!==BigInt(tokens.USDC[0])||b!==BigInt(tokens.NOCK[0])||d!==6n||e!==16n)
    throw Error('Pool mismatch')
  if(!out) throw Error('Amount too small')
  const impact=sample===input||!small?null:10000n-out*sample*10000n/(small*input)
  return {out,block:BigInt(block).toString(),impact}
}
if(typeof module!=='undefined') module.exports={quote,units,display,rpc}
const transferTopic='0xddf252ad1be2c89b69c2b068fc378daa952ba7f163c4a11628f55a4df523b3ef'
const hashPattern=/^0x[0-9a-f]{64}$/i
const addressPattern=/^0x[0-9a-f]{40}$/i
function transfers(receipt,hash){
  if(!receipt)return ['No receipt found on Base. Check the hash or try again later.']
  if(!hashPattern.test(hash)||receipt.transactionHash?.toLowerCase()!==hash.toLowerCase() ||
      !/^0x[0-9a-f]+$/i.test(receipt.blockNumber))throw Error('Receipt mismatch')
  if(receipt.status==='0x0')return ['Transaction reverted on Base']
  if(receipt.status!=='0x1'||!Array.isArray(receipt.logs))throw Error('Missing status')
  const lines=['Base transaction succeeded · Block '+BigInt(receipt.blockNumber)]
  for(const log of receipt.logs){
    const token=Object.keys(tokens).find(k=>tokens[k][0]===log.address?.toLowerCase())
    if(!token||log.topics?.[0]!==transferTopic||log.removed)continue
    const [,a,b]=log.topics
    if(log.topics.length!==3||![a,b].every(x=>/^0x0{24}[0-9a-f]{40}$/i.test(x))||
       !hashPattern.test(log.data)||log.transactionHash?.toLowerCase()!==hash.toLowerCase())
      throw Error('Malformed transfer')
    const kind=BigInt(a)===0n?'Mint':BigInt(b)===0n?'Burn':'Transfer'
    const short=x=>BigInt(x)===0n?'Zero address':'0x'+x.slice(-40,-34)+'…'+x.slice(-6)
    lines.push(kind+' · '+display(BigInt(log.data),tokens[token][1])+' '+token+' · '+short(a)+' → '+short(b))
  }
  if(lines.length===1)lines.push('No NOCK or USDC transfer events found')
  lines.push('Base events alone do not confirm a native bridge settlement or a sale.')
  return lines
}
async function inspectBase(key){
  if(hashPattern.test(key)){
    const [chain,receipt]=await batch([['eth_chainId',[]],['eth_getTransactionReceipt',[key]]])
    if(chain!=='0x2105')throw Error('Wrong network')
    return transfers(receipt,key)
  }
  if(!addressPattern.test(key)||!BigInt(key))throw Error('Invalid address')
  const [chain,block]=await rpc([['eth_chainId',[]],['eth_blockNumber',[]]])
  if(chain!=='0x2105'||!BigInt(block))throw Error('Wrong network')
  const values=await rpc(Object.values(tokens).map(([to])=>['eth_call',[{to,data:'0x70a08231'+key.slice(2).padStart(64,'0')},block]]))
  if(!values.every(x=>hashPattern.test(x)))throw Error('Invalid balance')
  return ['Base balances · Block '+BigInt(block),...Object.keys(tokens).map((name,i)=>display(BigInt(values[i]),tokens[name][1])+' '+name)]
}
if(typeof module!=='undefined') Object.assign(module.exports,{transfers,inspectBase,pool,transferTopic,batch})

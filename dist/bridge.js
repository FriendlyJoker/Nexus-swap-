const Bridge=(()=>{
  const id=/^[1-9A-HJ-NP-Za-km-z]{50,60}$/
  const token='0x9b5e262cf9bb04869ab40b19af91d2dc85761722'
  const topic='0xddf252ad1be2c89b69c2b068fc378daa952ba7f163c4a11628f55a4df523b3ef'
  function verify(d,r){
    const hash=d.base?.txHash?.toLowerCase()
    if(!/^0x[0-9a-f]{64}$/.test(hash)||r?.status!=='0x1'||r.transactionHash?.toLowerCase()!==hash||
       !/^0x[0-9a-f]+$/i.test(r.blockNumber)||BigInt(r.blockNumber)!==BigInt(d.base.block)||
       !/^0x[0-9a-f]{40}$/i.test(d.evmAddress)||!BigInt(d.evmAddress))return null
    const entries=r.logs.filter(l=>!l.removed&&l.transactionHash?.toLowerCase()===hash&&
      l.address?.toLowerCase()===token&&l.topics?.length===3&&l.topics[0]===topic&&
      l.topics[1]==='0x'+'0'.repeat(64)&&l.topics[2]?.toLowerCase()==='0x'+'0'.repeat(24)+d.evmAddress.slice(2).toLowerCase()&&
      /^0x[0-9a-f]{64}$/i.test(l.data))
    if(entries.length!==1)return null
    const amount=BigInt(entries[0].data)
    // A native nick is exactly 1/65536 NOCK. Check the index amount against the receipt.
    if(amount<=0n||amount%152587890625n||!Number.isSafeInteger(d.nicks)||
      amount>BigInt(d.nicks)*152587890625n||!Number.isSafeInteger(d.base.mintedNock*65536)||
      amount!==BigInt(d.base.mintedNock*65536)*152587890625n)return null
    return amount
  }
  async function lookup(key,signal,read=fetch){
    if(!id.test(key))throw Error('Enter a native transaction ID.')
    for(let offset=0;offset<3000;){
      const res=await read('https://nockscan.com/api/v1/bridge?limit=100&offset='+offset,{signal,referrerPolicy:'no-referrer'})
      if(!res.ok)throw Error('Bridge index unavailable')
      const {bridge,deposits,pagination}=await res.json()
      if(bridge?.baseChainId!==8453||bridge.baseToken?.toLowerCase()!==token||!Array.isArray(deposits)||
        pagination?.offset!==offset||typeof pagination.hasMore!=='boolean')throw Error('Bridge data mismatch')
      const matches=deposits.filter(d=>d.txId===key)
      if(matches.length>1)throw Error('Ambiguous deposit')
      if(matches.length)return matches[0]
      if(!pagination.hasMore||!deposits.length)return null
      offset+=deposits.length
    }
    throw Error('Search limit reached')
  }
  return {id,verify,lookup}
})()
if(typeof module!=='undefined')module.exports=Bridge
else{
  let search
  function clearBridge(){
    search?.abort()
    set('bridgeStatus','')
    el('mintLink').hidden=true
    el('priceMint').hidden=true
    el('track').disabled=false
  }
  el('deposit').oninput=clearBridge
  el('track').onclick=async()=>{
    clearBridge()
    const key=el('deposit').value.trim()
    if(!Bridge.id.test(key))return set('bridgeStatus','Enter the native Nockchain transaction ID, not an address or Base hash.')
    search=new AbortController()
    const signal=search.signal
    const timeout=setTimeout(()=>{if(!signal.aborted){clearBridge();set('bridgeStatus','Lookup timed out. Check Nockscan before retrying.')}},45000)
    el('track').disabled=true
    set('bridgeStatus','Checking the Nockscan bridge index…')
    try{
      const d=await Bridge.lookup(key,signal)
      if(signal.aborted)return
      if(!d)return set('bridgeStatus','No indexed match. Check the native transaction before sending anything else.')
      if(!Number.isSafeInteger(d.confirmations)||d.confirmations<0||!Number.isSafeInteger(d.required)||d.required<=0)throw Error()
      const caption=d.confirmations.toLocaleString('en-US')+' confirmations · '+d.required+' required'
      if(d.belowMinimum)return set('bridgeStatus','Below bridge minimum. Contact the bridge operator. Do not repeat the deposit.')
      if(!hashPattern.test(d.base?.txHash))return set('bridgeStatus',caption+'\n'+(d.confirmations>=d.required?'Confirmed · No Base mint matched':'Awaiting confirmations')+'\nDo not deposit again.')
      set('bridgeStatus',caption+'\nChecking the Base mint…')
      const [chain,r]=await batch([['eth_chainId',[]],['eth_getTransactionReceipt',[d.base.txHash]]])
      if(signal.aborted)return
      const amount=chain==='0x2105'&&Bridge.verify(d,r)
      set('bridgeStatus',caption+'\n'+(amount?'Nockscan match · Base mint verified\n'+display(amount,16)+' NOCK to '+d.evmAddress:'Index match only. Base mint could not be verified.'))
      el('mintLink').href='https://basescan.org/tx/'+d.base.txHash
      el('mintLink').hidden=false
      if(amount){
        el('priceMint').hidden=false
        el('priceMint').onclick=()=>{
          if(signal.aborted)return
          if(from!=='NOCK')el('flip').click()
          el('amount').value=display(amount,16)
          reset()
          selectPanel(false)
          el('refresh').click()
          el('amount').focus()
        }
      }
    }catch{if(!signal.aborted)set('bridgeStatus','Verification unavailable. Check both networks before taking action.')}
    finally{clearTimeout(timeout);if(!signal.aborted)el('track').disabled=false}
  }
}

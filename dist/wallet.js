// Only explicit confirmation can request a signature. Never retry a wallet write.
const walletUI=(()=>{
  let wallet=null, account='', pending=null, revision=0, busy=false, tracking=false
  const key='nexus.swap.pending.v1'
  const description={approve:'Approve exact amount',reset:'Reset allowance to zero',swap:'Swap on Base'}
  const message=t=>set('walletStatus',t)
  const compact=a=>a.slice(0,6)+'…'+a.slice(-4)
  let balanceId=0
  async function balances(){
    const id=++balanceId, p=wallet, asset=from, addr=account
    el('funds').hidden=!addr
    el('parts').hidden=true
    if(!addr)return
    set('balance','Reading balance…')
    try{
      const result=await p.request({method:'eth_call',params:[{to:Execution.assets[asset],data:Execution.data('70a08231',addr)},'latest']})
      if(id!==balanceId||addr!==account||asset!==from)return
      if(!hashPattern.test(result))throw Error()
      const total=BigInt(result)
      set('balance','Available · '+display(total,tokens[asset][1])+' '+asset)
      el('parts').hidden=total===0n
      Array.from(el('parts').children).forEach((button,index)=>{
        const amount=total*BigInt(index+1)/4n
        button.disabled=!amount
        button.onclick=()=>{
          if(id!==balanceId||asset!==from||addr!==account||!amount)return
          el('amount').value=display(amount,tokens[asset][1])
          reset()
        }
      })
    }catch{if(id===balanceId)set('balance','Balance unavailable')}
  }
  function invalidate(){
    revision++
    el('confirmTrade').disabled=true
    if(el('reviewDialog').open)el('reviewDialog').close()
    render()
  }
  function render(){
    set('connect',account?compact(account)+' · Disconnect':'Connect wallet')
    el('connect').disabled=busy
    el('review').hidden=!account||!current||!!pending
    el('review').disabled=busy
    el('pending').hidden=!pending
    if(pending){
      el('receipt').href='https://basescan.org/tx/'+pending.hash
      set('receipt',description[pending.kind]+' · '+compact(pending.hash)+' ↗')
    }
  }
  function disconnect(){
    if(wallet?.removeListener)for(const event of ['accountsChanged','chainChanged','disconnect'])wallet.removeListener(event,disconnect)
    account=''
    wallet=null
    balances()
    reset('Wallet changed or disconnected. Refresh to continue.')
    message('Disconnected from Nexus Swap')
  }
  el('connect').onclick=async()=>{
    if(account)return disconnect()
    const p=window.ethereum
    if(!p?.request)return message('Open this page in a browser with an Ethereum wallet extension or wallet app.')
    busy=true
    render()
    try{
      await p.request({method:'eth_requestAccounts'})
      if(await p.request({method:'eth_chainId'})!=='0x2105')await p.request({method:'wallet_switchEthereumChain',params:[{chainId:'0x2105'}]})
      const [a]=await p.request({method:'eth_accounts'})
      if(!addressPattern.test(a)||!BigInt(a)||await p.request({method:'eth_chainId'})!=='0x2105')throw Error()
      account=a.toLowerCase()
      wallet=p
      if(p.on)for(const event of ['accountsChanged','chainChanged','disconnect'])p.on(event,disconnect)
      balances()
      message('Connected on Base · '+account)
    }catch{message('Connection incomplete. Unlock your wallet and select Base.')}
    finally{busy=false;render()}
  }
  function persist(){
    try{if(pending)localStorage.setItem(key,JSON.stringify(pending));else localStorage.removeItem(key)}
    catch{if(pending)message('Storage blocked. Save the transaction hash before leaving.')}
    render()
  }
  async function track(){
    if(!pending||tracking)return
    tracking=true
    el('recheck').disabled=true
    const {hash,kind}=pending
    try{
      const [network,r]=await batch([['eth_chainId',[]],['eth_getTransactionReceipt',[hash]]])
      if(network!=='0x2105'||!r||r.transactionHash?.toLowerCase()!==hash||!['0x0','0x1'].includes(r.status))throw Error()
      const ok=r.status==='0x1'
      set('receiptStatus',ok?description[kind]+' included on Base. Review the receipt.':'Reverted on Base. Check your wallet before retrying.')
      pending=null
      persist()
      balances()
      reset('Get a new quote to continue.')
      el('lookup').value=hash
      el('check').click()
      selectPanel(true)
    }catch{
      set('receiptStatus','Receipt pending or unavailable. Check BaseScan before doing anything else.')
    }finally{tracking=false;el('recheck').disabled=false}
  }
  el('recheck').onclick=track
  el('dismiss').onclick=()=>{
    if(!tracking&&confirm('Stop tracking this hash? This does not cancel the transaction. Check BaseScan before starting another trade.')){
      pending=null;persist();set('receiptStatus','Tracking stopped. The transaction may still settle.')
      reset('Refresh to check a new price.')
    }
  }
  const format=(n,t)=>display(n,tokens[t][1])+' '+t
  el('cancelTrade').onclick=()=>invalidate()
  el('review').onclick=async()=>{
    if(busy||!current||!wallet||pending)return
    const rev=++revision, p=wallet, snapshot=current, asset=from
    const same=()=>rev===revision&&p===wallet&&snapshot===current&&!pending&&Date.now()<snapshot.deadline
    busy=true;render();message('Checking pool, balance, allowance and gas…')
    try{
      if(snapshot.asset!==asset||snapshot.input!==units(el('amount').value.trim(),tokens[asset][1])){
        reset('Amount changed. Refresh the quote.');return
      }
      const o=Execution.order(asset,snapshot.input,snapshot.out,Number(el('slip').value),account,snapshot.deadline)
      const review=await Execution.prepare(p,o)
      if(!same())return
      const isSwap=review.kind==='swap'
      const lines=[
        ['Network','Base · 8453'],['Wallet',o.account],
        ['Token contract',Execution.assets[o.asset]],['Router / spender',Execution.router],
        ...(isSwap?[['You pay',format(o.input,asset)],['Minimum received',format(o.min,o.to)],['Recipient',o.account],['Deadline',new Date(review.deadline*1000).toLocaleTimeString()]]:
        [['Allowance',format(review.kind==='reset'?0n:o.input,asset)]]),
        ['Estimated gas units',String(review.gas)]]
      set('reviewTitle',description[review.kind])
      set('reviewNote',isSwap?'Public mainnet transaction. Verify the amounts and ETH fee in your wallet. This experimental software has not been audited.':'This changes spending permission only. Gas costs ETH. After inclusion, get a fresh quote and review the next step separately.')
      el('terms').replaceChildren(...lines.map(([label,value])=>{
        const row=document.createElement('p'),title=document.createElement('strong')
        title.textContent=label
        row.append(title,document.createElement('br'),value)
        return row
      }))
      el('confirmTrade').disabled=false
      el('confirmTrade').onclick=async()=>{
        if(busy||!same()||!el('reviewDialog').open)return
        busy=true;render();el('confirmTrade').disabled=true
        el('reviewDialog').close()
        message('Verify the transaction in your wallet. Never submit it twice.')
        try{
          const hash=await Execution.send(p,o,review,same)
          if(!hashPattern.test(hash))throw Error()
          pending={hash:hash.toLowerCase(),kind:review.kind}
          persist()
          reset('Transaction submitted. Waiting for inclusion.')
          message('Submitted to Base')
          set('receiptStatus','Awaiting a receipt…')
          for(let i=0;i<8&&pending?.hash===hash.toLowerCase();i++){
            await new Promise(r=>setTimeout(r,3000))
            if(pending?.hash===hash.toLowerCase())await track()
          }
        }catch(e){
          reset('Refresh before another review.')
          message(e.code===4001?'Wallet request declined.':'Could not verify submission. Check wallet activity before retrying.')
        }finally{busy=false;render()}
      }
      message('Review the transaction details')
      el('reviewDialog').showModal()
    }catch(e){
      if(same())message(/^(Insufficient|Price moved|Wrong pool|Wallet changed|Quote expired|Switch the wallet|Minimum rounds)/.test(e.message)?e.message:'Simulation failed. Check your token balance, Base network and ETH for fees.')
    }finally{busy=false;render()}
  }
  window.addEventListener('storage',event=>{
    if(event.key!==key||!event.newValue)return
    try{
      const item=JSON.parse(event.newValue)
      if(!pending&&hashPattern.test(item.hash)&&Object.hasOwn(description,item.kind)){
        pending=item
        reset('Another tab submitted a transaction. Check the receipt before continuing.')
      }
    }catch{}
  })
  try{
    const saved=JSON.parse(localStorage.getItem(key))
    if(saved&&hashPattern.test(saved.hash)&&Object.hasOwn(description,saved.kind)){
      pending=saved
      set('receiptStatus','Previous transaction found. Check its receipt before continuing.')
    }
  }catch{}
  render()
  return {invalidate,render,balances}
})()

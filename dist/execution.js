'use strict'
const Execution=(()=>{
  const router='0xcf77a3ba9a5ca399b7c97c74d54e5b1beb874e43'
  const factory='0x420dd381b31aef6683db6b902084cb0ffece40da'
  const assets={USDC:'0x833589fcd6edb6e08f4c7c32d4f71b54bda02913',NOCK:'0x9b5e262cf9bb04869ab40b19af91d2dc85761722'}
  const pool='0x85f1aa3a70fedd1c52705c15baed143e675cd626'
  const valid=a=>typeof a==='string'&&/^0x[a-f0-9]{40}$/i.test(a)&&BigInt(a)>0n
  function word(n){
    const value=BigInt(n)
    if(value<0n||value>=2n**256n)throw Error('Invalid integer')
    return value.toString(16).padStart(64,'0')
  }
  const data=(selector,...args)=>'0x'+selector+args.map(word).join('')
  function check(ok,reason){if(!ok)throw Error(reason)}
  function order(asset,input,out,bps,account,expires){
    check(Object.hasOwn(assets,asset)&&valid(account),'Invalid asset or recipient')
    check(typeof input==='bigint'&&typeof out==='bigint'&&input>0n&&out>0n,'Invalid amount')
    check([10,50,100].includes(bps)&&Number.isSafeInteger(expires),'Invalid trade limits')
    const min=out*(10000n-BigInt(bps))/10000n
    check(min>0n,'Minimum rounds to zero. Increase the amount.')
    const to=asset==='USDC'?'NOCK':'USDC'
    return Object.freeze({asset,to,input,out,min,bps,account:account.toLowerCase(),expires})
  }
  function route(o){return [assets[o.asset],assets[o.to],0,factory]}
  function swap(o,deadline){
    return data('cac88ea9',o.input,o.min,160,o.account,deadline,1,...route(o))
  }
  const approve=n=>data('095ea7b3',router,n)
  const call=(p,to,data)=>p.request({method:'eth_call',params:[{to,data},'latest']})
  function uint(s){
    check(typeof s==='string'&&/^0x[0-9a-f]{64}$/i.test(s),'Malformed contract response')
    return BigInt(s)
  }
  function amounts(result,o){
    check(/^0x[0-9a-f]{256}$/i.test(result)&&result.slice(2,194).toLowerCase()===word(32)+word(2)+word(o.input),'Router response mismatch')
    const amount=BigInt('0x'+result.slice(194))
    check(amount>=o.min,'Price moved below the minimum. Refresh your quote.')
    return amount
  }
  async function identity(p,o){
    check(await p.request({method:'eth_chainId'})==='0x2105','Switch the wallet to Base and refresh.')
    const accounts=await p.request({method:'eth_accounts'})
    check(accounts[0]?.toLowerCase()===o.account,'Wallet changed. Reconnect and refresh.')
    check(Date.now()<o.expires,'Quote expired. Refresh before continuing.')
  }
  async function prepare(p,o){
    await identity(p,o)
    const token=assets[o.asset]
    const [balance,allowed,actual,price]=await Promise.all([
      call(p,token,data('70a08231',o.account)),
      call(p,token,data('dd62ed3e',o.account,router)),
      call(p,router,data('874029d9',...route(o))),
      call(p,router,data('5509a1ac',o.input,64,1,...route(o)))
    ])
    check(uint(actual)===BigInt(pool),'Wrong pool. Trade stopped.')
    check(uint(balance)>=o.input,'Insufficient balance on Base.')
    const expected=amounts(price,o)
    const allowance=uint(allowed)
    const kind=allowance>=o.input?'swap':allowance===0n?'approve':'reset'
    const deadline=Math.floor(Date.now()/1000)+180
    const tx={from:o.account,to:kind==='swap'?router:token,value:'0x0',
      data:kind==='swap'?swap(o,deadline):approve(kind==='reset'?0n:o.input)}
    const result=await p.request({method:'eth_call',params:[tx,'latest']})
    if(kind==='swap')amounts(result,o)
    else check(uint(result)===1n,'Token approval simulation failed.')
    const gas=await p.request({method:'eth_estimateGas',params:[tx]})
    check(/^0x[0-9a-f]+$/i.test(gas)&&BigInt(gas)>0n,'Gas estimate unavailable.')
    await identity(p,o)
    return Object.freeze({kind,tx:Object.freeze(tx),expected,deadline,gas:BigInt(gas)})
  }
  async function send(p,o,review,unchanged){
    check(unchanged(),'Review changed. Start again.')
    const next=await prepare(p,o)
    check(next.kind===review.kind,'Allowance changed. Review again.')
    await identity(p,o)
    check(unchanged()&&Date.now()<o.expires,'Review expired. Start again.')
    // Send exactly the transaction shown for review, including its original deadline.
    const expectedData=review.kind==='swap'?swap(o,review.deadline):approve(review.kind==='approve'?o.input:0n)
    check(review.tx.to===next.tx.to&&review.tx.from===o.account&&review.tx.value==='0x0'&&review.tx.data===expectedData,'Review mismatch')
    check(review.deadline>Math.floor(Date.now()/1000),'Transaction deadline passed.')
    return p.request({method:'eth_sendTransaction',params:[{...review.tx,chainId:'0x2105'}]})
  }
  return {router,factory,assets,order,prepare,send,swap,approve,data,amounts,word}
})()
if(typeof module!=='undefined')module.exports=Execution

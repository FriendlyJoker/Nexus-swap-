const http=require('node:http'),{spawn}=require('node:child_process')
const assert=require('node:assert/strict')
const server=http.createServer(async(req,res)=>{
 let s='';for await(const chunk of req)s+=chunk
 const x=JSON.parse(s)
 if(![x].flat().every(c=>/^eth_(get|chainId|blockNumber|call|gasPrice|feeHistory|maxPriorityFeePerGas)|^net_version$/.test(c.method)))return res.writeHead(403).end()
 try{const r=await fetch('https://mainnet.base.org',{method:'POST',body:s,headers:{'content-type':'application/json'}})
 const t=await r.text();res.setHeader('content-type','application/json');res.end(t)}catch(e){console.error(e);res.writeHead(502).end()}
}).listen(19666,'127.0.0.1',async()=>{
 const child=spawn(process.env.ANVIL || 'anvil',['--port','19667','--fork-url','http://127.0.0.1:19666','--silent','--accounts','1','--mnemonic-random'],{stdio:['ignore','ignore','inherit']})
 let exited=false
 child.on('error',e=>{console.error(e);exited=true;process.exitCode=1;server.close()})
 child.on('exit',()=>{exited=true;server.close()})
 try{
 for(let i=0;i<60;i++){
  await new Promise(r=>setTimeout(r,500))
  if(exited)throw Error('Local fork unavailable')
  try{await fetch('http://127.0.0.1:19667');break}catch{}
 }
 assert.equal(exited,false)
 await require('./routes.cjs')()
 }catch(e){console.error(e);process.exitCode=1}finally{child.kill();server.close()}
})

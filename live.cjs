const {quote}=require('./dist/quote.js')
Promise.all([quote('USDC','100'),quote('NOCK','1000')]).then(console.log).catch(e=>{console.error(e);process.exitCode=1})

const fs = require('node:fs');
const path = require('node:path');
const {createRequire} = require('node:module');
const {Keypair}=createRequire(require.resolve('../apps/keeper/package.json'))('@solana/web3.js');
const keyPath=path.resolve('.local/judge-payer.json');
function judgeWallet(){
 fs.mkdirSync(path.dirname(keyPath),{recursive:true});
 if(!fs.existsSync(keyPath)) {
   const key=Keypair.generate();
   fs.writeFileSync(keyPath,JSON.stringify([...key.secretKey]),{flag:'wx',mode:0o600});
 }
 return Keypair.fromSecretKey(Uint8Array.from(JSON.parse(fs.readFileSync(keyPath))));
}
async function fundJudge(conn,address,sleep=ms=>new Promise(resolve=>setTimeout(resolve,ms))){
 const minimum=150000000;
 for(let attempt=0;attempt<3;attempt++){
   if(await conn.getBalance(address,'confirmed')>=minimum)return;
   try{
     const sig=await conn.requestAirdrop(address,200000000);
     console.log('Devnet faucet transaction',sig);
     for(let poll=0;poll<8;poll++){await sleep(1500);if(await conn.getBalance(address,'confirmed')>=minimum)return;}
   }catch{ /* Public faucets can decline requests or exhaust their daily quota. */ }
   if(attempt<2)await sleep(2000*2**attempt);
 }
 if(await conn.getBalance(address,'confirmed')>=minimum)return;
 throw Error('Fund '+address.toBase58()+' with at least 0.15 devnet SOL at https://faucet.solana.com and rerun pnpm demo --judge from this folder. The same disposable wallet will resume.');
}
function archiveJudge(wallet){
 const folder=path.resolve('.local/judges');
 fs.mkdirSync(folder,{recursive:true});
 fs.renameSync(keyPath,path.join(folder,wallet.publicKey.toBase58()+'.json'));
}
module.exports={judgeWallet,fundJudge,archiveJudge};

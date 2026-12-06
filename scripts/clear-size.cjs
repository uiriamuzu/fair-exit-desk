const {createRequire}=require('node:module');
const deps=createRequire(require.resolve('../apps/keeper/package.json'));
const {Transaction,TransactionInstruction,PublicKey,ComputeBudgetProgram}=deps('@solana/web3.js');
const idl=require('../apps/web/lib/idl/fair_exit.json');
const clear=idl.instructions.find(i=>i.name==='clear');
function clearSize(bids){
 let seed=0;
 const key=()=>new PublicKey(Buffer.alloc(32,++seed));
 const tx=new Transaction({feePayer:key(),recentBlockhash:key().toBase58()});
 tx.add(ComputeBudgetProgram.setComputeUnitLimit({units:1200000}));
 tx.add(new TransactionInstruction({programId:new PublicKey(idl.address),data:Buffer.from(clear.discriminator),
   keys:[...clear.accounts.map(a=>({isSigner:!!a.signer,isWritable:!!a.writable,pubkey:key()})),
    ...Array.from({length:4+bids},(_,i)=>({isSigner:false,isWritable:i>=4,pubkey:key()}))]}));
 const message=tx.serializeMessage();
 return 1+64*tx.signatures.length+message.length;
}
module.exports={clearSize};
if(require.main===module)for(let n=19;n<26;n++)console.log(n,clearSize(n));

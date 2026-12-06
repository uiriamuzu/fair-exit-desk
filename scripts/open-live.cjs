const {createRequire}=require('node:module');
const deps=createRequire(require.resolve('../apps/keeper/package.json'));
const {setAuthority,AuthorityType,TOKEN_PROGRAM_ID,getAssociatedTokenAddressSync,createAssociatedTokenAccountIdempotentInstruction,getAccount}=deps('@solana/spl-token');
const {PublicKey,SystemProgram,ComputeBudgetProgram,Keypair}=deps('@solana/web3.js');
const {BN}=deps('@coral-xyz/anchor');
const {randomBytes}=require('node:crypto');
const fs=require('node:fs');
exports.openLive=async ({conn,program,provider,payer,a,b,pool,config,feed,guard,demo})=>{
 const auction=program('fair_exit');
 const pd=(id,...seeds)=>PublicKey.findProgramAddressSync(seeds.map(v=>typeof v==='string'?Buffer.from(v):v.toBuffer?v.toBuffer():v),id)[0];
 const faucet=pd(demo.programId,'faucet',b.mint);
 await setAuthority(conn,payer,b.mint,payer,AuthorityType.MintTokens,faucet,[],{commitment:'confirmed'});
 const nonce=randomBytes(8),lot=pd(auction.programId,'lot',payer.publicKey,nonce);
 const poolState=await demo.account.demoPool.fetch(pool);
 const amount=10000000n, dump=BigInt(poolState.quote.toString())*amount/(BigInt(poolState.base.toString())+amount);
 const clock=await conn.getBlockTime(await conn.getSlot('confirmed'));
 if(clock===null)throw Error('Devnet clock unavailable');
 const commitEnd=clock+10*86400,revealEnd=commitEnd+3600;
 const bn=n=>new BN(String(n));
 const create=await auction.methods.createLot({nonce:bn(nonce.readBigUInt64LE()),amount:bn(amount),reservePrice:bn(dump*1000000n/amount),dumpValueHint:bn(dump),commitEndTs:bn(commitEnd),revealEndTs:bn(revealEnd),forfeitBps:0})
 .accountsStrict({lot,escrow:pd(auction.programId,'escrow',lot),quoteVault:pd(auction.programId,'cash',lot),seller:payer.publicKey,mint:a.mint,quoteMint:b.mint,source:a.ata,config,feed,depthProgram:guard.programId,tokenProgram:TOKEN_PROGRAM_ID,systemProgram:SystemProgram.programId})
 .remainingAccounts([{pubkey:pool,isWritable:false,isSigner:false}]).preInstructions([ComputeBudgetProgram.setComputeUnitLimit({units:600000})]).rpc();
 const result={lot:lot.toBase58(),pool:pool.toBase58(),mint:a.mint.toBase58(),quoteMint:b.mint.toBase58(),create,commitEnd,revealEnd};
 // Verify the same faucet instruction used by the browser with an independent wallet.
 const judge=Keypair.generate(), ata=getAssociatedTokenAddressSync(b.mint,judge.publicKey);
 const claim=await demo.methods.claimTestQuote().accountsStrict({judge:judge.publicKey,mint:b.mint,faucet,receipt:pd(demo.programId,'claim',b.mint,judge.publicKey),destination:ata,tokenProgram:TOKEN_PROGRAM_ID,systemProgram:SystemProgram.programId})
 .preInstructions([SystemProgram.transfer({fromPubkey:payer.publicKey,toPubkey:judge.publicKey,lamports:4000000}),createAssociatedTokenAccountIdempotentInstruction(payer.publicKey,ata,judge.publicKey,b.mint)]).signers([judge]).rpc();
 if((await getAccount(conn,ata)).amount!==100000000n)throw Error('Unexpected test token claim balance');
 fs.writeFileSync('apps/web/live.json',JSON.stringify({...result,claim},null,2)+'\n');
 console.log('Live lot',result.lot,'funding claim',claim,'commit until',new Date(commitEnd*1000).toISOString());
};

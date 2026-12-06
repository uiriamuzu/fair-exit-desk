import {useState,useEffect} from 'react';
import {lotHref} from "../lib/links";
import Link from 'next/link';
import {useAnchorWallet} from '@solana/wallet-adapter-react';
import {AnchorProvider,Program} from '@coral-xyz/anchor';
import {PublicKey,SystemProgram} from '@solana/web3.js';
import {getAssociatedTokenAddressSync,createAssociatedTokenAccountIdempotentInstruction,TOKEN_PROGRAM_ID} from '@solana/spl-token';
import {Buffer} from 'buffer';
import {connection,auction,address,demo,txLink} from '../lib/chain';
import manifest from '../live.json';
export default function Live(){
 const wallet=useAnchorWallet(),[status,setStatus]=useState('Reading devnet lot…'),[open,setOpen]=useState(false),[busy,setBusy]=useState(false),[sig,setSig]=useState('');
 useEffect(()=>{let active=true;async function load(){
 try{if(!manifest.lot)throw Error("No public lot has been published yet.");const lot=await auction.account.lot.fetch(address(manifest.lot));const now=await connection.getBlockTime(await connection.getSlot('confirmed'));
 if(now===null)throw Error('Devnet time unavailable');
 const canBid=Object.keys(lot.state)[0]==='open'&&lot.commitEndTs.toNumber()>now&&lot.bidCount<22;
 if(active){setOpen(canBid);setStatus(canBid?'Accepting commitments until '+new Date(lot.commitEndTs.toNumber()*1000).toUTCString():'Commitments are closed for this lot.');}}
 catch(e){if(active){setOpen(false);setStatus(String(e))}}}
 void load();const timer=setInterval(load,20000);return()=>{active=false;clearInterval(timer)}},[]);
 async function claim(){if(!wallet)return;setBusy(true);
 try{const mint=address(manifest.quoteMint),key=wallet.publicKey,ata=getAssociatedTokenAddressSync(mint,key);
 const pda=(tag:string,...keys:PublicKey[])=>PublicKey.findProgramAddressSync([Buffer.from(tag),...keys.map(k=>k.toBuffer())],demo.programId)[0];
 const receipt=pda('claim',mint,key);
 if(await connection.getAccountInfo(receipt)){setStatus('This wallet already claimed its test USDC. Open the lot to bid.');return}
 const program=new Program(demo.idl,new AnchorProvider(connection,wallet,{commitment:'confirmed'}));
 const signature=await program.methods.claimTestQuote().accountsStrict({judge:key,mint,faucet:pda('faucet',mint),receipt,destination:ata,tokenProgram:TOKEN_PROGRAM_ID,systemProgram:SystemProgram.programId}).preInstructions([createAssociatedTokenAccountIdempotentInstruction(key,ata,key,mint)]).rpc();setSig(signature);setStatus('100 test USDC claimed. Open the lot to place your bid.');}catch(e){setStatus(String(e))}finally{setBusy(false)}}
 return <section className="panel"><small>Solana devnet</small><h1>Join the live demo auction</h1><p role="status">{status}</p><p>Connect your devnet wallet to claim 100 test USDC once. Your wallet pays the transaction fee and account rent in devnet SOL.</p><div className="actions"><button onClick={claim} disabled={!wallet||!open||busy}>{busy?'Waiting for confirmation…':'Claim 100 test USDC'}</button>{manifest.lot&&<Link href={lotHref(manifest.lot)}>Open live lot</Link>}<a href="https://faucet.solana.com">Get devnet SOL</a></div>{sig&&<a href={txLink(sig)}>View token claim</a>}</section>
}

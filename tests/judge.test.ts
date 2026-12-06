import {createRequire} from 'node:module';
import {expect,it,vi} from 'vitest';
const {fundJudge}=createRequire(import.meta.url)('../scripts/judge.cjs');
const address={toBase58:()=>'disposable-wallet'},sleep=async()=>{};
it('resumes a funded wallet without requesting another airdrop',async()=>{
 const rpc={getBalance:async()=>150000000,requestAirdrop:vi.fn()};
 await fundJudge(rpc,address,sleep); expect(rpc.requestAirdrop).not.toHaveBeenCalled();
});
it('retries and preserves the destination in the manual faucet fallback',async()=>{
 const rpc={getBalance:async()=>0,requestAirdrop:vi.fn().mockRejectedValue(Error('429'))};
 await expect(fundJudge(rpc,address,sleep)).rejects.toThrow(/disposable-wallet.*faucet.solana.com.*rerun pnpm demo --judge/);
 expect(rpc.requestAirdrop).toHaveBeenCalledTimes(3);
});
it('observes a credited retry before requesting more SOL',async()=>{
 const rpc={getBalance:vi.fn().mockResolvedValueOnce(0).mockResolvedValue(200000000),requestAirdrop:vi.fn().mockResolvedValue('test-signature')};
 await fundJudge(rpc,address,sleep);expect(rpc.requestAirdrop).toHaveBeenCalledOnce();
});

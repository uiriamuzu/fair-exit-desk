import { expect,test } from 'vitest';
import { split } from './curve';
import { tickSegments } from '../../pool-reader/src/ladder';
const q=1n<<64n;
test('crossing an initialized tick changes active liquidity in the sell direction',()=>{
  const parts=tickSegments(q,1000n,0,[{index:-1,net:500n}],-2,true,0,0,0,0,i=>q>>BigInt(-i));
  expect(parts.map(p=>p.capacity)).toEqual([1000,1000]);
  const v={address:'ticks',tokens:0,quoteUsd:0,feeIn:0,feeOut:0,segments:parts};
  expect(split([v],2000)?.usdOut).toBeCloseTo(625);
  expect(split([v],2001)).toBeNull();
});
test('a finite bin and a constant product pool split at equal marginal proceeds',()=>{
 const cp={address:'cp',tokens:100,quoteUsd:400,feeIn:0,feeOut:0};
 const bin={...cp,address:'bin',segments:[{capacity:200,price:1}]};
 expect(split([cp,bin],150)?.usdOut).toBeCloseTo(250);
 expect(split([cp,bin],150)?.poolsUsed.find(v=>v.address==='bin')?.tokens).toBeCloseTo(50);
});

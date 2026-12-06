import {expect,test} from 'vitest';
import {readFileSync} from 'node:fs';
import {createRequire} from 'node:module';
const {clearSize}=createRequire(import.meta.url)('../scripts/clear-size.cjs');
test('the onchain cap fits a signed legacy clear with four pools',()=>{
 const source=readFileSync(new URL('../programs/fair-exit/src/lib.rs',import.meta.url),'utf8');
 const cap=Number(source.match(/pub const MAX_BIDS\s*:\s*u8\s*=\s*(\d+)/)?.[1]);
 expect(source).toMatch(/lot\.bid_count < MAX_BIDS/);
 expect(clearSize(cap)).toBe(1207);
 expect(clearSize(cap+1)).toBe(1240);
});

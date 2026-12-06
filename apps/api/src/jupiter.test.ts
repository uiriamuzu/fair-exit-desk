import {it,expect,vi} from 'vitest';
import {crossCheck,USDC} from './jupiter';
const response=(outAmount:string)=>vi.fn().mockResolvedValue(Response.json({inputMint:'mint',outputMint:USDC,inAmount:'12345678901234567',outAmount}));
it('compares identical input atoms using the observed USDC conversion',async()=>{
 const http=response('2000000');const q=await crossCheck('mint','12345678901234567',3.79,2,http);
 expect(q.usdOut).toBe(4);expect(q.flag).toBe(true);
 expect(http.mock.calls[0][0].searchParams.get('amount')).toBe('12345678901234567');
});
it('keeps nominal USDC when the USD conversion is missing',async()=>{
 const q=await crossCheck('mint','12345678901234567',1,null,response('1000000'));
 expect(q.usdcOut).toBe(1);expect(q.usdOut).toBeNull();expect(q.flag).toBeNull();
});
it('reports an unroutable size as no route rather than an HTTP error',async()=>{
 const http=vi.fn().mockResolvedValue(Response.json({error:'No routes found',errorCode:'NO_ROUTES_FOUND'},{status:400}));
 const q=await crossCheck('mint','12345678901234567',null,1,http);
 expect(q.usdOut).toBeNull();expect(q.reason).toBe('No route can fill this size');
});

import { test } from 'node:test';
import assert from 'node:assert/strict';
import { addDays, calculate } from './dates';
test('calendar arithmetic including leap years',()=>{
 assert.equal(addDays('2028-02-28',1),'2028-02-29');
 assert.equal(addDays('2026-12-31',1),'2027-01-01');
 assert.throws(()=>addDays('2026-02-30',1));
});
test('twenty synthetic date scenarios',()=>{
 for(let i=1;i<=20;i++){
  const day=String(i).padStart(2,'0');
  assert.deepEqual(calculate('2026-01-'+day,3,2),{clinicalDate:'2026-01-'+String(i+3).padStart(2,'0'),noticeDate:'2026-01-'+String(i+1).padStart(2,'0')});
 }
 assert.throws(()=>calculate('2026-01-01',0,1));
});

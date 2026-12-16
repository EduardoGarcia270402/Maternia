import test from 'node:test';
import assert from 'node:assert/strict';
import { trafficLight,validPhoto,deliverTelegram } from './communication';
test('semáforo respeta límites por día UTC',()=>{
  const now=new Date('2026-12-16T18:00:00Z');
  for(const [date,expected] of [['2026-12-15','ROJO'],['2026-12-16','AMARILLO'],['2026-12-23','AMARILLO'],['2026-12-24','VERDE']] as const)
    assert.equal(trafficLight(new Date(date),7,now),expected);
});
test('rechaza fotos inválidas y formatos ejecutables',()=>{
  assert.equal(validPhoto('data:image/png;base64,iVBORw0KGgo='),true);
  assert.equal(validPhoto('data:image/svg+xml;base64,PHN2Zz4='),false);
  assert.equal(validPhoto('data:image/jpeg;base64,AAAA'),false);
});
test('modo simulado nunca requiere token ni conexión',async()=>{
  assert.equal((await deliverTelegram('123','demo','simulated','')).state,'SIMULADO');
  await assert.rejects(()=>deliverTelegram('123','demo','live',''));
});

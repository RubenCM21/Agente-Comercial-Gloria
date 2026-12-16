import test from 'node:test';
import assert from 'node:assert/strict';
import {kardex,inventario} from '../public/abas-modelo.js';
import {htmlKardex} from '../public/abas-ui.js';

const base={inicio:'2026-12-15T00:00:00',ops:[{id_plan:'P1',id_producto:'PRD-002',cajas:100,inicio:'2026-12-15T10:00:00'}],
  ocs:[{id_oc:'OC1',insumo:'INS-LATA',recibida_sim:'2026-12-15T06:00:00',creada_sim:'2026-12-14T00:00:00',conformes:15000,precio_cent:25,proveedor:'Empaques del Sur'}],cisternas:[]};
const AHORA='2026-12-15T23:00:00';

test('kardex: entradas al precio de la OC y salidas a costo promedio ponderado',()=>{
  const k=kardex(base,AHORA)['INS-LATA'];
  assert.deepEqual(k.movimientos.map(m=>m.tipo),['INICIAL','ENTRADA','SALIDA']);
  const [ini,ent,sal]=k.movimientos;
  assert.equal(ini.valor,5580);assert.equal(ent.cu,0.25);assert.equal(ent.valor,3750);
  assert.equal(ent.cpp,Math.round(9330/33000*10000)/10000);
  assert.equal(sal.cu,ent.cpp);
  assert.equal(k.saldo_valor,Math.round((9330-sal.valor)*100)/100);
});
test('kardex: las cantidades coinciden con el inventario en unidades',()=>{
  const inv=inventario(base,AHORA),K=kardex(base,AHORA);
  for(const k of Object.keys(K))assert.equal(K[k].saldo_cant,inv[k].stock,k);
});
test('kardex: respeta el reloj simulado (la entrada aún no llega)',()=>{
  const k=kardex(base,'2026-12-15T06:30:00')['INS-LATA'];
  assert.ok(!k.movimientos.some(m=>m.tipo==='ENTRADA'));
});
test('kardex: se dibuja sin undefined/NaN',()=>{
  const h={esc:x=>String(x??'')};
  const t=htmlKardex({kardex:kardex(base,AHORA)},h);
  assert.match(t,/Kardex valorizado/);assert.match(t,/Empaques del Sur/);assert.doesNotMatch(t,/undefined|NaN/);
});

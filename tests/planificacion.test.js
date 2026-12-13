import test from 'node:test';
import assert from 'node:assert/strict';
import {fuentesProducto,escalera,asignarParte,primerDiaProduccion,capacidadDia,CALIDAD_DIAS,LOTE_OP} from '../lib/planificacion.js';
import {sumarDias,siguienteLaborable} from '../lib/rules.js';

// Día fijo para la prueba: todo es relativo a «hoy», así que el resultado no depende de cuándo se ejecute.
const hoy='2026-12-14'; // lunes
const disp=(prod,dias)=>sumarDias(sumarDias(hoy,dias),CALIDAD_DIAS[prod]);
const entrega=f=>siguienteLaborable(sumarDias(f,1));
// UHT de la demo: 250 liberadas, 40 en cuarentena (entraron ayer) y una OP de 50 producida en hoy+5.
function uht({opReservada=false}={}){
  return {disponibles:250,planes:[
    {id_plan:'INSP-LOT-UHT-02',cajas:40,libres:40,fecha_produccion:sumarDias(hoy,-1),fecha_disponibilidad:sumarDias(hoy,-1+3)},
    {id_plan:'PPPI-UHT-01',cajas:50,libres:opReservada?0:50,fecha_produccion:sumarDias(hoy,5),fecha_disponibilidad:disp('PRD-001',5)}
  ]};
}

test('Tiempos de Calidad: fresca 1, entera 3, evaporada 7 días',()=>{
  assert.deepEqual(CALIDAD_DIAS,{'PRD-003':1,'PRD-001':3,'PRD-002':7});
});

test('Prioridad: stock, luego cuarentena, luego OP, y solo al final una OP nueva',()=>{
  const f=fuentesProducto('PRD-001',300,uht(),hoy);
  assert.deepEqual(f.map(x=>x.tipo),['STOCK','CUARENTENA','OP']);
  assert.deepEqual(f.map(x=>x.cajas),[250,40,50]);
  // Cuarentena: liberada en hoy+2 → se entrega 1 día después.
  assert.equal(f[1].entrega,entrega(sumarDias(hoy,2)));
  // OP: hoy+5 + 3 días de Calidad + 1 día.
  assert.equal(f[2].entrega,entrega(disp('PRD-001',5)));
});

test('OP nueva: lote normal si el faltante es menor; exacto si es mayor',()=>{
  const chica=fuentesProducto('PRD-001',350,uht(),hoy).at(-1);
  assert.equal(chica.tipo,'OP_NUEVA');assert.equal(chica.cajas,10);assert.equal(chica.op_nueva.cajas,LOTE_OP['PRD-001']);
  const grande=fuentesProducto('PRD-001',1000,uht(),hoy).at(-1);
  assert.equal(grande.cajas,660);assert.equal(grande.op_nueva.cajas,660);
  // Se programa lo antes posible (desde mañana), con Calidad y 1 día más para entregar.
  assert.equal(grande.op_nueva.fecha_produccion>hoy,true);
});

test('Mantenimiento preventivo reduce la capacidad del día y desplaza una OP que no cabe',()=>{
  const martes='2026-12-15';
  assert.equal(capacidadDia('PRD-001',martes),Math.floor(800*16/24));
  assert.equal(primerDiaProduccion('PRD-001',700,[],hoy),'2026-12-16');
});

test('Escalera, 300 cajas pedidas para hoy+1: primero todo el resto junto, luego con OP adelantada, luego tres fechas',()=>{
  const F=siguienteLaborable(sumarDias(hoy,1));
  const items=[{id_producto:'PRD-001',cantidad:300,fuentes:fuentesProducto('PRD-001',300,uht(),hoy)}];
  const n1=escalera(items,F,1);
  assert.equal(n1.listas,250);
  assert.deepEqual(n1.partes.map(p=>[p.cajas,p.fecha]),[[250,F],[50,entrega(disp('PRD-001',5))]]);
  const n2=escalera(items,F,2);
  assert.equal(n2.nivel,2);assert.equal(n2.T<n1.T,true,'adelantar la OP libre acerca la fecha');
  const n3=escalera(items,F,3);
  assert.equal(n3.nivel,3);
  assert.deepEqual(n3.partes.map(p=>p.cajas),[250,40,10]);
  assert.equal(n3.Tmid,entrega(sumarDias(hoy,2)));
});

test('Una OP reservada para otro pedido no se adelanta',()=>{
  const items=[{id_producto:'PRD-001',cantidad:300,fuentes:fuentesProducto('PRD-001',300,uht({opReservada:true}),hoy)}];
  // Sin OP libre, faltan 10: se cubren con una OP nueva de 200.
  const n1=escalera(items,siguienteLaborable(sumarDias(hoy,1)),1);
  assert.ok(n1.piezas.some(p=>p.tipo==='OP_NUEVA'&&p.op_nueva.cajas===200));
});

test('Si el cliente pide una fecha en que ya está todo, se entrega completo ese día',()=>{
  const F=siguienteLaborable(sumarDias(hoy,15));
  const e=escalera([{id_producto:'PRD-001',cantidad:300,fuentes:fuentesProducto('PRD-001',300,uht(),hoy)}],F,1);
  assert.equal(e.completo,true);assert.deepEqual(e.partes,[{id_producto:'PRD-001',cajas:300,fecha:F}]);
});

test('Asignar una parte: no se entrega antes de que la fuente esté lista',()=>{
  const fuentes=fuentesProducto('PRD-001',300,uht(),hoy).map(x=>({...x}));
  const F=siguienteLaborable(sumarDias(hoy,1));
  assert.equal(asignarParte(fuentes,'PRD-001',300,F).faltan,50);
});

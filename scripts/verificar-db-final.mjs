// Exclusivamente para una base PostgreSQL efímera de CI, nunca Supabase ni producción.
import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import {randomUUID} from 'node:crypto';
import pg from 'pg';
import {enSimulacion,consulta} from '../lib/db.js';
import {crearCotizacion,proponerEntrega,aceptarEntrega,confirmarDireccion,confirmarVentana,definirPago,confirmarPedido} from '../lib/service.js';
import {conRepo} from '../lib/recorrido-db.js';
import {seguimiento,chatAlmacen,liberarProduccion,finalizarAlmacen,salirConGuia,recibirYFacturar,intentarFacturar,proyectarCobro} from '../lib/recorrido.js';
import {prepararCompras,listarCompras,operarCompra} from '../lib/compras.js';
import {siguienteLaborable,sumarDias} from '../lib/rules.js';
import {capacidadPicking} from '../lib/almacen-chat.js';
const url=new URL(process.env.DATABASE_URL||'postgres://invalid');
if(url.hostname!=='127.0.0.1'||url.pathname!=='/gloria_test')throw Error('Prueba restringida a PostgreSQL local efímero /gloria_test.');
const db=new pg.Client({connectionString:process.env.DATABASE_URL});
await db.connect();
try{
 await db.query('CREATE ROLE anon NOLOGIN; CREATE ROLE authenticated NOLOGIN;');
 for(const name of ['01_esquema','02_datos_demo','03_simulaciones_aisladas','04_cotizaciones_multiproducto','05_escenario_pc3_360','06_recorrido_postpedido','08_ventana_recepcion','09_calendario_operativo','10_compras_insumos','11_ubicacion_mapa','12_abono_excedente','13_programacion_op','14_emision_op']){
   await db.query(await readFile(new URL('../sql/'+name+'.sql',import.meta.url),'utf8'));
 }
}finally{await db.end();}
const session=randomUUID(),normal={'x-demo-session':session,'x-demo-scenario':'normal'},at=(fecha,fn)=>enSimulacion({headers:{...normal,...(fecha?{'x-demo-date':fecha}:{})}},fn);
const id='PRD-001';
let pid,liberacion,entrega;
const leer=()=>conRepo(repo=>seguimiento(repo,pid),{lectura:true});
const op=(f,x={})=>conRepo(repo=>f(repo,{id_pedido:pid,...x}));
try{
 await at(null,async()=>{
  await consulta('SELECT public.demo_pc4_configurar($1::uuid)',[session]);
  liberacion=(await consulta("SELECT fecha_disponibilidad::text AS f FROM plan_produccion WHERE id_plan='PPPI-UHT-01'"))[0].f;
  entrega=siguienteLaborable(sumarDias(liberacion,2));
  const q=await crearCotizacion('CLI-LA-001',id,300),qid=q.id_cotizacion;
  const propuesta=await proponerEntrega(qid,{modo:'TODO_DESPUES',fecha:entrega});
  assert.match(propuesta.mensaje,/300 cajas/);assert.doesNotMatch(propuesta.mensaje,/restantes/);
  await aceptarEntrega(qid,true);await confirmarDireccion(qid,'DIR-LA-01');await confirmarVentana(qid,'09:00','12:00');await definirPago(qid,'CREDITO');
  pid=(await confirmarPedido(qid)).pedido.id_pedido;
  assert.equal(capacidadPicking(await leer(),id),250);
  await op(chatAlmacen,{mensaje:'Encontré 250 cajas de UHT'});
  await assert.rejects(()=>op(liberarProduccion,{fecha:liberacion}));
 });
 await at(liberacion,async()=>{
  const antes=await leer();assert.equal(antes.picking_borrador[0].cajas,250);
  // Regla de prioridad: 40 cajas de cuarentena (INSP-LOT-UHT-02) y solo 10 de la OP. Calidad libera ambas.
  const r=await op(liberarProduccion,{fecha:liberacion});assert.equal(r.movimientos.reduce((n,m)=>n+m.cajas,0),50);assert.deepEqual(r.movimientos.map(m=>m.cajas).sort((a,b)=>a-b),[10,40]);
  const s=await leer();assert.equal(capacidadPicking(s,id),300);assert.equal(s.produccion.length,0);assert.equal(s.liberaciones.length,2);
  assert.equal(s.lotes.reduce((n,l)=>n+l.cajas,0),300);
  // Físico UHT: 250 liberadas + 40 que salieron de cuarentena + 10 producidas (no se duplican las 40).
  assert.equal(s.inventario.filter(l=>l.id_producto===id).reduce((n,l)=>n+l.cajas,0),300);
  assert.match(s.picking_guia.texto,/A-03-01/);
  // Las 10 cajas salen de la OP UHT más próxima (estándar de 80 cajas), que queda con 70.
  const m10=r.movimientos.find(m=>m.cajas===10);assert.ok(!String(m10.id_plan).startsWith('INSP-'));
  const plan=(await consulta('SELECT cajas FROM plan_produccion WHERE id_plan=$1',[m10.id_plan]))[0];assert.equal(plan.cajas,70);
  assert.equal((await consulta("SELECT cajas FROM stock_lotes WHERE id_lote='LOT-UHT-02'"))[0].cajas,0);
  await assert.rejects(()=>op(liberarProduccion,{fecha:liberacion}));
  const p=await op(chatAlmacen,{mensaje:'Encontré las 50 cajas restantes de UHT'});assert.match(p.mensaje,/300 de 300/);
  await op(finalizarAlmacen);assert.equal((await leer()).cifras.preparado,300);
  assert.equal((await leer()).inventario.filter(l=>l.id_producto===id).reduce((n,l)=>n+l.cajas,0),300);
  console.log('OK: Calidad incorpora 50, picking 300, stock físico sin doble descuento.');
 });
 await at(entrega,async()=>{
  let s=await leer();const g=s.guia_pendiente;
  assert.ok(g);await op(salirConGuia,{id_guia:g.id});s=await leer();
  assert.equal(s.cifras.despachado,300);assert.equal(s.inventario.filter(l=>l.id_producto===id).reduce((n,l)=>n+l.cajas,0),0);
  await op(recibirYFacturar,{id_guia:g.id,recibido_por:'Juan Pérez',hora:'10:30',requiere_autorizacion:true});s=await leer();
  assert.equal(s.facturas.length,0);assert.equal(s.decision_factura.estado,'PUEDE_FACTURARSE');
  const f=await op(intentarFacturar,{requiere_autorizacion:true,autoriza:true});assert.equal(f.factura.total,21240);assert.equal(f.cuenta_por_cobrar.saldo,21240);
  const c=f.cuenta_por_cobrar;await op(proyectarCobro,{id_cxc:c.id,fecha:sumarDias(entrega,35)});
  s=await leer();assert.equal(s.cobros.length,0);assert.equal(s.cifras.saldo_por_cobrar,21240);
  assert.equal((await op(intentarFacturar,{requiere_autorizacion:true,autoriza:true})).bloqueado,true);
  console.log('OK: despacho 300, POD, autorización humana, factura S/ 21,240, proyección sin cobro.');
  await prepararCompras(session);let compras=await listarCompras();assert.equal(compras.length,3);
  const oc=compras[0];await operarCompra({accion:'recibir',id_oc:oc.id_oc,cantidad:10000,conforme:true});
  await assert.rejects(()=>operarCompra({accion:'facturar',id_oc:oc.id_oc,cantidad:10000,monto:4000,referencia:'F-001'}));
  compras=await operarCompra({accion:'facturar',id_oc:oc.id_oc,cantidad:10000,monto:4720,referencia:'F-001'});
  assert.equal(compras[0].estado,'PENDIENTE_PAGO');assert.equal(compras[0].total_cent,472000);
  compras=await operarCompra({accion:'pagar',id_oc:oc.id_oc,conforme:true,referencia:'OP-001'});assert.equal(compras[0].estado,'PAGADA');
  await assert.rejects(()=>operarCompra({accion:'pagar',id_oc:oc.id_oc,conforme:true,referencia:'OP-001'}));
  console.log('OK: compra, recepción, rechazo de factura discrepante, CxP y pago único.');
 });
 console.log('VALIDACIÓN PostgreSQL COMPLETA en base efímera.');
 process.exit(0);
}catch(e){console.error(e);process.exit(1);}

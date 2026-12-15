// Contabilidad: módulo de Finanzas (no es un agente). Cada movimiento económico deja un asiento de partida doble, con cuentas PCGE a
// 2 dígitos, la hora simulada del hecho y la referencia a su documento de origen. Los asientos son de solo altas (un error se corrige
// con un contra-asiento) y son idempotentes: cada evento tiene una clave única, así que contabilizar dos veces no duplica nada.
// Fase 1: ventas, cobros, compras de insumos, liquidaciones de leche y pagos a proveedores. Costo de ventas, producción, logística y
// cierres mensuales llegan en las fases siguientes.
import {BASE,CAJA_INICIAL} from '../public/fin-modelo.js';
import {INSUMOS,totalCent,estadoCisterna} from '../public/abas-modelo.js';
import {PLAN,validarAsiento,asientoVenta,asientoCobro,asientoAbonoExcedente,asientoCompra,asientoLiquidacionLeche,asientoPagoProveedor,asientoApertura,balanceComprobacion} from '../public/conta-modelo.js';
import {conWMS} from './wms.js';

export {PLAN};
const cent=n=>Math.round(Number(n||0)*100);
const FECHA_APERTURA='0000-01-01T00:00:00';
const preparados=new Set();

export async function prepararConta(q,sc){
  if(preparados.has(sc))return;
  await q(`CREATE TABLE IF NOT EXISTS conta_asiento(id text PRIMARY KEY,evento text NOT NULL UNIQUE,tipo text NOT NULL,fecha_sim text NOT NULL,glosa text NOT NULL,doc text,creado_en timestamptz NOT NULL DEFAULT now())`);
  await q(`CREATE TABLE IF NOT EXISTS conta_linea(id bigserial PRIMARY KEY,id_asiento text NOT NULL REFERENCES conta_asiento(id),cuenta text NOT NULL,
    debe_cent bigint NOT NULL DEFAULT 0 CHECK(debe_cent>=0),haber_cent bigint NOT NULL DEFAULT 0 CHECK(haber_cent>=0),nota text,CHECK((debe_cent>0)<>(haber_cent>0)))`);
  // Solo altas: ni una línea ni un asiento se modifican o se borran.
  await q(`CREATE OR REPLACE FUNCTION conta_solo_altas() RETURNS trigger LANGUAGE plpgsql AS $f$ BEGIN RAISE EXCEPTION 'La contabilidad solo admite altas: corrige con un contra-asiento.'; END $f$`);
  for(const t of ['conta_asiento','conta_linea']){
    await q(`DROP TRIGGER IF EXISTS ${t}_solo_altas ON ${t}`);
    await q(`CREATE TRIGGER ${t}_solo_altas BEFORE UPDATE OR DELETE ON ${t} FOR EACH ROW EXECUTE FUNCTION conta_solo_altas()`);
  }
  preparados.add(sc);
}

// Registra un asiento si su evento aún no existe. Devuelve {id,nuevo}.
export async function registrarAsiento(q,{evento,tipo,fecha_sim,glosa,doc=null,lineas}){
  validarAsiento(lineas);
  const [ya]=await q('SELECT id FROM conta_asiento WHERE evento=$1',[evento]);if(ya)return {id:ya.id,nuevo:false};
  const id='AS-'+String((await q('SELECT COUNT(*)::int AS n FROM conta_asiento'))[0].n+1).padStart(5,'0');
  await q('INSERT INTO conta_asiento(id,evento,tipo,fecha_sim,glosa,doc) VALUES($1,$2,$3,$4,$5,$6)',[id,evento,tipo,fecha_sim,String(glosa).slice(0,200),doc]);
  for(const l of lineas)await q('INSERT INTO conta_linea(id_asiento,cuenta,debe_cent,haber_cent,nota) VALUES($1,$2,$3,$4,$5)',[id,l.cuenta,l.debe_cent||0,l.haber_cent||0,l.nota||null]);
  return {id,nuevo:true};
}
const existe=async(q,t)=>!!(await q('SELECT to_regclass($1) AS t',[t]))[0].t;

// Contabiliza todo hecho económico que aún no tenga asiento. Idempotente; se llama tras cada acción y en cada lectura de Finanzas.
export async function contabilizar(q,ahora){
  await q(`SELECT pg_advisory_xact_lock(hashtext(current_schema()||':conta'))`);
  let n=0;const reg=async a=>{if((await registrarAsiento(q,a)).nuevo)n++;};
  // Apertura: el portafolio del resto de la planta entra con los saldos base de Finanzas (supuestos de la demo).
  await reg({evento:'APERTURA',tipo:'APERTURA',fecha_sim:FECHA_APERTURA,glosa:'Asiento de apertura (saldos base de la demo)',lineas:asientoApertura({caja:cent(CAJA_INICIAL),cxc:cent(BASE.cxc_corp),inventario:cent(BASE.inventario_corp),deuda:cent(BASE.deuda_cp),cxp:cent(BASE.cxp_corp),patrimonio:cent(BASE.patrimonio)})});
  // Clientes: facturas emitidas, cobros y abonos excedentes (el cobro «ABONO_EXCEDENTE» solo aplica un saldo ya cobrado: no mueve caja).
  if(await existe(q,'facturas')){
    for(const f of await q(`SELECT id,numero,fecha::text AS fecha,subtotal,igv,total FROM facturas WHERE estado<>'ANULADA' ORDER BY creado_en`))
      await reg({evento:'VENTA:'+f.id,tipo:'VENTA',fecha_sim:f.fecha+'T00:00:00',glosa:`Factura de venta ${f.numero}`,doc:f.numero,lineas:asientoVenta({subtotal:cent(f.subtotal),igv:cent(f.igv),total:cent(f.total)})});
    for(const c of await q(`SELECT c.id,c.monto,c.fecha::text AS fecha,c.medio,f.numero FROM cobros c JOIN cuentas_por_cobrar x ON x.id=c.id_cxc JOIN facturas f ON f.id=x.id_factura WHERE c.medio NOT LIKE 'ABONO_EXCEDENTE%' ORDER BY c.creado_en`))
      await reg({evento:'COBRO:'+c.id,tipo:'COBRO',fecha_sim:c.fecha+'T00:00:00',glosa:`Cobro de la factura ${c.numero}`,doc:c.numero,lineas:asientoCobro({monto:cent(c.monto)})});
    if(await existe(q,'pagos'))for(const p of await q(`SELECT id_pago,monto,fecha_vencimiento::text AS fecha FROM pagos WHERE tipo='ABONO_EXCEDENTE' AND estado='PAGADO' AND monto>0`))
      await reg({evento:'ABONO-EXC:'+p.id_pago,tipo:'COBRO',fecha_sim:(p.fecha||String(ahora).slice(0,10))+'T00:00:00',glosa:'Abono excedente recibido del cliente (saldo a favor)',lineas:asientoAbonoExcedente({monto:cent(p.monto)})});
  }
  // Abastecimiento: compra al cotejo aprobado (nace la cuenta por pagar), liquidación de leche y pagos a proveedores.
  if(await existe(q,'abas_oc')){
    const ocs=await q('SELECT * FROM abas_oc ORDER BY id_oc');
    for(const o of ocs.filter(o=>o.factura&&o.factura_sim)){
      const i=INSUMOS[o.insumo],total=totalCent(o.insumo,o.conformes),base=i.igv===false?total:Math.round(total/1.18);
      await reg({evento:'COMPRA:'+o.id_oc,tipo:'COMPRA',fecha_sim:o.factura_sim,glosa:`Compra ${o.id_oc}: ${o.conformes} ${i.unidad} de ${i.corto} (factura ${o.factura})`,doc:o.factura,
        lineas:asientoCompra({cuenta_inventario:o.insumo==='INS-LECHE'?'24':'25',base,igv:total-base,total})});
    }
    const cis=await q('SELECT * FROM abas_cisterna ORDER BY despacho_sim,id');
    for(const c of cis){const e=estadoCisterna(c,ahora);
      if(e?.estado==='RECIBIDA'&&e.fin)await reg({evento:'LECHE:'+c.id,tipo:'COMPRA',fecha_sim:e.fin,glosa:`Liquidación de ${Number(c.litros).toLocaleString('es-PE')} L de leche (${c.id})`,doc:c.id,lineas:asientoLiquidacionLeche({total:totalCent('INS-LECHE',c.litros)})});}
    for(const r of [...ocs.map(o=>({...o,doc:o.id_oc})),...cis.map(c=>({...c,doc:c.id}))])
      for(const a of r.abonos||[])await reg({evento:'PAGO:'+a.referencia,tipo:'PAGO',fecha_sim:a.fecha,glosa:`Pago a proveedor (${a.referencia}) · ${r.doc}`,doc:r.doc,lineas:asientoPagoProveedor({monto:Number(a.monto_cent)})});
  }
  return n;
}

// Libro diario (últimos N asientos) y balance de comprobación a la hora consultada.
export async function leerConta(q,ahora,{limite=60}={}){
  const ases=await q('SELECT id,evento,tipo,fecha_sim,glosa,doc FROM conta_asiento WHERE fecha_sim<=$1 ORDER BY fecha_sim DESC,id DESC',[ahora]);
  const lineas=(await q(`SELECT l.id_asiento,l.cuenta,l.debe_cent::float8 AS debe_cent,l.haber_cent::float8 AS haber_cent,l.nota FROM conta_linea l JOIN conta_asiento a ON a.id=l.id_asiento WHERE a.fecha_sim<=$1 ORDER BY l.id`,[ahora]));
  const por=new Map();for(const l of lineas){(por.get(l.id_asiento)||por.set(l.id_asiento,[]).get(l.id_asiento)).push(l);}
  return {total_asientos:ases.length,diario:ases.slice(0,limite).map(a=>({...a,lineas:por.get(a.id)||[]})),balance:balanceComprobacion(lineas),plan:PLAN};
}
// Contabiliza dentro de la sesión (para llamarse tras una acción sin que su fallo rompa la acción: la próxima lectura lo reintenta).
export async function contabilizarEnSesion(ahora,sesion){
  try{return await conWMS(async q=>{await prepararConta(q,sesion);return contabilizar(q,ahora);});}
  catch(e){console.error('[contabilidad] no se pudo contabilizar:',e.message);return null;}
}

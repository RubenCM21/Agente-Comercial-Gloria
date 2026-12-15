// Modelo contable (módulo de Finanzas, no un agente): plan de cuentas PCGE a 2 dígitos, validación de partida doble,
// armado de asientos por tipo de evento y balance de comprobación. Módulo puro compartido por servidor y navegador:
// todos los importes son enteros en céntimos para que el debe y el haber cuadren exactamente.
export const PLAN=[
  {c:'10',n:'Efectivo y equivalentes de efectivo',t:'A',nat:'D'},
  {c:'12',n:'Cuentas por cobrar comerciales – terceros',t:'A',nat:'D'},
  {c:'21',n:'Productos terminados',t:'A',nat:'D'},
  {c:'24',n:'Materias primas',t:'A',nat:'D'},
  {c:'25',n:'Materiales auxiliares, suministros y repuestos',t:'A',nat:'D'},
  {c:'33',n:'Inmuebles, maquinaria y equipo (neto)',t:'A',nat:'D'},
  {c:'39',n:'Depreciación acumulada',t:'A',nat:'A'},
  {c:'40',n:'Tributos y aportes por pagar (IGV, renta)',t:'P',nat:'A'},
  {c:'41',n:'Remuneraciones y participaciones por pagar',t:'P',nat:'A'},
  {c:'42',n:'Cuentas por pagar comerciales – terceros',t:'P',nat:'A'},
  {c:'45',n:'Obligaciones financieras',t:'P',nat:'A'},
  {c:'50',n:'Capital',t:'PT',nat:'A'},
  {c:'59',n:'Resultados acumulados',t:'PT',nat:'A'},
  {c:'62',n:'Gastos de personal',t:'G',nat:'D'},
  {c:'63',n:'Gastos de servicios prestados por terceros',t:'G',nat:'D'},
  {c:'65',n:'Otros gastos de gestión',t:'G',nat:'D'},
  {c:'67',n:'Gastos financieros',t:'G',nat:'D'},
  {c:'68',n:'Valuación y deterioro de activos (depreciación)',t:'G',nat:'D'},
  {c:'69',n:'Costo de ventas',t:'G',nat:'D'},
  {c:'70',n:'Ventas',t:'I',nat:'A'},
  {c:'79',n:'Cargas imputables a cuentas de costos',t:'I',nat:'A'},
  {c:'88',n:'Impuesto a la renta',t:'G',nat:'D'}
];
export const CUENTA=Object.fromEntries(PLAN.map(p=>[p.c,p]));
const ent=n=>Number.isSafeInteger(n)&&n>=0;

// Partida doble: al menos dos líneas, cuentas del plan, cada línea solo al debe o solo al haber, y debe = haber.
export function validarAsiento(lineas){
  if(!Array.isArray(lineas)||lineas.length<2)throw new Error('Un asiento necesita al menos dos líneas.');
  let debe=0,haber=0;
  for(const l of lineas){
    if(!CUENTA[l.cuenta])throw new Error(`La cuenta ${l.cuenta} no existe en el plan de cuentas (2 dígitos).`);
    const d=l.debe_cent||0,h=l.haber_cent||0;
    if(!ent(d)||!ent(h))throw new Error('Los importes del asiento deben ser enteros en céntimos y no negativos.');
    if((d>0)===(h>0))throw new Error(`La línea de la cuenta ${l.cuenta} debe tener importe solo al debe o solo al haber.`);
    debe+=d;haber+=h;
  }
  if(debe!==haber)throw new Error(`El asiento no cuadra: debe ${debe} ≠ haber ${haber}.`);
  return {debe_cent:debe};
}
const D=(cuenta,c,nota)=>({cuenta,debe_cent:c,haber_cent:0,nota}),H=(cuenta,c,nota)=>({cuenta,debe_cent:0,haber_cent:c,nota});
const sin0=l=>l.filter(x=>(x.debe_cent||x.haber_cent)>0);

// ---------- asientos por evento (importes en céntimos) ----------
export const asientoVenta=({subtotal,igv,total})=>sin0([D('12',total,'Por cobrar al cliente'),H('70',subtotal,'Venta neta'),H('40',igv,'IGV por pagar')]);
export const asientoCobro=({monto})=>[D('10',monto,'Ingreso a caja/banco'),H('12',monto,'Cancela cuenta por cobrar')];
export const asientoAbonoExcedente=({monto})=>[D('10',monto,'Ingreso a caja/banco'),H('12',monto,'Saldo a favor del cliente')];
// Compra facturada por el proveedor y aprobada en el cotejo a 3 vías: el inventario entra por lo recibido conforme.
export const asientoCompra=({cuenta_inventario,base,igv,total})=>sin0([D(cuenta_inventario,base,'Insumo recibido conforme'),D('40',igv,'IGV crédito fiscal'),H('42',total,'Cuenta por pagar al proveedor')]);
export const asientoLiquidacionLeche=({total})=>[D('24',total,'Leche cruda recibida (exonerada de IGV)'),H('42',total,'Liquidación por pagar al CAL')];
export const asientoPagoProveedor=({monto})=>[D('42',monto,'Cancela cuenta por pagar'),H('10',monto,'Salida de caja/banco')];
// ---------- Almacén, Producción, Transporte y Mantenimiento ----------
// Producción terminada a costo estándar: el producto terminado (21) entra con MD + MOD + CIF. Los materiales salen de 24/25; la mano de obra y los
// costos indirectos se devengan (41/42) en sus cuentas de gasto (62/63) y se absorben al costo con la 79, que neutraliza ese gasto en resultados.
export function asientoProduccion({md_leche,md_otros,mod,cif}){
  return sin0([D('21',md_leche+md_otros+mod+cif,'Producto terminado a costo estándar'),D('62',mod,'Mano de obra directa del lote'),D('63',cif,'Costos indirectos de fabricación del lote'),
    H('24',md_leche,'Leche cruda consumida'),H('25',md_otros,'Envases, cajas y aditivos consumidos'),H('41',mod,'Mano de obra devengada'),H('42',cif,'Costos indirectos devengados'),H('79',mod+cif,'Absorción de MOD y CIF al costo')]);
}
// Devengos (importes positivos) y sus reversos (cuando el devengado baja se corrige con un contra-asiento, nunca editando).
export const asientoCostoVenta=({monto})=>[D('69',monto,'Costo de ventas a costo estándar'),H('21',monto,'Salida de producto terminado')];
export const asientoMerma=({monto})=>[D('65',monto,'Merma de producto rechazado'),H('21',monto,'Baja de producto terminado')];
export const asientoServicio=({monto,gasto='63'})=>[D(gasto,monto,'Servicio devengado'),H('42',monto,'Por pagar a terceros')];
export const reverso=lineas=>lineas.map(l=>({...l,debe_cent:l.haber_cent,haber_cent:l.debe_cent}));
export function asientoApertura({caja,cxc,inventario,deuda,cxp,patrimonio}){
  const pasivo=deuda+cxp+patrimonio,activoCirc=caja+cxc+inventario,activoFijo=pasivo-activoCirc;
  if(activoFijo<0)throw new Error('Los saldos de apertura no cuadran: el activo fijo neto resultaría negativo.');
  return sin0([D('10',caja,'Caja inicial'),D('12',cxc,'Cuentas por cobrar del portafolio'),D('21',inventario,'Inventario del portafolio'),D('33',activoFijo,'Activo fijo neto (cifra de cierre del balance de apertura)'),
    H('42',cxp,'Cuentas por pagar del portafolio'),H('45',deuda,'Deuda de corto plazo'),H('50',patrimonio,'Patrimonio')]);
}

// ---------- balance de comprobación (a partir de las líneas visibles a la hora consultada) ----------
export function balanceComprobacion(lineas){
  const m=new Map();
  for(const l of lineas){const a=m.get(l.cuenta)||{cuenta:l.cuenta,debe_cent:0,haber_cent:0};a.debe_cent+=Number(l.debe_cent||0);a.haber_cent+=Number(l.haber_cent||0);m.set(l.cuenta,a);}
  const filas=[...m.values()].sort((a,b)=>a.cuenta.localeCompare(b.cuenta)).map(a=>{const s=a.debe_cent-a.haber_cent;
    return {...a,nombre:CUENTA[a.cuenta]?.nombre||CUENTA[a.cuenta]?.n,tipo:CUENTA[a.cuenta]?.t,saldo_deudor_cent:s>0?s:0,saldo_acreedor_cent:s<0?-s:0};});
  const t=k=>filas.reduce((s,f)=>s+f[k],0);
  return {filas,total_debe_cent:t('debe_cent'),total_haber_cent:t('haber_cent'),total_deudor_cent:t('saldo_deudor_cent'),total_acreedor_cent:t('saldo_acreedor_cent'),
    cuadra:t('debe_cent')===t('haber_cent')&&t('saldo_deudor_cent')===t('saldo_acreedor_cent')};
}
export function libroMayor(lineas,cuenta){
  let saldo=0;
  return lineas.filter(l=>l.cuenta===cuenta).map(l=>{saldo+=Number(l.debe_cent||0)-Number(l.haber_cent||0);return {...l,saldo_cent:saldo};});
}

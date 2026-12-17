// Indicadores gerenciales de Finanzas (funciones puras, sin acceso a datos): cobranza, tiempo hasta la factura, margen por producto y
// control de proveedores. Los importes de entrada ya vienen en soles, salvo los marcados «_cent».
const r2=n=>Math.round((Number(n)||0)*100)/100;
const DIA_MS=864e5,HORA_MS=36e5;
const ms=iso=>Date.parse(String(iso||'').slice(0,19)+'Z');
const mediana=v=>{if(!v.length)return null;const s=[...v].sort((a,b)=>a-b),m=s.length>>1;return s.length%2?s[m]:(s[m-1]+s[m])/2;};

// DSO = cuentas por cobrar abiertas / ventas facturadas en la ventana × días de la ventana. La ventana es de 30 días, o los que lleva la simulación si son menos.
// Tiempo hasta la factura: de la primera entrega aceptada a la primera factura del pedido. Sin factura: horas desde la última entrega aceptada.
export function indicadoresCobranza({pedidos=[],cxc=[],ahora,inicio=null,ventana=30}){
  const t=ms(ahora),dias=Math.max(1,Math.min(ventana,inicio?Math.ceil((t-ms(inicio))/DIA_MS):ventana)),desde=t-dias*DIA_MS;
  const saldo=r2(cxc.reduce((s,c)=>s+Number(c.saldo||0),0));
  const facturadoVentana=r2(pedidos.flatMap(p=>p.facturas||[]).filter(f=>ms(f.ahora_sim||f.fecha)>=desde&&ms(f.ahora_sim||f.fecha)<=t).reduce((s,f)=>s+Number(f.total||0),0));
  const dso=facturadoVentana>0?Math.round(saldo/facturadoVentana*dias*10)/10:null;
  const horas=[],sinFacturar=[];let entregados=0;
  for(const p of pedidos){
    const rec=(p.recepciones||[]).map(r=>ms(r.ahora_sim||r.fecha)).filter(Number.isFinite).sort((a,b)=>a-b);
    if(!rec.length)continue;entregados++;
    const fac=(p.facturas||[]).map(f=>ms(f.ahora_sim||f.fecha)).filter(Number.isFinite).sort((a,b)=>a-b);
    if(fac.length)horas.push(Math.max(0,(fac[0]-rec[0])/HORA_MS));
    if(p.por_facturar>0)sinFacturar.push({pedido:p.pedido,cliente:p.cliente,cajas:p.por_facturar,horas:Math.round(Math.max(0,(t-rec.at(-1))/HORA_MS)*10)/10});
  }
  sinFacturar.sort((a,b)=>b.horas-a.horas);
  const m=mediana(horas);
  return {dso,dias_ventana:dias,saldo_cxc:saldo,facturado_ventana:facturadoVentana,
    tiempo_factura:{mediana_h:m==null?null:Math.round(m*10)/10,facturados:horas.length,entregados,
      sin_facturar:sinFacturar,sin_facturar_24h:sinFacturar.filter(x=>x.horas>24).length}};
}

// Control de la cuenta 42 contra la lista de cuentas por pagar. El libro de proveedores son las compras de insumos y de leche menos sus pagos
// (sin el portafolio de apertura ni los devengos de la operación). Los pagos de anticipo sin factura aún no tienen cuenta por pagar: bajan el 42 antes de que nazca la deuda.
export function conciliarProveedores({ledger_cent,cxp_saldo_cent,anticipos_cent}){
  const esperado=cxp_saldo_cent-anticipos_cent,dif=ledger_cent-esperado;
  return {ledger_cent,cxp_saldo_cent,anticipos_cent,esperado_cent:esperado,diferencia_cent:dif,cuadra:Math.abs(dif)<=1};
}

// Margen bruto por producto (a costo estándar) y puente de la utilidad bruta a precio de lista hasta la utilidad bruta real.
// lineas: líneas de economiaPedido {id_producto,nombre,cajas,precio,precio_lista,bruta,descuento,neta,costo}. variacion_costo: variación de precio de insumos (kardex), en soles; positivo = costó más que el estándar.
export function margenPorProducto(lineas=[],{variacion_costo=0}={}){
  const m=new Map();
  for(const l of lineas){
    if(!(l.cajas>0))continue;
    const a=m.get(l.id_producto)||{id_producto:l.id_producto,nombre:l.nombre,cajas:0,lista:0,precio:0,descuento:0,ventas:0,costo:0};
    const lista=Number(l.precio_lista||l.precio||0)*l.cajas;
    a.cajas+=l.cajas;a.lista+=lista;a.precio+=l.bruta-lista;a.descuento+=l.descuento;a.ventas+=l.neta;a.costo+=l.costo;m.set(l.id_producto,a);
  }
  const filas=[...m.values()].map(a=>({...a,lista:r2(a.lista),precio:r2(a.precio),descuento:r2(a.descuento),ventas:r2(a.ventas),costo:r2(a.costo),utilidad:r2(a.ventas-a.costo),margen_pct:a.ventas?Math.round(1000*(a.ventas-a.costo)/a.ventas)/10:0})).sort((x,y)=>y.ventas-x.ventas);
  const sum=k=>r2(filas.reduce((s,f)=>s+f[k],0));
  const ventas=sum('ventas'),costo=sum('costo'),lista=sum('lista'),precio=sum('precio'),descuento=sum('descuento');
  const ubLista=r2(lista-costo),ubReal=r2(ventas-costo-variacion_costo);
  return {filas,total:{cajas:sum('cajas'),ventas,costo,utilidad:r2(ventas-costo),margen_pct:ventas?Math.round(1000*(ventas-costo)/ventas)/10:0},
    puente:{inicio:ubLista,pasos:[{t:'Precio negociado distinto de la lista',v:precio},{t:'Descuentos otorgados',v:-descuento},{t:'Variación de precio de insumos (kardex)',v:-r2(variacion_costo)}],fin:ubReal,
      cuadra:Math.abs(ubLista+precio-descuento-variacion_costo-ubReal)<0.01}};
}

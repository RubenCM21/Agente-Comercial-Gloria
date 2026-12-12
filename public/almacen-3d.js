// Maqueta isométrica académica: los datos de stock proceden de la consulta de lotes.
// No supone que se conoce la posición física exacta de cada caja recogida.
export function modeloInventario(rec){
 const lotes=rec.inventario;
 if(!Array.isArray(lotes))return null;
 return lotes.map(l=>{const fisico=Number(l.cajas)||0,reservado=Number(l.reservadas)||0;const elegible=l.calidad==='LIBERADO'&&l.fecha_vencimiento>rec.hoy;
 return {...l,fisico,reservado,libre:elegible?Math.max(0,fisico-reservado):0,estado:elegible?'Disponible':l.calidad==='LIBERADO'?'Vencido':'No liberado'};});
}
export function vistaInventario3D(rec,h,n){
 const e=h.esc,datos=modeloInventario(rec);
 if(!datos)return '<section class="card ef-panel"><h2>Inventario por ubicación</h2><p>No se ha podido consultar el inventario general.</p></section>';
 const posiciones=['A-01-01','A-02-01','B-01-01','C-01-01'];
 const color=l=>!l||!l.fisico?'#cbd5e1':l.estado!=='Disponible'?'#f59e0b':l.pedido_reservadas?'#2563eb':'#16a34a';
 const cubo=(x,y,c)=>'<polygon points="'+x+','+y+' '+(x+24)+','+(y-12)+' '+(x+48)+','+y+' '+(x+24)+','+(y+12)+'" fill="'+c+'" stroke="#ffffff" stroke-width=".7"/><polygon points="'+x+','+y+' '+(x+24)+','+(y+12)+' '+(x+24)+','+(y+34)+' '+x+','+(y+22)+'" fill="'+c+'" opacity=".7"/><polygon points="'+(x+24)+','+(y+12)+' '+(x+48)+','+y+' '+(x+48)+','+(y+22)+' '+(x+24)+','+(y+34)+'" fill="'+c+'" opacity=".88"/>';
 const racks=posiciones.map((p,i)=>{const x=75+i*118,y=72+i*13,l=datos.find(z=>z.ubicacion_demo===p),q=l?.fisico||0;return '<g><title>'+e(p+' · '+q+' cajas')+'</title><polygon points="'+(x-14)+','+(y+75)+' '+(x+38)+','+(y+49)+' '+(x+98)+','+(y+79)+' '+(x+46)+','+(y+105)+'" fill="#e2e8f0" stroke="#94a3b8"/>'+[0,1,2].map(j=>q?cubo(x+22*j,y+12*j,color(l)):'').join('')+'<text x="'+(x+42)+'" y="'+(y+124)+'" text-anchor="middle" font-size="12" fill="#18304d">'+e(p)+'</text><text x="'+(x+42)+'" y="'+(y+141)+'" text-anchor="middle" font-size="12" font-weight="bold" fill="#18304d">'+e(q)+' cajas</text></g>';}).join('');
 const filas=datos.map(l=>'<tr><td>'+e(l.ubicacion_demo||'Sin posición asignada')+'</td><td>'+e(n[l.id_producto]||l.id_producto)+'<br><small>'+e(l.id_lote)+'</small></td><td>'+e(l.fisico)+'</td><td>'+e(l.reservado)+'</td><td>'+e(l.libre)+'</td><td>'+e(l.pedido_reservadas)+'</td><td>'+e(l.estado)+'</td></tr>').join('');
 return '<section class="card ef-panel"><h2>Almacén · vista isométrica</h2><p>Ubicaciones simuladas · cantidades actualizadas según el registro de inventario.</p><svg viewBox="0 0 640 290" role="img" aria-label="Maqueta isométrica del almacén" style="width:100%;background:#f1f5f9;border-radius:12px"><polygon points="15,115 340,10 625,145 300,275" fill="#dbe4ed" stroke="#94a3b8"/>'+racks+'<text x="320" y="275" text-anchor="middle" fill="#475569" font-size="12">Zona de preparación y despacho</text></svg><p><span style="color:#16a34a">●</span> Disponible · <span style="color:#2563eb">●</span> Reservado a este pedido · <span style="color:#b45309">●</span> No elegible</p><div class="table-wrap"><table class="data-table"><thead><tr><th>Ubicación</th><th>Producto / lote</th><th>Existencia</th><th>Reservada</th><th>Libre</th><th>Este pedido</th><th>Estado</th></tr></thead><tbody>'+filas+'</tbody></table></div><p class="ef-muted">El picking registra el avance por producto; el inventario físico disminuye con la salida confirmada. Los lotes sin ubicación no se dibujan. No se atribuyen movimientos por estantería sin un registro de recogida por lote.</p></section>';
}

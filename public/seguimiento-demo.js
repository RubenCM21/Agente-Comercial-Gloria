// Reloj didáctico acelerado 60x, independiente del reloj de producción/entrega.
export function posicionDemo(guia,ahora=Date.now()){
 const t=guia?.transporte||{},d=Number(t.ruta?.tiempo_min||55)+Number(t.retraso_min||0);
 if(guia?.estado==='ENTREGADA')return {porcentaje:100,estado:'Entrega registrada'};
 if(guia?.estado!=='DESPACHADA')return {porcentaje:0,estado:'Salida pendiente'};
 const inicio=Date.parse(t.salida_registrada_en||'');
 if(!Number.isFinite(inicio))return {porcentaje:null,estado:'En traslado; sin reloj de monitoreo registrado'};
 const porcentaje=Math.max(0,Math.min(99,Math.floor((ahora-inicio)/1000/Math.max(1,d)*100)));
 return {porcentaje,estado:porcentaje===99?'Próximo al destino; entrega aún no confirmada':porcentaje<25?'Tramo inicial':porcentaje<75?'En corredor de reparto':'Aproximación al destino'};
}
export function puntoDemo(porcentaje){
 const pts=[[52,120],[160,120],[160,55],[350,55],[350,108],[430,108]],segmentos=pts.slice(1).map((p,i)=>Math.hypot(p[0]-pts[i][0],p[1]-pts[i][1]));
 let d=Math.min(100,Math.max(0,porcentaje||0))/100*segmentos.reduce((a,b)=>a+b,0);
 for(let i=0;i<segmentos.length;i++){if(d<=segmentos[i]||i===segmentos.length-1){const k=Math.min(1,d/segmentos[i]);return [pts[i][0]+k*(pts[i+1][0]-pts[i][0]),pts[i][1]+k*(pts[i+1][1]-pts[i][1])];}d-=segmentos[i];}
 return pts[0];
}

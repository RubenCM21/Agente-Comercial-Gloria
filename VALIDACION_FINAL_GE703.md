# GE703 — Validación y recorrido de demostración
## Arquitectura y fuente de verdad
Node/Vercel sirve la interfaz y las API; PostgreSQL/Supabase mantiene un esquema aislado por sesión. DeepSeek/Groq interpretan mensajes; las funciones JS deterministas validan cantidades, documentos, fechas, estados y aprobaciones. No hay permisos reales por usuario: los roles son una simulación académica.
- Comercial: cotizaciones, detalle, pedidos, promesa y reservas.
- WMS: stock_lotes, reservas_stock, preparaciones y liberaciones_calidad. La asignación de producción se convierte en lote reservado al confirmar Calidad en la fecha de negocio; el movimiento queda en bitácora. El plan pendiente disminuye, no se cuenta dos veces. Picking es acumulado por producto; guía por FEFO es una sugerencia, no un registro de escaneo de posición.
- TMS: guías, vehículo, alternativas sintéticas y ETA, confirmación física de salida, POD. Ubicación simulada acelerada, no GPS.
- Finanzas: decisión de facturación desde guías, POD, ERP, facturas; aprobación humana en Venta normal. Anticipo autorizado y validado tiene su propia regla y no acredita entrega física. CxC y pagos reales no se ejecutan; proyección se guarda como evento separado. CxP usa una obligación por orden de compra de insumos.
- CEO: consultas de solo lectura por ID de pedido, fecha de consulta y fuente, navegación al pedido seleccionado.
## Configuración
Usar Preview de la rama mejoras-final-ge703. No ejecutar en producción. Para una instalación nueva aplicar SQL 01, 02, 03, 04, 05, 06, 08, 09, 10 en ese orden. Si 09 y 10 ya se ejecutaron, los cambios posteriores no requieren SQL nuevo. No usar secretos reales en las pruebas. GitHub Actions ejecuta pruebas JS y una base PostgreSQL efímera, no Supabase real.
## Caso normal reproducible
1. Nueva simulación; fecha inicial = hoy Lima. Solicitar 300 cajas UHT en una única entrega hábil posterior a la disponibilidad del plan de 50. Consultar Plan de producción para elegir la fecha. Esperado: propuesta de 300 juntas, no dos entregas, sin jerga interna.
2. Aceptar fechas, pago (crédito o contado), sin descuento, dirección y ventana. Confirmar pedido. Esperado: 250 reservadas y 50 asignadas, sin duplicación.
3. Almacén: reportar 250. Intentar 300 antes de Calidad: se bloquea. Avanzar fecha de simulación a disponibilidad del plan; operador Calidad libera. Esperado: nuevo lote de 50 y posición A-03-01, 300 reservadas; UHT físico 340 incluyendo 40 en inspección. Si sesión antigua con asignación ya liberada, pulsar Incorporar cajas liberadas.
4. Reportar «Encontré las 50 cajas restantes de UHT». Confirmar preparación y embalaje. Esperado: 300, planificación y guía automáticas. Avanzar a fecha de entrega y confirmar salida. Esperado: quedan 40 UHT físicas en inspección, no se descuentan por picking y otra vez por despacho.
5. Consultar CEO, seleccionar pedido, preguntar picking/ubicación/ETA/entrega/factura/pago. Abrir módulo del mismo pedido. Confirmar POD con nombre y hora. Finanzas recomienda emitir y el responsable autoriza. Precio de lista UHT S/60 sin IGV, 300 × 60 = S/18,000; IGV S/3,240; total y CxC S/21,240 (sin descuento).
6. Actualizar previsión de cobro; no cambia saldo ni vencimiento. Registrar abono simulado con referencia y conciliar. Ver Evidencia.
## Excepciones y controles
- Fecha domingo/25 de diciembre: pedir otra fecha hábil y esperar aceptación. Ver calendario en lib/escenario.js y lib/rules.js; política académica excluye sábados, domingos y cierres especiales del 24/31.
- Faltante no pactado: el operario reporta incidencia y el supervisor revisa. Si se modifica compromiso, requiere cliente y Jefatura. El agente no autoriza el cambio.
- POD incompleto: bloquear facturación y conservar intento. Un tramo parcial ya pactado y aceptado puede facturarse únicamente por lo recibido; uno no autorizado requiere revisión. ERP pendiente o factura física sin POD: inconsistencia y revisión humana. Las pruebas de estos desajustes usan fixtures, no alteran pedidos desplegados.
- Abastecimiento: OC-001 por 10,000 latas de S/0.40 sin IGV. Recepción conforme, factura S/4,720; rechazar importe S/4,000. CxP se genera solo al coincidir. En Finanzas/CxP validar pago con referencia; un segundo pago se bloquea.
## Límites y comprobaciones
La maqueta de almacén no tiene escaneo ni posición real. El picking se registra por producto y el movimiento físico se descuenta al despacho. El tránsito es simulado y no se conecta a un proveedor cartográfico ni GPS. Los datos, fechas de negocio, importes, operadores y proveedores son sintéticos. No se procesa dinero ni se emite un documento tributario real. La validación automática no sustituye una prueba de navegador en Vercel con la base de prueba del equipo. No modificar main, secretos o datos desplegados.


## Mapa TMS y vista WMS interactiva
- TMS: el trazado esquemático destaca la alternativa guardada en la guía y diferencia las alternativas de comparación. El marcador de vehículo solo aparece cuando la guía está despachada y avanza con el reloj académico acelerado. La respuesta del orquestador informa vehículo, alternativa, ETA y porcentaje simulado.
- WMS: filtros por estado, búsqueda por lote/producto/ubicación y detalle seleccionable por posición. Las existencias muestran cajas físicas, reservadas y libres calculadas como físico menos reservas vigentes; el plano toma productos, lotes y posiciones de la fuente WMS.
- Límites: el mapa usa geometrías sintéticas, no cartografía ni GPS. La vista 3D es una maqueta de ubicaciones referenciales; no simula escaneo de caja ni inventa ubicaciones de picking. Una reserva reduce disponibilidad libre; el consumo físico se confirma al despachar, conforme al movimiento de inventario ya definido.

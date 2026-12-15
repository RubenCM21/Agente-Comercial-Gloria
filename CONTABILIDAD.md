# Contabilidad (módulo de Finanzas)

La contabilidad es un **módulo dentro de Finanzas**, no un agente. Cada movimiento económico deja un asiento de partida doble con cuentas PCGE a **2 dígitos**, la hora simulada del hecho y el documento de origen (en la glosa y en `doc`).

## Reglas
- **Partida doble:** `debe = haber`, cuentas del plan (`public/conta-modelo.js`), importes en céntimos enteros.
- **Idempotente:** cada evento tiene clave única (`VENTA:<id>`, `COBRO:<id>`, `COMPRA:<OC>`, `LECHE:<cisterna>`, `PAGO:<referencia>`, `ABONO-EXC:<id>`, `APERTURA`). Contabilizar dos veces no duplica.
- **Solo altas:** triggers impiden `UPDATE`/`DELETE` en `conta_asiento` y `conta_linea`; un error se corrige con un contra-asiento.
- **Reloj simulado:** `leerConta` filtra por `fecha_sim`; el modo histórico oculta lo posterior sin borrar nada.
- **Cuándo se contabiliza:** `contabilizar(q,ahora)` corre al sincronizar Abastecimiento, tras cada acción de pedido (`api/recorrido.js`) y en cada lectura de Finanzas. Las facturas, cobros y pagos ya existen en sus tablas; el asiento se genera a partir de ellas, no en la misma transacción de cada módulo. Si falla, la siguiente lectura lo reintenta.

## Fase 1 (hecha): eventos y cuentas
| Evento | Debe / Haber |
|---|---|
| Apertura (saldos base de la demo) | 10, 12, 21, 33 / 42, 45, 50 |
| Factura de venta | 12 / 70 + 40 |
| Cobro | 10 / 12 |
| Abono excedente del cliente | 10 / 12 (su aplicación posterior no mueve caja) |
| Compra (cotejo aprobado del proveedor) | 25 (o 24) + 40 / 42 |
| Liquidación de leche (CAL) | 24 / 42 |
| Pago a proveedor (incluye adelantos) | 42 / 10 |

La pestaña **C · Contabilidad** de Finanzas muestra el balance de comprobación y el libro diario.

## Pendiente (fases siguientes)
- Eventos de Almacén, Producción y Transporte: costo de ventas (69/21), producción terminada, logística (63), mantenimiento.
- Planilla y gastos fijos, depreciación (68/39), intereses (67), impuesto a la renta (88/40) y el asiento mensual del resto del portafolio. Hasta entonces la caja del libro **no coincide** con la caja de Finanzas, que suma ese portafolio.
- Estado de resultados, balance general, flujo de efectivo, cambios en el patrimonio y proyección de caja, derivados de los asientos.
- Los saldos de apertura son supuestos de la demo (`BASE` en `public/fin-modelo.js`); el activo fijo neto es la cifra que cuadra el asiento.

## Pruebas
`tests/conta_modelo.test.js` (modelo puro) y `tests/cxp_integracion.test.js` (PostgreSQL real, con `PG_TEST_URL`): balance cuadrado, idempotencia, solo altas, ventas/cobros/abono excedente, compras y pagos, y modo histórico.

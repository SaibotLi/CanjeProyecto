# Canje real de puntos — implementación y activación

## Alcance

Una recompensa inicial para Valhalla Space: 40 puntos por un comprobante de hasta ARS 1.000 para cualquier producto. Se retiran los ejemplos de ARS 2.000/3.000 y los textos de futuro. No se exige la compra mínima ilustrativa anterior de ARS 10.000. Si el ticket es menor al descuento, solo se aplica el total del ticket; no hay vuelto ni remanente. Los comprobantes no vencen en este MVP y no se cancelan desde la app; la UI lo informa antes de confirmar. No hay aplicación automática sobre una caja/POS ni evidencia automática de pago.

## Contabilidad

El saldo disponible es una sola proyección: SUM(point_transactions.points_delta) - SUM(reward_redemptions.points_cost), con negocio y cliente como filtros obligatorios. No se guarda otro saldo ni se modifica la historia de compras. reward_redemptions es el registro inmutable del débito, y reward_redemption_uses es el evento inmutable de aplicación del descuento. La pantalla existente get_my_loyalty usa esa misma fórmula; sus filas siguen mostrando compras/reversas y enlazan a los comprobantes de canje.

Emitir gasta puntos; utilizar no vuelve a gastarlos. Las condiciones quedan congeladas en el comprobante. La oferta del MVP solo es modificable mediante una intervención confiable en DB; no hay editor de precios/reglas de canje. No cambiarla mientras existan intentos de emisión sin confirmar.

Todas las acreditaciones/reversas adquieren un lock de perfil antes de insertar, y los canjes adquieren el mismo lock antes de comprobar saldo. Los canjes concurrentes de un cliente se serializan. Una reversa posterior puede dejar saldo negativo, como permite el ledger actual; el comprobante emitido se conserva y no se autorizan nuevos canjes sin saldo suficiente. No se ocultan correcciones económicas.

## Operación

Cliente: Usar puntos → revisar saldo/beneficio → Canjear → confirmar → mostrar código al personal. Un UUID de solicitud se persiste antes de enviar; el reintento recupera el comprobante original, sin otro débito. Un fallo de red o una respuesta no verificable conserva el intento. Una recuperación rechazada tampoco lo elimina automáticamente.

Personal: Acreditar → Validar recompensa → pegar código → comprobar disponible → ingresar total del ticket antes del descuento y referencia → confirmar uso. El servidor limita el descuento al total y devuelve el importe a aplicar. Luego se acredita, si corresponde, solo el importe efectivamente pagado. La referencia es una declaración del operador, no prueba de POS; el MVP no impide que dos comprobantes distintos se apliquen al mismo ticket. Cada comprobante sí es estrictamente de un uso.

La lectura requiere Admin/Staff actual del comercio del cupón. No se permite autovalidar un comprobante propio. Una captura o un número aislado no prueba validez: el personal siempre debe consultar y confirmar en la app. La clave primaria de uso y el lock del comprobante previenen dos usos simultáneos. Los reintentos preservan actor, cupón, importe, referencia y solicitud. El personal conserva membresía para recuperar; revocación same-JWT se comprueba en servidor.

## Seguridad

Las tres tablas nuevas tienen RLS y cero grants directos a anon/authenticated/service_role. Los wrappers públicos son SECURITY INVOKER; las funciones económicas privadas son SECURITY DEFINER con search_path vacío, identidad confirmada/no suspendida y filtros de negocio/cliente. Los helpers internos no son ejecutables por clientes. No se confía en user_metadata, saldo ni costo enviados por el cliente.

## Activación pendiente

Migración: supabase/migrations/20261128064645_point_redemptions.sql. Crea las tablas/RPC, un trigger de serialización y actualiza la lectura del saldo. Agrega únicamente la oferta de Valhalla Space si existe y tiene fidelización activa; no asigna puntos ni crea canjes. Verificar que el SELECT inicial encuentre ese comercio.

Esta sesión no tiene conexión a Supabase alojado. No se aplicó la migración ni se hicieron escrituras económicas reales. Ejecutar primero en una copia local/staging de la estructura, correr la suite SQL y las pruebas concurrentes antes de activar en producción. Revisar el alcance de la oferta y las reglas de ticket con el responsable del comercio.

## Verificación

TypeScript y pruebas Node de contrato, auth y estado económico pasan. La suite nueva redemptions.test.mjs verifica payloads del SDK, identidad no parametrizable, errores, dinero como string, recuperación de idempotencia y respuestas de otro negocio. Estos tests no prueban ejecución SQL.

supabase/tests/10_redemptions.test.sql cubre saldo suficiente/insuficiente, replay, saldo consistente con get_my_loyalty, un solo uso, aislamiento, revocación y falta de grants. Los inventarios exactos se actualizan. No se ejecutó PostgreSQL/pgTAP ni concurrencia real porque no hay una base de pruebas disponible en la sesión. Se requiere esa validación antes de afirmar que el backend está listo. La revisión visual real también sigue pendiente.

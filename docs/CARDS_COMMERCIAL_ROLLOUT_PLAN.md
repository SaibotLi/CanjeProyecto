# Cards · Guía de implementación comercial

Plan de trabajo. Cada etapa termina con una prueba de entrega y puede avanzar en una rama independiente. Las visitas y la preparación de contenido arrancan en paralelo al alta asistida. El cobro automático es un requisito para ofrecer activación y renovación a escala nacional.

## Punto de partida

- `/platform` lista comercios y exige segundo factor. El aprovisionamiento atómico existe en `private.provision_business` y hoy se ejecuta desde infraestructura privilegiada. Crea el negocio, su configuración y una membresía `admin`. Reutilizar esa lógica para el alta asistida. [Base SaaS](../supabase/migrations/20261021120000_saas_business_foundation.sql)
- Cards ya distingue `admin` y `staff` por comercio. Los permisos y las capacidades contratadas se verifican en PostgreSQL. `/admin/share` ya genera material de carta y un QR operativo por separado. `/admin/metrics` ya cubre actividad registrada, recurrencia, premios, puntos, conciliación y conversión del QR de compra. [Seguridad](SECURITY.md) · [Métricas](PHASE_ONE_METRICS.md)
- Manolitos se usa para mostrar la carta. Valhalla se usa para mostrar la operación con puntos y canjes. Antes de incorporar usuarios externos, probar el recorrido real de registro por correo y Google, recuperación y conservación del perfil, los puntos y los permisos.

## A · Alta asistida y equipo

### Permisos y pantallas

| Actor | Pantalla | Autoridad |
| --- | --- | --- |
| Administrador de plataforma | `/platform` | Crear comercio, asignar o transferir titularidad, publicar y gestionar el plan. Inicialmente una sola cuenta de plataforma, identificada por UUID confirmado y con AAL2. |
| Titular del comercio | `/{comercio}/admin/equipo` y administración habitual | Gestionar empleados de su comercio y usar las funciones de administración de su plan. |
| Administrador de comercio existente | Administración habitual | Conserva el alcance que ya tiene. La titularidad y la facultad de gestionar equipo se comprueban por separado. |
| Empleado (`staff`) | `/{comercio}/operar` | Operar compras, puntos y canjes según el contrato actual y la membresía vigente. |

### Orden de implementación

1. **Modelo y compatibilidad.** Conservar los roles existentes. Agregar una titularidad explícita vinculada a la membresía administrativa del comercio y un estado de publicación separado de `businesses.is_active`. Mantener los comercios públicos actuales publicados. Resolver la titularidad de los existentes a partir de una asignación explícita, especialmente si tienen varios administradores. Conservar sus UUID, slugs, membresías y saldos.
2. **Contratos de escritura.** Introducir RPC pequeñas para localizar una cuenta por correo exacto, crear un comercio, publicar, transferir titularidad y agregar o revocar personal. Derivar al actor de `auth.uid()`. Verificar cuenta confirmada, AAL2 para plataforma, membresía o titularidad vigente, y limitar las búsquedas sensibles por actor. Sin directorio público de correos. Mantener RLS y el patrón de wrapper público `security invoker` y lógica privada `security definer` con `search_path = ''`. Mantener `private.provision_business` sin acceso directo del cliente. Las escrituras económicas siguen por sus RPC existentes.
3. **Alta transaccional.** Desde `/platform`, cargar nombre, slug, plan y dueño. Validar slug reservado y unicidad. Crear borrador, configuración, titular y auditoría en una transacción con clave de idempotencia. El dueño puede preparar el catálogo antes de publicar. Revisar todas las lecturas públicas de carta, presentación y catálogo para que el estado de borrador se aplique también al acceder por API y por URL directa.
4. **Equipo y transferencia.** Desde `admin/equipo`, el titular asigna `staff` a cuentas existentes y confirmadas y puede revocar ese acceso. Plataforma transfiere titularidad bajo bloqueo del negocio y registra el cambio. Resolver explícitamente en la interfaz qué acceso queda para el titular anterior. La revocación debe surtir efecto en la siguiente operación del servidor, incluso con una sesión que ya estaba abierta. Guardar auditoría por negocio, actor, acción, destinatario y fecha, sin guardar tokens ni secretos.
5. **Entrega.** Probar un alta de punta a punta, una búsqueda exacta con una cuenta válida, borrador privado y publicación, reintento de creación, transferencia concurrente, segregación entre comercios, revocación con el mismo JWT y rechazo de llamadas de plataforma sin AAL2. Regenerar los tipos de Supabase si cambia el contrato. Validar con `pnpm verify`, pruebas de base de datos, pruebas REST de roles y un recorrido móvil con dueño y empleado. [Flujo Supabase](SUPABASE_WORKFLOW.md)

**Cierre del sprint:** alta, preparación de carta, publicación y alta de un empleado desde Cards, sin SQL manual. Las invitaciones a cuentas inexistentes y el autoalta comercial quedan para después.

## B · Piloto presencial, kit de alta y difusión

### Oferta de prueba

| | Carta Digital | Carta + Fidelización |
| --- | --- | --- |
| Abono mensual orientativo | ARS 15.000 | ARS 35.000 |
| Alcance | Carta QR, edición de productos, precios y disponibilidad. | Todo lo anterior, puntos por consumos, premios, canjes, acceso para personal y métricas del programa. |
| Alta presencial | Carga inicial con alcance acordado y kit QR. | Alta de la carta, kit QR, configuración inicial de la regla y premios y capacitación del personal. |

Los importes son los valores comerciales de partida de Cards. Acordar con cada comercio el alcance concreto de carga inicial, soporte y reposiciones antes de cotizar. Mantener la landing, el dossier y el mensaje de venta alineados cuando se confirme la oferta. [Configuración comercial](../apps/web/src/marketing/config.ts)

### Entrega y seguimiento

1. **Visita de diagnóstico.** Ver la carta que usa el local, cómo cambia un precio, quién opera en barra y qué pasa en un turno con movimiento. Mostrar una sola tarea completa según el plan elegido.
2. **Alta y material.** Reusar `admin/share` para exportar un A4 con cuatro QR públicos, uno para **Barra** y tres para **Mesa 1–3**. Usar el dominio canónico y la misma URL de carta al inicio. Exportar también un PNG listo para WhatsApp. Mantener el QR de acceso a Operar separado del material público. Imprimir, plastificar y escanear los cuatro en dos celulares, incluso bajo la iluminación del local. [Exportador actual](../apps/web/src/pages/BusinessSharePage.tsx)
3. **Prueba en el local.** El dueño cambia un precio desde su teléfono. Si contrató fidelización, un empleado acredita y valida un canje con datos de prueba autorizados. Dejar en el Drive el manual y un video de uso para el equipo. Entregar el diseño por WhatsApp durante el alta.
4. **Seguimiento a los 7 y 30 días.** Registrar plan, alta pagada, minutos de carga y soporte, choques del flujo, incidencias y renovación en una planilla interna. Usar esos registros para decidir qué automatizar antes de sumar otra ciudad.

### Banco de contenidos antes de publicar

| Pieza | Qué se muestra |
| --- | --- |
| Reel 1 · Carta QR | Escanear el cartel y abrir Manolitos en el celular. |
| Reel 2 · Actualizar la carta | Cambiar un precio o marcar un producto agotado y volver a abrir el mismo QR. |
| Reel 3 · Qué incluye el alta | Mostrar los cuatro QR instalados y la versión digital para compartir. |
| Reel 4 · Por qué usar puntos | Mostrar una acreditación en Valhalla y el cliente consultando su saldo. |
| Reel 5 · Cómo se canjea | Mostrar al cliente eligiendo un premio y al empleado validándolo en barra. |
| Post 1 · Beneficios | Carrusel centrado en carta editable, QR físicos y demo. |
| Post 2 · Comparación de planes | Mostrar qué incluye cada plan y cómo pedir una demo. |
| Post 3 · Así se instala | Secuencia de alta, colocación del QR y primera prueba en el comercio. |

Grabar los reels con pantallas de demo, audio sencillo y subtítulos. Preparar las cinco piezas y al menos dos posts antes de lanzar. Probar un ritmo inicial de dos publicaciones semanales, reutilizar extractos en historias y cerrar cada pieza con una invitación a pedir demo por WhatsApp. Medir conversaciones calificadas, demos y altas pagadas. Los videos operativos del Drive pueden reutilizar las mismas grabaciones con una explicación más pausada. [Antecedentes comerciales](GO_TO_MARKET.md)

## C · Métricas que acompañan la renovación

1. **Diseñar la medición de aperturas.** Empezar con aperturas válidas de carta por comercio y día. Definir deduplicación, exclusión de automatismos y zona horaria del local. Registrar una fecha de inicio de medición. Mostrar «Sin datos» cuando el período sea anterior o incompleto. No confundir aperturas con personas únicas o escaneos.
2. **Medir el origen del cartel.** Agregar identificadores estables de barra y mesas cuando el dato sirva para decidir dónde colocar material. Los QR anteriores deben seguir abriendo la carta. Registrar origen desconocido para accesos sin etiqueta. Mantener contadores agregados, controlar abuso en el ingreso público y exponer lecturas solo al administrador del comercio.
3. **Resumen mensual.** Ampliar el contrato de `business_metrics` para comparar períodos equivalentes. Mostrar aperturas por plan y, para fidelización, consumos acreditados, retorno después de la primera compra y canjes entregados. Para la tasa de retorno a 30 días, usar solo cohortes con 30 días completos de seguimiento y mostrar numerador y denominador. Mantener conciliación, economía y QR de compra existentes.
4. **Entrega.** Contrastar el tablero con un conjunto conocido de eventos, probar límites de día local, períodos sin datos y aislamiento entre comercios. Verificar que una renovación pueda discutirse con el resumen sin presentar los consumos acreditados como facturación total o atribuirle a Cards ventas que no se midieron.

## D · Cobro manual hoy, suscripción antes de escalar

El cobro es del **abono de Cards al comercio**. El consumo del cliente en el local conserva su circuito actual. El plan comercial y la vigencia del abono se modelan por separado de la publicación del comercio, su personal y los movimientos de puntos.

### D1 · Registro manual durante el piloto

1. Acordar el plan, importe, moneda, vigencia y condiciones de alta. Cobrar por el canal acordado para el piloto. Registrar fecha de cobro, período, referencia y estado, con una referencia única y trazable. Un comprobante enviado por el cliente queda pendiente hasta confirmar el ingreso.
2. Definir desde el Sprint A una proyección única de capacidades efectivas en `business_entitlements`. El operador de plataforma puede respaldar un alta o ajuste manual auditado. Cuando se construya el registro comercial, migrar las vigencias a partir de acuerdos reales. Los comercios y demos existentes conservan su acceso durante la transición.
3. Acordar antes de automatizar la política de vencimientos, gracia, cancelaciones y cambios de precio. Propuesta inicial para validar durante el piloto: aviso de vencimiento, gracia acordada y tratamiento explícito del acceso al vencer. Evitar suspender una carta pública por un pago todavía en conciliación. Conservar acceso a historial y recibos según las reglas del producto.

### D2 · Suscripciones automáticas

1. **Proveedor candidato.** Probar Mercado Pago Suscripciones en modo de prueba para abonos mensuales en ARS. Validar con la cuenta comercial el flujo de autorización, medios de pago y liquidación antes de cerrar la integración. Confirmar con el responsable comercial las condiciones de cobro, comprobantes y cancelación. [Suscripciones de Mercado Pago](https://www.mercadopago.com.ar/developers/es/docs/subscriptions/overview)
2. **Inicio de contratación.** Crear desde backend una intención vinculada al negocio, plan y precio versionado. Usar un enlace de autorización del proveedor. El backend elige la tarifa desde el catálogo comercial y conserva los identificadores externos. No guardar datos de tarjeta. El retorno a Cards muestra «Estamos verificando el pago» hasta confirmar el estado del lado servidor.
3. **Confirmación y renovación.** Recibir notificaciones del proveedor, verificar su firma según la modalidad documentada, registrar la notificación y consultar el recurso por API. Validar negocio, suscripción, moneda, monto y estado antes de proyectar vigencia. Separar autorización de débito de pago aprobado. Procesar eventos repetidos y fuera de orden sin extender dos veces un mismo período. Ejecutar una conciliación periódica para recuperar eventos perdidos. [Notificaciones de Suscripciones](https://www.mercadopago.com.ar/developers/es/docs/subscriptions/additional-content/your-integrations/notifications/introduction)
4. **Pantalla de suscripción.** El titular ve modalidad, vigencia, estado y próximos pasos para regularizar o cancelar. Plataforma puede ver incidencias y reintentar sincronización. Mantener credenciales solo del lado servidor, ambientes separados y auditoría de ajustes. Habilitar cobro automático por comercio para incorporar pilotos gradualmente.
5. **Prueba de salida.** En modo de prueba cubrir alta, primer cobro, renovación, rechazo, cancelación, reembolso, evento duplicado, fuera de orden y perdido, y transición de manual a recurrente sin solapar períodos. Luego validar con un comercio que haya acordado el cobro recurrente. Comprobar desde el panel que el estado coincide con el proveedor y que el ingreso se concilia. [Gestión de suscripciones](https://www.mercadopago.com.ar/developers/es/docs/subscriptions/subscription-management)

**Condición para ampliar la venta:** haber entregado y cobrado altas asistidas, conocer el tiempo real de soporte, completar al menos un alta remota de punta a punta y verificar una renovación automática y su conciliación. La primera decisión de expansión es vender en una segunda ciudad con ese proceso. Las métricas del piloto y la carga real de soporte determinan cuándo abrir un alcance mayor.

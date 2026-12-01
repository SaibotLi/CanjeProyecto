# Canjes: cola protegida y devoluciones compensatorias

Implementación validada en LOCAL y aplicada a Hosted el 2026-12-01 con autorización del usuario. La migration completa está en
`supabase/migrations/20261201160000_reward_request_hardening.sql`.

Reglas: un pendiente por cliente/comercio; 35 pendientes por comercio; vencimiento
60 minutos desde la creación del nuevo comprobante. La cola es pequeña y acotada
para barra: prioriza atención sin permitir que un cliente ocupe varios lugares.
35 es un valor inicial fijo revisable por migration, no un SLA de atención.
Los comprobantes anteriores mantienen sus condiciones, sin TTL retroactivo, pero
cuentan para el límite de la cola y bloquean nuevos pendientes del mismo cliente.

Hasta cinco intentos nuevos por minuto por usuario/comercio; el sexto o tres
rechazos/expiraciones en una hora activa bloqueo de una hora. Reintentar la misma
operación económica confirmada recupera el comprobante sin consumir esta cuota.
Una fila de contadores por usuario/comercio y como máximo una marca Spam en una
ventana móvil de una hora; también hay unicidad por hora calendario. Spam y cola
llena devuelven un resultado explícito sin crear comprobante ni descontar puntos.
No se usa RAISE para esos resultados: revertiría el contador anti-spam de la misma
transacción. La UI interpreta el resultado y muestra un mensaje definitivo.

El comprobante y su costo permanecen inmutables. `reward_request_state` controla
el estado operativo; el índice parcial garantiza un solo pending nuevo.
`reward_refunds` es append-only, con PK por comprobante: el reintegro es exactamente
el costo inmutable original y nunca se recibe un importe desde el navegador.
La devolución integra `reward_balance`; no se crea un consumo ficticio ni se borra
el débito original. Rechazar o expirar reintegra una vez; entregar no vuelve a cobrar.
Una entrega y un rechazo compiten bajo el mismo lock transaccional de comercio.
El débito conserva el lock de perfil existente. Los reintegros son positivos y con
unicidad por comprobante; el barrido de expiraciones evita adquirir múltiples locks
de perfiles que podrían crear ciclos entre comercios. Los consumidores económicos
siguen serializados por perfil. No hay escrituras directas de roles de aplicación
sobre estas tablas privadas, ni EXECUTE sobre los helpers y cores internos.

La expiración se ejecuta en servidor al consultar la bandeja o premios, crear,
validar o entregar. La bandeja abierta y la página Premios con un ticket nuevo pendiente consultan cada 15 segundos. No se instala un
cron ni otro servidor; con la app cerrada no hay un job en segundo plano. La próxima
operación libera la cola y persiste los reintegros vencidos antes de actuar. Un saldo
leído por otros endpoints antes de ese barrido puede conservar temporalmente la
lectura anterior; la página Premios ofrece actualizar estado y saldo.

RPCs existentes de emisión/lectura/entrega mantienen nombres y argumentos.
Las respuestas de comprobantes añaden `expires_at`, `refunded` y estados
`rejected`/`expired`; `available` sigue significando pendiente, `used` entregado.
Nuevas RPCs: `list_reward_requests(business_id, filter, before_time, before_id,
page_size)` con filtros pending/history/spam, y
`reject_reward_request(business_id, voucher_id, request_id)`. Admin y Staff requieren
membership vigente; no hay autoentrega/autorrechazo. El rechazo requiere confirmación
UI y conserva su request ID en memoria ante un resultado incierto. El PK de refund
mantiene la protección incluso después de recargar o enviar una clave nueva.

Validación frontend: `pnpm --filter @canjeproyect/web test:reward-security` y suites
existentes de redemptions/loyalty. Validación económica exclusiva LOCAL:
`pnpm supabase:test:reward-security`, desde checkout sin project-ref Hosted.
La suite crea negocios/cuentas propios, usa JWT reales para las pruebas económicas
y concurrencia, y prepara 34 clientes sintéticos LOCAL para forzar el borde de cola.
No ejecutar sobre Hosted. El cleanup elimina sólo los fixtures de esa suite.
Resultado LOCAL (2026-12-01): 58 tests frontend y 10 checks de integración con JWT reales PASS; concurrencia, reintegro único, revocación y aislamiento verificados. Migration reaplicable sin alterar datos existentes. Bandeja y confirmación de rechazo revisadas en navegador local; fixtures temporales limpiadas. Hosted: migration aplicada y verificada el 2026-12-01. Estado económico cero confirmado como limpieza intencional del usuario antes del nuevo preflight. Hashes de datos existentes sin cambios tras aplicar; nuevas tablas vacías, RLS activo, escrituras directas y helpers internos denegados a roles de aplicación. No se crearon operaciones económicas de prueba en producción.

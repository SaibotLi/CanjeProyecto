# Perfil y logros por comercio

Base: main f222b332ebf32e22529598f32759e0023047705e.

## Diseño

La tarjeta conserva el boceto: avatar circular a la izquierda, nombre y título a la derecha, marco envolvente. El control del header abre un diálogo nativo (Escape, foco modal y botón Cerrar). El perfil permite equipar título y marco por separado, volver al diseño clásico y gestionar la foto existente. Los visitantes ven acceso a login y registro. Los efectos respetan reduced-motion y el tema claro tiene colores de mayor contraste.

| Logro | Regla predeterminada | Título | Marco |
| --- | --- | --- | --- |
| Primera huella | Una fecha con compra registrada | Alma recién llegada | Cobre grabado, luz cálida estática |
| De la casa | Tres fechas distintas con compras registradas | Parte del salón | Oro, doble borde y pulso lento |
| Aliado de la calma | Tres fechas, lunes a jueves, 17:00–20:00 hora local | Guardián del encuentro | Aurora turquesa/violeta con destello suave |

No hay recompensas económicas, descuentos, puntos extra, incentivos a cantidades ni a consumir alcohol. Una visita equivale como máximo a una fecha local con un crédito válido del registro existente. Dividir tickets no multiplica visitas. Los créditos anulados no cuentan. Todo el historial confirmado es elegible; cambiar reglas recalcula progreso y puede ocultar una recompensa equipada que ya no cumpla las condiciones. No se implementa un derecho permanente a un logro revocado.

## Configuración

Mi comercio → Logros y personalización. Cada comercio elige activar/desactivar, las tres metas de días y los días/horas de baja demanda. Desactivado por defecto: la migración no activa comercios existentes. Requiere el servicio de fidelización que ya registra consumos; los comercios de carta sola pueden preparar reglas pero no activar progreso. Cada marca conserva su diseño y sus reglas.

## Backend

La migración creada por CLI es `supabase/migrations/20261128054619_business_achievements.sql`. Añade dos tablas con RLS, tres funciones privadas con identidad explícita y wrappers públicos SECURITY INVOKER. No cambia el ledger, precios, puntos ni productos.

El cliente nunca envía un customer_id: cada RPC deriva la identidad de auth.uid(), exige email confirmado/no suspendido y calcula solo sus agregados. Solo el admin del comercio activo puede configurar. No hay INSERT/UPDATE directos de clientes en equipo/configuración; equipar valida el desbloqueo en el servidor. Título y marco persisten por comercio/usuario en achievement_equipment. Desactivar oculta el equipo sin borrar preferencias. Las funciones tienen search_path vacío y EXECUTE revocado de PUBLIC/anon/service_role.

El avatar continúa usando la migración previa `20261128120000_user_avatars.sql`. Si no fue aplicada, subir una foto seguirá fallando: el marco de logros no crea ni sustituye ese bucket.

## Despliegue y validación

Aplicar las migraciones pendientes antes de publicar frontend. No se ejecutaron cambios en Supabase alojado ni en datos comerciales. No se otorgaron logros ficticios.

TypeScript, ESLint y 30 pruebas de modelos/RPC/componentes SSR/auth/avatar/paleta pasan. Nuevas pruebas: reglas inválidas, recompensas bloqueadas/desactivadas, no enviar identidad arbitraria, errores de RPC y perfil de visitante. Se usó el mismo loader temporal local de React que en el sprint previo, sin incluirlo en el repositorio.

`supabase/tests/09_achievements.test.sql` incluye pgTAP transaccional para opt-in, autorización, aislamiento de usuarios/comercios, fechas locales, tickets duplicados, equipo persistente y reversión de créditos. Se actualizaron los inventarios exactos de tablas, funciones y permisos. No se pudo ejecutar pgTAP: Docker no tiene daemon disponible. Revisión visual real pendiente por falta de control del navegador. No presentar estas comprobaciones pendientes como aprobadas.

Aceptación: revisar a 320/390/768/1440px; abrir/cerrar tarjeta con teclado; subir foto; activar reglas como admin; registrar consumos de prueba en entorno local; equipar título y marco; recargar y volver a iniciar sesión; probar otro comercio/usuario; anular crédito; apagar sistema; verificar reducción de movimiento. No usar productos ni consumos reales como fixtures.

## Header correction and admin cosmetic testing

The horizontal identity now replaces the account icon in the header, keeping the commerce brand on the left. Its avatar/name/title/frame are visible without opening the dialog. The duplicate identity in the body of Mi perfil is removed. The dialog and full profile still provide access to customization.

Apply the additional migration supabase/migrations/20261128055907_achievement_admin_preview.sql after the achievement migration. Current admins of an active commerce may equip all three cosmetics in a clearly labeled admin test mode, even while achievements are turned off. This derives from the current business_memberships table on every request, never user metadata. It awards no customer achievements, creates no purchases and changes no goals. Customers and staff keep the normal rules; membership revocation hides unearned equipment. A separate migration is necessary because the user has already applied the original schema.

TypeScript, lint and the updated unit/SSR suite pass. The new pgTAP preview/revocation checks remain pending along with the prior SQL suite (Docker unavailable). No hosted migration or membership change was performed from this session.

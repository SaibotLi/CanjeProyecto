# Cards — Sprint 2 (plan de implementación)

Sprint 1 entrega cambios de carga pública, UI, avatares del ranking y recuperación
de cierres históricos. Antes de iniciar el Sprint 2, comprobar que la migración
`20261130100000_pending_monthly_ranking.sql` y la Edge Function
`ranking-avatar` se desplegaron, y ejecutar las suites SQL en staging.

## Contratos y orden de trabajo

1. Base de datos: definir la solicitud de compra por negocio y cliente, con
   cantidades, importes determinados por el servidor, moneda, vencimiento,
   estado y clave de idempotencia. Reutilizar el mecanismo de acreditación
   existente cuando el Staff confirma una compra real. No acreditar por enviar.
2. Anti-spam: contar solicitudes no aceptadas por cliente y negocio en una
   ventana móvil de una hora. Permitir dos y bloquear las posteriores hasta que
   la ventana lo permita; preservar el historial y exponer el estado al Staff.
   Validar de forma transaccional para solicitudes concurrentes. Ninguna
   escritura directa sobre tablas económicas desde el navegador.
3. Bandeja Staff: un acceso desde `MenuPage.tsx`, sólo para autoridad vigente
   del negocio; mostrar conteos de compras y canjes pendientes, con acceso a
   la bandeja de `OperatorPage.tsx`. Mantener `QuickBarCalculator.tsx` y
   `RewardInbox.tsx` para la atención directa.
4. Cliente: selector reutilizando el catálogo publicado y el cálculo de
   `quickBarModel.ts`, con cantidades, total estimado y puntos estimados.
   La aprobación vuelve a validar el importe real y los permisos.
5. Puntos y carta: usar saldo propio y catálogo disponible para mostrar el
   progreso al siguiente premio, sin incentivar compras innecesarias.

## Criterios de aceptación

- Solicitar no cambia el saldo; aprobar una vez sí; repetir la aprobación no
  duplica transacciones, visitas ni logros.
- Las solicitudes no atraviesan negocios y no aparecen a clientes ajenos.
- La tercera solicitud no aceptada en la ventana se bloquea y queda trazabilidad
  del control; las solicitudes aceptadas no consumen el cupo.
- Admin/Staff con autorización vigente pueden abrir la bandeja desde Carta;
  ningún cliente recibe datos ni controles del personal.
- Mantener las rutas rápidas actuales y evitar polling redundante.
- Tests unitarios, pgTAP de integración en staging, `pnpm verify`, y prueba
  en móvil antes de publicar. Migración aditiva, funciones privadas
  SECURITY DEFINER y wrappers públicos SECURITY INVOKER con search_path vacío.

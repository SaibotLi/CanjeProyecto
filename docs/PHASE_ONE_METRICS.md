# Fase 1: logros, reseñas voluntarias y métricas

## Migraciones

Aplicar en orden, después de las migraciones existentes hasta
`20261128170000_business_theme_customization.sql`:

1. `20261128180000_google_maps_and_achievement_phase_one.sql`
2. `20261128190000_business_metrics.sql`

Ambas tienen una transacción propia y recargan el esquema de PostgREST.
No requieren enlazar el proyecto con Supabase CLI, ni un reset, ni conceder
acceso directo a las tablas económicas. Si la migración de ranking se aplica
posteriormente, su emisión de puntos se incorpora al dashboard en automático.

## Decisiones de compatibilidad

- Los IDs `first`, `regular`, `quiet` y los reclamos históricos se conservan.
  El nuevo valor por defecto de `regular_goal` es 5; una configuración existente
  no se sobrescribe. El dueño puede llevarla a 5 desde **Mi comercio**.
- Ocho logros esenciales + escalera de rangos están habilitados en la selección
  inicial. Primer canje, Instagram y mención en historias son opciones activables.
- Los marcos nuevos corresponden a rangos. Cobre y Aurora previamente equipados
  se conservan como cosméticos clásicos para sus titulares, sujetos al desbloqueo
  real o al permiso de prueba de administrador.
- El bono de cuenta y las acciones sociales requieren una compra no revertida.
  Las acciones manuales son una única aprobación por cliente/comercio/logro
  en esta fase. No se implementan campañas repetibles ni pagos por reseñas.
- La aprobación de staff no entrega puntos inmediatamente: el cliente reclama
  el bonus, y el servidor impide repetir el pago.
- El enlace aportado de Google Maps se inicializa una sola vez para el slug
  `valhalla-space`, sin parámetros de campaña. Puede cambiarse o dejarse vacío.

## Dashboard

`/:businessSlug/admin/metrics` (pestaña **Métricas**, solo admin vigente de un
comercio activo). Se carga en una ruta dividida del bundle, por lo que no añade
consultas de métricas en la operación de barra.

El período comprende 7, 30 o 90 fechas del calendario del comercio, incluida
la fecha actual hasta la hora de consulta. Se compara con la misma duración y
corte horario del período anterior. Los créditos revertidos se excluyen.

La facturación corresponde únicamente a consumos registrados, no a la caja
total. Los puntos se gastan al pedir un premio; las entregas son otra métrica.
La proporción gastados/emitidos puede superar 100% por saldos acumulados. No
se llama breakage definitivo a los puntos no gastados si no existe vencimiento.
Las franjas sin acreditaciones también pueden ser horarios de cierre.
La edición Carta Digital devuelve exclusivamente el estado actual de catálogo.

## Verificación local

```sh
pnpm lint
pnpm typecheck
pnpm build
pnpm --filter @canjeproyect/web test:achievements
pnpm --filter @canjeproyect/web test:metrics
pnpm --filter @canjeproyect/web test:redemptions
pnpm supabase:test:db 11_phase_one_metrics.test.sql
```

El último comando requiere una instancia **local y descartable** de Supabase
con Docker y las migraciones aplicadas. La suite SQL utiliza fixtures
sintéticos y termina en `ROLLBACK`; no se debe ejecutar en producción.

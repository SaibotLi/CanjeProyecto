# Auditoría Integral Prelanzamiento (Release Candidate) — Cards

**Fecha:** 30 de noviembre de 2026  
**Repositorio:** `SaibotLi/CanjeProyecto` (commit auditado: `797ecb5`)  
**Producción auditada:** `https://valhallapp.vercel.app` (comercio de referencia: `/valhalla-space`)  
**Proyecto Supabase:** `liojmtsopplgzderrrqi`  
**Stack:** React 19, TypeScript, Vite 7, Supabase, PostgreSQL, Vercel

---

## A. Resumen ejecutivo

### Estado general de la aplicación
Cards cuenta con una base técnica sólida para fidelización y carta digital multinegocio: arquitectura multi-tenant aislada por `business_id`, controles económicos severos en PostgreSQL (`REVOKE ALL`, `SECURITY DEFINER` con `set search_path = ''`, triggers de inmutabilidad y prevención de autofraude), separación entre sitio comercial estático (`/`, `/planes/*`, `/contacto`, `/privacidad`) y SPA operativa (`/app.html`), y una suite unitaria verde (`203/203` tests, ESLint 0 warnings, `tsc --noEmit`, `vite build` y auditoría de secretos con 0 hallazgos).

Sin embargo, la auditoría detectó **fricciones críticas de UX/UI, deuda de rendimiento en el primer escaneo QR, brechas de automatización comercial y flujos aún no validados E2E con cuentas separadas de Cliente y Staff** que impiden aprobar un lanzamiento comercial masivo inmediato sin una ronda de pulido.

### Funcionalidades verificadas
- **Sincronización y migraciones**: `origin/main` en `797ecb5`; todas las migraciones locales y remotas (hasta `20261130130000_fix_get_purchase_settings_anon.sql`) están sincronizadas y aplicadas.
- **Sitio público y carta (`/`, `/planes/carta-digital`, `/planes/fidelizacion`, `/contacto`, `/privacidad`, `/valhalla-space`)**: carga anónima correcta (`HTTP 200`), 14 productos ordenados alfabéticamente, imágenes WebP servidas correctamente (`200 OK`), armador de pedidos funcional con nombre obligatorio y sin mesa para Valhalla, y cálculo de total/puntos en vivo.
- **Cuenta Admin autenticado (`/valhalla-space`, `/operar`, `/admin/*`, `/points`, `/rewards`, `/ranking`, `/profile`)**:
  - Armador de pedidos correctamente oculto para Admin; acceso directo a `Bandeja de barra` visible.
  - Calculadora rápida, generador de QR de 90 s, escáner QR, categorías (5), productos (14), configuración del comercio, editor de apariencia (`CardPaletteEditor`), configuración de pedidos, recompensas (21), ranking (mensual habilitado, semanal deshabilitado), logros (6/6), métricas (6 secciones), compartir QR y denegación correcta de `/platform` para usuarios sin rol Platform.
  - Cierre de sesión y retorno limpio al estado anónimo.
- **Seguridad e infraestructura en vivo**: cabeceras `HSTS`, `X-Content-Type-Options: nosniff`, `X-Frame-Options: DENY`, `Referrer-Policy: no-referrer`, `Permissions-Policy`, `Cache-Control: private, no-store` en `/auth/*`, y entrega real `image/webp` (`200 OK`) para `/frames/*.webp` y `/ranking/*.webp`.

### Entornos y flujos no verificados (limitaciones documentadas)
1. **Pruebas SQL de integración (`node supabase/scripts/database-tests.mjs`)**: no pudieron ejecutarse en el entorno Windows local por ausencia de Docker/runtime local de Supabase (`Refusing: unexpected project or hosted link` en `supabase/scripts/local-runtime.mjs:54`).
2. **Flujo E2E completo con cuentas separadas de Cliente y Staff**: se probó el flujo público de carta/armador como invitado y todas las vistas autenticadas (incluyendo `Puntos`, `Premios`, `Ranking` y `Perfil`) desde la cuenta administrativa, pero **no** se ejecutaron mutaciones económicas reales (registro/confirmación de email, envío real de pedido, aprobación por cuenta Staff dedicada, acreditación de puntos, canje de ticket, validación de ticket ni podio de ranking con >10 participantes) para no alterar datos económicos en producción y por no disponer de entorno de staging ni credenciales de Cliente/Staff dedicadas.
3. **Métricas RUM de navegador (`LCP`, `CLS`, `INP`, `transferSize` exacto)**: el sandbox del navegador bloquea `page.evaluate`, por lo que se reportan tiempos de pared (`DOMContentLoaded`, `load`, visibilidad de carta, `networkidle`), tamaños exactos de build (`dist/assets`) y `Content-Length` observados en red.

### Riesgos pendientes y principales prioridades
1. **UX de pedido en móvil/escritorio (`P0`)**: el campo `Nombre para el pedido` carece de borde, fondo y placeholder visibles y mide `25.6 px` de alto; el `·` en `320 px` queda huérfano en una línea; el armador carece de tests funcionales.
2. **Ruta comercial rota `/planes` (`P0`)**: cae en el fallback `"Comercio no disponible"` en lugar de mostrar planes o redirigir.
3. **Activos visuales con halos (`P1`)**: 3 marcos estacionales (`event_new_year`, `event_christmas`, `event_neon_night`) presentan halos/fondos rectangulares gris/plata en las esquinas; el `<fieldset>` de perfil corta el `<legend>`.
4. **Rendimiento del primer escaneo QR (`P1`)**: `MenuPage.tsx` importa de forma eager `PurchaseRequests` (arrastrando módulos de lealtad al bundle inicial `app-*.js` de `217.7 KB` y `app-*.css` de `87.0 KB`), `BrandMark-*.js` (`223.2 KB`) actúa como chunk común sin `manualChunks`, se precargan las 5 fuentes variables (`164.8 KB`), y `/frames/*.webp` + `/ranking/*.webp` se sirven con `max-age=0, must-revalidate`.
5. **Seguridad y contrato SQL/TS (`P1`)**: `submit_purchase_request` inserta filas `'spam'` ilimitadas al superar el límite por hora; `CSP` no define `script-src`/`connect-src`; `database.types.ts` está desactualizado respecto a `20261130*`; persiste el overload roto de 3 argumentos de `submit_purchase_request`.
6. **Preparación comercial multinegocio (`P1`)**: `PlatformPage` es de solo lectura (el alta de comercios requiere SQL manual), y existen textos `"barra"`/`"bartender"` y moneda `"ARS"` hardcodeados.

---

## B. Resultados medidos

### 1. Pesos de compilación (`apps/web/dist/assets`)
| Recurso | Tamaño sin comprimir | Gzip | Observación |
|---|---|---|---|
| `supabase-*.js` | 223.66 kB | — | Cargado diferido vía `import('../lib/supabase')` |
| `BrandMark-*.js` | 223.25 kB | 69.65 kB | **Chunk común de React/ReactDOM** (sin `manualChunks`) |
| `app-*.js` | 217.73 kB | 69.05 kB | Incluye `PurchaseRequests` eager desde `MenuPage.tsx` |
| `loyalty-*.js` | 141.74 kB | 51.89 kB | Chunk de lealtad |
| `app-*.css` | 87.05 kB | 16.82 kB | Tailwind + CSS global y de features |
| `OperatorPage-*.js` | 41.05 kB | 12.84 kB | Lazy route |
| `AdminCatalogPage-*.js` | 26.42 kB | 7.07 kB | Lazy route |
| `BusinessMetricsPage-*.js` | 24.33 kB | 7.80 kB | Lazy route |
| `BusinessSettingsPage-*.js` | 24.32 kB | 7.23 kB | Lazy route |
| 5 fuentes `.woff2` | 164.78 kB total | — | `inter` (48.3 kB), `playfair` (38.4 kB), `oswald` (28.5 kB), `plus-jakarta` (27.3 kB), `space-grotesk` (22.3 kB) |
| Assets WebP ranking (`public/ranking/`) | 137.68 kB total | — | `crown.webp` (47.5 kB), `medal-1..3.webp` (28.5–31.6 kB) |
| 28 Marcos WebP (`public/frames/`) | 25.9–97.7 kB c/u | — | 100% mapeados en `frameArtwork.ts` |
| Imágenes sin uso (`NewBorderImgs/*.jfif` + `valhalla-logo.png`/`.webp`) | ~25.3 MB | — | En el repo (`src/`), no emitidas en `dist/` |

### 2. Tiempos y consumo medidos en producción (`https://valhallapp.vercel.app`)
| Escenario / Rol | Viewport | Requests | Fallos / Abortos | Tiempos medidos |
|---|---|---|---|---|
| Visitante anónimo (`/valhalla-space`, carga fría #1) | 1280×720 | 26 (`200 OK`) | 0 fallidos, 0 abortados | `DOMContentLoaded`: 154 ms · `load`: 319 ms · Carta visible (`<h2>`): 816 ms · `networkidle`: 983 ms |
| Visitante anónimo (`/valhalla-space`, carga fría #2) | 1280×720 | — | 0 fallidos, 0 abortados | `load`: 237 ms · Carta visible (`<h2>`): 660 ms · `networkidle`: 1064 ms |
| Admin autenticado (`/valhalla-space`, recarga) | 1280×720 | 50 | 0 HTTP 4xx/5xx · 5 abortados (`status=0`) | `0` errores de consola |
| Admin autenticado (`/valhalla-space/operar`) | 1280×720 / 390×844 | — | 0 HTTP 4xx/5xx | `0 px` desbordamiento horizontal |
| Admin autenticado (`/valhalla-space/ranking`) | 1280×720 / 390×844 | 50 | 0 HTTP 4xx/5xx · 3 abortados (`status=0`) | `0 px` desbordamiento horizontal |
| Staff autenticado | — | — | No medido | Sin cuenta Staff dedicada disponible |
| Cliente autenticado | — | — | No medido | Sin cuenta Cliente confirmada dedicada disponible |

### 3. Clics y pasos operativos observados (`/valhalla-space/operar`)
| Operación | Clics mínimos observados | Estado |
|---|---|---|
| Abrir bandeja desde carta (`/valhalla-space`) | 1 clic (`Bandeja de barra` o tab `Operar`) | Comprobado |
| Calcular puntos con Calculadora rápida | 1 clic (`Ver todos` opcional) + 1 clic por producto/monto | Comprobado (no destructivo) |
| Mostrar QR temporal de 90 s | 1 clic (`Mostrar QR al cliente`) | Comprobado |
| Abrir escáner / buscador de cliente o premio | 1 clic (`Escanear o buscar...`) | Comprobado |
| Aprobar / rechazar solicitud o entregar premio | — | No ejecutado en prod (sin datos sintéticos de cliente) |

---

## C. Inventario de hallazgos

| ID | Pantalla / Área | Archivo o ruta | Rol afectado | Resolución | Descripción | Evidencia | Impacto | Prioridad | Solución propuesta | Complejidad | Criterio de aceptación | Responsable | Estado |
|---|---|---|---|---|---|---|---|---|---|---|---|---|---|
| `AUD-001` | Armador de pedidos | `apps/web/src/features/loyalty/PurchaseRequests.tsx` (`/valhalla-space`) | Cliente / Visitante | Todas (`320`–`1440`) | El `<input>` `"Nombre para el pedido"` no tiene borde, fondo ni `placeholder` visibles, pareciendo texto plano, y mide `215×25.59 px` (`< 36 px` touch target). | Inspección en vivo (`step_43_shot_1_valhalla_builder_320.png`, `step_31.png`). | El usuario no distingue dónde escribir su nombre obligatorio y falla tap target mínimo. | **P0** | Aplicar estilo de campo de formulario (`min-height: 44px`, borde contrastado, fondo, padding y `placeholder="Ej. Lucía"`). | Baja | El input mide `>= 44 px` de alto, tiene borde/placeholder visibles y pasa auditoría táctil en `320×568`. | ChatGPT | Comprobado |
| `AUD-002` | Rutas comerciales | `apps/web/src/app/router.tsx` (`/planes`) | Visitante | Todas | Navegar a `/planes` cae en el router de tenant (`/:businessSlug`) mostrando `"Comercio no disponible"` en vez de una vista de planes o redirección. | Navegación en vivo a `/planes` (`step_15_shot_1.png`), `0 px` padding lateral en `320×568`. | Enlace intuitivo `/planes` muestra error de comercio inexistente y mala imagen comercial. | **P0** | Redirigir `/planes` a `/planes/carta-digital` (o crear página índice de planes) y excluirla de `/:businessSlug`. | Baja | `/planes` responde con contenido comercial válido o redirección `301/302`, nunca con `"Comercio no disponible"`. | ChatGPT | Comprobado |
| `AUD-003` | Perfil / Tarjeta / Marcos | `apps/web/public/frames/event_new_year.webp`, `event_christmas.webp`, `event_neon_night.webp` (`/profile`) | Cliente | Todas | Los 3 marcos muestran halos/fondos rectangulares gris/plata visibles por fuera del perímetro redondeado de la tarjeta tanto en el header como en la tarjeta principal. | Capturas en vivo tras carga completa (`step_526_shot_1_frame_clean_event_new_year.png`, `_christmas.png`, `_neon_night.png`). | Aspecto visual defectuoso en marcos promocionales visibles en perfil y ranking. | **P1** | Limpiar canal alfa (transparencia real sin halo rectangular) en los 3 `.webp` y re-verificar sobre fondo claro y oscuro. | Baja | Los 28 marcos `.webp` renderizan sin halo rectangular ni borde gris externo sobre tarjeta y header. | Gemini (assets) / ChatGPT (UI) | Comprobado |
| `AUD-004` | Armador en móvil pequeño | `apps/web/src/features/loyalty/PurchaseRequests.tsx` (`/valhalla-space`) | Cliente / Visitante | `320×568` | Textos como `"Aperitivo · $ 5.500,00"` envuelven en 3 líneas dejando el separador `·` solo en la línea intermedia. | Captura en `320×568` (`step_43_shot_1_valhalla_builder_320.png`). | Lectura desprolija en pantallas de `320 px`. | **P2** | Separar nombre y precio en dos elementos flex/grid o usar `white-space: nowrap` en el precio. | Baja | Ningún ítem deja un `·` huérfano en `320×568`. | ChatGPT | Comprobado |
| `AUD-005` | Perfil (`/profile`) | `apps/web/src/pages/ProfilePage.tsx` / CSS de perfil | Cliente / Admin | `390×844`, `1280×720` | El borde superior del `<fieldset>` `"Personalizá tu tarjeta"` atraviesa horizontalmente el texto del `<legend>`. | Captura en vivo (`step_70_shot_1_f_00_marco_cl_sico.png`). | Defecto visual notorio en la pantalla de personalización. | **P2** | Reemplazar `<fieldset>`/`<legend>` por `<section>` + `<h3>` o dar `background` y `padding-inline` al `<legend>`. | Baja | El título `"Personalizá tu tarjeta"` no queda cortado por el borde del contenedor. | ChatGPT | Comprobado |
| `AUD-006` | Bandeja operativa (`/operar`) | `apps/web/src/features/loyalty/PurchaseRequests.tsx` | Staff / Admin | `390×844`, `1280×720` | Cuando hay 0 solicitudes pendientes o spam, la tarjeta `"Solicitudes de compra"` solo muestra el título y el botón `"Ver spam"` sin mensaje de estado vacío. | Capturas en vivo (`step_16_shot_1_operar_1280_expanded.png`, `step_21_shot_1_operar_390_solicitudes.png`). | El operador no sabe si no hay pedidos o si falló la carga. | **P2** | Agregar empty state explícito (`"No hay solicitudes pendientes"` / `"No hay solicitudes marcadas como spam"`). | Baja | Con 0 solicitudes se muestra texto claro de estado vacío coherente con `Bandeja de premios pendientes`. | ChatGPT | Comprobado |
| `AUD-007` | Auth y Marketing (`320×568` / footer) | `apps/web/src/marketing/marketing.css`, `apps/web/src/styles/global.css` | Visitante | `320×568` y todas | En `/login` y `/register` a `320×568`, el subtítulo del header rompe en 4 líneas y la barra inferior fija tapa parcialmente enlaces/ayudas al scrollear; los 5 links del footer miden `19 px` de alto (`< 36 px`). | Capturas en vivo (`step_50_shot_2_route_rewards_320.png`, `step_59_shot_2_register_320_bottom.png`). | Problemas de accesibilidad táctil (`< 36 px`) y solapamiento visual en pantallas chicas. | **P2** | Ajustar `padding-bottom` bajo sticky nav, reducir tracking/tamaño del tagline en `<= 360px` y dar `min-height: 36px` / `padding` vertical a links de footer. | Baja | Links de footer `>= 36 px` de área táctil y cero solapamiento de barra inferior en `/login` y `/register` a `320×568`. | ChatGPT | Comprobado |
| `AUD-008` | Seguridad / Anti-spam SQL | `supabase/migrations/20261130110000_purchase_requests.sql:38-41` | Cliente / Sistema | N/A | Al superar `>= 2` solicitudes en la última hora, `submit_purchase_request` sigue haciendo `INSERT` de una fila con estado `'spam'` en `public.purchase_requests` por cada intento. | Revisión directa de migración SQL. | Un usuario autenticado que rote `request_id` puede inflar la tabla `purchase_requests` con filas `'spam'` ilimitadas. | **P1** | Rechazar con excepción controlada (`PT429 too_many_pending_requests`) o limitar máximo de filas `'spam'` almacenadas por ventana de 1 h sin dejar de registrar el bloqueo. | Media | Al superar el límite, la RPC rechaza el exceso sin crecimiento ilimitado de la tabla `purchase_requests`. | Gemini | Comprobado |
| `AUD-009` | Seguridad HTTP (`CSP`) | `apps/web/vercel.json:10` | Todos | N/A | `Content-Security-Policy` solo define `frame-ancestors 'none'; object-src 'none'; base-uri 'self'`, omitiendo `default-src`, `script-src`, `style-src`, `img-src`, `connect-src` y `form-action`. | `apps/web/vercel.json:10` y cabeceras en vivo (`curl -sI`). | Menor defensa en profundidad frente a XSS o exfiltración si surgiera un vector de inyección. | **P1** | Definir CSP completa compatible con Vite + Supabase (`https://*.supabase.co`, `wss://*.supabase.co`, `'self'`, `blob:`/`data:` donde corresponda). | Media | `CSP` incluye `default-src`, `script-src`, `connect-src` e `img-src` sin bloquear QR, fuentes ni Supabase en producción. | Gemini | Comprobado |
| `AUD-010` | Seguridad / Permisos SQL | `supabase/migrations/20261010120000`..`20261130120000` | N/A | N/A | Varias migraciones otorgan `GRANT EXECUTE` sobre funciones `private.*` a `authenticated` o `anon` (ej. `private.get_purchase_settings` a `anon`), aunque PostgREST solo expone `public`. | Revisión de migraciones SQL y `supabase/config.toml:9`. | Defensa en profundidad incompleta si alguna vez cambiara `db_schemas`. | **P2** | Revocar `EXECUTE` en `private.*` a `anon`/`authenticated` dejando únicamente `public.*` como wrappers autorizados. | Media | Ninguna función `private.*` tiene `EXECUTE` otorgado a `anon` o `authenticated`; `pnpm verify` y pruebas SQL pasan. | Gemini | Comprobado |
| `AUD-011` | Contrato SQL/TS y overload roto | `supabase/migrations/20261130120000_purchase_settings.sql:44-45`, `supabase/types/database.types.ts`, `apps/web/src/lib/databaseContract.ts:18-22` | Desarrolladores / Cliente | N/A | `database.types.ts` está desactualizado respecto a `20261130*`, obligando a `as unknown as` sin validación runtime en `PurchaseRequests.tsx` y `PurchaseSettingsPanel.tsx`. Además persiste el overload de 3 args de `submit_purchase_request` que siempre falla (`invalid_order_identity`). | Revisión de archivos y `database.types.ts`. | Riesgo de desfasaje silencioso de tipos y RPC muerta expuesta a `authenticated`. | **P1** | Eliminar el overload de 3 args en nueva migración, regenerar `database.types.ts` y agregar parsers runtime en `purchaseRequestData.ts`. | Media | `database.types.ts` refleja el esquema real, desaparecen los `as unknown as` y solo existe la firma válida de 5 args. | Gemini (SQL/types) + ChatGPT (parsers TS) | Comprobado |
| `AUD-012` | Rendimiento QR / Bundle | `apps/web/src/pages/MenuPage.tsx:1`, `apps/web/vite.config.ts:71-75`, `apps/web/src/styles/global.css:4-8` | Visitante / Cliente | Todas | `MenuPage` importa eager `PurchaseRequests` (inflando `app-*.js` a `217.7 KB` y `app-*.css` a `87.0 KB`), no hay `manualChunks` (`BrandMark-*.js` = `223.2 KB` con React), y `global.css` precarga 5 fuentes `.woff2` (`164.8 KB`). | Build `dist/assets` y lectura de `vite.config.ts`, `MenuPage.tsx`, `global.css`. | Mayor descarga JS/CSS/fuentes en el primer escaneo QR en redes 4G lentas. | **P1** | Hacer `lazy()` de `PurchaseBuilder`/`StaffShortcut`, configurar `manualChunks` (`react-vendor`), y cargar solo fuentes del tema activo (o `Inter` por defecto). | Media | `app-*.js` y el precache de fuentes disminuyen significativamente en `vite build` y el menú público sigue cargando en `< 1 s`. | ChatGPT | Comprobado |
| `AUD-013` | Caché de assets estáticos | `apps/web/vercel.json`, respuesta HTTP en vivo | Cliente / Admin | N/A | `/frames/*.webp` y `/ranking/*.webp` se sirven con `Cache-Control: public, max-age=0, must-revalidate` en lugar de caché prolongada. | `curl -sI https://valhallapp.vercel.app/frames/first.webp` y `/ranking/crown.webp`. | Revalidación HTTP innecesaria de imágenes estáticas en cada visita. | **P2** | Configurar `Cache-Control: public, max-age=604800, stale-while-revalidate=86400` para `/frames/*` y `/ranking/*` en `vercel.json`. | Baja | Los headers en vivo de `/frames/*` y `/ranking/*` devuelven `max-age` > 0 sin romper actualizaciones. | Gemini | Comprobado |
| `AUD-014` | Estabilidad / Errores y fallback de imágenes | `ProfileFrameCard.tsx:23`, `RankingPage.tsx:230,379`, `LibraryPicker.tsx:13`, `BusinessBrand.tsx:13`, `Operar` | Todos | N/A | Faltan `onError` en marcos/medallas/corona/library; al cambiar rápido de ruta/sesión se producen ~3–5 fetches abortados (`status=0`) y un banner transitorio de `"No pudimos verificar permisos actuales..."` en `/operar`. | Revisión de código + red en vivo en `/valhalla-space`, `/operar`, `/ranking`. | Parpadeos visuales y posibles íconos rotos si falla la red en un asset. | **P2** | Agregar `onError` con fallback limpio y diferir el banner de error de permisos en `/operar` hasta confirmar fallo no transitorio/no abortado. | Baja | Sin parpadeo de error de permisos al entrar a `/operar` y sin imágenes rotas ante fallo de red. | ChatGPT | Comprobado |
| `AUD-015` | Comercial / Multinegocio | `PlatformPage.tsx:26`, `loyaltyData.ts:30,46`, `PurchaseRequests.tsx:19,51`, `OperatorPage.tsx:145`, `RewardsPage.tsx:98,142`, `BusinessSharePage.tsx:94` | Admin / Dueños nuevos | N/A | `PlatformPage` es solo lectura (crear comercio, activar `loyalty_enabled`, moneda/timezone y membresías iniciales requiere SQL); la moneda `ARS` y copy `"barra"`/`"bartender"` están hardcodeados. | Revisión de código (`PlatformPage.tsx`, `PurchaseRequests.tsx`, `OperatorPage.tsx`, etc.). | No permite onboarding self-service ni vender sin edición manual a cafeterías, restaurantes en otro país o cervecerías sin "barra". | **P1** | Parametrizar `currency_code` desde `business` y neutralizar copy (`"mostrador / caja"` o configurable) + planificar alta guiada de comercios en `/platform`. | Alta | Un restaurante o cafetería muestra su moneda y vocabulario neutro sin tocar código. | ChatGPT (UI/copy) + Gemini (RPCs `/platform`) | Comprobado |
| `AUD-016` | Cobertura de tests y validación E2E | `apps/web/tests/`, `supabase/scripts/database-tests.mjs` | Todos | N/A | `PurchaseRequests.tsx` y `PurchaseSettingsPanel.tsx` no tienen tests funcionales; no hay tests de montaje DOM en `test:unit`; las pruebas SQL (`database-tests.mjs`) no corren sin Docker local; falta E2E con cuentas separadas de Cliente y Staff. | Ejecución de `pnpm verify` y `database-tests.mjs`; inspección de `apps/web/tests/`. | Cambios futuros en armador/bandeja o políticas SQL pueden introducir regresiones silenciosas. | **P0** | Levantar entorno de staging (o Docker local) para correr `database-tests.mjs`, ejecutar recorrido E2E completo Cliente + Staff + Admin, y sumar tests unitarios/componentes de `PurchaseRequests`. | Media | `database-tests.mjs` y recorrido E2E completo Cliente → Staff → Admin aprobados sin fallos. | Gemini (staging/SQL/E2E) + ChatGPT (tests UI) | Comprobado |
| `AUD-017` | Higiene de repositorio y contraste logo | `apps/web/src/features/achievements/NewBorderImgs/*.jfif`, `valhalla-logo-header` en `/valhalla-space` | Visitante / Repo | `320×568`..`1280×720` | `NewBorderImgs/` contiene ~23.2 MB de `.jfif` sin uso; en `/valhalla-space` el texto amarillo del logo (`valhalla-logo-header.webp`) tiene bajo contraste sobre el header crema `#faf6f0`. | Inspección de archivos + `step_88_shot_2_valhalla_320_cervezas.png`. | Peso innecesario en el repo y baja legibilidad del subtítulo del logo. | **P3** | Depurar archivos `.jfif` huérfanos en `src/` y ajustar versión/contorno del logo de Valhalla para fondo claro. | Baja | Repo libre de `.jfif` huérfanos en `src/` y logo legible sobre fondo claro. | Gemini | Comprobado |
| `AUD-018` | Seguridad / Auth y Edge CORS | `apps/web/src/lib/supabase.ts:8`, `supabase/functions/ranking-avatar/index.ts:3`, `MfaPage.tsx:96` | Todos | N/A | Uso de `flowType: 'implicit'` en lugar de `pkce`, `Access-Control-Allow-Origin: '*'` en `ranking-avatar`, y falta flujo de recuperación administrativa de MFA. | Revisión de código (`supabase.ts`, `ranking-avatar/index.ts`, `MfaPage.tsx`). | Superficie ligeramente mayor en auth/CORS y riesgo de bloqueo si un admin pierde su TOTP. | **P2** | Evaluar migración a `pkce`, restringir CORS de `ranking-avatar` al origen productivo y definir protocolo de recuperación MFA. | Media | Edge function restringida al origen permitido y plan documentado de recuperación MFA. | Gemini | Propuesta |

---

## D. Distribución de responsabilidades

### Gemini (Infraestructura, Supabase, Despliegues y Validación)
1. **Staging / SQL**: Ejecutar `database-tests.mjs` y `supabase/tests/*.test.sql` en un entorno aislado (Docker local o proyecto Supabase de staging), validar `db_schemas = ["public"]` y `enable_confirmations = true` en el panel Supabase.
2. **Migraciones SQL (`AUD-008`, `AUD-010`, `AUD-011`)**:
   - Corregir `submit_purchase_request` para no insertar filas `'spam'` ilimitadas al superar el límite por hora.
   - Eliminar el overload obsoleto de 3 argumentos de `submit_purchase_request`.
   - Revocar `EXECUTE` redundante en funciones `private.*` para `anon`/`authenticated`.
   - Regenerar `supabase/types/database.types.ts`.
3. **Vercel y Assets (`AUD-003`, `AUD-009`, `AUD-013`, `AUD-017`)**:
   - Completar `Content-Security-Policy` y caché de `/frames/*` y `/ranking/*` en `apps/web/vercel.json`.
   - Limpiar transparencia alfa de `event_new_year.webp`, `event_christmas.webp` y `event_neon_night.webp`, y depurar `NewBorderImgs/*.jfif`.
4. **Validación E2E final (`AUD-016`)**: Ejecutar prueba completa Cliente (nuevo registro + pedido + canje + ticket + ranking) ↔ Staff (bandeja + QR + aprobación) ↔ Admin en staging/piloto.

### ChatGPT (Frontend, UX/Responsive, Rendimiento y Tests UI)
1. **UX y Responsive críticos (`AUD-001`, `AUD-002`, `AUD-004`, `AUD-005`, `AUD-006`, `AUD-007`)**:
   - Rediseñar input `Nombre para el pedido` (`>= 44 px`, borde, placeholder), corregir salto del `·` en `320×568`, reparar ruta `/planes`, arreglar `<legend>` en `/profile`, agregar empty state en `Solicitudes de compra`, y corregir links de footer (`>= 36 px`) + padding bajo sticky nav en `/login` y `/register`.
2. **Rendimiento y Code Splitting (`AUD-012`, `AUD-014`)**:
   - Lazy-load de `PurchaseBuilder`/`StaffShortcut` en `MenuPage.tsx`, `manualChunks` (`react-vendor`) en `vite.config.ts`, carga selectiva de fuentes en `global.css`, `useMemo` y formateador compartido en `PurchaseRequests.tsx`, `onError` en imágenes faltantes y supresión de parpadeo de permisos en `OperatorPage.tsx`.
3. **Contratos y Tests (`AUD-011`, `AUD-016`)**:
   - Crear `purchaseRequestData.ts` con parsers runtime (eliminando `as unknown as`) y sumar tests unitarios/UI para `PurchaseRequests` y `PurchaseSettingsPanel`.
4. **Preparación comercial (`AUD-015`)**:
   - Parametrizar moneda dinámica desde `business.currency_code` y neutralizar copy `"barra"`/`"bartender"` para restaurantes/cafeterías.

---

## E. Roadmap por Sprints (sin solapamiento de archivos)

- **Sprint A — Bloqueantes P0 y Estabilidad Base**
  - *Gemini* (archivos `supabase/migrations/*`, `supabase/types/*`, `apps/web/vercel.json`): corregir anti-spam `submit_purchase_request`, eliminar overload de 3 args, regenerar `database.types.ts`, completar `CSP` y caché de `/frames/*` y `/ranking/*`.
  - *ChatGPT* (archivos `apps/web/src/features/loyalty/PurchaseRequests.tsx`, `apps/web/src/app/router.tsx`, `apps/web/src/marketing/*`): arreglar input `Nombre para el pedido`, salto `·` en `320 px`, ruta `/planes`, footer `>= 36 px` y sticky nav en `/login` y `/register`.
- **Sprint B — Pulido Visual, Rendimiento y Contratos** *(depende de `database.types.ts` del Sprint A)*
  - *Gemini* (archivos `apps/web/public/frames/*`, `apps/web/src/features/achievements/NewBorderImgs/*`): corregir transparencia de los 3 marcos con halo y limpiar `.jfif` sin uso.
  - *ChatGPT* (archivos `apps/web/vite.config.ts`, `apps/web/src/pages/MenuPage.tsx`, `ProfilePage.tsx`, `OperatorPage.tsx`, `RankingPage.tsx`, `global.css`, `purchaseRequestData.ts`): `manualChunks`, lazy-load del armador, optimización de fuentes, `onError` en imágenes, `<legend>` de perfil, empty state de solicitudes, parsers runtime y tests de `PurchaseRequests`.
- **Sprint C — Escalabilidad Comercial y Validación E2E RC**
  - *ChatGPT*: parametrizar moneda (`currency_code`) y vocabulario multivertical neutro (`mostrador/caja`), más flujo de alta/gestión en `/platform` (si se habilita UI de escritura).
  - *Gemini*: ejecutar `database-tests.mjs` en staging/Docker y correr la prueba E2E completa con cuentas dedicadas de **Cliente + Staff + Admin** (incluyendo >10 participantes en ranking y casos de progreso 40%/100%).

---

## F. Veredicto de lanzamiento

### Veredicto: **LISTO PARA PILOTO CONTROLADO** *(NO LISTO para lanzamiento comercial masivo)*

**Justificación con evidencia:**
- **Por qué NO está listo para lanzamiento comercial masivo**: existen 2 hallazgos **P0** visibles públicamente (el campo `Nombre para el pedido` sin borde ni altura táctil suficiente en `/valhalla-space` y la ruta `/planes` cayendo en `"Comercio no disponible"`), 3 marcos `.webp` con halos rectangulares, `app-*.js` inflado por carga eager del armador + 5 fuentes precargadas, textos/moneda (`ARS` / `"barra"`) hardcodeados para nuevos rubros, y ausencia de validación E2E real con cuentas separadas de Cliente y Staff + suite SQL de integración.
- **Por qué SÍ está listo para piloto controlado** (1–2 comercios acompañados tras resolver `AUD-001` y `AUD-002`): la arquitectura de seguridad económica en PostgreSQL/RLS (`REVOKE ALL`, `SECURITY DEFINER` + `search_path=''`, anti-autofraude, idempotencia), el build (`203/203` tests unitarios, 0 hallazgos de secretos) y la operación completa de `Admin` (`/operar`, `/admin/*`, `/ranking`, `/profile`) funcionan de manera estable en producción sin errores 4xx/5xx tras la corrección de `get_purchase_settings`.

---

## G. Seguimiento post-correcciones (Commits `0bfcb31` y `105f94f`)

**Fecha de re-verificación:** 1 de diciembre de 2026  
**Commits integrados:** `0bfcb31` (Gemini: migración `20261130140000`, `database.types.ts`, `vercel.json` CSP/caché, limpieza de 3 marcos WebP y `NewBorderImgs/`) + `105f94f` (ChatGPT: UX/responsive, lazy-load, `manualChunks`, `purchaseRequestData.ts`, copy neutral, tests).  
**Suite `pnpm verify`:** aprobada (`205/205` tests unitarios, ESLint 0 warnings, `tsc --noEmit`, `vite build`, auditoría de secretos 394 archivos / 0 hallazgos).

### Nuevas mediciones en producción (`https://valhallapp.vercel.app/valhalla-space`, `1280×720`)
- **Carga fría:** `DOMContentLoaded = 134 ms` · `load = 450 ms` · carta visible (`<h2> Cervezas`) = **`537 ms`** *(antes 816 ms)* · `networkidle` = **`716 ms`** *(antes 983 ms)* · `13` requests (`0` fallidos).
- **Recarga `1280×720` / `320×568` (SW activo):** `h2` visible en `341 ms` (`1280×720`) y `719 ms` (`320×568`).
- **Bundle:** `BrandMark-*.js` bajó de `223.25 kB` a `1.01 kB` (React separado en `react-vendor-CS3N5b5p.js`); `app-*.js` bajó de `217.73 kB` a `201.27 kB`; `PurchaseRequests` + `purchaseRequestData` quedaron en chunks separados.
- **Cabeceras en vivo:** `Content-Security-Policy` completa activa y `/frames/*.webp` con `Cache-Control: public, max-age=604800, stale-while-revalidate=86400`.

### Estado actualizado por hallazgo
| ID | Estado | Evidencia de cierre / Pendiente |
|---|---|---|
| `AUD-001` | **Resuelto** | Input `"Nombre para el pedido"` con `placeholder="Ej. Lucía"`, borde/fondo visibles y `height = 48.38 px` (`>= 44 px`) en `1280×720` y `320×568`. |
| `AUD-002` | **Resuelto** | `/planes` redirige limpiamente a `/planes/carta-digital`. |
| `AUD-003` | **Resuelto** | `event_new_year.webp`, `event_christmas.webp` y `event_neon_night.webp` verificados en `/valhalla-space/profile` (`390×844` y `1280×720`) sin halos en las esquinas. |
| `AUD-004` | **Resuelto** | Ítems del armador en `320×568` apilan nombre y precio sin `·` huérfano. |
| `AUD-005` | **Resuelto** | `<legend>` `"Personalizá tu tarjeta"` en `/profile` ya no queda cortado por el borde. |
| `AUD-006` | **Resuelto** | `"Solicitudes de compra"` muestra `"No hay solicitudes pendientes."` / `"No hay solicitudes marcadas como spam."`. |
| `AUD-007` | **Parcial** | Footer `>= 36 px` y tagline de 2 líneas resueltos; en `/register` a `320×568` (scroll `0`), la barra fija inferior aún recorta parcialmente el helper de contraseña. |
| `AUD-008` | **Resuelto** | Migración `20261130140000` aplicada: tope de 1 fila `'spam'` por cliente/comercio/hora. |
| `AUD-009` | **Resuelto** | `CSP` completa verificada en headers en vivo de Vercel. |
| `AUD-010` | **Resuelto** | Wrappers `public.*` de pedidos en `SECURITY DEFINER` y `EXECUTE` revocado en `private.*` correspondientes. |
| `AUD-011` | **Resuelto** | Overload de 3 args eliminado, `database.types.ts` regenerado y `purchaseRequestData.ts` con parsers runtime. |
| `AUD-012` | **Resuelto** | `manualChunks`, lazy-load de `PurchaseRequests`, `useMemo` y mejora medida de carga (`537 ms` a `<h2>`). *(Las 5 fuentes siguen emitidas en `dist/assets/`.)* |
| `AUD-013` | **Resuelto** | `Cache-Control: public, max-age=604800, stale-while-revalidate=86400` verificado en vivo. |
| `AUD-014` | **Resuelto (con nota)** | Sin parpadeo de error de permisos en `/operar` y `onError` agregados; persisten abortos `status=0` al recargar rápido o redirigir en logout. |
| `AUD-015` | **Parcial** | Copy `"barra"` neutralizado en `/operar` y moneda parametrizable en armador; `/platform` sigue siendo de solo lectura (alta de comercios por SQL). |
| `AUD-016` | **Parcial** | `205/205` tests unitarios verdes; siguen pendientes `database-tests.mjs` (requiere Docker/runtime local) y la prueba E2E con cuentas separadas de **Cliente** y **Staff**. |
| `AUD-017` | **Parcial** | `NewBorderImgs/` eliminado; pendiente contraste del logo amarillo de Valhalla sobre fondo claro. |
| `AUD-018` | **Pendiente (Propuesta)** | Migración a `pkce`, CORS estricto en `ranking-avatar` y recuperación administrativa de MFA. |

### Conclusión actualizada
Todos los bloqueantes `P0` visuales/ruteo (`AUD-001`, `AUD-002`) y los `P1` de seguridad/rendimiento (`AUD-003`, `AUD-008`, `AUD-009`, `AUD-011`, `AUD-012`) quedaron **resueltos y verificados en producción**. Cards queda **LISTO PARA PILOTO CONTROLADO**; para habilitar el **lanzamiento comercial abierto**, solo resta ejecutar el recorrido E2E con cuentas separadas de **Cliente** y **Staff** (y `database-tests.mjs` en un entorno con Docker) más la definición operativa del alta de nuevos comercios (`AUD-015`).

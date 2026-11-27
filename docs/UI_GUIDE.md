# UI Guide — Valhalla

## Evolución SaaS — rama LOCAL, 22/10/2026

La raíz es portal de plataforma; cartas por `/:businessSlug`, sin directorio transversal.
Admin reutiliza catálogo y añade Mi comercio (identidad/contacto/estilo/logo) y Compartir
(enlace/QR público). Perfil global muestra accesos propios a varios negocios.
Solo Carta no invita a registro ni muestra puntos/recompensas; Fidelización mantiene
código/consumos/saldo por negocio. Tres estilos y cuatro acentos reutilizables.
[Demo y límites de la entrega LOCAL](SAAS_LOCAL_WALKTHROUGH.md). La sección siguiente
describe Hosted, que permanece con Sprint 3D hasta autorizar el rollout por separado.

## Estado actual de Hosted — 21/10/2026

Carta conectada a Hosted, catálogo comercial vacío/controlado. Copy pública «Carta de
Valhalla · Puntos estimativos»; cuenta/Platform no se describen como mock. Admin usa
«Administración de Carta», sin referencia LOCAL; Auth no remite a Mailpit en producción.
`/points` muestra código, saldo e historial reales; `/operar` permite acreditar y revertir
según el rol vigente. Recompensas/canjes siguen fuera de alcance, sin operación real.
El smoke interno autorizado terminó con crédito y reversa, saldo neto cero.
El piloto externo sigue bloqueado por custom SMTP + dominio autenticado.
Las referencias a seed/demo en las entregas anteriores son evidencia histórica LOCAL.

Desde 21/10/2026 el nombre visible/apodo en Perfil se limita a 20 caracteres en HTML y
adapter frontend; se conserva el CHECK DB de 80 para compatibilidad, sin truncar datos.
La nota histórica de QA 2H abajo describe el límite anterior de 80 con helper compartido
y copy de límite. SSR verifica labels/submit/guards/status, código conserva foco/touch/safe areas.
Login habitual con nombre configurado vuelve a Inicio; sin nombre, a Perfil. Se conserva
el destino protegido solicitado y el paso MFA cuando corresponde. La primera confirmación
de email continúa en Perfil. El usuario verificó crédito/saldo/historial y reversa en Hosted;
la evidencia visual sanitizada del smoke queda fuera del repositorio. Checklist histórico por tamaños en
[TASK_2H_WALKTHROUGH](TASK_2H_WALKTHROUGH.md); 2F aprobada por el usuario.

## Dirección visual actual

La interfaz representa una noche de Valhalla: contraste alto, amarillo intenso, negro y superficies negro-azuladas. El lenguaje es moderno, underground e industrial. Se evitan clichés vikingos, fuego, calaveras y estética gamer.

El logo suministrado se conserva intacto en `apps/web/src/assets/brand/valhalla/valhalla-logo.png`. Task 02 utiliza en los headers una copia WebP lossless de igual resolución y sin diferencias en píxeles visibles: 578 KB frente a 1,54 MB del master. No se redibujó ni modificó la marca. El favicon/PWA mantiene el placeholder hasta recibir un asset apropiado para tamaño pequeño.

## Tokens

Los valores de marca `--valhalla-*` se mapean a tokens semánticos `--color-*`. Los componentes consumen los tokens semánticos para permitir otro tema futuro.

| Uso | Valor actual |
| --- | --- |
| Amarillo principal | `#F4C900` |
| Amarillo brillante | `#FFD719` |
| Negro base | `#06080B` |
| Fondo | `#090D12` |
| Superficie | `#10161D` |
| Superficie elevada | `#161E27` |
| Texto | `#F5F3EC` |
| Texto secundario | `#A3A8AE` |
| Texto deshabilitado | `#666D75` |
| Borde | `#252E38` |

Los valores exactos siguen provisionales hasta revisión visual con el negocio.

## Tipografía

- Inter Variable: tipografía actual de body/UI y decisión cerrada para esta etapa por legibilidad y performance.
- Oswald Variable: **current display candidate**, usada en títulos. Sigue provisional hasta compararla y aprobarla junto a la identidad real.
- El lettering del logo no se imita como tipografía general.

Las fuentes se sirven localmente desde paquetes Fontsource; la interfaz no depende de Google Fonts en runtime.

## Mobile-first y responsive

La Carta se diseña primero para 390 × 844 px y se comprueba a 360 y 430 px. La navegación inferior respeta `safe-area-inset-bottom`, los controles tienen un mínimo táctil de 44 px y el contenido usa gutters fluidos. La Carta mantiene una columna por debajo de 768 px, dos desde 768 px y navegación en el flujo superior desde 1024 px. Desktop adapta el mismo lenguaje de cards; no es una landing distinta. Los otros skeletons conservan su responsive anterior.

## Componentes actuales

Header de marca compacto “VALHALLA / Carta · Villaguay”, navegación customer, categorías sticky en pills, cards de bebidas y onboarding Valhalla Points. Perfil/Auth, Admin Carta, saldo/historial y operación autorizada son reales. Recompensas siguen sin operación; el código público identifica al cliente, sin autorizar escrituras. Los ajustes de Carta usan `.menu-app`.

## Estados y accesibilidad

Hay foco visible, enlace “saltar al contenido”, nombres accesibles, categoría activa con `aria-current="location"`, controles deshabilitados donde no existe función y significados que no dependen solo del color. Los mensajes distinguen claramente mocks de datos reales.

## Carta Digital — comportamiento y contenido

Valhalla solo ofrece bebidas. Las cuatro categorías vienen de la fuente de datos: Cervezas, Tragos, Vinos / Espumantes y Sin alcohol. No hay buscador; reconsiderarlo únicamente si la cantidad real de productos justifica esa necesidad.

Task 02B elimina el hero visible “Carta Digital / Tu próximo brindis / Solo bebidas” y toda numeración editorial. Se conserva un h1 accesible, visualmente oculto, y headings de categorías sin números. El header concentra marca y contexto para llegar antes a las bebidas. Oswald se restringe al lockup, categorías y nombre destacado; productos normales y onboarding usan Inter.

En móvil, las categorías forman un carril horizontal sticky con pills de al menos 44 px y estado activo amarillo. No son controles de compra. Al tocar una categoría, el scroll coloca su sección debajo del carril; al desplazarse manualmente, se actualiza la categoría activa y se hace visible su pill. Reduced motion desactiva scroll suave y transiciones. La lógica existente de navegación no cambia.

El producto normal combina thumbnail de 72 × 72 px, nombre, descripción opcional, precio y puntos amarillos. El precio tiene mayor tamaño/peso que los puntos. Las cards no son botones ni enlaces de compra. Nombres largos y contenido sin descripción conservan su espacio natural sin truncamiento obligatorio. Los detalles permiten wrap si no caben.

Las imágenes son opcionales, locales, con alt que declara su carácter ilustrativo, dimensiones reservadas, `loading="lazy"` y `decoding="async"`. Task 02B incorpora siete SVG originales sin logotipos comerciales, fotos descargadas ni dependencias nuevas. Son placeholders visuales por formato de bebida, no fotografías ni imágenes oficiales de cada marca. Negroni queda sin imageUrl para ejercitar el fallback. Si falta una imagen o falla su carga, aparece un vaso neutro con nombre accesible. SVG es apropiado para estas ilustraciones vectoriales pequeñas; WebP/AVIF se considerará para futuros assets raster, con autorización y tamaños adecuados.

`isFeatured` usa imagen protagonista 16:9 en móvil, badge amarillo “★ RECOMENDADO” sobre la imagen y contenido debajo. Desde 768 px ocupa el ancho de la grilla con composición imagen/contenido lado a lado; no usa carrusel. Funciona también con el fallback sin imagen. `isAvailable=false` conserva el producto con etiqueta textual AGOTADO, thumbnail menos saturado y precio/puntos secundarios. La disponibilidad no se comunica solo mediante opacidad. No existe un botón de compra ni control de cantidad.

En 2D los puntos se estiman por floor(price / loyalty_settings.currency_per_point real), sin campo manual/acreditación. points_enabled=false oculta badges/onboarding. “Cada consumo suma” aparece después de la primera categoría publicada (Cervezas en seed), aclara que aún no acredita/canjea y enlaza a /points demo. Dos de 6500 muestran +6 cada una, sin prometer suma de badges como total.

Task 2D conserva cards/header/paleta/tipografía/navigation/sticky responsive. ARS conserva
centavos, imágenes URL/null/onError con fallback neutral; carga/error/vacío sin mocks.
Seed DEMO, no comercial. **2D aprobada visualmente por el usuario el 05/10/2026**: Carta
correcta/diseño conservado/datos DB visibles/sin bloqueantes. No atribuir al agente capturas
ni al usuario checks adicionales individuales no declarados. Evidencia histórica conservada.

Auth 2E reutiliza tokens Valhalla/Inter/Oswald, columna max30rem, inputs16px y touch44px,
labels visibles/autocomplete/password manager, errores seguros role alert y estados status.
CSS separado features/auth/auth.css; sin rediseño Carta. Profile real, avisos diferencian
cuenta de mocks puntos/rewards. TOTP QR/secret efímeros no capturables para documentación.
Overflow/email/secret wrap y spacing previstos en código. **2E COMPLETADA/APROBADA por el usuario
en prompt 2F**: login/register/profile/recovery/navegación/responsive/tabs/rutas y comportamiento
general. No atribuir validación individual de QR/console/PWA instalada no declarada; SSR no PASS visual.

Admin 2F conserva branding y tokens, navegación simple Panel/Categorías/Productos/Mi cuenta,
listas de activos/inactivos y formularios inline, sin modales ni herramientas económicas.
Inputs 16px, labels, fieldset disabled, aria-busy, estados alert/status, foco del editor y
controles táctiles. Precios ARS text input con inputMode decimal y ejemplo 6500,50.
Estado inactivo explícito, readonly sin botón de reactivación. Cuenta customer no ve enlace
administrativo; ruta manual muestra Sin acceso. Preview local efímera al elegir archivo;
upload sólo al guardar, aviso público/orphan y retry explícito. Sin media manager ni DELETE.
CSS scoped features/admin/admin.css, no rediseño de Carta. **2F COMPLETADA/APROBADA por el usuario**:
Admin/membership, catálogo/centavos/uploads, inactivo read-only y customer sin permisos bloqueado.
Eso no certifica individualmente 390×844/360/430/768/1280, teclado/foco/overflow/safe areas/consola.
Platform mínimo A-S2-006 APPROVED: /platform muestra sólo negocios, nombre/slug/estado,
sin edición ni herramientas globales. RPC false → Sin acceso; true+AAL1 → “Se requiere
verificación en dos pasos” y /auth/mfa?continue=platform; true+AAL2 → lista read-only.
Tras verificar MFA aparece enlace fijo de regreso a Platform, sin redirects arbitrarios.
Error/assurance desconocida fail-closed; loading/refetch oculta lista global. Perfil ofrece
enlace sólo con capacidad actual comprobada. Platform aprobado por el usuario:
funciona, AAL1 requiere MFA, AAL2 accede y vista sigue read-only.

Los productos/precios del seed LOCAL y los mocks históricos son ilustrativos; Hosted
permanece vacío hasta aprobar catálogo comercial. Oswald continúa como current display candidate.

## Estado de validación — Task 02B

El baseline público previo al rediseño fue inspeccionado realmente el 30/09/2026 en 390 × 844, 360 × 844, 430 × 844 y 1280 × 900 px en https://valhalla-green.vercel.app/. Se confirmaron numeración editorial, introducción dominante, ausencia de imágenes y featured basado principalmente en borde/texto. Se preservan las fortalezas de jerarquía precio/puntos, sticky categories, estado agotado y bottom navigation.

Task 02B fue cerrada tras revisar el deployment nuevo el 30/09/2026: primero 390 × 844, luego 360/430, 768 × 1024 y 1280 × 900 px. Se verificó el build `index-J4-CB4a8.js` y se guardaron capturas reales de primera pantalla, featured, onboarding, agotados, fallback y foco. La composición app-first, densidad y jerarquía superaron la revisión del agente sin correcciones adicionales. No se detectó overflow horizontal de página en ningún tamaño ni errores/warnings de consola; sticky/active categories y activación con teclado funcionan.

Límites: navegador con safe-area efectiva 0; se verificaron viewport-fit y env() de nav/footer, no un notch/home indicator físico. Reduced motion se comprobó en código, no con una preferencia de navegador emulada. Recursos y Oswald siguen provisionales para producción. Inicialmente una pestaña cargó la versión anterior de la PWA; reabrir la pestaña permitió ver el nuevo build sin cambiar permisos. La experiencia de actualización de una instalación existente deberá revisarse antes de producción. Esta aprobación del prototipo no equivale a aprobación comercial de marca ni readiness de producción.

## Theming futuro

Cada negocio podrá aportar valores de marca que se asignen a los tokens semánticos. Esto no implica una UI multi-business ni un constructor de temas durante el MVP.

## Paletas de tarjetas por comercio — 27/11/2026

Implementación validada en LOCAL y publicación autorizada por el usuario. El Admin vigente del
comercio abre «Editar paleta» desde cualquier tarjeta. Se aplica a todas las tarjetas,
con vista previa y confirmación explícita. Ofrece el estilo original y cinco pares
preseleccionados: Noche, Bosque, Borgoña, Marino y Arena. Cancelar no modifica datos.
Se conservan el tema de página, los puntos, las imágenes y la geometría de las cards.

Persistencia: `business_presentation.card_palette`, default `original`, CHECK de IDs
permitidos. Migration forward-only `20261127120000_business_card_palette.sql`;
reutiliza RLS existente de Admin de comercio activo y añade únicamente UPDATE de esa
columna. Staff, Customer, otro comercio y Platform sin membership Admin no escriben.
El guardado vuelve a comprobar la membresía, no reemplaza otros campos de settings y
sólo confirma éxito con la fila devuelta por DB. Ante resultado incierto ofrece
comprobar la carta antes de reintentar. No incorpora colores/CSS arbitrarios.

Validación: lint, typecheck, build; tests de menú/Admin/SaaS y paletas; REST LOCAL con
JWT reales (aislamiento, Staff/Customer/anon, Platform AAL2 read-only, negocio inactivo
y revocación SAME JWT). Navegador: abrir desde ambas tarjetas, preview, cancelar,
guardar ambas, persistencia tras reload, Escape y layout móvil sin overflow.
Fixtures propias limpiadas, datos locales previos conservados, sin movimientos económicos.
Migration aplicada y verificada en Hosted antes de publicar el frontend: ocho versiones
exactas, políticas y datos protegidos intactos, presentaciones previas conservadas y
paleta `original` por defecto. Valhalla mantiene sus 14 bebidas y 5 categorías.
No se cambia su paleta automáticamente. Checks: 51 tests frontend, cinco checks REST
LOCAL y 1.502 assertions de schema/ACL/SaaS; lint, typecheck y build PASS.

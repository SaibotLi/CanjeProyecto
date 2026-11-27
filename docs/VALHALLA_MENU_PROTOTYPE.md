# Valhalla menu prototype — 2026-11-26

## Current menu — beverages only

Landing screenshots were refreshed on 2026-11-27 from the actual Hosted Valhalla menu: a branded beer view in the hero and a cocktail/wine view in the product section. Crops show public catalogue content only, excluding the signed-in operator navigation. The quality update re-renders the live public page at 3x through a temporary local capture surface, rather than enlarging the previous raster: hero 1080×2184, drinks 1170×2184. Visible capture sections are joined at exact pixel offsets and checked for continuity, then encoded as lossless WebP (about 430 KB each). Existing CSS display sizes, aspect ratios, frames and accessible descriptions are preserved. The previous local demo image is removed. This update does not change the menu, account roles or the landing's account/navigation flow.

The hero capture was retaken and its phone bezel now reserves space above the screenshot for the speaker, so it cannot cross the Valhalla Space name. The second capture uses a larger rectangular frame with equal padding on all sides, a dark device border and a caption outside the coloured frame. Only the outer frame lifts slightly on pointer hover, respecting reduced-motion preferences.

The owner clarified that Valhalla serves drinks only. The initial food/dessert catalogue below is historical: its 19 manifest-listed products and six categories were removed after taking a recoverable row snapshot and checking that they had not been edited. Cafetería and its three products (coffee, coffee with milk, tea) were subsequently removed at the owner's request using the same exact-row checks and snapshot. No illustration or Storage object was deleted; the general library remains available to other businesses. The current catalogue record is `supabase/catalogs/valhalla-drinks.json`: 14 drinks across Cervezas, Tragos y aperitivos, Vinos, Gaseosas, and Aguas y refrescos. Existing drink prices/images are preserved. The owner requested removal of the demonstration notice and item descriptions; those exact strings were cleared. This copy change is not a commercial price verification.

Image presentation uses a plain rectangular surface with straight edges: no decorative shape, added glow, image shadow or independent image animation. Larger point badges improve readability. Pointer hover lifts only the card, disabled for reduced-motion preferences and unavailable products. Portrait featured cards retain a bounded height. No backend permission, economic rule or account change is part of this update.

All product cards use a full-height image column that reaches the card edges, with padding inside the image/content rather than around the entire card. Long text stretches the image surface without enlarging the illustration itself. Image and content surfaces continue using semantic theme colours, with no Valhalla-specific colour constants. Future personalisation should offer coordinated, contrast-checked palettes for page, image surface and text; it is not a free-form colour editor. A fixed loyalty colour is a future design decision, not implemented in this layout change. Online ordering, transfers and payment-triggered point credit remain post-MVP.

The featured desktop card retains its previous proportions: about 46% image and 54% content. The proposed narrower panel was reverted at the owner's request. Mobile retains its stacked layout.

The menu CSS matches the full-height image-panel version `80f687c` exactly. A cached older app shell was observed showing the oversized featured bottle and previous styles, while bypassing cache restored the expected layout. The generated PWA worker now activates updates without waiting for all old tabs to close (`skipWaiting:true`), but does not claim/reload pages already open (`clientsClaim:false`): an ordinary subsequent reload/navigation receives the current shell, without forcing a reload of an editor or changing Auth/API caching.

## Initial import history

## Scope

Continue from `origin/main` `112b46a`, preserving the collaborator's landing/menu work. Populate the existing Hosted Valhalla business with an explicitly labelled demonstration menu, and let Business Admin choose an included illustration or upload a personal photograph.

The catalogue is a prototype, not a verified commercial offer. Names, availability, portions and prices must be confirmed by Valhalla before commercial use. A visible notice is stored in the existing business presentation description; every prototype item also identifies its price/image as an example. Remove those labels only as the owner verifies the corresponding data.

## Existing contracts reused

- Business: `valhalla-space`, `8c4f35a1-fd7d-4975-a94a-297706dcdad9`.
- Existing public `menu-images` bucket, 5 MiB maximum, existing MIME restrictions and tenant paths. No new bucket, migration, grant, RLS, Auth configuration or backend authority.
- Product data remains in `menu_categories` / `menu_items`. No hardcoded runtime catalogue or fallback. The JSON under `supabase/catalogs` is a record of the explicitly authorised import, not an automatic seed or migration.
- Existing Vinos category retained with its original ID. All inserted categories/items/assets have stable IDs in the import record. Repeat imports must not blindly overwrite an edited menu.
- Business Admin can edit product/category data, availability, order, presentation and photographs. Staff does not acquire catalogue authority.
- Uncheck **Activo en Carta** and save to retire a product; uncheck **Disponible** for a temporary sold-out state. Retirement is reversible. No destructive product/Storage deletion is introduced.

## Illustration library

71 unique approved images: 17 beverages, 47 foods, 7 desserts. Optimised WebP assets, maximum dimension 640px, about 4.7 MB in total, individually below 103 KB. Original artwork remains outside the repository. The library contains images only, not business-specific products/prices.

Admin can browse/search by beverages, foods and desserts. Selecting an illustration replaces a pending personal photo and vice versa. The chosen asset is downloaded only at save time, after current Admin authority and input validation. It then follows the same `business UUID/new UUID.webp` upload as a personal photograph, with `upsert:false`, followed by the existing tenant-scoped database write. RLS remains the authority for both requests. Failed item saves retain their upload receipt for retry without another upload. Identity changes abort continuation.

Static library assets are public and excluded from service-worker precaching, so every visitor does not download the full library. Public menu images are read from Supabase Storage. Photographs keep their existing cover presentation; illustrations use contain, a subtle translucent themed surface and shadow. No Valhalla-specific runtime styling fork.

## Initial catalogue

36 products across 11 categories: Cervezas; Tragos y aperitivos; Vinos; Sin alcohol; Cafetería; Para compartir; Hamburguesas y sándwiches; Pizzas; Empanadas; Milanesas; Postres. One featured beer illustration. All prices are demonstration values in ARS. Loyalty estimates continue to use the existing business rule; no point transaction is generated by catalogue publication.

Import procedure: inspect exact target and empty catalogue; fingerprint protected records; validate SQL in a rolled-back transaction; upload only manifest-listed images without overwrite and verify byte hashes through public URLs; commit the catalogue atomically; compare protected records and anonymous public output. Uploads and the database commit are separate services: an interrupted run may leave a known asset pending attachment, recorded in the local upload journal. Do not delete unknown objects or rerun with new UUIDs.

## Validation and remaining owner test

Run lint, typecheck, build, menu/Admin/lifecycle/library tests. Library tests cover unique files, asset size/format, exact allowlisted selection, network/type failures and the same tenant upload contract used by personal photos. Authority regression checks reject Staff attempts with a library selection.

Hosted verification and deployment results are recorded below after publication. A personal owner session is still needed for the final hands-on experience: sign in, recover the existing Valhalla Admin membership or explicitly assign a confirmed account, then create/edit a product with a personal photograph, switch to an illustration, and retire/reactivate it. No account or membership is created automatically in this sprint.

Hosted import completed: 36 products, 11 categories, 36 uploaded images verified byte-for-byte via their public URLs. The anonymous query used by the real frontend returns exactly the manifest IDs, prices, category relationships and image paths. Existing loyalty rule remains enabled at ARS 1,000 per point. Protected fingerprints before/after match for profiles, memberships, Platform authority, businesses, entitlements, loyalty settings, other catalogues and the ledger (still its two existing movements); Auth user count unchanged. The public menu was also inspected in Brave with the visible prototype notice, categories, prices and illustrations.

Validation: 52 relevant automated tests passed, including menu, Admin lifecycle/authority, library, SaaS routing and commercial landing regression checks. Lint, typecheck and production build passed. The 71 illustration files are excluded from PWA precaching (the app shell stays below 1 MB). Desktop featured images have a bounded height so portrait bottles cannot stretch the entire card.

External pilot remains gated by custom SMTP and an authenticated sending domain. This work does not introduce OAuth, billing, rewards, redemptions or economic writes.

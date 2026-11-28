# User avatars and responsive administration

Based on main 5f94bd99c2adfe91cd711d4bf81b9163a3c94a28.

Profile memberships now use separate cards with clear actions that stack on narrow screens. Administration navigation uses two columns on phones, three on tablets and six on desktop; catalog actions wrap without expanding the viewport.

Palette editing appears only on the first featured item in category display order, or the first item if none is featured. Existing authorization and business-wide palette saving remain intact.

The circular header account control shows the same photo as the profile. Anonymous visitors follow the existing login/register continuation. The profile opens the native file picker for JPG, PNG and WebP up to 2 MB. Photos are cropped and re-encoded as 512px WebP to strip metadata. Replacement and removal are supported.

Storage uses a private user-avatars bucket with authenticated SELECT/INSERT/UPDATE/DELETE policies scoped to auth.uid()/avatar.webp. Commercial Storage policies and authorization grants remain intact. No service credentials enter the client. Files persist between sessions and are downloaded with the user's authenticated session.

## Deployment

Apply supabase/migrations/20261128120000_user_avatars.sql through the normal Supabase migration process before deploying the frontend. It creates only the new private avatar bucket and four ownership policies, without updating commercial rows or menu-images.

No hosted migration has been applied from this workspace. No account was created or modified by this change.

## Validation

TypeScript and ESLint pass. 26 auth, avatar and palette tests pass, including exactly one edit button across categories with multiple featured products. Local dependency junctions required a temporary React singleton test loader, excluded from this change.

The production build was attempted but blocked by this Windows dependency/esbuild environment: access denied while resolving dependency roots and scheduler resolution. Live visual checks and real Storage RLS checks remain pending because browser control and the Supabase connector are unavailable.

Manual acceptance: at 320, 390, 768 and 1440px verify profile business actions, admin navigation, catalog forms and header without horizontal scrolling. Upload a test photo as user A, confirm header/profile agreement, reload/relogin, replace and delete. Verify user B and anonymous clients cannot read/write/delete A's private avatar. Do not modify real products.

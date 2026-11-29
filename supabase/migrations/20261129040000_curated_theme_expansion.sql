-- Curated theme expansion; existing values and RLS remain unchanged.
begin;
alter table public.business_presentation drop constraint if exists business_presentation_template_check;
alter table public.business_presentation add constraint business_presentation_template_check check (template in ('night','obsidian','forest','wine','ocean','warm','light','mist','sage','sand','blush','midnight','espresso','carbon'));
alter table public.business_presentation drop constraint if exists business_presentation_accent_check;
alter table public.business_presentation add constraint business_presentation_accent_check check (accent in ('amber','teal','rose','blue','terracotta','lime','violet','emerald','crimson','gold'));
alter table public.business_presentation drop constraint if exists business_presentation_card_palette_check;
alter table public.business_presentation add constraint business_presentation_card_palette_check check (card_palette in ('original','night','forest','wine','ocean','sand','sage','espresso','slate'));
alter table public.business_presentation add column if not exists radius text not null default 'soft';
alter table public.business_presentation add column if not exists backdrop text not null default 'solid';
alter table public.business_presentation drop constraint if exists business_presentation_radius_check;
alter table public.business_presentation add constraint business_presentation_radius_check check (radius in ('soft','editorial','pill'));
alter table public.business_presentation drop constraint if exists business_presentation_backdrop_check;
alter table public.business_presentation add constraint business_presentation_backdrop_check check (backdrop in ('solid','glow'));
grant update (radius, backdrop) on public.business_presentation to authenticated;
notify pgrst, 'reload schema';
commit;

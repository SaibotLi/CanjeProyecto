-- One curated card palette per business. Existing row policies remain the authority.
begin;
alter table public.business_presentation
  add column card_palette text not null default 'original'
  constraint business_presentation_card_palette_check
  check (card_palette in ('original','night','forest','wine','ocean','sand'));
grant update (card_palette) on public.business_presentation to authenticated;
comment on column public.business_presentation.card_palette is
  'Allowlisted business-wide card colors. Original inherits the business theme; no custom CSS.';
commit;

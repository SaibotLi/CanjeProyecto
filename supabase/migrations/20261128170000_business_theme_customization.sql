-- Expanded business theme customization: curated backgrounds, buttons/accents, text tones, and font presets.
begin;

do $$
declare c record;
begin
  for c in
    select conname from pg_constraint
    where conrelid = 'public.business_presentation'::regclass and contype = 'c'
      and (pg_get_constraintdef(oid) like '%template%' or pg_get_constraintdef(oid) like '%accent%')
  loop
    execute format('alter table public.business_presentation drop constraint %I', c.conname);
  end loop;
end $$;

alter table public.business_presentation add constraint business_presentation_template_check
  check (template in ('night', 'obsidian', 'forest', 'wine', 'ocean', 'warm', 'light'));
alter table public.business_presentation add constraint business_presentation_accent_check
  check (accent in ('amber', 'teal', 'rose', 'blue', 'terracotta', 'lime'));

alter table public.business_presentation
  add column if not exists font_preset text not null default 'industrial'
  constraint business_presentation_font_preset_check
  check (font_preset in ('industrial', 'modern', 'editorial', 'bold'));

alter table public.business_presentation
  add column if not exists text_tone text not null default 'auto'
  constraint business_presentation_text_tone_check
  check (text_tone in ('auto', 'crisp', 'warm'));

grant update (font_preset, text_tone) on public.business_presentation to authenticated;

comment on column public.business_presentation.font_preset is
  'Curated local typography preset (industrial, modern, editorial, bold).';
comment on column public.business_presentation.text_tone is
  'Curated contrast-safe text tone (auto, crisp, warm).';

notify pgrst, 'reload schema';
commit;

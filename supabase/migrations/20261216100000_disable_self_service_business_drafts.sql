begin;

drop function if exists public.create_my_business_draft(text, text, boolean, uuid);
notify pgrst, 'reload schema';

commit;

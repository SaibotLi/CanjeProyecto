-- Cards: seasonal & community event achievements with equippable frames.
-- Preserves existing catalog, visits, points, and historical awards.
begin;

create or replace function private.achievement_catalog()
returns table (id text, metric text, goal integer, bonus integer, has_frame boolean, recommended boolean)
language sql immutable security invoker set search_path = '' as $$
  values
    ('account_verified', 'visits', 1, 25, false, true),
    ('first', 'visits', 1, 50, false, true),
    ('second_visit', 'visits', 2, 80, false, true),
    ('three_visits', 'visits', 3, 90, false, true),
    ('regular', 'visits', 5, 100, true, true),
    ('ten_visits', 'visits', 10, 150, true, true),
    ('streak_4_weeks', 'weeks', 4, 180, false, true),
    ('quiet', 'quiet', 3, 80, true, true),
    ('first_redemption', 'redemptions', 1, 40, false, false),
    ('follow_ig', 'manual', 1, 40, false, false),
    ('story_mention', 'manual', 1, 100, false, false),
    ('rank_gold', 'visits', 20, 200, true, true),
    ('rank_platinum', 'visits', 35, 220, true, true),
    ('rank_emerald', 'visits', 50, 350, true, true),
    ('rank_diamond', 'visits', 75, 500, true, true),
    ('event_new_year', 'manual', 1, 100, true, false),
    ('event_christmas', 'manual', 1, 100, true, false),
    ('event_neon_night', 'manual', 1, 100, true, false);
$$;
revoke all on function private.achievement_catalog() from public, anon, authenticated, service_role;

notify pgrst, 'reload schema';
commit;

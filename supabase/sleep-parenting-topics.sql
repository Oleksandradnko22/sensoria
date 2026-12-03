-- Нові стани «Сон» і «Батьківство» (03.12.2026): учасник може сам обрати їх у «Мені цікаві теми» для листа
-- «Нові матеріали». Лише те, що людина обрала сама; з інших відповідей нічого не виводимо. Ідемпотентно.
create or replace function public.set_new_content_topics(p_topics text[]) returns void
language plpgsql security definer set search_path = public as $$
declare
  allowed text[] := array['stress', 'anxiety', 'burnout', 'relationships', 'motivation', 'selfEsteem', 'sleep', 'parenting'];
  clean text[];
begin
  if auth.uid() is null then raise exception 'not_authenticated'; end if;
  select coalesce(array_agg(distinct t), '{}') into clean from unnest(coalesce(p_topics, '{}')) t where t = any (allowed);
  update profiles
    set notification_prefs = jsonb_set(coalesce(notification_prefs, '{}'::jsonb), '{topics}', to_jsonb(clean), true)
    where id = auth.uid();
end $$;
grant execute on function public.set_new_content_topics(text[]) to authenticated;

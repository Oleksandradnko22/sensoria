-- Лічильник переходів за мітками: до якого місця дочитують «Для авторів» (09.12.2026). Нові кроки: fa_perks
-- («Що ви отримуєте»), fa_facts («Що варто знати»), fa_end (кнопка внизу). Як і раніше — лише мітка, крок і час, без ID
-- людини, IP чи cookie; кожен крок раз на вкладку; лише для переходів з міток. Ідемпотентно. Виконати ДО деплою коду.
begin;

alter table public.campaign_events drop constraint if exists campaign_events_event_check;
alter table public.campaign_events add constraint campaign_events_event_check
  check (event in ('visit', 'test_done', 'signup', 'apply_open', 'apply_step2', 'apply_step3', 'apply_sent',
                   'fa_perks', 'fa_facts', 'fa_end'));

create or replace function public.log_campaign_event(p_event text, p_source text, p_medium text, p_campaign text, p_content text)
returns void language plpgsql security definer set search_path = public as $$
begin
  if p_event not in ('visit', 'test_done', 'signup', 'apply_open', 'apply_step2', 'apply_step3', 'apply_sent',
                     'fa_perks', 'fa_facts', 'fa_end')
     or coalesce(p_source, '') !~ '^[a-z0-9._-]{1,60}$'
     or coalesce(p_medium, '') !~ '^[a-z0-9._-]{0,60}$'
     or coalesce(p_campaign, '') !~ '^[a-z0-9._-]{0,60}$'
     or coalesce(p_content, '') !~ '^[a-z0-9._-]{0,60}$' then
    return;
  end if;
  -- запобіжник від засмічення: не більше 20 000 записів на добу
  if (select count(*) from campaign_events where created_at > now() - interval '1 day') >= 20000 then
    return;
  end if;
  insert into campaign_events (event, source, medium, campaign, content)
  values (p_event, p_source, coalesce(p_medium, ''), coalesce(p_campaign, ''), coalesce(p_content, ''));
end;
$$;
revoke all on function public.log_campaign_event(text, text, text, text, text) from public;
grant execute on function public.log_campaign_event(text, text, text, text, text) to anon, authenticated;

-- звіт змінює набір колонок, тому функцію перестворюємо
drop function if exists public.admin_campaign_stats(int);
create function public.admin_campaign_stats(p_days int)
returns table (source text, medium text, campaign text, content text, visits bigint, tests bigint, signups bigint,
               apply_open bigint, apply_step2 bigint, apply_step3 bigint, apply_sent bigint,
               fa_perks bigint, fa_facts bigint, fa_end bigint)
language plpgsql stable security definer set search_path = public as $$
begin
  if not coalesce((select is_admin from profiles where id = auth.uid()), false)
     or coalesce(auth.jwt() ->> 'aal', '') <> 'aal2' then
    raise exception 'forbidden' using errcode = '42501';
  end if;
  return query
    select e.source, e.medium, e.campaign, e.content,
           count(*) filter (where e.event = 'visit'),
           count(*) filter (where e.event = 'test_done'),
           count(*) filter (where e.event = 'signup'),
           count(*) filter (where e.event = 'apply_open'),
           count(*) filter (where e.event = 'apply_step2'),
           count(*) filter (where e.event = 'apply_step3'),
           count(*) filter (where e.event = 'apply_sent'),
           count(*) filter (where e.event = 'fa_perks'),
           count(*) filter (where e.event = 'fa_facts'),
           count(*) filter (where e.event = 'fa_end')
    from campaign_events e
    where p_days <= 0 or e.created_at > now() - make_interval(days => p_days)
    group by 1, 2, 3, 4
    order by 5 desc, 6 desc
    limit 500;
end;
$$;
revoke all on function public.admin_campaign_stats(int) from public, anon;
grant execute on function public.admin_campaign_stats(int) to authenticated;

notify pgrst, 'reload schema';

commit;

-- Перевірка: нові кроки дозволені, звіт має колонки дочитування
select pg_get_constraintdef(oid) as event_check from pg_constraint where conname = 'campaign_events_event_check';
select pg_get_function_result('public.admin_campaign_stats(integer)'::regprocedure) as stats_columns;

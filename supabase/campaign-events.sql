-- Лічильник переходів із позначених посилань (UTM) і коротких адрес (/test, /trivoga, /son, /crisis), 03.12.2026.
-- Рахуємо лише кроки «перейшов → пройшов тест → створив акаунт» для мітки. Жодного ID людини, IP чи cookie:
-- у таблиці тільки мітка, крок і час. Звичайні відвідування без мітки не рахуються. Ідемпотентно.
begin;

create table if not exists public.campaign_events (
  id bigserial primary key,
  created_at timestamptz not null default now(),
  event text not null check (event in ('visit', 'test_done', 'signup')),
  source text not null check (source ~ '^[a-z0-9._-]{1,60}$'),
  medium text not null default '' check (medium ~ '^[a-z0-9._-]{0,60}$'),
  campaign text not null default '' check (campaign ~ '^[a-z0-9._-]{0,60}$'),
  content text not null default '' check (content ~ '^[a-z0-9._-]{0,60}$')
);
create index if not exists campaign_events_created_at on public.campaign_events (created_at);

-- Напряму таблицю не читає й не пише ніхто: лише через функції нижче
alter table public.campaign_events enable row level security;
revoke all on public.campaign_events from anon, authenticated;
revoke all on sequence public.campaign_events_id_seq from anon, authenticated;

-- Запис одного кроку (сайт викликає без входу). Невалідна мітка просто не записується.
create or replace function public.log_campaign_event(p_event text, p_source text, p_medium text, p_campaign text, p_content text)
returns void language plpgsql security definer set search_path = public as $$
begin
  if p_event not in ('visit', 'test_done', 'signup')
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

-- Звіт для адмінки: за мітками, скільки перейшло / пройшло тест / створило акаунт. Лише адмін із кодом з телефона.
create or replace function public.admin_campaign_stats(p_days int)
returns table (source text, medium text, campaign text, content text, visits bigint, tests bigint, signups bigint)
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
           count(*) filter (where e.event = 'signup')
    from campaign_events e
    where p_days <= 0 or e.created_at > now() - make_interval(days => p_days)
    group by 1, 2, 3, 4
    order by 5 desc, 6 desc
    limit 500;
end;
$$;
revoke all on function public.admin_campaign_stats(int) from public, anon;
grant execute on function public.admin_campaign_stats(int) to authenticated;

commit;

-- Перевірка: таблиця є, функції є
select to_regclass('public.campaign_events') as table_ok,
       to_regprocedure('public.log_campaign_event(text,text,text,text,text)') as log_ok,
       to_regprocedure('public.admin_campaign_stats(integer)') as stats_ok;

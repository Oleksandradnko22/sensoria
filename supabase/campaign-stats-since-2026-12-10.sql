-- «Переходи за мітками» з обраного моменту (10.12.2026): власниця відлічує нову рекламу з нуля, старі переходи
-- лишаються в базі й у PDF за 30 днів. Та сама перевірка, що в admin_campaign_stats: адмін із другим фактором.
-- Ідемпотентно; нічого не видаляє.

drop function if exists public.admin_campaign_stats_since(timestamptz);
create function public.admin_campaign_stats_since(p_since timestamptz)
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
    where e.created_at >= p_since
    group by 1, 2, 3, 4
    order by 5 desc, 6 desc
    limit 500;
end;
$$;
revoke all on function public.admin_campaign_stats_since(timestamptz) from public, anon;
grant execute on function public.admin_campaign_stats_since(timestamptz) to authenticated;

notify pgrst, 'reload schema';

-- Перевірка
select pg_get_function_result('public.admin_campaign_stats_since(timestamptz)'::regprocedure) as stats_columns;

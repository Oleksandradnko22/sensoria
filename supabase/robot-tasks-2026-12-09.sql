-- Помічник (edge-функція author-review): ще три завдання — перевірка матеріалів на модерації, сторож розкладу,
-- нагадування авторам. Ідемпотентно. Запуск щогодини вже є (author-auto-review.sql).
-- Порядок: виконати цей файл, ПОТІМ задеплоїти функцію: npx --yes supabase functions deploy author-review --no-verify-jwt

-- які версії матеріалів уже перевірено (повторно — лише після змін автора)
create table if not exists public.material_checks (
  content_id uuid primary key references public.content (id) on delete cascade,
  checked_version text not null,
  hits int not null default 0,
  checked_at timestamptz not null default now()
);
alter table public.material_checks enable row level security;  -- лише service role

-- кому яке нагадування вже надіслано (sent) чи показано власниці в режимі перевірки (would)
create table if not exists public.author_reminders (
  profile_id uuid not null references public.profiles (id) on delete cascade,
  kind text not null check (kind in ('sign', 'first_material')),
  mode text not null check (mode in ('sent', 'would')),
  at timestamptz not null default now(),
  primary key (profile_id, kind)
);
alter table public.author_reminders enable row level security;  -- лише service role

-- стан помічника (напр. коли сторож перевіряв востаннє)
create table if not exists public.robot_state (
  key text primary key,
  value text not null
);
alter table public.robot_state enable row level security;  -- лише service role
-- сторож починає з цієї хвилини (старі помилки, вже відомі, не надсилає)
insert into public.robot_state (key, value) values ('watchdog_checked_at', now()::text) on conflict (key) do nothing;

-- помилки автоматичних задач з моменту p_since: відповіді функцій (pg_net) і задачі розкладу, що впали
create or replace function public.robot_job_failures(p_since timestamptz) returns jsonb
language sql stable security definer set search_path = public, net, cron as $$
  select jsonb_build_object(
    'responses', coalesce((select jsonb_agg(jsonb_build_object('status_code', r.status_code, 'content', left(r.content, 300), 'timed_out', r.timed_out))
                           from net._http_response r where r.created > p_since), '[]'::jsonb),
    'failed', coalesce((select jsonb_agg(jsonb_build_object('jobname', j.jobname, 'return_message', left(d.return_message, 300)))
                        from cron.job_run_details d left join cron.job j on j.jobid = d.jobid
                        where d.status = 'failed' and d.start_time > p_since), '[]'::jsonb)
  );
$$;
revoke all on function public.robot_job_failures(timestamptz) from public, anon, authenticated;
grant execute on function public.robot_job_failures(timestamptz) to service_role;

-- Перевірка
select to_regclass('public.material_checks') as material_checks, to_regclass('public.author_reminders') as author_reminders,
  (select value from public.robot_state where key = 'watchdog_checked_at') as watchdog_from;

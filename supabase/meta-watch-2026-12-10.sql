-- Ліна — сторожиха реклами Meta (функція meta-watch). Ідемпотентно.
-- Порядок: 1) виконати цей файл; 2) одразу задеплоїти author-review (звіт Марти тепер з полем agent) і meta-watch;
-- 3) власниця сама ставить секрети META_ACCESS_TOKEN і META_AD_ACCOUNT_ID.

-- 1. Звіти в адмінці («Головна») тепер від двох працівниць: Марта (author-review) і Ліна (meta-watch)
alter table public.robot_reports add column if not exists agent text not null default 'marta';
do $$ begin
  if exists (select 1 from pg_constraint where conname = 'robot_reports_pkey'
             and pg_get_constraintdef(oid) = 'PRIMARY KEY (day)') then
    alter table public.robot_reports drop constraint robot_reports_pkey;
    alter table public.robot_reports add primary key (agent, day);
  end if;
end $$;
alter table public.robot_reports drop constraint if exists robot_reports_agent_check;
alter table public.robot_reports add constraint robot_reports_agent_check check (agent in ('marta', 'lina'));

-- 2. Журнал Ліни: лише назви кампаній і цифри, без даних із лід-форми. Тримаємо 30 днів (чистить сама функція)
create table if not exists public.meta_watch_log (
  id bigserial primary key,
  at timestamptz not null default now(),
  kind text not null check (kind in ('check', 'pause', 'pause_failed', 'error')),
  campaign text,
  spend numeric,
  leads integer,
  note text
);
create index if not exists meta_watch_log_at on public.meta_watch_log (at);
alter table public.meta_watch_log enable row level security;  -- лише service role

-- 3. Щогодини о :00 (о 20:00 — ще й звіт). Секрет зі сховища Vault, той самий cron_secret
select cron.unschedule('meta-watch') where exists (select 1 from cron.job where jobname = 'meta-watch');
select cron.schedule(
  'meta-watch',
  '0 * * * *',
  $$ select net.http_post(
       url := 'https://gvetalfctsojvwucxmeo.supabase.co/functions/v1/meta-watch',
       headers := jsonb_build_object('Content-Type', 'application/json',
         'x-cron-secret', (select decrypted_secret from vault.decrypted_secrets where name = 'cron_secret')),
       body := '{}'::jsonb
     ) $$
);

-- Перевірка
select jobname, schedule from cron.job where jobname = 'meta-watch';
select pg_get_constraintdef(oid) as robot_reports_key from pg_constraint where conname = 'robot_reports_pkey';
select to_regclass('public.meta_watch_log') as meta_watch_log;

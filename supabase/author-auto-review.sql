-- Автоматична перевірка анкет авторів (edge-функція author-review). Ідемпотентно.
-- Порядок: 1) задеплоїти функцію: npx --yes supabase functions deploy author-review --no-verify-jwt
--          2) виконати цей файл (таблиця + запуск щогодини).
-- Автосхвалення вмикається окремо секретом AUTHOR_AUTO_APPROVE=on; без нього функція нікого не схвалює,
-- лише пише власниці, кого схвалила б.

-- Кого вже розглянуто: про кожного автора власниця отримує лист один раз.
--   approved       — схвалено автоматично
--   owner          — потрібне рішення власниці (лист надіслано)
--   would_approve  — режим перевірки: пройшов би правила (лист надіслано)
create table if not exists public.author_auto_review (
  profile_id uuid primary key references public.profiles (id) on delete cascade,
  outcome text not null check (outcome in ('approved', 'owner', 'would_approve')),
  reasons text[] not null default '{}',
  reviewed_at timestamptz not null default now()
);
alter table public.author_auto_review enable row level security;  -- лише service role

-- Щогодини о :15 (секрет береться зі сховища Vault, той самий cron_secret, що в інших запусках).
select cron.unschedule('author-auto-review') where exists (select 1 from cron.job where jobname = 'author-auto-review');
select cron.schedule(
  'author-auto-review',
  '15 * * * *',
  $$ select net.http_post(
       url := 'https://gvetalfctsojvwucxmeo.supabase.co/functions/v1/author-review',
       headers := jsonb_build_object('Content-Type', 'application/json',
         'x-cron-secret', (select decrypted_secret from vault.decrypted_secrets where name = 'cron_secret')),
       body := '{}'::jsonb
     ) $$
);

-- Перевірка
select jobname, schedule from cron.job where jobname = 'author-auto-review';
select count(*) as rows_in_author_auto_review from public.author_auto_review;

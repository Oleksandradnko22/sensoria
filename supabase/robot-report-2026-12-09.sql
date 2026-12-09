-- Помічник (edge-функція author-review): перевірка сайту, нагадування власниці про те, що чекає понад добу,
-- звіт дня о 20:00 за Києвом. Ідемпотентно.
-- Порядок: виконати цей файл, ПОТІМ задеплоїти функцію: npx --yes supabase functions deploy author-review --no-verify-jwt

-- лічильники для звіту дня (лише кількості, без даних про людей; старші 14 днів функція видаляє)
create table if not exists public.robot_log (
  id bigserial primary key,
  at timestamptz not null default now(),
  task text not null,
  n int not null default 1
);
create index if not exists robot_log_at on public.robot_log (at);
alter table public.robot_log enable row level security;  -- лише service role

-- коли власниці вже нагадали про анкету чи матеріал, що чекає її рішення (нагадування — один раз)
alter table public.author_auto_review add column if not exists owner_reminded_at timestamptz;
alter table public.material_checks add column if not exists owner_reminded_at timestamptz;

-- Перевірка
select to_regclass('public.robot_log') as robot_log,
  (select count(*) from information_schema.columns where table_schema = 'public' and column_name = 'owner_reminded_at'
     and table_name in ('author_auto_review', 'material_checks')) as reminded_columns;

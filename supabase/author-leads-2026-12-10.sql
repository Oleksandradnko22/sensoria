-- Ліди з форми Meta «Автори — грудень 2026» (10.12.2026). Помічник (edge-функція author-review) щогодини забирає нові
-- заявки з Meta й зберігає їх тут як заявки авторів (source = 'meta'), без ШІ й без чатів. Потім надсилає серію листів:
-- запрошення, нагадування на 2-й день, останній лист на 5-й — лише поки людина не створила акаунт автора й не попросила
-- зупинитись. Посилання в листі містить лише випадковий код (lead_token), без імені чи пошти.
-- Лід, що зареєструвався, НЕ схвалюється автоматично (як запрошені з анкети на сайті): освіту й плани він дописує в
-- кабінеті, далі — звичайний розгляд (правило юриста від 09.12.2026).
-- Ідемпотентно (можна виконати повторно). Порядок: виконати цей файл, ПОТІМ задеплоїти функцію й сайт.
begin;

alter table public.author_applications add column if not exists source text not null default 'site';
alter table public.author_applications drop constraint if exists author_applications_source_check;
alter table public.author_applications add constraint author_applications_source_check check (source in ('site', 'meta'));
alter table public.author_applications add column if not exists meta_lead_id text;
create unique index if not exists author_applications_meta_lead_key on public.author_applications (meta_lead_id) where meta_lead_id is not null;
alter table public.author_applications add column if not exists lead_token uuid;
create unique index if not exists author_applications_lead_token_key on public.author_applications (lead_token) where lead_token is not null;
alter table public.author_applications add column if not exists lead_letters int not null default 0;
alter table public.author_applications add column if not exists lead_last_letter_at timestamptz;
alter table public.author_applications add column if not exists lead_stopped_at timestamptz;

-- запрошений з анкети на сайті схвалюється одразу при реєстрації; лід з Meta — ні (його анкету ще не розглядали)
create or replace function public.author_approval_guard() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  if tg_op = 'UPDATE' and new.author_approved_at is distinct from old.author_approved_at and auth.uid() is not null
     and not exists (select 1 from profiles where id = auth.uid() and is_admin) then
    new.author_approved_at := old.author_approved_at;
  end if;
  if new.role = 'author' and new.author_approved_at is null
     and exists (select 1 from author_applications where lower(email) = lower(new.email) and status = 'invited' and source = 'site') then
    new.author_approved_at := now();
  end if;
  return new;
end $$;

-- сторінка реєстрації за посиланням з листа: відповіді з форми, щоб не питати вдруге (лише за кодом, лише поки
-- акаунта ще немає)
create or replace function public.author_lead_prefill(p_token uuid)
returns table (name text, email text, profession text, experience text, formats text[], ready text)
language sql stable security definer set search_path = public as $$
  select a.name, a.email, a.profession, a.experience, a.formats, a.ready
  from public.author_applications a
  where a.lead_token = p_token and a.source = 'meta' and not a.with_account and a.status <> 'declined'
  limit 1;
$$;

-- після створення акаунта: дописати в заявку ліда те, що він обрав на сторінці (напрями, формати, план…)
create or replace function public.claim_author_lead(
  p_token uuid, p_profession text, p_experience text, p_education text, p_formats text[], p_topics text[],
  p_plan text, p_ready text, p_links text, p_phone text
) returns void language plpgsql security definer set search_path = public, auth as $$
declare a record;
  prof text := btrim(coalesce(p_profession, ''));
  edu text := nullif(btrim(coalesce(p_education, '')), '');
  pl text := nullif(btrim(coalesce(p_plan, '')), '');
  lk text := nullif(btrim(coalesce(p_links, '')), '');
  ph text := nullif(btrim(coalesce(p_phone, '')), '');
begin
  select * into a from public.author_applications
   where lead_token = p_token and source = 'meta' and not with_account and status <> 'declined' for update;
  if not found then raise exception 'lead not found'; end if;
  -- лише коли акаунт з цією поштою вже створено (код з листа сам по собі нічого не змінює)
  if not exists (select 1 from auth.users u where lower(u.email) = lower(a.email)) then raise exception 'no account'; end if;
  if char_length(prof) not between 3 and 300 then raise exception 'profession length'; end if;
  if edu is not null and char_length(edu) not between 5 and 1000 then raise exception 'education length'; end if;
  if pl is not null and char_length(pl) not between 10 and 2000 then raise exception 'plan length'; end if;
  if p_ready is not null and p_ready not in ('yes', 'partly', 'no') then raise exception 'ready'; end if;
  update public.author_applications set
    profession = prof,
    experience = coalesce(nullif(p_experience, ''), experience),
    education = coalesce(edu, education),
    formats = case when cardinality(coalesce(p_formats, '{}')) between 1 and 5 then p_formats else formats end,
    topics = case when cardinality(coalesce(p_topics, '{}')) between 1 and 15 then p_topics else topics end,
    plan = coalesce(pl, plan),
    ready = coalesce(p_ready, ready),
    links = coalesce(left(lk, 500), links),
    phone = coalesce(left(ph, 30), phone),
    with_account = true
  where id = a.id;
end $$;

revoke all on function public.author_lead_prefill(uuid) from public;
revoke all on function public.claim_author_lead(uuid, text, text, text, text[], text[], text, text, text, text) from public;
grant execute on function public.author_lead_prefill(uuid) to anon, authenticated;
grant execute on function public.claim_author_lead(uuid, text, text, text, text[], text[], text, text, text, text) to anon, authenticated;

-- «Більше не писати мені щодо заявки» з листа: один клік зупиняє серію (юрист, 10.12.2026). true — код дійсний
create or replace function public.stop_author_lead(p_token uuid) returns boolean
language plpgsql security definer set search_path = public as $$
declare found_it boolean;
begin
  update public.author_applications set lead_stopped_at = coalesce(lead_stopped_at, now())
   where lead_token = p_token and source = 'meta';
  get diagnostics found_it = row_count;
  return found_it;
end $$;
revoke all on function public.stop_author_lead(uuid) from public;
grant execute on function public.stop_author_lead(uuid) to anon, authenticated;

-- ліди без акаунта не зберігаються довше, ніж треба: через 30 днів після заявки видаляються
create or replace function public.purge_stale_meta_leads() returns integer
language plpgsql security definer set search_path = public, auth as $$
declare n integer;
begin
  delete from public.author_applications a
   where a.source = 'meta' and not a.with_account and a.created_at < now() - interval '30 days'
     and not exists (select 1 from auth.users u where lower(u.email) = lower(a.email));
  get diagnostics n = row_count;
  return n;
end $$;
revoke all on function public.purge_stale_meta_leads() from public, anon, authenticated;

commit;

select cron.unschedule('purge-stale-meta-leads') where exists (select 1 from cron.job where jobname = 'purge-stale-meta-leads');
select cron.schedule('purge-stale-meta-leads', '50 3 * * *', $$ select public.purge_stale_meta_leads() $$);
notify pgrst, 'reload schema';

-- перевірка: 6 нових колонок, 4 функції, задача видалення → 6 · 4 · 1
select (select count(*) from information_schema.columns where table_schema = 'public' and table_name = 'author_applications'
          and column_name in ('source', 'meta_lead_id', 'lead_token', 'lead_letters', 'lead_last_letter_at', 'lead_stopped_at')) as new_columns,
       (select count(*) from pg_proc where proname in ('author_lead_prefill', 'claim_author_lead', 'stop_author_lead', 'purge_stale_meta_leads')) as functions,
       (select count(*) from cron.job where jobname = 'purge-stale-meta-leads') as purge_job;

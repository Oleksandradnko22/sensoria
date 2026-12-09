-- Анкета автора: «Освіту й кваліфікацію» та «Опишіть ваші плани» можна заповнити пізніше, у кабінеті (09.12.2026).
-- Юрист (docs/legal/author-signup-simplify-2026-12-09.md): так можна, але заявку не схвалюємо, доки обидва поля порожні.
-- Тут: план може бути порожнім при подачі; автор бачить, чого бракує, і дописує це у свою ж анкету (лише ці два поля,
-- лише свою — за поштою акаунта). Після дописування робот переглядає анкету знову. Ідемпотентно.
-- Виконати ДО деплою коду сайту й функцій (інакше анкета без плану не збережеться).
begin;

alter table public.author_applications alter column plan drop not null;
alter table public.author_applications drop constraint if exists author_applications_plan_check;
alter table public.author_applications add constraint author_applications_plan_check
  check (plan is null or char_length(plan) between 10 and 2000);

-- напрямів в анкеті тепер 12 (додано Сон, Усвідомленість і медитація, Тіло й емоції, Кар'єра й продуктивність, Батьківство),
-- а було обмеження «не більше 10» → автор, що обрав 11–12, отримав би помилку
alter table public.author_applications drop constraint if exists author_applications_topics_check;
alter table public.author_applications add constraint author_applications_topics_check check (cardinality(topics) <= 15);

-- чого бракує в анкеті автора, що увійшов (порожньо, якщо анкети немає)
create or replace function public.my_author_application_gaps()
returns table (education_missing boolean, plan_missing boolean)
language sql stable security definer set search_path = public as $$
  select coalesce(btrim(a.education), '') = '', coalesce(btrim(a.plan), '') = ''
  from public.author_applications a
  where lower(a.email) = lower(coalesce(auth.jwt() ->> 'email', '')) and a.status <> 'declined'
  limit 1;
$$;

-- автор дописує освіту й план у свою анкету; порожнє значення не стирає вже заповнене
create or replace function public.complete_my_author_application(p_education text, p_plan text)
returns void language plpgsql security definer set search_path = public as $$
declare
  e text := nullif(btrim(coalesce(p_education, '')), '');
  p text := nullif(btrim(coalesce(p_plan, '')), '');
  em text := lower(coalesce(auth.jwt() ->> 'email', ''));
begin
  if auth.uid() is null or em = '' then raise exception 'not signed in'; end if;
  if e is not null and char_length(e) not between 5 and 1000 then raise exception 'education length'; end if;
  if p is not null and char_length(p) not between 10 and 2000 then raise exception 'plan length'; end if;
  update public.author_applications
     set education = coalesce(e, education), plan = coalesce(p, plan)
   where lower(email) = em and status <> 'declined';
  -- робот уже передав анкету власниці через порожні поля → нехай перегляне її знову
  delete from public.author_auto_review where profile_id = auth.uid() and outcome = 'owner';
end;
$$;

revoke all on function public.my_author_application_gaps() from public, anon;
revoke all on function public.complete_my_author_application(text, text) from public, anon;
grant execute on function public.my_author_application_gaps() to authenticated;
grant execute on function public.complete_my_author_application(text, text) to authenticated;

commit;
notify pgrst, 'reload schema';

-- перевірка: plan_nullable = YES, обидві функції є, напрямів до 15
select (select pg_get_constraintdef(oid) from pg_constraint where conname = 'author_applications_topics_check') as topics_check,
       (select is_nullable from information_schema.columns where table_schema = 'public' and table_name = 'author_applications' and column_name = 'plan') as plan_nullable,
       (select count(*) from pg_proc where proname in ('my_author_application_gaps', 'complete_my_author_application')) as functions;

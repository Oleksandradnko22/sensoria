-- Помічник: вечірній звіт о 20:00 за Києвом — PDF у приватному сховищі, видно лише власниці в адмінці
-- («Головна»). «Переглянуто» видаляє і файл, і рядок. Ідемпотентно.
-- Порядок: виконати цей файл, ПОТІМ задеплоїти функцію author-review.

create table if not exists public.robot_reports (
  day date primary key,
  path text not null,
  created_at timestamptz not null default now()
);
alter table public.robot_reports enable row level security;

-- власниця (адмін не з ролі «підтримка», вхід з другим фактором) бачить і видаляє звіти
create or replace function public.is_owner_admin_aal2() returns boolean
language sql stable security definer set search_path = public as $$
  select coalesce((select p.is_admin and coalesce(p.admin_role, 'owner') <> 'support' from public.profiles p where p.id = auth.uid()), false)
    and coalesce(auth.jwt() ->> 'aal', '') = 'aal2';
$$;
revoke all on function public.is_owner_admin_aal2() from public, anon;
grant execute on function public.is_owner_admin_aal2() to authenticated;

drop policy if exists "owner reads robot reports" on public.robot_reports;
create policy "owner reads robot reports" on public.robot_reports for select to authenticated using (public.is_owner_admin_aal2());
drop policy if exists "owner deletes robot reports" on public.robot_reports;
create policy "owner deletes robot reports" on public.robot_reports for delete to authenticated using (public.is_owner_admin_aal2());

insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('robot-reports', 'robot-reports', false, 5242880, array['application/pdf'])
on conflict (id) do nothing;

drop policy if exists "owner reads robot report files" on storage.objects;
create policy "owner reads robot report files" on storage.objects for select to authenticated
  using (bucket_id = 'robot-reports' and public.is_owner_admin_aal2());
drop policy if exists "owner deletes robot report files" on storage.objects;
create policy "owner deletes robot report files" on storage.objects for delete to authenticated
  using (bucket_id = 'robot-reports' and public.is_owner_admin_aal2());

-- звіт стає ранковим: якщо вечірній за сьогодні вже позначено, нічого не ламається (дата та сама логіка)
-- Перевірка
select to_regclass('public.robot_reports') as robot_reports, (select public from storage.buckets where id = 'robot-reports') as bucket_public;

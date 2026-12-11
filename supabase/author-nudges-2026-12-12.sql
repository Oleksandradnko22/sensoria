-- Супровід першого матеріалу (12.12.2026): three more one-off letters to authors (author-review, task «супровід»):
-- what_stops (7 days without a material), first_published, first_sale. Run once in the SQL editor.
alter table public.author_reminders drop constraint if exists author_reminders_kind_check;
alter table public.author_reminders add constraint author_reminders_kind_check
  check (kind in ('sign', 'first_material', 'what_stops', 'first_published', 'first_sale'));

-- check: should list the five kinds
select pg_get_constraintdef(oid) from pg_constraint where conname = 'author_reminders_kind_check';

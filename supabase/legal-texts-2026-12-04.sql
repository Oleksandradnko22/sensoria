-- Політика конфіденційності 1.8 (04.12.2026, юрист): коротка анкета автора в рекламі Facebook та Instagram
-- (форма заявки Meta): які дані, підстава (дії до договору, як анкета на сайті), строки зберігання.
-- Стосується лише нових кандидатів — чинна з дня публікації, БЕЗ повторної згоди. Ідемпотентно.
-- Якщо 03d (1.7) ще не виконано — достатньо виконати цей файл.
begin;

update public.legal_documents set is_current = false
  where document = 'privacy' and is_current and version <> '1.8';

insert into public.legal_documents (document, version, text_hash, effective_from, changes_summary, is_current, requires_reconsent) values
  ('privacy', '1.8', '9fb2a70e8e200ac2a662e2e842397286a1934af91aa6a6a01a63f68f2ac0ff7d', now(),
   'Коротка анкета автора в рекламі Facebook та Instagram: дані, підстава, строки зберігання', true, false)
on conflict (document, version) do update set text_hash = excluded.text_hash, is_current = true, requires_reconsent = false;

commit;

-- Перевірка: поточна 1.8, згода на попередні редакції лишається чинною
select document, version, is_current, requires_reconsent, public.acceptable_versions(document) as acceptable
from public.legal_documents where document = 'privacy' and is_current;

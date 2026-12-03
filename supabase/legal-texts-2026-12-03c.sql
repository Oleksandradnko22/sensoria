-- Політика конфіденційності 1.6 (03.12.2026, юрист): запрошення до співпраці фахівцям, які самі опублікували робочі
-- контакти (дані, підстава, строки). Стосується лише фахівців, яким ми пишемо, а не користувачів Платформи — чинна з дня
-- публікації, БЕЗ повторної згоди (екран «Ми оновили умови» не з'являється). Ідемпотентно.
begin;

update public.legal_documents set is_current = false
  where document = 'privacy' and is_current and version <> '1.6';

insert into public.legal_documents (document, version, text_hash, effective_from, changes_summary, is_current, requires_reconsent) values
  ('privacy', '1.6', 'f307fdd9a2551e82d8ef3e107f16dbf943e8af8152b006f7f422d7952dc26dd1', now(),
   'Запрошення до співпраці фахівцям, які самі опублікували робочі контакти: які дані, підстава, строки зберігання', true, false)
on conflict (document, version) do update set text_hash = excluded.text_hash, is_current = true, requires_reconsent = false;

commit;

-- Перевірка: поточна 1.6, згода на 1.5 лишається чинною
select document, version, is_current, requires_reconsent, public.acceptable_versions(document) as acceptable
from public.legal_documents where document = 'privacy' and is_current;

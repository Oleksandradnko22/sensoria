-- Політика конфіденційності 1.7 (03.12.2026, юрист): у запрошенні до співпраці також тема публікації, на яку ми
-- посилаємося, і позначка, чи має фахівець власні освітні матеріали. Стосується лише фахівців, яким ми пишемо —
-- чинна з дня публікації, БЕЗ повторної згоди. Ідемпотентно.
begin;

update public.legal_documents set is_current = false
  where document = 'privacy' and is_current and version <> '1.7';

insert into public.legal_documents (document, version, text_hash, effective_from, changes_summary, is_current, requires_reconsent) values
  ('privacy', '1.7', '5a638a984472acb5ee8a844eebfa8f2d9004cd7b5653db4d2218f12141038044', now(),
   'Запрошення до співпраці: тема публікації, на яку ми посилаємося, і позначка про власні освітні матеріали фахівця', true, false)
on conflict (document, version) do update set text_hash = excluded.text_hash, is_current = true, requires_reconsent = false;

commit;

-- Перевірка: поточна 1.7, згода на попередні редакції лишається чинною
select document, version, is_current, requires_reconsent, public.acceptable_versions(document) as acceptable
from public.legal_documents where document = 'privacy' and is_current;

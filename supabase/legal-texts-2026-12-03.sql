-- Редакції 03.12.2026 (юрист): Угода учасника 1.4 і Умови 1.4 — безкоштовні вправи Sensoria без реєстрації, добірки
-- не є схваленням матеріалу; Політика 1.5 — Cloudflare Web Analytics; оферта 1.5 — каталог «зокрема тематичні добірки»,
-- шаблони публікацій лише приклад (реальних авторів ще немає — без 14 днів). Правила повернення без змін.
-- Зміни на користь користувачів: чинні з дня публікації, БЕЗ повторної згоди (екран «Ми оновили умови» не з'являється).
-- Для цього нова позначка legal_documents.requires_reconsent: false = згода на попередню редакцію лишається чинною.
-- Ідемпотентно.
begin;

-- 1. Позначка «потрібна повторна згода» (усі наявні редакції — так, як і було)
alter table public.legal_documents add column if not exists requires_reconsent boolean not null default true;

-- 2. Редакції, за якими згода чинна: від останньої чинної редакції, що вимагала згоди, і всі пізніші (а також поточна,
--    якщо вона ще не набрала чинності). Для наявних даних результат той самий, що й раніше.
create or replace function public.acceptable_versions(p_document text) returns text[]
language sql stable security definer set search_path = public as $$
  with base as (
    select coalesce(max(effective_from), '-infinity'::timestamptz) as since
    from legal_documents
    where document = p_document and requires_reconsent and effective_from <= now()
  )
  select coalesce(array_agg(ld.version), '{}')
  from legal_documents ld, base
  where ld.document = p_document and (ld.effective_from >= base.since or ld.is_current);
$$;

-- 3. Нові редакції
update public.legal_documents set is_current = false
  where is_current and ((document = 'participant_agreement' and version <> '1.4') or (document = 'terms' and version <> '1.4') or (document = 'privacy' and version <> '1.5') or (document = 'author_agreement' and version <> '1.5'));

insert into public.legal_documents (document, version, text_hash, effective_from, changes_summary, is_current, requires_reconsent) values
  ('participant_agreement', '1.4', '24691c31e8f76baaa879246a15f2e407ee122408c7c69210575b22d603d4fbf9', now(), 'Короткі безкоштовні вправи з позначкою «Автор: Sensoria» доступні без реєстрації', true, false),
  ('terms', '1.4', 'cb231fb95de200e62f3de6d4f0077ea186ea8408382c731c78a85aa5e63c5219', now(), 'Власні безкоштовні вправи Sensoria; тематичні добірки формуються автоматично й не означають схвалення матеріалу', true, false),
  ('privacy', '1.5', '11859ea9d51d4c990a7540f009ba19563afdea92eb5111cc8374f9638757078a', now(), 'Статистика відвідувань Cloudflare Web Analytics без файлів cookie', true, false),
  ('author_agreement', '1.5', '8129e0988314e7d88d31918b14175e4c44a82a80a66d625ccb3d6fdb2485e6b7', now(), 'Тариф 30%: каталог, зокрема тематичні добірки; шаблони публікацій у кабінеті — лише приклади, Автор відповідає за власні публікації', true, false)
on conflict (document, version) do update set text_hash = excluded.text_hash, is_current = true, requires_reconsent = false;

commit;

-- Перевірка: для кожного документа — поточна редакція й ті, за якими згода ще чинна
select document, version, is_current, requires_reconsent, public.acceptable_versions(document) as acceptable
from public.legal_documents where is_current order by document;

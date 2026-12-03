-- Редакційна правка юриста (03.12.2026) в Угоді учасника 1.4, п. 1.2: «Умови користування Платформою» → «Умови
-- використання» (так документ називається на сайті). Зміст не змінюється, редакція та сама, повторна згода не потрібна —
-- оновлюємо лише відбиток тексту. Ідемпотентно.
update public.legal_documents
   set text_hash = 'b120be995367b848a6fe95aacb8aa6d446fb1cec2be58e62b2c2983103f2e078'
 where document = 'participant_agreement' and version = '1.4';

-- Перевірка: має бути один рядок із новим відбитком
select document, version, is_current, requires_reconsent, text_hash
from public.legal_documents where document = 'participant_agreement' and version = '1.4';

# Посилання з мітками (UTM) — як мерити кожен пост

З 03.12.2026 сайт рахує переходи з посилань із мітками й коротких адрес. В адмінці: **Аналітика → «Переходи за мітками»**. Там видно, скільки людей прийшло з кожного посту, скільки з них пройшли тест і скільки створили акаунт.

Без cookie й без даних про людей. Сайт запам'ятовує мітку лише до закриття вкладки й прибирає її з адресного рядка.

## Як скласти посилання

```
https://sensoria.courses/test?utm_source=ДЖЕРЕЛО&utm_medium=ФОРМАТ&utm_campaign=КАМПАНІЯ&utm_content=ПОСТ
```

| Мітка | Що писати | Приклади |
|---|---|---|
| `utm_source` (обов'язково) | соцмережа | `instagram`, `tiktok`, `telegram`, `facebook`, `youtube`, `threads` |
| `utm_medium` | формат | `reels`, `stories`, `post`, `bio`, `ads` |
| `utm_campaign` | тема чи серія | `trivoga`, `son`, `stress`, `novyi_rik` |
| `utm_content` | який саме пост | `v1`, `0312_reels`, `hook_dykhannia` |

Правила: лише латиниця, цифри, `-`, `_`, `.`; без пробілів (пробіл стане `_`); кирилиця відкидається. Великі літери стануть малими. Ніколи не вписуйте в мітку імена, телефони чи пошту.

## Готові посилання

| Куди | Посилання |
|---|---|
| Instagram, біо | `https://sensoria.courses/test?utm_source=instagram&utm_medium=bio` |
| Instagram, рілс про тривогу | `https://sensoria.courses/start?utm_source=instagram&utm_medium=reels&utm_campaign=trivoga` |
| TikTok, біо | `https://sensoria.courses/test?utm_source=tiktok&utm_medium=bio` |
| TikTok, відео про сон | `https://sensoria.courses/meditations?utm_source=tiktok&utm_medium=video&utm_campaign=son` |
| Telegram, пост | `https://sensoria.courses/test?utm_source=telegram&utm_medium=post` |

Короткі адреси `sensoria.courses/test`, `/trivoga`, `/son`, `/crisis` теж рахуються, навіть без міток: в адмінці вони показані як «Коротка адреса». Коротка адреса з мітками теж працює: `sensoria.courses/trivoga?utm_source=tiktok`.

## Як читати звіт

- **Переходи.** Кількість вкладок, відкритих за посиланням. Якщо людина відкрила посилання двічі, рахується двічі.
- **Пройшли тест.** Дійшли до результату тесту в тій самій вкладці.
- **Акаунти.** Створили акаунт у тій самій вкладці. Якщо людина повернулась пізніше з іншої вкладки, тут її не буде.

Для реклами в Meta чи TikTok додавайте `utm_medium=ads`. Піксель Meta не ставимо до редакції 1.6 (пункт 14).

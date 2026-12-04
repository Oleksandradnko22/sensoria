// Legal identity of the platform operator — the ONE place to fill in before the
// legal pages are published. Nothing here is invented: every empty value is
// shown on the legal pages as a visible amber "заповнити" marker, so an
// unfinished document cannot be mistaken for a final one.
export const LEGAL = {
  /** Повне найменування оператора (юридична особа або ФОП). */
  operatorName: "фізична особа — підприємець Лебеденко Олександра Русланівна",
  /** Реєстраційні дані оператора (як надано власником платформи). */
  registration: "3837304242",
  /** Місцезнаходження ФОП — точно як у ЄДР (так само в ІПК 7724/ІПК/6 і 20-ОПП; район у ДПС — Фортечний). */
  address: "Україна, 25019, Кіровоградська обл., м. Кропивницький, провулок Вишняківський, 46",
  /** Адреса для листування: де оператор фактично отримує пошту (Укрпошта доставляє, на відділення Нової пошти — ні). */
  mailingAddress: "Україна, 25002, Кіровоградська обл., м. Кропивницький, вул. Івана Похитонова, 9, кв. 47",
  /** Дата набрання чинності поточної редакції (напр. 01.01.2027). */
  effectiveDate: "03.12.2026",
  /** Номер або дата редакції. */
  edition: "1.4",
  /** Електронна адреса для звернень (та сама, що на сторінці «Контакти»). */
  email: "sensoriaplatform@gmail.com",
  /** Окрема пошта для звернень щодо персональних даних і скарг (необов'язково). */
  privacyEmail: "",
} as const;

export type LegalKey = keyof typeof LEGAL;

/**
 * Each document's own edition. 1.3 (25.11.2026) — monobank's edits О1–О13 (lawyer and accountant agreed): the tariff is
 * a debit transfer from the author's account, the bank fee is out of the offer. All five documents. No real authors or
 * participants yet — in force from publication. 1.4 (25.11.2026): the author application and the authors' Telegram community
 * in the privacy policy and the offer. 03.12.2026 (lawyer): Sensoria's own free exercises without an account (participant
 * agreement 1.4, terms 1.4), collections are not an approval (terms 1.4), Cloudflare Web Analytics (privacy 1.5); the offer 1.5 — the catalog
 * includes thematic collections, post templates are examples (no real authors yet). In the
 * users' favour — in force from publication, no repeated consent (legal_documents.requires_reconsent = false).
 * Privacy 1.6 (03.12.2026, lawyer): inviting specialists who published their work contacts to become authors (data,
 * legal ground, retention). Concerns only the specialists Sensoria writes to — no repeated consent from users.
 * Privacy 1.7 (03.12.2026, lawyer): the invitation also records the topic of the post we refer to and whether the
 * specialist has own educational materials. Same audience — no repeated consent.
 * Privacy 1.8 (04.12.2026, lawyer): the short author application form in Facebook/Instagram ads (Meta lead form) — data,
 * legal ground (pre-contract steps, as the site application), retention. Concerns only new applicants — no repeated consent.
 * A new edition here = new hashes in legal_documents.
 */
export const DOC_EDITIONS = {
  participant_agreement: { edition: "1.4", effectiveDate: "03.12.2026" },
  terms: { edition: "1.4", effectiveDate: "03.12.2026" },
  author_agreement: { edition: "1.5", effectiveDate: "03.12.2026" },
  refunds: { edition: "1.3", effectiveDate: "25.11.2026" },
  privacy: { edition: "1.8", effectiveDate: "04.12.2026" },
} as const;

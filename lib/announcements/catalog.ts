import type { Announcement } from "@/lib/announcements/pick";

/**
 * Annonces de nouveautés, de la plus ancienne à la plus récente. Textes dans
 * `messages/<langue>.json` (`Announcements.<id>`), images sur R2 `static`
 * (`scripts/announcements/upload-images.ts`). Une annonce = un chantier visible
 * par l'utilisateur, validé par Nathan (règle dans CLAUDE.md).
 */
export const ANNOUNCEMENTS: Announcement[] = [
  {
    id: "2026-12-wishlist-noel",
    // Choix de Nathan : le jour du démarrage des alertes promo (PROMO_ALERTS_START).
    // Sur iOS, visible seulement à partir de la 1.7 (minIosVersion).
    publishedAt: "2026-11-16",
    minIosVersion: "1.7",
    ctaTarget: "wishlist",
    // Une seule page, sans capture (choix de Nathan) : trois lignes icône, titre, phrase.
    cards: [
      {
        key: "main",
        items: [
          { key: "list", icon: "gift" },
          { key: "share", icon: "link" },
          { key: "alerts", icon: "bell" },
        ],
      },
    ],
  },
  {
    id: "2026-12-app-de",
    // App en allemand (iOS 1.7.1) ; le web était déjà traduit. minIosVersion la
    // retient jusqu'à la mise à jour, d'où une date au jour de l'écriture.
    publishedAt: "2026-11-17",
    minIosVersion: "1.7.1",
    locales: ["de"],
    platforms: ["ios"],
    ctaTarget: "wishlist",
    cards: [
      {
        key: "main",
        items: [
          { key: "language", icon: "shirt" },
          { key: "shop", icon: "tag" },
          { key: "gift", icon: "gift" },
        ],
      },
    ],
  },
  {
    id: "2026-11-cote-precise",
    // Phase 2 de la cote (spec docs/specs/2026-11-22-cote-phase-2.md). Sur iOS, la
    // page Valeur n'affiche fourchette et sources qu'à partir de la 1.7.2.
    publishedAt: "2026-11-22",
    minIosVersion: "1.7.2",
    ctaTarget: "collection",
    cards: [
      {
        key: "main",
        items: [
          { key: "sales", icon: "chart" },
          { key: "jersey", icon: "shirt" },
          { key: "where", icon: "tag" },
        ],
      },
    ],
  },
  {
    id: "2026-12-noel",
    // Touche de Noël (spec docs/specs/2026-12-10-touche-noel.md). Web seulement :
    // l'iOS aura sa propre annonce avec la version qui porte la carte et l'icône.
    publishedAt: "2026-12-11",
    platforms: ["web"],
    ctaTarget: "wishlist",
    cards: [
      {
        key: "main",
        items: [
          { key: "decor", icon: "gift" },
          { key: "premium", icon: "star" },
          { key: "leaderboard", icon: "chart" },
        ],
      },
    ],
  },
  {
    id: "2026-12-noel-ios",
    // Touche de Noël de l'app : carte « Ta liste de Noël » et icône au choix (1.7.5).
    publishedAt: "2026-12-12",
    platforms: ["ios"],
    minIosVersion: "1.7.5",
    ctaTarget: "wishlist",
    cards: [
      {
        key: "main",
        items: [
          { key: "list", icon: "gift" },
          { key: "icon", icon: "star" },
        ],
      },
    ],
  },
  {
    id: "2026-12-succes",
    // Cinq nouveaux succès, trois présentés (spec docs/specs/2026-12-14-nouveaux-succes.md). Textes et
    // badges viennent du serveur : aucune version iOS minimale.
    publishedAt: "2026-12-16",
    ctaTarget: "collection",
    cards: [
      {
        key: "main",
        items: [
          { key: "trio", icon: "shirt" },
          { key: "eleven", icon: "users" },
          { key: "gift", icon: "gift" },
        ],
      },
    ],
  },
  {
    id: "2027-01-saison-2026",
    // Ouverture du récap « Ta saison 2026 » (spec docs/specs/2026-11-30-recap-saison-2026.md, § 13).
    // Le récap ouvre le 4/01 à 0h, heure de Paris (RECAP_OPENS_AT) : l'annonce, à 0h UTC, arrive après.
    // Le bouton ouvre le récap ; l'iOS ne sait le faire qu'à partir de la 1.8.
    publishedAt: "2027-01-04",
    minIosVersion: "1.8",
    ctaTarget: "recap",
    cards: [
      {
        key: "main",
        items: [
          { key: "numbers", icon: "chart" },
          { key: "locker", icon: "shirt" },
          { key: "share", icon: "link" },
        ],
      },
    ],
  },
  {
    id: "2027-01-objectifs",
    // Objectifs de collection (spec docs/specs/2026-12-22-objectifs-collection.md). L'écran
    // n'existe sur iOS qu'à partir de la 1.9 ; publishedAt = jour de sortie (choix de Nathan).
    publishedAt: "2027-01-06",
    minIosVersion: "1.9",
    ctaTarget: "goals",
    cards: [
      {
        key: "main",
        items: [
          { key: "champions", icon: "trophy" },
          { key: "world", icon: "globe" },
          { key: "club", icon: "shirt" },
        ],
      },
    ],
  },
];

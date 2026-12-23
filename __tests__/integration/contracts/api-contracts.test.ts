import { describe, it, expect, vi, beforeEach, afterEach } from "vitest";
import { existsSync, mkdirSync, readFileSync, writeFileSync } from "fs";
import path from "path";
import { NextRequest } from "next/server";
import type { User } from "@prisma/client";
import { prismaTest } from "@/__tests__/helpers/db";
import {
  createTestUser,
  createTestLeague,
  createTestClub,
  createTestJersey,
} from "@/__tests__/helpers/fixtures";
import { contractShape, breakingChanges } from "@/lib/contract-shape";
import { GET as getProfile } from "@/app/api/user/profile/route";
import { GET as getCollection } from "@/app/api/collection/route";
import { GET as getWishlist } from "@/app/api/wishlist/route";
import { GET as getWishlistShares } from "@/app/api/wishlist/shares/route";
import { GET as getFeed } from "@/app/api/feed/route";
import { GET as getJerseys } from "@/app/api/jerseys/route";
import { GET as getPublicProfile } from "@/app/api/users/[username]/route";
import { GET as getAppConfig } from "@/app/api/app/config/route";
import { GET as getAnnouncement } from "@/app/api/announcements/current/route";
import { GET as getRecap } from "@/app/api/recap/2026/route";
import { POST as shareRecap } from "@/app/api/recap/2026/share/route";
import { SCREEN_TYPES } from "@/lib/recap/schema";
import { GET as getGoals } from "@/app/api/goals/route";
import { GET as getGoalDetail } from "@/app/api/goals/[id]/route";
import { GET as getPublicGoals } from "@/app/api/users/[username]/goals/route";
import "@/__tests__/setup.integration";
vi.mock("next-intl/server", async () => (await import("@/__tests__/helpers/next-intl-server")).nextIntlServerMock());

/**
 * Contrat web ↔ iOS. Chaque route clé est appelée sur des données seedées et
 * sa forme (clés + types) comparée à `contracts/fixtures/<nom>.json`. L'app
 * iOS décode ces mêmes fichiers dans ses structs (target LeVestiaireTests).
 *
 * Un champ retiré ou un type nouveau (ex. devenu null) fait échouer le test.
 * Si le changement est voulu : `UPDATE_CONTRACTS=1 pnpm exec vitest run
 * __tests__/integration/contracts`, puis `scripts/sync-contracts.sh` côté iOS.
 */

vi.mock("@/lib/get-current-user", () => ({ getCurrentUser: vi.fn() }));

// Jamais le vrai Redis : le cache catalogue des objectifs y écrirait les clubs de test.
vi.mock("@/lib/redis", () => {
  const pipe = { incr: vi.fn(), expire: vi.fn(), set: vi.fn(), exec: vi.fn().mockResolvedValue([]) };
  return { redis: { mget: vi.fn().mockResolvedValue([]), pipeline: vi.fn(() => pipe), get: vi.fn(), set: vi.fn() } };
});

// Taux fixes : pas de lecture Redis ni d'appel réseau.
vi.mock("@/lib/fx", () => ({ getRatesToEur: vi.fn().mockResolvedValue({ EUR: 1 }) }));
vi.mock("@/lib/recap/cutouts", async (importOriginal) => ({
  ...(await importOriginal<typeof import("@/lib/recap/cutouts")>()),
  loadRecapCutouts: vi.fn().mockResolvedValue({ base: "https://static.test.r2.dev", ids: new Set() }),
}));

vi.mock("@/lib/rate-limit", () => ({
  standardRateLimit: {},
  generousRateLimit: {},
  moderateRateLimit: {},
  getRateLimitIdentifier: vi.fn().mockResolvedValue("test-identifier"),
  checkRateLimit: vi.fn().mockResolvedValue({ success: true, limit: 100, remaining: 99, reset: 0 }),
}));

vi.mock("@/lib/r2-storage", async (importOriginal) => {
  const actual = await importOriginal<typeof import("@/lib/r2-storage")>();
  return {
    ...actual,
    getR2PresignedUrl: vi.fn().mockResolvedValue("https://test.r2.dev/photo.jpg"),
    getR2PublicUrl: vi.fn((_bucket: string, p: string) => `https://test.r2.dev/${p}`),
  };
});

const FIXTURES_DIR = path.resolve(__dirname, "../../../contracts/fixtures");
const UPDATE = process.env.UPDATE_CONTRACTS === "1";

async function expectContract(name: string, response: Response) {
  expect(response.status).toBe(200);
  const body = await response.json();
  const file = path.join(FIXTURES_DIR, `${name}.json`);

  if (UPDATE) {
    mkdirSync(FIXTURES_DIR, { recursive: true });
    writeFileSync(file, JSON.stringify(body, null, 2) + "\n");
    return;
  }

  expect(existsSync(file), `fixture manquante : ${name}.json (UPDATE_CONTRACTS=1)`).toBe(true);
  const fixture = JSON.parse(readFileSync(file, "utf8"));
  expect(breakingChanges(contractShape(fixture), contractShape(body))).toEqual([]);
}

async function signIn(user: User) {
  const { getCurrentUser } = await import("@/lib/get-current-user");
  vi.mocked(getCurrentUser).mockResolvedValue(user as never);
}

const createdPatchIds: string[] = [];
const createdPartnerProductIds: string[] = [];

/** Données couvrant les champs optionnels remplis ET vides de chaque route. */
async function seed() {
  const league = await createTestLeague({ name: "Ligue 1" });
  const club = await createTestClub(league.id, { name: "PSG" });
  const jerseyWithShop = await createTestJersey(club.id, { name: "Maillot PSG Domicile 2024/25" });
  const jerseyPlain = await createTestJersey(club.id, {
    name: "Maillot PSG Gardien 2024/25",
    type: "GOALKEEPER",
    retailPrice: null,
  });
  await prismaTest.cfsAvailability.create({
    data: {
      jerseyId: jerseyWithShop.id,
      price: 89.99,
      promoPrice: 59.99,
      productUrl: "https://example.com/produit",
      affiliateUrl: "https://example.com/affilie",
      imageUrl: "https://example.com/image.jpg",
      sizeOffers: [{ size: "M", price: 89.99, promoPrice: 59.99, affiliateUrl: "https://example.com/affilie-m" }],
    },
  });
  // Offre de boutique partenaire : la fixture wishlist doit montrer sa forme complète à l'app.
  const partnerProduct = await prismaTest.partnerProduct.create({
    data: {
      shop: "leparcamaillots",
      externalId: `contract-${jerseyWithShop.id}`,
      title: "PSG Domicile 2024-25 (M/L)",
      url: "https://leparcamaillots.com/products/psg-domicile-2024-25",
      price: 49.99,
      compareAtPrice: 90,
      available: true,
      jerseyId: jerseyWithShop.id,
      matchStatus: "MATCHED",
      variants: {
        create: [
          { externalId: `contract-${jerseyWithShop.id}-m`, size: "M", price: 49.99, available: true },
          { externalId: `contract-${jerseyWithShop.id}-l`, size: "L", price: 49.99, available: true },
        ],
      },
    },
  });
  createdPartnerProductIds.push(partnerProduct.id);

  const viewer = await createTestUser({
    bio: "Collectionneur",
    avatar: "avatars/viewer.jpg",
    favoriteClubId: club.id,
    plan: "PRO",
  });
  const author = await createTestUser({
    bio: "Fan du PSG",
    avatar: "avatars/author.jpg",
    favoriteClubId: club.id,
    instagramHandle: "auteur",
  });
  await prismaTest.follow.createMany({
    data: [
      { followerId: viewer.id, followingId: author.id },
      { followerId: author.id, followingId: viewer.id },
    ],
  });
  await prismaTest.account.create({
    data: { userId: viewer.id, accountId: viewer.id, providerId: "credential", password: "hash" },
  });
  const achievement = await prismaTest.achievement.create({
    data: { userId: viewer.id, key: "social.follower.first", category: "SOCIAL", tier: "BRONZE" },
  });
  await prismaTest.achievement.create({
    data: { userId: author.id, key: "social.follower.first", category: "SOCIAL", tier: "BRONZE" },
  });

  const patch = await prismaTest.patch.create({
    data: {
      name: "Ligue 1 McDonald's",
      family: "DOMESTIC_LEAGUE_BADGE",
      leagueId: league.id,
      versions: { create: { seasonStart: "2024/25", imageUrl: "https://example.com/patch.png" } },
    },
  });
  createdPatchIds.push(patch.id);

  const fullItem = await prismaTest.userJersey.create({
    data: {
      userId: viewer.id,
      jerseyId: jerseyWithShop.id,
      size: "M",
      condition: "MINT",
      hasTags: true,
      purchasePrice: 120,
      purchaseDate: new Date("2025-01-10"),
      notes: "Acheté au Parc",
      userPhotoUrls: ["photos/1.jpg", "photos/2.jpg"],
      playerName: "Dembélé",
      playerNumber: 10,
      version: "AUTHENTIC",
      isSigned: true,
      signedBy: "Ousmane Dembélé",
      hasAuthCertificate: true,
      certificateUrl: "https://example.com/certificat.pdf",
      matchDescription: "PSG - OM",
      matchDate: new Date("2025-03-16"),
      pinnedAt: new Date(),
      patches: { create: [{ patchId: patch.id }, { customLabel: "Patch fait main" }] },
    },
  });
  await prismaTest.userJersey.create({
    data: { userId: viewer.id, jerseyId: jerseyPlain.id, condition: "GOOD" },
  });
  await prismaTest.rating.create({ data: { userId: viewer.id, jerseyId: jerseyWithShop.id, rating: 4.5 } });

  await prismaTest.wishlist.createMany({
    data: [
      // Infos cadeau remplies : la fixture doit montrer leur type à l'app.
      {
        userId: viewer.id,
        jerseyId: jerseyWithShop.id,
        priority: 2,
        size: "M",
        version: "AUTHENTIC",
        flockName: "MBAPPE",
        flockNumber: 10,
      },
      { userId: viewer.id, jerseyId: jerseyPlain.id },
    ],
  });

  await prismaTest.wishlistShare.create({
    data: { id: "contractshar", userId: viewer.id, theme: "christmas", title: "Ma liste de Noël", message: "Merci !", jerseyIds: [jerseyWithShop.id] },
  });

  const jerseyPost = await prismaTest.post.create({
    data: { authorId: viewer.id, type: "JERSEY_ADD", referenceId: fullItem.id, likeCount: 1 },
  });
  await prismaTest.post.create({
    data: { authorId: viewer.id, type: "ACHIEVEMENT_UNLOCK", referenceId: achievement.id },
  });
  await prismaTest.post.create({
    data: { authorId: viewer.id, type: "CAP_REACHED", capKind: "COLLECTION_50" },
  });
  await prismaTest.postLike.create({ data: { postId: jerseyPost.id, userId: author.id } });

  return { viewer, author, club };
}

/** Collection qui remplit tous les écrans du récap. */
async function seedRecap() {
  const user = await createTestUser();
  const league = await createTestLeague();
  const club = await createTestClub(league.id, { name: "Olympique Lyonnais", primaryColor: "#1B458F" });
  const seasons = ["1999-00", "2010-11", "2020-21", "2026-27"];
  for (const [i, season] of seasons.entries()) {
    const jersey = await createTestJersey(club.id, { name: `Maillot Lyon ${season}`, season });
    await prismaTest.userJersey.create({
      data: {
        userId: user.id,
        jerseyId: jersey.id,
        condition: "GOOD",
        createdAt: new Date(i === 0 ? "2026-03-10T12:00:00Z" : "2026-11-10T12:00:00Z"),
        ...(i < 2 && { playerName: "Lacazette", playerNumber: 10 }),
      },
    });
    await prismaTest.jerseyMarketValue.create({
      data: { jerseyId: jersey.id, baseValue: 50 + i, confidence: "high", sampleSize: 10, sources: ["cfs"] },
    });
  }
  const wish = await createTestJersey(club.id, { season: "2001-02", type: "THIRD" });
  await prismaTest.wishlist.create({ data: { userId: user.id, jerseyId: wish.id } });
  await prismaTest.yearRecapSummary.create({
    data: {
      year: 2026,
      publicData: {},
      internal: { additions: { "1": 8, "4": 1 }, profiledMembers: 110, profiles: { nostalgic: 10 } },
    },
  });
  return user;
}

/**
 * Objectifs couvrant les champs remplis ET vides : case remplie (slug ou non), vide avec
 * maillot proposé, « bientôt au catalogue » (club absent), case libre visée, placée et vide.
 */
async function seedGoals() {
  const league = await createTestLeague({ id: "ligue-1", name: "Ligue 1" });
  const lyon = await createTestClub(league.id, { id: "lyon", name: "Olympique Lyonnais" });
  const nantes = await createTestClub(league.id, { id: "nantes", name: "FC Nantes" });
  const lyon2002 = await createTestJersey(lyon.id, { season: "2001-02" });
  await prismaTest.jersey.update({ where: { id: lyon2002.id }, data: { slug: `maillot-lyon-domicile-2001-02-${lyon2002.id}` } });
  const lyon2011 = await createTestJersey(lyon.id, { season: "2010-11", type: "AWAY" });
  const nantes2001 = await createTestJersey(nantes.id, { season: "2000-01" });
  const owner = await createTestUser();
  const placed = await prismaTest.userJersey.create({ data: { userId: owner.id, jerseyId: lyon2002.id, condition: "GOOD" } });
  await prismaTest.userJersey.create({ data: { userId: owner.id, jerseyId: lyon2011.id, condition: "GOOD" } });

  const champions = await prismaTest.goal.create({ data: { userId: owner.id, kind: "CHAMPIONS_BIG5" } });
  await prismaTest.goal.create({ data: { userId: owner.id, kind: "FIFA_NATIONS" } });
  await prismaTest.goal.create({ data: { userId: owner.id, kind: "CLUB_SINCE_2000", clubId: lyon.id } });
  const custom = await prismaTest.goal.create({ data: { userId: owner.id, kind: "CUSTOM", title: "Mes voyages" } });
  await prismaTest.goalSlot.createMany({
    data: [
      { goalId: custom.id, label: "Lyon", position: 0, userJerseyId: placed.id },
      { goalId: custom.id, label: "Nantes", position: 1, jerseyId: nantes2001.id },
      { goalId: custom.id, label: "Lisbonne", position: 2 },
    ],
  });
  await prismaTest.goal.create({ data: { userId: owner.id, kind: "CUSTOM", title: "Caché", isPublic: false } });
  return { owner, champions, custom };
}

describe("Contrats API web ↔ iOS", () => {
  beforeEach(() => vi.clearAllMocks());

  afterEach(async () => {
    await prismaTest.patch.deleteMany({ where: { id: { in: createdPatchIds } } });
    await prismaTest.partnerProduct.deleteMany({ where: { id: { in: createdPartnerProductIds } } });
    createdPartnerProductIds.length = 0;
    createdPatchIds.length = 0;
  });

  it("profil complet", async () => {
    const { viewer } = await seed();
    await signIn(viewer);
    await expectContract("profile.full", await getProfile());
  });

  it("profil minimal", async () => {
    await signIn(await createTestUser());
    await expectContract("profile.minimal", await getProfile());
  });

  it("collection", async () => {
    const { viewer } = await seed();
    await signIn(viewer);
    await expectContract("collection", await getCollection());
  });

  it("wishlist", async () => {
    const { viewer } = await seed();
    await signIn(viewer);
    await expectContract("wishlist", await getWishlist());
  });

  it("liens de partage de la wishlist", async () => {
    const { viewer } = await seed();
    await signIn(viewer);
    await expectContract("wishlist-shares", await getWishlistShares(new Request("http://localhost/api/wishlist/shares")));
  });

  it("feed global", async () => {
    const { viewer } = await seed();
    await signIn(viewer);
    const request = new Request("http://localhost/api/feed?scope=global", {
      headers: { "Accept-Language": "fr" },
    });
    await expectContract("feed", await getFeed(request));
  });

  it("liste de maillots d'un club", async () => {
    const { viewer, club } = await seed();
    await signIn(viewer);
    const request = new NextRequest(`http://localhost/api/jerseys?clubId=${club.id}&limit=200`);
    await expectContract("jerseys", await getJerseys(request));
  });

  it("profil public suivi", async () => {
    const { viewer, author } = await seed();
    await signIn(viewer);
    const response = await getPublicProfile(new Request("http://localhost"), {
      params: Promise.resolve({ username: author.username! }),
    });
    await expectContract("public-profile.full", response);
  });

  it("annonce de nouveautés", async () => {
    // Admin, la veille de la sortie de l'annonce de Noël : la forme complète est remplie
    // quel que soit le jour du test (seule la date est simulée).
    const admin = await createTestUser({ role: "admin" });
    await signIn(admin);
    vi.useFakeTimers({ toFake: ["Date"] });
    vi.setSystemTime(new Date("2026-11-10T12:00:00Z"));
    try {
      const request = new Request("http://localhost/api/announcements/current", {
        headers: { "x-app-version": "1.7", "accept-language": "fr" },
      });
      await expectContract("announcement-current", await getAnnouncement(request));
    } finally {
      vi.useRealTimers();
    }
  });

  describe("récap", () => {
    const request = () => new Request("http://localhost/api/recap/2026", { headers: { "Accept-Language": "fr" } });

    beforeEach(() => {
      vi.useFakeTimers({ toFake: ["Date"] });
      vi.setSystemTime(new Date("2027-01-10T12:00:00Z"));
    });

    afterEach(async () => {
      vi.useRealTimers();
      await prismaTest.yearRecapSummary.deleteMany();
    });

    it("complet et partagé", async () => {
      await signIn(await seedRecap());
      const share = await shareRecap(
        new Request("http://localhost/api/recap/2026/share", {
          method: "POST",
          body: JSON.stringify({ showUsername: true, showPlayer: true }),
        })
      );
      expect(share.status).toBe(200);

      const response = await getRecap(request());
      // Sans ce contrôle, un écran absent de la réponse passerait inaperçu
      const body = await response.clone().json();
      expect(body.recap.screens.map((s: { type: string }) => s.type)).toEqual([...SCREEN_TYPES]);
      await expectContract("recap", response);
    });

    it("« Ton vestiaire », avec toutes les valeurs facultatives vides", async () => {
      const user = await createTestUser();
      const league = await createTestLeague();
      const club = await createTestClub(league.id, { name: "Olympique Lyonnais", primaryColor: "#1B458F" });
      // Moins de 2 ans d'écart : pas d'écran « Mon écart ».
      const seasons = ["2023-24", "2024-25", "2024-25"];
      for (const i of [0, 1, 2]) {
        const jersey = await createTestJersey(club.id, { season: seasons[i], variant: i + 1 });
        await prismaTest.userJersey.create({
          data: {
            userId: user.id,
            jerseyId: jersey.id,
            condition: "GOOD",
            createdAt: new Date("2025-03-10T12:00:00Z"),
            // Même joueur, numéros différents : pas de numéro affiché
            ...(i < 2 && { playerName: "Lacazette", playerNumber: 10 + i }),
          },
        });
        // 2 cotes seulement : pépite sans devinette
        if (i < 2) {
          await prismaTest.jerseyMarketValue.create({
            data: { jerseyId: jersey.id, baseValue: 50, confidence: "high", sampleSize: 10, sources: ["cfs"] },
          });
        }
      }
      // Profil de moins de 5 membres : pas de « 1 sur X »
      await prismaTest.yearRecapSummary.create({
        data: { year: 2026, publicData: {}, internal: { additions: {}, profiledMembers: 50, profiles: { printer: 4 } } },
      });
      await signIn(user);

      const response = await getRecap(request());
      const body = await response.clone().json();
      expect(body.recap.kind).toBe("LOCKER");
      expect(body.recap.screens.map((s: { type: string }) => s.type)).toEqual([
        "intro", "count", "club", "gem", "profile", "player", "final",
      ]);
      await expectContract("recap.locker", response);
    });

    it("réduit à 1 maillot", async () => {
      const user = await createTestUser({ plan: "PRO" });
      const league = await createTestLeague();
      const club = await createTestClub(league.id);
      const jersey = await createTestJersey(club.id);
      await prismaTest.userJersey.create({
        data: { userId: user.id, jerseyId: jersey.id, condition: "GOOD", createdAt: new Date("2026-11-10T12:00:00Z") },
      });
      await prismaTest.yearRecapSummary.create({
        data: { year: 2026, publicData: {}, internal: { additions: { "1": 9 }, profiledMembers: 0, profiles: {} } },
      });
      await signIn(user);
      await expectContract("recap.reduced", await getRecap(request()));
    });
  });

  it("mes objectifs", async () => {
    const { owner } = await seedGoals();
    await signIn(owner);
    await expectContract("goals", await getGoals(new Request("http://localhost/api/goals", { headers: { "Accept-Language": "fr" } })));
  });

  it("détail d'un objectif Champions", async () => {
    const { owner, champions } = await seedGoals();
    await signIn(owner);
    const response = await getGoalDetail(new Request("http://localhost"), { params: Promise.resolve({ id: champions.id }) });
    await expectContract("goal-detail.champions", response);
  });

  it("détail d'un objectif libre", async () => {
    const { owner, custom } = await seedGoals();
    await signIn(owner);
    const response = await getGoalDetail(new Request("http://localhost"), { params: Promise.resolve({ id: custom.id }) });
    await expectContract("goal-detail.custom", response);
  });

  it("objectifs publics d'un membre", async () => {
    const { owner } = await seedGoals();
    await signIn(await createTestUser());
    const response = await getPublicGoals(new Request("http://localhost"), { params: Promise.resolve({ username: owner.username }) });
    await expectContract("public-goals", response);
  });

  it("config de l'app", async () => {
    await expectContract("app-config", await getAppConfig());
  });

  it("profil public anonyme", async () => {
    const viewer = await createTestUser();
    const anonymous = await createTestUser({ leaderboardAnonymous: true });
    await signIn(viewer);
    const response = await getPublicProfile(new Request("http://localhost"), {
      params: Promise.resolve({ username: anonymous.username! }),
    });
    await expectContract("public-profile.anonymous", response);
  });
});

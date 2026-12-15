import type { NotificationType } from "@prisma/client";
import { defaultLocale, isLocale, type Locale } from "@/i18n/locales";

/**
 * Type de push : les NotificationType stockés + FOLLOW_REQUEST_RECEIVED, qui est
 * un type virtuel (non stocké en base, synthétisé depuis les demandes en attente).
 */
export type PushType = NotificationType | "FOLLOW_REQUEST_RECEIVED";

type PushTextKey =
  | "NEW_FOLLOWER"
  | "FOLLOW_REQUEST_RECEIVED"
  | "FOLLOW_REQUEST_APPROVED"
  | "POST_LIKED"
  | "POST_COMMENTED"
  | "COMMENT_REPLIED";

interface PushText {
  title: string;
  /** Corps du push, `{actor}` remplacé par le pseudo de l'acteur. */
  body: string;
}

// Textes des push par langue. Un push part sans requête de l'app : la langue est
// celle enregistrée avec le token de l'appareil (`PushToken.locale`).
const TEXTS: Record<Locale, Record<PushTextKey, PushText> & { fallback: string }> = {
  fr: {
    NEW_FOLLOWER: { title: "Nouvel abonné", body: "{actor} a commencé à te suivre" },
    FOLLOW_REQUEST_RECEIVED: { title: "Demande d'abonnement", body: "{actor} souhaite te suivre" },
    FOLLOW_REQUEST_APPROVED: { title: "Demande acceptée", body: "{actor} a accepté ta demande" },
    POST_LIKED: { title: "Nouveau like", body: "{actor} a aimé ta publication" },
    POST_COMMENTED: { title: "Nouveau commentaire", body: "{actor} a commenté ta publication" },
    COMMENT_REPLIED: { title: "Nouvelle réponse", body: "{actor} a répondu à ton commentaire" },
    fallback: "Tu as une nouvelle notification",
  },
  en: {
    NEW_FOLLOWER: { title: "New follower", body: "{actor} started following you" },
    FOLLOW_REQUEST_RECEIVED: { title: "Follow request", body: "{actor} wants to follow you" },
    FOLLOW_REQUEST_APPROVED: { title: "Request accepted", body: "{actor} accepted your follow request" },
    POST_LIKED: { title: "New like", body: "{actor} liked your post" },
    POST_COMMENTED: { title: "New comment", body: "{actor} commented on your post" },
    COMMENT_REPLIED: { title: "New reply", body: "{actor} replied to your comment" },
    fallback: "You have a new notification",
  },
  es: {
    NEW_FOLLOWER: { title: "Nuevo seguidor", body: "{actor} ha empezado a seguirte" },
    FOLLOW_REQUEST_RECEIVED: { title: "Solicitud de seguimiento", body: "{actor} quiere seguirte" },
    FOLLOW_REQUEST_APPROVED: { title: "Solicitud aceptada", body: "{actor} ha aceptado tu solicitud" },
    POST_LIKED: { title: "Nuevo me gusta", body: "A {actor} le ha gustado tu publicación" },
    POST_COMMENTED: { title: "Nuevo comentario", body: "{actor} ha comentado tu publicación" },
    COMMENT_REPLIED: { title: "Nueva respuesta", body: "{actor} ha respondido a tu comentario" },
    fallback: "Tienes una nueva notificación",
  },
  de: {
    NEW_FOLLOWER: { title: "Neuer Follower", body: "{actor} folgt dir jetzt" },
    FOLLOW_REQUEST_RECEIVED: { title: "Follower-Anfrage", body: "{actor} möchte dir folgen" },
    FOLLOW_REQUEST_APPROVED: { title: "Anfrage angenommen", body: "{actor} hat deine Anfrage angenommen" },
    POST_LIKED: { title: "Neues Like", body: "{actor} gefällt dein Beitrag" },
    POST_COMMENTED: { title: "Neuer Kommentar", body: "{actor} hat deinen Beitrag kommentiert" },
    COMMENT_REPLIED: { title: "Neue Antwort", body: "{actor} hat auf deinen Kommentar geantwortet" },
    fallback: "Du hast eine neue Benachrichtigung",
  },
  pt: {
    NEW_FOLLOWER: { title: "Novo seguidor", body: "{actor} começou a seguir-te" },
    FOLLOW_REQUEST_RECEIVED: { title: "Pedido para seguir", body: "{actor} quer seguir-te" },
    FOLLOW_REQUEST_APPROVED: { title: "Pedido aceite", body: "{actor} aceitou o teu pedido" },
    POST_LIKED: { title: "Novo gosto", body: "{actor} gostou da tua publicação" },
    POST_COMMENTED: { title: "Novo comentário", body: "{actor} comentou a tua publicação" },
    COMMENT_REPLIED: { title: "Nova resposta", body: "{actor} respondeu ao teu comentário" },
    fallback: "Tens uma nova notificação",
  },
  nl: {
    NEW_FOLLOWER: { title: "Nieuwe volger", body: "{actor} volgt je nu" },
    FOLLOW_REQUEST_RECEIVED: { title: "Volgverzoek", body: "{actor} wil je volgen" },
    FOLLOW_REQUEST_APPROVED: { title: "Verzoek geaccepteerd", body: "{actor} heeft je verzoek geaccepteerd" },
    POST_LIKED: { title: "Nieuwe like", body: "{actor} vindt je bericht leuk" },
    POST_COMMENTED: { title: "Nieuwe reactie", body: "{actor} heeft op je bericht gereageerd" },
    COMMENT_REPLIED: { title: "Nieuw antwoord", body: "{actor} heeft op je reactie geantwoord" },
    fallback: "Je hebt een nieuwe melding",
  },
  it: {
    NEW_FOLLOWER: { title: "Nuovo follower", body: "{actor} ha iniziato a seguirti" },
    FOLLOW_REQUEST_RECEIVED: { title: "Richiesta di follow", body: "{actor} vuole seguirti" },
    FOLLOW_REQUEST_APPROVED: { title: "Richiesta accettata", body: "{actor} ha accettato la tua richiesta" },
    POST_LIKED: { title: "Nuovo like", body: "A {actor} piace il tuo post" },
    POST_COMMENTED: { title: "Nuovo commento", body: "{actor} ha commentato il tuo post" },
    COMMENT_REPLIED: { title: "Nuova risposta", body: "{actor} ha risposto al tuo commento" },
    fallback: "Hai una nuova notifica",
  },
};

/**
 * Titre et corps d'un push dans la langue de l'appareil destinataire.
 * Langue absente (ancien token) ou inconnue : français.
 */
export function buildPushMessage(
  type: PushType,
  actor: string,
  locale: string | null | undefined,
): { title: string; body: string } {
  const texts = TEXTS[locale && isLocale(locale) ? locale : defaultLocale];
  const text = (texts as Partial<Record<PushType, PushText>>)[type];
  if (!text) return { title: "Le Vestiaire", body: texts.fallback };
  return { title: text.title, body: text.body.replace("{actor}", actor) };
}

interface PromoText {
  title: string;
  /** `{jersey}` = maillot à la plus grosse économie, `{saving}` = cette économie, déjà formatée. */
  one: string;
  /** Ajouté quand une seule autre promo l'accompagne. */
  othersOne: string;
  /** Ajouté quand `{n}` autres promos l'accompagnent. */
  othersMany: string;
}

// Alerte quotidienne « promo sur ta wishlist » (cron wishlist-promos) : le maillot est nommé.
const PROMO_TEXTS: Record<Locale, PromoText> = {
  fr: { title: "Promo sur ta wishlist", one: "{jersey}\u00a0: -{saving}", othersOne: ", et 1 autre maillot", othersMany: ", et {n} autres maillots" },
  en: { title: "Wishlist sale", one: "{jersey}: {saving} off", othersOne: ", and 1 more", othersMany: ", and {n} more" },
  es: { title: "Oferta en tu wishlist", one: "{jersey}: -{saving}", othersOne: " y 1 más", othersMany: " y {n} más" },
  de: { title: "Angebot auf deiner Wunschliste", one: "{jersey}: -{saving}", othersOne: " und 1 weiteres", othersMany: " und {n} weitere" },
  pt: { title: "Promoção na tua wishlist", one: "{jersey}: -{saving}", othersOne: " e mais 1", othersMany: " e mais {n}" },
  nl: { title: "Aanbieding op je wishlist", one: "{jersey}: -{saving}", othersOne: " en nog 1", othersMany: " en nog {n}" },
  it: { title: "Offerta nella tua wishlist", one: "{jersey}: -{saving}", othersOne: " e un'altra", othersMany: " e altre {n}" },
};

export function buildWishlistPromoMessage(
  count: number,
  saving: string,
  locale: string | null | undefined,
  jersey: string,
): { title: string; body: string } {
  const text = PROMO_TEXTS[locale && isLocale(locale) ? locale : defaultLocale];
  const others = count - 1;
  const tail = others <= 0 ? "" : others === 1 ? text.othersOne : text.othersMany.replace("{n}", String(others));
  return { title: text.title, body: text.one.replace("{jersey}", jersey).replace("{saving}", saving) + tail };
}

/** Push du récap « Ta saison 2026 » : rappel du 26/12 (trois messages) et « prête » du 4/01. */
export type RecapPushKey = "reminderSeason" | "reminderLocker" | "reminderEmpty" | "readySeason" | "readyLocker";

// Le titre rappelle la date utile. Ni promotion ni mention de Supporter (spec récap, §13).
const RECAP_TEXTS: Record<Locale, Record<RecapPushKey, { title: string; body: string }>> = {
  fr: {
    reminderSeason: { title: "Ta saison 2026, le 4 janvier", body: "Ajoute tes cadeaux avant le 31 pour qu'ils comptent." },
    reminderLocker: { title: "Ta saison 2026, le 4 janvier", body: "Ajoute un maillot avant le 31 pour avoir ta saison 2026." },
    reminderEmpty: { title: "Ta saison 2026, le 4 janvier", body: "Ajoute un maillot avant le 31 pour avoir ta saison 2026." },
    readySeason: { title: "Ta saison 2026 est prête", body: "Découvre tes maillots de l'année, ton club et ton profil de collectionneur." },
    readyLocker: { title: "Ton vestiaire est prêt", body: "Découvre le portrait de ta collection." },
  },
  en: {
    reminderSeason: { title: "Your 2026 season, on January 4", body: "Add your gifts before the 31st so they count." },
    reminderLocker: { title: "Your 2026 season, on January 4", body: "Add a shirt before the 31st to get your 2026 season." },
    reminderEmpty: { title: "Your 2026 season, on January 4", body: "Add a shirt before the 31st to get your 2026 season." },
    readySeason: { title: "Your 2026 season is ready", body: "Discover your shirts of the year, your club and your collector profile." },
    readyLocker: { title: "Your locker is ready", body: "Discover the portrait of your collection." },
  },
  es: {
    reminderSeason: { title: "Tu temporada 2026, el 4 de enero", body: "Añade tus regalos antes del 31 para que cuenten." },
    reminderLocker: { title: "Tu temporada 2026, el 4 de enero", body: "Añade una camiseta antes del 31 para tener tu temporada 2026." },
    reminderEmpty: { title: "Tu temporada 2026, el 4 de enero", body: "Añade una camiseta antes del 31 para tener tu temporada 2026." },
    readySeason: { title: "Tu temporada 2026 está lista", body: "Descubre tus camisetas del año, tu club y tu perfil de coleccionista." },
    readyLocker: { title: "Tu vestuario está listo", body: "Descubre el retrato de tu colección." },
  },
  de: {
    reminderSeason: { title: "Deine Saison 2026, am 4. Januar", body: "Füge deine Geschenke vor dem 31. hinzu, damit sie zählen." },
    reminderLocker: { title: "Deine Saison 2026, am 4. Januar", body: "Füge vor dem 31. ein Trikot hinzu, um deine Saison 2026 zu bekommen." },
    reminderEmpty: { title: "Deine Saison 2026, am 4. Januar", body: "Füge vor dem 31. ein Trikot hinzu, um deine Saison 2026 zu bekommen." },
    readySeason: { title: "Deine Saison 2026 ist da", body: "Entdecke deine Trikots des Jahres, deinen Verein und dein Sammlerprofil." },
    readyLocker: { title: "Deine Kabine ist da", body: "Entdecke das Porträt deiner Sammlung." },
  },
  it: {
    reminderSeason: { title: "La tua stagione 2026, il 4 gennaio", body: "Aggiungi i tuoi regali prima del 31 per farli contare." },
    reminderLocker: { title: "La tua stagione 2026, il 4 gennaio", body: "Aggiungi una maglia prima del 31 per avere la tua stagione 2026." },
    reminderEmpty: { title: "La tua stagione 2026, il 4 gennaio", body: "Aggiungi una maglia prima del 31 per avere la tua stagione 2026." },
    readySeason: { title: "La tua stagione 2026 è pronta", body: "Scopri le tue maglie dell'anno, il tuo club e il tuo profilo da collezionista." },
    readyLocker: { title: "Il tuo spogliatoio è pronto", body: "Scopri il ritratto della tua collezione." },
  },
  nl: {
    reminderSeason: { title: "Jouw seizoen 2026, op 4 januari", body: "Voeg je cadeaus vóór de 31e toe zodat ze meetellen." },
    reminderLocker: { title: "Jouw seizoen 2026, op 4 januari", body: "Voeg vóór de 31e een shirt toe om jouw seizoen 2026 te krijgen." },
    reminderEmpty: { title: "Jouw seizoen 2026, op 4 januari", body: "Voeg vóór de 31e een shirt toe om jouw seizoen 2026 te krijgen." },
    readySeason: { title: "Jouw seizoen 2026 staat klaar", body: "Ontdek je shirts van het jaar, je club en je verzamelaarsprofiel." },
    readyLocker: { title: "Jouw kleedkamer staat klaar", body: "Ontdek het portret van je collectie." },
  },
  pt: {
    reminderSeason: { title: "A tua temporada 2026, a 4 de janeiro", body: "Adiciona as tuas prendas antes do dia 31 para contarem." },
    reminderLocker: { title: "A tua temporada 2026, a 4 de janeiro", body: "Adiciona uma camisola antes do dia 31 para teres a tua temporada 2026." },
    reminderEmpty: { title: "A tua temporada 2026, a 4 de janeiro", body: "Adiciona uma camisola antes do dia 31 para teres a tua temporada 2026." },
    readySeason: { title: "A tua temporada 2026 está pronta", body: "Descobre as tuas camisolas do ano, o teu clube e o teu perfil de colecionador." },
    readyLocker: { title: "O teu balneário está pronto", body: "Descobre o retrato da tua coleção." },
  },
};

/** Texte d'un push du récap dans la langue de l'appareil ; langue absente ou inconnue : français. */
export function buildRecapPushMessage(key: RecapPushKey, locale: string | null | undefined): { title: string; body: string } {
  return RECAP_TEXTS[locale && isLocale(locale) ? locale : defaultLocale][key];
}

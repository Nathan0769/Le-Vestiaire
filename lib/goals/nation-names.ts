/**
 * Nom d'une sélection FIFA dans la langue de la page. Le serveur envoie le nom
 * français ; le web le traduit avec Intl.DisplayNames à partir du code pays.
 */

/** Code FIFA → code pays ISO 3166 (les deux diffèrent souvent : GER/DE, SUI/CH). */
const ISO_REGION: Record<string, string> = {
  ALB: "AL", GER: "DE", AND: "AD", ARM: "AM", AUT: "AT", AZE: "AZ", BEL: "BE", BLR: "BY",
  BIH: "BA", BUL: "BG", CYP: "CY", CRO: "HR", DEN: "DK", ESP: "ES", EST: "EE", FIN: "FI",
  FRA: "FR", GEO: "GE", GIB: "GI", GRE: "GR", HUN: "HU", FRO: "FO", IRL: "IE", ISL: "IS",
  ISR: "IL", ITA: "IT", KAZ: "KZ", LVA: "LV", LIE: "LI", LTU: "LT", LUX: "LU", MKD: "MK",
  MLT: "MT", MDA: "MD", MNE: "ME", NOR: "NO", NED: "NL", POL: "PL", POR: "PT", ROU: "RO",
  RUS: "RU", SMR: "SM", SRB: "RS", SVK: "SK", SVN: "SI", SWE: "SE", SUI: "CH", CZE: "CZ",
  TUR: "TR", UKR: "UA", RSA: "ZA", ALG: "DZ", ANG: "AO", BEN: "BJ", BOT: "BW", BFA: "BF",
  BDI: "BI", CMR: "CM", CPV: "CV", COM: "KM", CIV: "CI", DJI: "DJ", EGY: "EG", ERI: "ER",
  SWZ: "SZ", ETH: "ET", GAB: "GA", GAM: "GM", GHA: "GH", GUI: "GN", EQG: "GQ", GNB: "GW",
  KEN: "KE", LES: "LS", LBR: "LR", LBY: "LY", MAD: "MG", MWI: "MW", MLI: "ML", MAR: "MA",
  MRI: "MU", MTN: "MR", MOZ: "MZ", NAM: "NA", NIG: "NE", NGA: "NG", UGA: "UG", CTA: "CF",
  RWA: "RW", STP: "ST", SEN: "SN", SEY: "SC", SLE: "SL", SOM: "SO", SDN: "SD", SSD: "SS",
  TAN: "TZ", CHA: "TD", TOG: "TG", TUN: "TN", ZAM: "ZM", ZIM: "ZW", AFG: "AF", KSA: "SA",
  AUS: "AU", BHR: "BH", BAN: "BD", BHU: "BT", MYA: "MM", BRU: "BN", CAM: "KH", CHN: "CN",
  PRK: "KP", KOR: "KR", UAE: "AE", GUM: "GU", IND: "IN", IDN: "ID", IRQ: "IQ", IRN: "IR",
  JPN: "JP", JOR: "JO", KGZ: "KG", KUW: "KW", LAO: "LA", LBN: "LB", MAS: "MY", MDV: "MV",
  MNG: "MN", NEP: "NP", OMA: "OM", UZB: "UZ", PAK: "PK", PHI: "PH", QAT: "QA", SGP: "SG",
  SRI: "LK", SYR: "SY", TJK: "TJ", THA: "TH", TLS: "TL", TKM: "TM", VIE: "VN", YEM: "YE",
  AIA: "AI", ATG: "AG", ARU: "AW", BAH: "BS", BRB: "BB", BLZ: "BZ", BER: "BM", CAN: "CA",
  CRC: "CR", CUB: "CU", CUW: "CW", DMA: "DM", SLV: "SV", USA: "US", GRN: "GD", GUA: "GT",
  GUY: "GY", HAI: "HT", HON: "HN", CAY: "KY", TCA: "TC", VGB: "VG", VIR: "VI", JAM: "JM",
  MEX: "MX", MSR: "MS", NCA: "NI", PAN: "PA", PUR: "PR", DOM: "DO", SKN: "KN", LCA: "LC",
  VIN: "VC", SUR: "SR", TRI: "TT", ARG: "AR", BOL: "BO", BRA: "BR", CHI: "CL", COL: "CO",
  ECU: "EC", PAR: "PY", PER: "PE", URU: "UY", VEN: "VE", FIJ: "FJ", COK: "CK", SOL: "SB",
  NCL: "NC", NZL: "NZ", PNG: "PG", SAM: "WS", ASA: "AS", TGA: "TO", VAN: "VU",
};

/**
 * Sélections sans code pays connu d'Intl, ou dont le nom d'Intl n'est pas celui
 * du football (Congo-Brazzaville, R.A.S. de Hong Kong, Territoires palestiniens...).
 */
const NAMES: Record<string, Record<string, string>> = {
  ENG: { fr: "Angleterre", en: "England", de: "England", es: "Inglaterra", it: "Inghilterra", nl: "Engeland", pt: "Inglaterra" },
  SCO: { fr: "Écosse", en: "Scotland", de: "Schottland", es: "Escocia", it: "Scozia", nl: "Schotland", pt: "Escócia" },
  WAL: { fr: "Pays de Galles", en: "Wales", de: "Wales", es: "Gales", it: "Galles", nl: "Wales", pt: "País de Gales" },
  NIR: { fr: "Irlande du Nord", en: "Northern Ireland", de: "Nordirland", es: "Irlanda del Norte", it: "Irlanda del Nord", nl: "Noord-Ierland", pt: "Irlanda do Norte" },
  KOS: { fr: "Kosovo", en: "Kosovo", de: "Kosovo", es: "Kosovo", it: "Kosovo", nl: "Kosovo", pt: "Kosovo" },
  CGO: { fr: "Congo", en: "Congo", de: "Kongo", es: "Congo", it: "Congo", nl: "Congo", pt: "Congo" },
  COD: { fr: "RD Congo", en: "DR Congo", de: "DR Kongo", es: "RD Congo", it: "RD del Congo", nl: "DR Congo", pt: "RD Congo" },
  HKG: { fr: "Hong Kong", en: "Hong Kong", de: "Hongkong", es: "Hong Kong", it: "Hong Kong", nl: "Hongkong", pt: "Hong Kong" },
  MAC: { fr: "Macao", en: "Macau", de: "Macau", es: "Macao", it: "Macao", nl: "Macau", pt: "Macau" },
  PLE: { fr: "Palestine", en: "Palestine", de: "Palästina", es: "Palestina", it: "Palestina", nl: "Palestina", pt: "Palestina" },
  TPE: { fr: "Taipei chinois", en: "Chinese Taipei", de: "Chinesisch Taipeh", es: "China Taipéi", it: "Taipei Cinese", nl: "Chinees Taipei", pt: "Taipé Chinês" },
  TAH: { fr: "Tahiti", en: "Tahiti", de: "Tahiti", es: "Tahiti", it: "Tahiti", nl: "Tahiti", pt: "Tahiti" },
};

const displayNames = new Map<string, Intl.DisplayNames>();

function regionNames(locale: string): Intl.DisplayNames {
  let names = displayNames.get(locale);
  if (!names) {
    names = new Intl.DisplayNames([locale], { type: "region", fallback: "none" });
    displayNames.set(locale, names);
  }
  return names;
}

/** Nom affiché : table maison, sinon nom français en français, sinon Intl, sinon le nom français. */
export function nationDisplayName(code: string, locale: string, frenchName: string): string {
  const lang = locale.split("-")[0];
  const own = NAMES[code]?.[lang];
  if (own) return own;
  if (lang === "fr") return frenchName;
  const iso = ISO_REGION[code];
  // « Myanmar (Burma) » : la précision entre parenthèses n'a pas sa place sous une case.
  const name = iso ? regionNames(lang).of(iso)?.replace(/\s*\(.*\)$/, "") : undefined;
  return name || frenchName;
}

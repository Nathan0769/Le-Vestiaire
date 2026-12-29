"use client";

import { useMemo, useState } from "react";
import Image from "next/image";
import { useTranslations } from "next-intl";
import { Search, X } from "lucide-react";
import { Input } from "@/components/ui/input";
import { Button } from "@/components/ui/button";
import { JERSEY_SEARCH_MIN_LENGTH, useJerseySearch } from "@/hooks/useJerseySearch";
import { matchesJerseySearch, parseJerseySearch } from "@/lib/jersey-search";
import { slotDuplicateOf, type DuplicateCheckSlot } from "@/lib/goals/slot-duplicate";

/** Maillot choisi pour une case : un maillot, jamais un exemplaire (la taille n'a pas d'importance). */
export interface PickedJersey {
  id: string;
  name: string;
  imageUrl: string | null;
  season: string;
  type: string;
  clubName: string | null;
}

export interface PickerCollectionRow {
  id: string;
  jerseyId: string;
  jersey: { name: string; imageUrl: string | null; season: string; type: string; club: { name: string; shortName: string | null } };
}

/** « Domicile 2008-09 », dans la langue affichée. */
export function useJerseyTitle() {
  const tType = useTranslations("JerseyType");
  return (type: string, season: string) => `${tType.has(type) ? tType(type) : type} ${season}`;
}

export function JerseyPicker({
  collection,
  slots,
  currentSlotId,
  onPick,
}: {
  collection: PickerCollectionRow[];
  slots: DuplicateCheckSlot[];
  currentSlotId: string | null;
  onPick: (jersey: PickedJersey) => void;
}) {
  const t = useTranslations("Goals.slotEditor");
  const title = useJerseyTitle();
  const [query, setQuery] = useState("");
  const searching = query.trim().length >= JERSEY_SEARCH_MIN_LENGTH;
  const catalogue = useJerseySearch(query, true);

  // Un maillot par ligne : les exemplaires d'un même maillot sont regroupés, ajouts récents d'abord.
  const mine = useMemo(() => {
    const seen = new Set<string>();
    const out: PickedJersey[] = [];
    for (const row of collection) {
      if (seen.has(row.jerseyId)) continue;
      seen.add(row.jerseyId);
      out.push({ id: row.jerseyId, name: row.jersey.name, imageUrl: row.jersey.imageUrl, season: row.jersey.season, type: row.jersey.type, clubName: row.jersey.club.name });
    }
    return out;
  }, [collection]);
  const shortNames = useMemo(() => new Map(collection.map((r) => [r.jerseyId, r.jersey.club.shortName])), [collection]);
  const owned = useMemo(() => new Set(mine.map((j) => j.id)), [mine]);

  // Filtre local, même règle que le serveur : aucun appel à chaque frappe.
  const mineShown = useMemo(() => {
    if (!searching) return mine;
    const parsed = parseJerseySearch(query);
    return mine.filter((j) =>
      matchesJerseySearch({ name: j.name, season: j.season, type: j.type, clubName: j.clubName ?? "", clubShortName: shortNames.get(j.id) }, parsed)
    );
  }, [mine, query, searching, shortNames]);

  const catalogueShown: PickedJersey[] = catalogue.jerseys.map((j) => ({
    id: j.id, name: j.name, imageUrl: j.imageUrl, season: j.season, type: j.type, clubName: j.club.name,
  }));

  const row = (j: PickedJersey, badge: boolean) => {
    const dup = slotDuplicateOf(j.id, slots, currentSlotId);
    const inCollection = badge && owned.has(j.id);
    const pill = "whitespace-nowrap rounded-full bg-primary/10 px-2.5 py-0.5 text-xs font-semibold text-primary";
    return (
      <li key={j.id}>
        <button
          type="button"
          onClick={() => onPick(j)}
          className="flex w-full cursor-pointer items-center gap-3 rounded-md px-1.5 py-2 text-left hover:bg-accent"
        >
          <span className="relative h-[52px] w-11 shrink-0 overflow-hidden rounded-md bg-muted">
            {j.imageUrl && <Image src={j.imageUrl} alt="" fill unoptimized className="object-contain p-0.5" />}
          </span>
          <span className="flex min-w-0 flex-1 flex-col gap-0.5">
            <span className="text-[15px] font-semibold">{title(j.type, j.season)}</span>
            <span className="truncate text-[13px] text-muted-foreground">{j.clubName ?? j.name}</span>
            {dup && <span className="text-xs text-muted-foreground">{t("alreadyIn", { label: dup.label })}</span>}
            {/* En 375 px la pastille passe sous le club, pour garder le titre sur une ligne. */}
            {inCollection && <span className={`${pill} mt-0.5 self-start sm:hidden`}>{t("inCollection")}</span>}
          </span>
          {inCollection && <span className={`${pill} hidden shrink-0 sm:inline`}>{t("inCollection")}</span>}
        </button>
      </li>
    );
  };

  const heading = (text: string) => (
    <h3 className="mt-3 mb-0.5 text-xs font-semibold uppercase tracking-wide text-muted-foreground first:mt-1">{text}</h3>
  );

  return (
    <div className="min-w-0 space-y-3">
      <div className="space-y-1.5">
        <div className="relative">
          <Search className="pointer-events-none absolute top-1/2 left-3 size-4 -translate-y-1/2 text-muted-foreground" aria-hidden />
          <Input
            autoFocus
            aria-label={t("searchLabel")}
            value={query}
            placeholder={t("searchPlaceholder")}
            onChange={(e) => setQuery(e.target.value)}
            className="pr-9 pl-9"
          />
          {query && (
            <button
              type="button"
              aria-label={t("clear")}
              onClick={() => setQuery("")}
              className="absolute top-1/2 right-2 flex size-7 -translate-y-1/2 cursor-pointer items-center justify-center rounded text-muted-foreground hover:text-foreground"
            >
              <X className="size-4" aria-hidden />
            </button>
          )}
        </div>
        <p className="text-xs text-muted-foreground">{t("searchHint")}</p>
      </div>

      <div className="max-h-[52vh] min-w-0 overflow-y-auto">
        {!searching ? (
          mine.length > 0 ? (
            <>
              {heading(t("myCollection", { count: mine.length }))}
              <ul>{mine.map((j) => row(j, false))}</ul>
            </>
          ) : (
            <p className="py-6 text-center text-sm text-muted-foreground">{t("emptyCollection")}</p>
          )
        ) : (
          <>
            {mineShown.length > 0 && (
              <>
                {heading(t("inMyCollection", { count: mineShown.length }))}
                <ul>{mineShown.map((j) => row(j, false))}</ul>
              </>
            )}
            {catalogue.active && !catalogue.pending && !catalogue.isLoading && catalogueShown.length > 0 && (
              <>
                {heading(t("inCatalogue", { count: catalogue.total }))}
                <ul>{catalogueShown.map((j) => row(j, true))}</ul>
                {catalogue.hasMore && (
                  <Button
                    type="button"
                    variant="ghost"
                    className="mt-1 w-full cursor-pointer"
                    disabled={catalogue.isLoadingMore}
                    onClick={() => catalogue.loadMore()}
                  >
                    {t("more")}
                  </Button>
                )}
              </>
            )}
            {(catalogue.pending || catalogue.isLoading) && (
              <p className="py-3 text-center text-sm text-muted-foreground">{t("loading")}</p>
            )}
            {!catalogue.pending && !catalogue.isLoading && mineShown.length === 0 && catalogueShown.length === 0 && (
              <p className="py-6 text-center text-sm text-muted-foreground">{t("empty")}</p>
            )}
          </>
        )}
      </div>
    </div>
  );
}

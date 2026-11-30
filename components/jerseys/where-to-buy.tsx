import Image from "next/image";
import { getTranslations } from "next-intl/server";
import { CfsSaleNote } from "@/components/jerseys/cfs-sale-note";
import { CFS_LOGO_URL, type WhereToBuy as WhereToBuyData } from "@/lib/where-to-buy";

interface WhereToBuyProps {
  data: WhereToBuyData;
}

// Rendu dans la fiche maillot (ISR) : aucune donnée de session, les offres sont
// régénérées par les crons de synchro via revalidateJerseysByIds.
export async function WhereToBuy({ data }: WhereToBuyProps) {
  if (!data) return null;
  const t = await getTranslations("Jerseys");
  const cfsUrl = data.kind === "club" ? data.url : data.links.find((link) => link.shop === "cfs")?.url;

  return (
    <div className="space-y-2 py-2 border-b border-border/50">
      <div className="flex items-start justify-between gap-2 min-w-0">
        <span className="text-sm font-medium text-muted-foreground shrink-0">{t("findOnCFS")}</span>
        {data.kind === "club" ? (
          <a
            href={data.url}
            target="_blank"
            rel="sponsored nofollow noopener noreferrer"
            className="group flex flex-col items-end text-right"
          >
            <span className="flex items-center gap-1.5 text-sm text-primary group-hover:text-primary/80 group-hover:underline transition-colors">
              <Image src={CFS_LOGO_URL} alt="Classic Football Shirts" width={16} height={16} className="object-contain" />
              <span>Classic Football Shirts</span>
            </span>
            <span className="text-xs text-muted-foreground">
              {t("cfsClubOffer", { price: data.price.toFixed(2) })}
            </span>
          </a>
        ) : (
          <div className="flex flex-wrap justify-end gap-x-4 gap-y-1.5 min-w-0">
            {data.links.map((link) => (
              <a
                key={link.shop}
                href={link.url}
                target="_blank"
                rel="sponsored nofollow noopener noreferrer"
                className="group flex flex-col items-end text-right"
              >
                <span className="flex items-center gap-1.5 text-sm text-primary group-hover:text-primary/80 group-hover:underline transition-colors">
                  <Image src={link.logoUrl} alt={link.name} width={16} height={16} className="object-contain" />
                  <span>{link.name}</span>
                </span>
                <span className="text-xs text-muted-foreground">
                  <span className="font-semibold text-foreground">{link.price.toFixed(2)} €</span>
                  {link.compareAtPrice !== null && (
                    <span className="ml-1 line-through">{link.compareAtPrice.toFixed(2)} €</span>
                  )}
                  {link.promoCode && <span className="ml-1">{t("promoCode", { code: link.promoCode })}</span>}
                </span>
              </a>
            ))}
          </div>
        )}
      </div>
      {cfsUrl && <CfsSaleNote href={cfsUrl} />}
    </div>
  );
}

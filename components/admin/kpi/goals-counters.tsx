import { readGoalCounters } from "@/lib/goals/counters";

const KINDS = [
  ["CHAMPIONS_BIG5", "Champions"],
  ["FIFA_NATIONS", "FIFA"],
  ["CLUB_SINCE_2000", "Club"],
  ["CUSTOM", "Libres"],
] as const;

/** Compteurs anonymes des objectifs (Redis), à relire 3 mois après la sortie. */
export async function GoalsCounters() {
  let rows: Awaited<ReturnType<typeof readGoalCounters>> = [];
  try {
    rows = await readGoalCounters(3);
  } catch {
    return <p className="text-sm text-muted-foreground">Compteurs des objectifs indisponibles (Redis).</p>;
  }
  return (
    <section className="space-y-3">
      <h2 className="text-lg font-semibold">Objectifs de collection</h2>
      <p className="text-sm text-muted-foreground">
        Objectifs créés par type, et offres Supporter affichées au refus d&apos;un 2e objectif libre.
      </p>
      <div className="overflow-x-auto rounded-lg border border-border">
        <table className="w-full text-sm">
          <thead className="bg-muted/50 text-left">
            <tr>
              <th className="px-3 py-2 font-medium">Mois</th>
              {KINDS.map(([, label]) => (
                <th key={label} className="px-3 py-2 text-right font-medium">{label}</th>
              ))}
              <th className="px-3 py-2 text-right font-medium">Offre web</th>
              <th className="px-3 py-2 text-right font-medium">Offre iOS</th>
            </tr>
          </thead>
          <tbody>
            {rows.map((r) => (
              <tr key={r.month} className="border-t border-border tabular-nums">
                <td className="px-3 py-2">{r.month}</td>
                {KINDS.map(([kind]) => (
                  <td key={kind} className="px-3 py-2 text-right">{r.created[kind]}</td>
                ))}
                <td className="px-3 py-2 text-right">{r.supporterOffer.web}</td>
                <td className="px-3 py-2 text-right">{r.supporterOffer.ios}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </section>
  );
}

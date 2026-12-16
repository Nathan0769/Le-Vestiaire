"use client";

import { useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { toast } from "sonner";
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from "@/components/ui/alert-dialog";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";

/** Totaux lus en base (JSON) : chaque champ peut manquer si le calcul a planté. */
export interface RecapTotals {
  status?: string;
  season?: number;
  locker?: number;
  empty?: number;
  errors?: number;
  written?: number;
  skipped?: number;
  durationMs?: number;
  estimatedMs?: number;
  profiles?: Record<string, number>;
  rankings?: { mostAdded: number; topRated: number; topClubs: number; topValues: number } | null;
}

/** État des envois lu dans Redis, null s'il ne répond pas. */
/** Forme de `readCampaignStatus` (lib/recap/messages-cron.ts). Null si Redis ou la base ne répondent pas. */
export type MessageStatus = {
  channels: Record<string, { done: boolean; totals: Record<string, number> } | undefined>;
  email: { pending: number; plan: { day: string; overflow: number } | null; days: Record<string, number>; cap: number; max: number };
} | null;

export interface RecapRunPanelProps {
  commit: string | null;
  pricesAt: string | null;
  messages: MessageStatus;
  disabled: boolean;
  approvedAt: string | null;
  rehearsedAt: string | null;
  rehearsalCommit: string | null;
  rehearsal: RecapTotals | null;
  status: string | null;
  startedAt: string | null;
  finishedAt: string | null;
  result: RecapTotals | null;
  saved: { season: number; locker: number };
}

const STATUS: Record<string, string> = {
  RUNNING: "En cours",
  DONE: "Terminé",
  FAILED: "Terminé avec des erreurs",
  STOPPED: "Arrêté par l'interrupteur",
};

type Action = "rehearse" | "arm" | "sendEmails" | "cut" | "restore";

const ACTIONS: Record<Action, { path: string; body?: object; title: string; text: string; confirm: string; done: string }> = {
  rehearse: {
    path: "rehearse",
    title: "Lancer la répétition ?",
    text: "Facultative : celle du 31/12 à 23h se lance seule. Lecture seule, aucun récap n'est écrit.",
    confirm: "Lancer",
    done: "Répétition terminée",
  },
  arm: {
    path: "arm",
    title: "Armer les envois automatiques ?",
    text: "Une seule fois. Les e-mails du rappel (70 par jour, 80 au plus, jusqu'au 29/12), le push du rappel le 26/12, le 31/12 la répétition puis le calcul de 0h05, les reprises si besoin, et le 4/01 le push « prête » partiront seuls. Toute anomalie arrive dans l'e-mail quotidien des erreurs. « Couper » arrête tout à tout moment.",
    confirm: "Armer",
    done: "Envois automatiques armés",
  },
  sendEmails: {
    path: "send-emails",
    title: "Envoyer les e-mails du jour maintenant ?",
    text: "Même envoi que le cron de 10h : plafond du jour (les envois déjà faits aujourd'hui comptent dedans), comptes déjà servis exclus. De 9h à 21h, heure de Paris.",
    confirm: "Envoyer",
    done: "Envoi terminé",
  },
  cut: {
    path: "disable",
    body: { disabled: true },
    title: "Tout couper ?",
    text: "Effet immédiat : envois et calcul s'arrêtent, même en cours. Ce qui est parti ou écrit est gardé.",
    confirm: "Couper",
    done: "Automatique coupé",
  },
  restore: {
    path: "disable",
    body: { disabled: false },
    title: "Rétablir l'automatique ?",
    text: "Les envois et le calcul reprennent à leur prochain créneau, sans nouvel armement.",
    confirm: "Rétablir",
    done: "Interrupteur rétabli",
  },
};

const DATE = new Intl.DateTimeFormat("fr-FR", { timeZone: "Europe/Paris", dateStyle: "short", timeStyle: "medium" });
const date = (iso: string | null) => (iso ? DATE.format(new Date(iso)) : "jamais");
const seconds = (ms?: number) => (ms === undefined ? "-" : `${(ms / 1000).toFixed(1).replace(".", ",")} s`);

const UNKNOWN = "État inconnu (Redis ou la base ne répondent pas)";
/** « 2026-12-16 » → « 16/12 ». */
const shortDay = (day: string) => `${day.slice(8, 10)}/${day.slice(5, 7)}`;

function sendStatus(messages: MessageStatus, keys: [string, string][]): string {
  if (!messages) return UNKNOWN;
  const parts = keys.map(([key, label]) => {
    const entry = messages.channels[key];
    const totals = entry?.totals ?? {};
    if (!entry || (!entry.done && !totals.sent && !totals.failed)) return `${label} : à venir`;
    const failed = totals.failed ? `, ${totals.failed} échecs` : "";
    return `${label} : ${totals.sent ?? 0} envoyés${failed}${entry.done ? "" : " (en cours)"}`;
  });
  return parts.join(" ; ");
}

function emailStatus(messages: MessageStatus): string {
  if (!messages) return UNKNOWN;
  const { pending, plan, days, cap, max } = messages.email;
  const sent = Object.values(days).reduce((sum, n) => sum + n, 0);
  if (sent > 0) {
    const today = Object.keys(days).filter((day) => days[day] > 0).sort().at(-1);
    return `${sent} envoyés, ${pending} en attente (${cap} par jour, ${max} au plus ; dernier envoi le ${today ? shortDay(today) : "-"})`;
  }
  if (!plan) return "aucun e-mail à envoyer";
  const overflow = plan.overflow > 0 ? `, ${plan.overflow} ne tiendront pas avant le 29/12` : "";
  return `${pending} e-mails, départ le ${shortDay(plan.day)} à 10h${overflow}`;
}

function Lines({ rows }: { rows: [string, string | number | undefined][] }) {
  return (
    <dl className="divide-y">
      {rows.map(([label, value]) => (
        <div key={label} className="flex justify-between gap-4 py-2 text-sm">
          <dt className="text-muted-foreground">{label}</dt>
          <dd className="text-right font-medium tabular-nums break-all">{value ?? "-"}</dd>
        </div>
      ))}
    </dl>
  );
}

type TestResult = { label: string; sent: boolean; detail: string };
type UnsentReport = { day: string; sent: number; failed: number; dayCount: number; claimed: number; allowed: boolean; released: number };

export function RecapRunPanel(props: RecapRunPanelProps) {
  const { rehearsal, result, messages, disabled, approvedAt, startedAt, saved } = props;
  const router = useRouter();
  const [asked, setAsked] = useState<Action | null>(null);
  const [running, setRunning] = useState<Action | null>(null);
  const [testing, setTesting] = useState(false);
  const [testResults, setTestResults] = useState<TestResult[] | null>(null);
  const [unsent, setUnsent] = useState<UnsentReport | null>(null);
  const [unsentBusy, setUnsentBusy] = useState(false);
  const [releaseAsked, setReleaseAsked] = useState(false);

  async function checkUnsent(apply: boolean) {
    setUnsentBusy(true);
    try {
      const response = await fetch("/api/admin/recap/unsent", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ apply }),
      });
      const data = await response.json().catch(() => null);
      if (!response.ok) {
        toast.error(data?.error ?? "Erreur serveur");
        return;
      }
      setUnsent(data);
      if (apply) toast.success(`${data.released} comptes remis à servir`);
    } catch {
      toast.error("Connexion perdue : relancer le bilan pour voir l'état réel.");
    } finally {
      setUnsentBusy(false);
      if (apply) refresh();
    }
  }
  const [isRefreshing, startTransition] = useTransition();
  const refresh = () => startTransition(() => router.refresh());

  async function send(action: Action) {
    const { path, body, done } = ACTIONS[action];
    setRunning(action);
    try {
      const response = await fetch(`/api/admin/recap/${path}`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(body ?? {}),
      });
      const data = await response.json().catch(() => null);
      if (response.ok) toast.success(data?.message ?? done);
      else toast.error(data?.error ?? "Erreur serveur");
    } catch {
      toast.error("Connexion perdue : actualiser pour voir l'état réel.");
    } finally {
      setRunning(null);
      refresh();
    }
  }

  async function sendTest() {
    setTesting(true);
    setTestResults(null);
    try {
      const response = await fetch("/api/admin/recap/test-send", { method: "POST" });
      const data = await response.json().catch(() => null);
      if (!response.ok) {
        toast.error(data?.error ?? "Erreur serveur");
        return;
      }
      const results: TestResult[] = data.results;
      setTestResults(results);
      const failed = results.filter((r) => !r.sent).length;
      if (failed === 0) toast.success("Essai envoyé sur ton compte");
      else toast.error(`${failed} envoi${failed > 1 ? "s" : ""} de l'essai en échec`);
    } catch {
      toast.error("Connexion perdue : l'essai est peut-être parti.");
    } finally {
      setTesting(false);
    }
  }

  const state = disabled
    ? "Coupé : rien ne part"
    : approvedAt
      ? "Armé : tout part seul"
      : "Non armé : rien ne partira";
  const computation = props.status
    ? `${STATUS[props.status] ?? props.status}${props.finishedAt ? ` le ${date(props.finishedAt)}` : ""}`
    : "à venir";
  const rehearsalState = props.rehearsedAt && rehearsal
    ? `faite le ${date(props.rehearsedAt)}, ${rehearsal.errors ?? "?"} erreurs, ${seconds(rehearsal.estimatedMs)} estimées`
    : "à venir";

  return (
    <div className="mx-auto max-w-2xl space-y-6">
      <div>
        <h2 className="text-2xl font-bold">Récap 2026</h2>
        <p className="text-muted-foreground">Envois et calcul automatiques, heure de Paris. Intervention seulement sur alerte.</p>
      </div>

      <Card>
        <CardHeader>
          <CardTitle role="status">{state}</CardTitle>
          <CardDescription>
            Récaps en base : {saved.season} « Ta saison », {saved.locker} « Ton vestiaire »
          </CardDescription>
        </CardHeader>
        <CardContent className="space-y-4">
          <Lines
            rows={[
              ["Armement", date(approvedAt)],
              ["Version en ligne", props.commit?.slice(0, 7) ?? "inconnue"],
              ["Dernières cotes", date(props.pricesAt)],
            ]}
          />
          <div className="flex flex-col gap-2 sm:flex-row">
            <Button className="cursor-pointer" variant="outline" disabled={isRefreshing} onClick={refresh}>
              Actualiser
            </Button>
            {disabled ? (
              <Button className="cursor-pointer" variant="outline" disabled={running !== null} onClick={() => setAsked("restore")}>
                Rétablir
              </Button>
            ) : (
              // Reste utilisable pendant une répétition ou un calcul.
              <Button className="cursor-pointer" variant="destructive" onClick={() => setAsked("cut")}>
                Couper
              </Button>
            )}
          </div>
        </CardContent>
      </Card>

      <Card>
        <CardHeader>
          <CardTitle>Calendrier</CardTitle>
          <CardDescription>Chaque étape part seule si l&apos;automatique est armé et non coupé</CardDescription>
        </CardHeader>
        <CardContent className="space-y-4">
          <Lines
            rows={[
              ["15/12 au 29/12, 10h : e-mails du rappel", emailStatus(messages)],
              ["26/12, 10h : push du rappel", sendStatus(messages, [["reminder:push", "push"]])],
              ["31/12, 23h : répétition", rehearsalState],
              ["1/01, 0h05 : calcul", computation],
              ["1/01 au 3/01, 6h : reprise", "seulement si le calcul n'est pas terminé"],
              ["4/01, 12h : push « prête »", sendStatus(messages, [["ready:push", "push"]])],
              ["Condition du 4/01", "calcul terminé, erreurs sous 1 % des récaps écrits"],
              ["26/12, 29/12 et 4/01, 15h : contrôle", "alerte si un envoi n'est pas terminé"],
            ]}
          />
          <Button
            className="w-full cursor-pointer"
            disabled={running !== null || approvedAt !== null}
            onClick={() => setAsked("arm")}
          >
            {approvedAt ? `Armé le ${date(approvedAt)}` : "Armer les envois automatiques"}
          </Button>
          <Button
            className="w-full cursor-pointer"
            variant="outline"
            disabled={running !== null || approvedAt === null || disabled}
            onClick={() => setAsked("sendEmails")}
          >
            {running === "sendEmails" ? "Envoi des e-mails…" : "Envoyer les e-mails du jour maintenant"}
          </Button>
        </CardContent>
      </Card>

      <Card>
        <CardHeader>
          <CardTitle>Comptes marqués sans e-mail</CardTitle>
          <CardDescription>
            Incident du 16/12. Lecture seule, puis remise à servir si Resend n&apos;a accepté aucun e-mail du rappel (total « envoyés » du
            cron à 0).
          </CardDescription>
        </CardHeader>
        <CardContent className="space-y-4">
          {unsent && (
            <Lines
              rows={[
                ["Acceptés par Resend (totaux du cron)", unsent.sent],
                ["Échecs comptés par le cron", unsent.failed],
                [`Compteur du ${shortDay(unsent.day)}`, unsent.dayCount],
                ["Comptes marqués", unsent.claimed],
                [
                  "Simulation",
                  unsent.released > 0
                    ? `${unsent.released} comptes remis à servir`
                    : unsent.allowed
                      ? `${unsent.claimed} clés retirées, compteur du ${shortDay(unsent.day)} remis à 0`
                      : "refusée : Resend a accepté des e-mails",
                ],
              ]}
            />
          )}
          <div className="flex flex-col gap-2 sm:flex-row">
            <Button className="cursor-pointer" variant="outline" disabled={unsentBusy} onClick={() => void checkUnsent(false)}>
              Faire le bilan
            </Button>
            <Button
              className="cursor-pointer"
              variant="destructive"
              disabled={unsentBusy || !unsent || !unsent.allowed || unsent.claimed === 0 || unsent.released > 0}
              onClick={() => setReleaseAsked(true)}
            >
              Remettre à servir
            </Button>
          </div>
        </CardContent>
      </Card>

      <AlertDialog open={releaseAsked} onOpenChange={setReleaseAsked}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>Remettre {unsent?.claimed ?? 0} comptes à servir ?</AlertDialogTitle>
            <AlertDialogDescription>
              Leurs clés anti-doublon sont retirées et le compteur du jour remis à 0 : ils recevront l&apos;e-mail au prochain envoi. Refusé
              si Resend a accepté un seul e-mail du rappel.
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel className="cursor-pointer">Annuler</AlertDialogCancel>
            <AlertDialogAction className="cursor-pointer" onClick={() => void checkUnsent(true)}>
              Remettre à servir
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>

      <Card>
        <CardHeader>
          <CardTitle>Essai sur mon compte</CardTitle>
          <CardDescription>
            Les 3 e-mails du rappel, le push du 26/12 et celui du 4/01, sur ton seul compte, avec la clé de la prod. Aucun compte
            marqué, hors des e-mails du jour. 3 essais par jour au plus.
          </CardDescription>
        </CardHeader>
        <CardContent className="space-y-4">
          {testResults && <Lines rows={testResults.map((r) => [r.label, r.detail])} />}
          <Button className="w-full cursor-pointer" variant="outline" disabled={testing} onClick={() => void sendTest()}>
            {testing ? "Envoi de l'essai…" : "Envoyer un essai sur mon compte"}
          </Button>
        </CardContent>
      </Card>

      <Card>
        <CardHeader>
          <CardTitle>Répétition</CardTitle>
          <CardDescription>Même calcul, en lecture seule. Dernière : {date(props.rehearsedAt)}</CardDescription>
        </CardHeader>
        <CardContent className="space-y-4">
          {rehearsal && (
            <Lines
              rows={[
                ["Version répétée", props.rehearsalCommit?.slice(0, 7) ?? "inconnue"],
                ["Récaps « Ta saison »", rehearsal.season],
                ["Récaps « Ton vestiaire »", rehearsal.locker],
                ["Comptes sans maillot", rehearsal.empty],
                ["Erreurs", rehearsal.errors],
                ["Durée mesurée, lecture seule", seconds(rehearsal.durationMs)],
                ["Durée estimée du vrai calcul", seconds(rehearsal.estimatedMs)],
                ["Profils d'au moins 5 membres", Object.keys(rehearsal.profiles ?? {}).length],
                ["Maillots les plus ajoutés", `${rehearsal.rankings?.mostAdded ?? 0} lignes`],
                ["Maillots les mieux notés", `${rehearsal.rankings?.topRated ?? 0} lignes`],
                ["Clubs les plus collectionnés", `${rehearsal.rankings?.topClubs ?? 0} lignes`],
                ["Plus fortes cotes", `${rehearsal.rankings?.topValues ?? 0} lignes`],
              ]}
            />
          )}
          <Button
            className="w-full cursor-pointer"
            disabled={running !== null}
            onClick={() => setAsked("rehearse")}
          >
            {running === "rehearse" ? "Répétition en cours…" : "Lancer la répétition"}
          </Button>
        </CardContent>
      </Card>

      <Card>
        <CardHeader>
          <CardTitle>Résultat du calcul</CardTitle>
          <CardDescription>
            {startedAt ? `Lancé : ${date(startedAt)}. Terminé : ${date(props.finishedAt)}` : "Pas encore lancé"}
          </CardDescription>
        </CardHeader>
        {result && (
          <CardContent>
            <Lines
              rows={[
                ["Écrits à ce passage", result.written],
                ["Déjà faits, gardés", result.skipped],
                ["« Ta saison » à ce passage", result.season],
                ["« Ton vestiaire » à ce passage", result.locker],
                ["Comptes sans maillot", result.empty],
                ["Erreurs", result.errors],
                ["Durée", seconds(result.durationMs)],
              ]}
            />
          </CardContent>
        )}
      </Card>

      <AlertDialog open={asked !== null} onOpenChange={(open) => !open && setAsked(null)}>
        {asked && (
          <AlertDialogContent>
            <AlertDialogHeader>
              <AlertDialogTitle>{ACTIONS[asked].title}</AlertDialogTitle>
              <AlertDialogDescription>{ACTIONS[asked].text}</AlertDialogDescription>
            </AlertDialogHeader>
            <AlertDialogFooter>
              <AlertDialogCancel className="cursor-pointer">Annuler</AlertDialogCancel>
              <AlertDialogAction className="cursor-pointer" onClick={() => void send(asked)}>
                {ACTIONS[asked].confirm}
              </AlertDialogAction>
            </AlertDialogFooter>
          </AlertDialogContent>
        )}
      </AlertDialog>
    </div>
  );
}

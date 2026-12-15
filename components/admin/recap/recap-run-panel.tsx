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
import type { ApprovalBlocker } from "@/lib/recap/run-rules";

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

export interface RecapRunPanelProps {
  commit: string | null;
  pricesAt: string | null;
  blockers: ApprovalBlocker[];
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

const BLOCKERS: Record<ApprovalBlocker, string> = {
  ALREADY_STARTED: "Le calcul a déjà été lancé.",
  WINDOW_PASSED: "La fenêtre de 0h00 à 1h00 est passée.",
  DISABLED: "Le calcul est coupé : le rétablir d'abord.",
  NO_REHEARSAL: "Aucune répétition réussie.",
  REHEARSAL_TOO_EARLY: "Répétition trop ancienne : la refaire le 31/12 à partir de 19h.",
  REHEARSAL_ERRORS: "La répétition contient des erreurs.",
  REHEARSAL_TOO_SLOW: "Durée estimée supérieure à 150 s.",
  OTHER_COMMIT: "Le site a été déployé depuis la répétition : la refaire.",
  PRICES_OUTDATED: "Les cotes du 31/12 ne sont pas encore calculées.",
};

const STATUS: Record<string, string> = {
  RUNNING: "En cours",
  DONE: "Terminé",
  FAILED: "Terminé avec des erreurs",
  STOPPED: "Arrêté par l'interrupteur",
};

type Action = "rehearse" | "approve" | "cut" | "restore";

const ACTIONS: Record<Action, { path: string; body?: object; title: string; text: string; confirm: string; done: string }> = {
  rehearse: {
    path: "rehearse",
    title: "Lancer la répétition ?",
    text: "Lecture seule : aucun récap n'est écrit. Une autorisation déjà donnée est retirée.",
    confirm: "Lancer",
    done: "Répétition terminée",
  },
  approve: {
    path: "approve",
    title: "Autoriser le calcul de 0h05 ?",
    text: "Le calcul se lancera seul le 1er janvier à 0h05, une seule fois. Ne plus déployer le site ensuite.",
    confirm: "Autoriser",
    done: "Calcul de 0h05 autorisé",
  },
  cut: {
    path: "disable",
    body: { disabled: true },
    title: "Couper le calcul ?",
    text: "Effet immédiat, même pendant le calcul. Les récaps déjà écrits sont gardés et l'autorisation est retirée.",
    confirm: "Couper",
    done: "Calcul coupé",
  },
  restore: {
    path: "disable",
    body: { disabled: false },
    title: "Rétablir le calcul ?",
    text: "Rien ne se lance. Il faudra autoriser le calcul à nouveau.",
    confirm: "Rétablir",
    done: "Interrupteur rétabli",
  },
};

const DATE = new Intl.DateTimeFormat("fr-FR", { timeZone: "Europe/Paris", dateStyle: "short", timeStyle: "medium" });
const date = (iso: string | null) => (iso ? DATE.format(new Date(iso)) : "jamais");
const seconds = (ms?: number) => (ms === undefined ? "-" : `${(ms / 1000).toFixed(1).replace(".", ",")} s`);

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

export function RecapRunPanel(props: RecapRunPanelProps) {
  const { rehearsal, result, blockers, disabled, approvedAt, startedAt, saved } = props;
  const router = useRouter();
  const [asked, setAsked] = useState<Action | null>(null);
  const [running, setRunning] = useState<Action | null>(null);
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
      if (response.ok) toast.success(done);
      else toast.error((await response.json().catch(() => null))?.error ?? "Erreur serveur");
    } catch {
      toast.error("Connexion perdue : actualiser pour voir l'état réel.");
    } finally {
      setRunning(null);
      refresh();
    }
  }

  const state = props.status
    ? (STATUS[props.status] ?? props.status)
    : disabled
      ? "Coupé : rien ne se lancera"
      : approvedAt
        ? "Autorisé : se lancera le 1er janvier à 0h05"
        : "Non autorisé : rien ne se lancera";

  return (
    <div className="mx-auto max-w-2xl space-y-6">
      <div>
        <h2 className="text-2xl font-bold">Récap 2026</h2>
        <p className="text-muted-foreground">Calcul du 1er janvier 2027 à 0h05, heure de Paris</p>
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
              ["Autorisation", date(approvedAt)],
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
          <CardTitle>1. Répétition</CardTitle>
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
          <CardTitle>2. Autorisation</CardTitle>
          <CardDescription>À donner le 31/12 à partir de 19h, après la répétition</CardDescription>
        </CardHeader>
        <CardContent className="space-y-4">
          {blockers.length > 0 && (
            <ul className="list-disc space-y-1 pl-5 text-sm text-muted-foreground">
              {blockers.map((b) => (
                <li key={b}>{BLOCKERS[b]}</li>
              ))}
            </ul>
          )}
          <Button
            className="w-full cursor-pointer"
            disabled={running !== null || blockers.length > 0 || approvedAt !== null}
            onClick={() => setAsked("approve")}
          >
            {approvedAt ? "Calcul de 0h05 autorisé" : "Autoriser le calcul de 0h05"}
          </Button>
        </CardContent>
      </Card>

      <Card>
        <CardHeader>
          <CardTitle>3. Résultat</CardTitle>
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

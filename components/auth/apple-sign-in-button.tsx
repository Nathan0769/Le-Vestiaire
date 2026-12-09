"use client";

import { Button } from "@/components/ui/button";
import { AppleIcon } from "@/components/icons/Apple-icon";
import { cn } from "@/lib/utils";

interface AppleSignInButtonProps {
  label: string;
  onClick: () => void;
  className?: string;
}

/**
 * Bouton « Continuer avec Apple » au style imposé par Apple (comme l'app iOS) :
 * noir en mode clair, blanc en mode sombre.
 */
export function AppleSignInButton({ label, onClick, className }: AppleSignInButtonProps) {
  return (
    <Button
      type="button"
      onClick={onClick}
      className={cn(
        "w-full cursor-pointer bg-black text-white hover:bg-black/85 dark:bg-white dark:text-black dark:hover:bg-white/85",
        className
      )}
    >
      <AppleIcon className="size-4" />
      {label}
    </Button>
  );
}

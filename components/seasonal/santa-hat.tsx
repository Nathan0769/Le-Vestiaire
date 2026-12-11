import Image from "next/image";
import { cn } from "@/lib/utils";

/**
 * Bonnet de Noël posé sur une lettre ou un avatar (décembre).
 * Dessin freesvg.org, domaine public (CC0).
 */
export function SantaHat({ className }: { className?: string }) {
  return (
    <Image
      src="/seasonal/bonnet.svg"
      alt=""
      aria-hidden
      width={410}
      height={285}
      // Le reset des images (max-width: 100%) le réduirait à la largeur de la lettre.
      className={cn("pointer-events-none absolute h-auto max-w-none select-none", className)}
    />
  );
}

"use client";

import { useRef, useState, type KeyboardEvent } from "react";
import Image from "next/image";
import { ChevronLeft, ChevronRight } from "lucide-react";
import { useTranslations } from "next-intl";
import type { JerseyPhotosProps } from "@/components/feed/post-card-jersey";
import { cn } from "@/lib/utils";

const ARROW_CLASS =
  "absolute top-1/2 -translate-y-1/2 hidden md:flex h-9 w-9 items-center justify-center rounded-full bg-black/70 text-white opacity-0 transition-opacity cursor-pointer hover:bg-black/90 group-hover/photos:opacity-100";

/**
 * Photos d'un maillot dans le feed : défilement natif (scroll-snap), un tap ouvre
 * le maillot. Importé seulement par PostCard, pour ne pas alourdir la homepage.
 */
export function PostPhotoCarousel({ photos, title, onOpen }: JerseyPhotosProps) {
  const t = useTranslations("Feed.post");
  const scrollerRef = useRef<HTMLDivElement>(null);
  const [index, setIndex] = useState(0);

  const goTo = (next: number) => {
    const scroller = scrollerRef.current;
    if (!scroller || next < 0 || next >= photos.length) return;
    scroller.scrollTo({ left: next * scroller.clientWidth });
  };

  const onScroll = () => {
    const scroller = scrollerRef.current;
    if (!scroller || scroller.clientWidth === 0) return;
    setIndex(Math.round(scroller.scrollLeft / scroller.clientWidth));
  };

  const onKeyDown = (event: KeyboardEvent) => {
    const step = event.key === "ArrowRight" ? 1 : event.key === "ArrowLeft" ? -1 : 0;
    if (step === 0) return;
    event.preventDefault();
    const next = index + step;
    if (next < 0 || next >= photos.length) return;
    // Le focus suit la photo affichée : Entrée ouvre le maillot depuis n'importe laquelle.
    (scrollerRef.current?.children[next] as HTMLElement | undefined)?.focus({ preventScroll: true });
    goTo(next);
  };

  return (
    <div className="group/photos relative">
      <div
        ref={scrollerRef}
        onScroll={onScroll}
        onKeyDown={onKeyDown}
        tabIndex={-1}
        className="flex snap-x snap-mandatory overflow-x-auto overscroll-x-contain motion-safe:scroll-smooth [scrollbar-width:none] [&::-webkit-scrollbar]:hidden"
      >
        {photos.map((src, i) => (
          <button
            key={i}
            type="button"
            onClick={onOpen}
            tabIndex={i === index ? 0 : -1}
            aria-label={`${title}, ${t("photoPosition", { current: i + 1, total: photos.length })}`}
            className="relative aspect-square w-full shrink-0 snap-center snap-always overflow-hidden bg-muted/40 cursor-pointer group focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-ring"
          >
            <Image
              src={src}
              alt=""
              fill
              unoptimized
              className="object-contain p-3 transition-transform group-hover:scale-105"
              sizes="(max-width: 768px) 100vw, 512px"
            />
          </button>
        ))}
      </div>

      {index > 0 && (
        <button
          type="button"
          tabIndex={-1}
          aria-label={t("photoPrevious")}
          onClick={() => goTo(index - 1)}
          className={cn(ARROW_CLASS, "left-3")}
        >
          <ChevronLeft className="h-5 w-5" />
        </button>
      )}
      {index < photos.length - 1 && (
        <button
          type="button"
          tabIndex={-1}
          aria-label={t("photoNext")}
          onClick={() => goTo(index + 1)}
          className={cn(ARROW_CLASS, "right-3")}
        >
          <ChevronRight className="h-5 w-5" />
        </button>
      )}

      <div
        aria-hidden
        className="pointer-events-none absolute bottom-3 left-1/2 flex -translate-x-1/2 gap-1.5 rounded-full bg-black/40 px-2.5 py-1.5"
      >
        {photos.map((_, i) => (
          <span
            key={i}
            className={cn("h-1.5 w-1.5 rounded-full transition-colors", i === index ? "bg-white" : "bg-white/50")}
          />
        ))}
      </div>
    </div>
  );
}

"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import Image from "next/image";
import Link from "next/link";
import { LuArrowDown, LuArrowUpRight, LuX } from "react-icons/lu";
import type { CellarWine } from "@/lib/cellar-scene";
import { useCan3D, useCellarScene } from "@/components/useCellarScene";

export type CellarHeroCopy = {
  welcomeLabel: string;
  welcome: string;
  welcomeAccent: string;
  photo: string;
  enter: string;
  pickHint: string;
  outroTitle: string;
  outroAccent: string;
  outroText: string;
  cta: string;
  close: string;
};

export type CellarHeroWine = CellarWine & {
  regiao?: string;
  tipo?: string;
  ano?: number;
  preco?: string;
};

type Phase = "start" | "walking" | "end";

export default function CellarHero({ wines, copy }: { wines: CellarHeroWine[]; copy: CellarHeroCopy }) {
  const sectionRef = useRef<HTMLElement>(null);
  const canvasRef = useRef<HTMLCanvasElement>(null);
  // Sem WebGL ou com movimento reduzido fica a fotografia original.
  const use3D = useCan3D(true);
  const [phase, setPhase] = useState<Phase>("start");
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const onPick = useCallback((id: string) => setSelectedId(id), []);
  const { handle, status } = useCellarScene(canvasRef, use3D, "walk", wines, onPick);
  const active = use3D && status !== "unsupported";
  const selected = wines.find((wine) => wine.id === selectedId);

  useEffect(() => {
    const section = sectionRef.current;
    if (!active || !section) return;
    let raf = 0;
    const update = () => {
      raf = 0;
      const rect = section.getBoundingClientRect();
      const travel = Math.max(1, rect.height - window.innerHeight);
      const progress = Math.min(1, Math.max(0, -rect.top / travel));
      section.style.setProperty("--walk", progress.toFixed(4));
      handle.current?.setProgress(progress);
      setPhase(progress < 0.05 ? "start" : progress > 0.82 ? "end" : "walking");
    };
    const schedule = () => {
      if (!raf) raf = requestAnimationFrame(update);
    };
    const onPointer = (event: PointerEvent) => {
      if (event.pointerType !== "mouse") return;
      handle.current?.setPointer(
        (event.clientX / window.innerWidth) * 2 - 1,
        -((event.clientY / window.innerHeight) * 2 - 1),
      );
    };
    update();
    window.addEventListener("scroll", schedule, { passive: true });
    window.addEventListener("resize", schedule);
    window.addEventListener("pointermove", onPointer, { passive: true });
    return () => {
      cancelAnimationFrame(raf);
      window.removeEventListener("scroll", schedule);
      window.removeEventListener("resize", schedule);
      window.removeEventListener("pointermove", onPointer);
    };
  }, [active, status, handle]);

  return (
    <section
      ref={sectionRef}
      className={`cellar-walk${active ? " is-3d" : ""}${status === "ready" ? " is-ready" : ""}`}
      data-phase={phase}
      aria-labelledby="cellar-title"
    >
      <div className="cellar-walk-sticky">
        <div className="cellar-visual">
          <Image
            src="/images/oxala/garrafeira-2026.png"
            alt={copy.photo}
            fill
            priority
            sizes="(max-width: 760px) 1100px, calc(100vw - 64px)"
            className="cellar-hero-image"
          />
          {active && <canvas ref={canvasRef} className="cellar-canvas" aria-hidden="true" />}

          <div className="cellar-welcome" inert={active && phase !== "start"}>
            <p className="cellar-welcome-label">{copy.welcomeLabel}</p>
            <h1 id="cellar-title">
              <span>{copy.welcome}</span>
              <em>{copy.welcomeAccent}</em>
            </h1>
            {active ? (
              <span className="cellar-welcome-cue" aria-hidden="true">
                {copy.enter}
                <LuArrowDown />
              </span>
            ) : (
              <Link href="/vinhos" className="pill-link">
                <span>{copy.cta}</span>
                <span className="pill-link-icon">
                  <LuArrowUpRight aria-hidden />
                </span>
              </Link>
            )}
          </div>

          {active && (
            <div className="cellar-outro" inert={phase !== "end"} aria-hidden={phase !== "end"}>
              <h2>
                {copy.outroTitle}
                <em>{copy.outroAccent}</em>
              </h2>
              <p>{copy.outroText}</p>
              <Link href="/vinhos" className="pill-link">
                <span>{copy.cta}</span>
                <span className="pill-link-icon">
                  <LuArrowUpRight aria-hidden />
                </span>
              </Link>
            </div>
          )}

          {selected && (
            <div className="cellar-pick-card" role="dialog" aria-label={selected.name}>
              <button type="button" className="cellar-pick-close" onClick={() => setSelectedId(null)} aria-label={copy.close}>
                <LuX aria-hidden />
              </button>
              <p className="cellar-pick-eyebrow">{[selected.regiao, selected.tipo].filter(Boolean).join(" · ")}</p>
              <h2>{selected.name}</h2>
              <div className="cellar-pick-meta">
                <span>{selected.ano}</span>
                {selected.preco && <strong>{selected.preco}</strong>}
              </div>
              <Link href="/vinhos" className="cellar-pick-link">
                {copy.cta}
                <LuArrowUpRight aria-hidden />
              </Link>
            </div>
          )}

          {active && (
            <div className="cellar-visual-bottom">
              <span className="cellar-photo-caption">
                <span className="cellar-caption-dot" aria-hidden="true" />
                {phase === "start" ? copy.enter : copy.pickHint}
              </span>
              <span className="cellar-walk-meter" aria-hidden="true">
                <span />
              </span>
              <span className="cellar-location">
                OXALÁ <span aria-hidden="true">/</span> OVAR, PORTUGAL
              </span>
            </div>
          )}
        </div>
      </div>
    </section>
  );
}

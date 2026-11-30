"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { LuArrowUpRight, LuChevronLeft, LuChevronRight } from "react-icons/lu";
import { useCellarScene } from "@/components/useCellarScene";
import type { Vinho } from "@/types/vinho";

export type CellarExplorerLabels = {
  title: string;
  loading: string;
  unsupported: string;
  hint: string;
  previous: string;
  next: string;
  details: string;
};

type Props = {
  wines: Vinho[];
  visible: Vinho[];
  labels: CellarExplorerLabels;
  price: (value: number) => string;
  onOpen: (wine: Vinho) => void;
};

export default function CellarExplorer({ wines, visible, labels, price, onOpen }: Props) {
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const [currentId, setCurrentId] = useState<string | null>(visible[0]?._id ?? null);
  const sceneWines = useMemo(
    () => wines.map((wine) => ({ id: wine._id, name: wine.nome, imageUrl: wine.imagemUrl })),
    [wines],
  );
  const index = visible.findIndex((wine) => wine._id === currentId);
  const current = index >= 0 ? visible[index] : visible[0];

  const onPick = useCallback(
    (id: string) => {
      if (id === current?._id) {
        const wine = visible.find((item) => item._id === id);
        if (wine) onOpen(wine);
      } else setCurrentId(id);
    },
    [current, visible, onOpen],
  );
  const { handle, status } = useCellarScene(canvasRef, true, "explore", sceneWines, onPick);

  useEffect(() => {
    handle.current?.setHighlight(visible.length === wines.length ? null : visible.map((wine) => wine._id));
    handle.current?.focus(current?._id ?? null);
  }, [handle, status, visible, wines.length, current]);

  const step = (delta: number) => {
    if (!visible.length) return;
    const from = index >= 0 ? index : 0;
    setCurrentId(visible[(from + delta + visible.length) % visible.length]._id);
  };

  return (
    <div
      className="cellar-explorer"
      role="group"
      aria-roledescription={labels.title}
      aria-label={labels.hint}
      tabIndex={0}
      data-status={status}
      onKeyDown={(event) => {
        if (event.key === "ArrowRight") step(1);
        else if (event.key === "ArrowLeft") step(-1);
        else if (event.key === "Enter" && event.target === event.currentTarget && current) onOpen(current);
        else return;
        event.preventDefault();
      }}
      onPointerMove={(event) => {
        if (event.pointerType !== "mouse") return;
        const rect = event.currentTarget.getBoundingClientRect();
        handle.current?.setPointer(
          ((event.clientX - rect.left) / rect.width) * 2 - 1,
          -(((event.clientY - rect.top) / rect.height) * 2 - 1),
        );
      }}
    >
      <canvas ref={canvasRef} className="cellar-explorer-canvas" aria-hidden="true" />
      {status !== "ready" && (
        <p className="cellar-explorer-status">{status === "unsupported" ? labels.unsupported : labels.loading}</p>
      )}
      <p className="cellar-explorer-hint" aria-hidden="true">{labels.hint}</p>
      {current && (
        <div className="cellar-explorer-hud">
          <button type="button" className="cellar-explorer-nav" onClick={() => step(-1)} aria-label={labels.previous}>
            <LuChevronLeft aria-hidden />
          </button>
          <div className="cellar-explorer-card" aria-live="polite">
            <p className="eyebrow">
              {[current.regiao, current.tipo].filter(Boolean).join(" · ")}
              <span>
                {index + 1} / {visible.length}
              </span>
            </p>
            <h2>{current.nome}</h2>
            <div className="cellar-explorer-meta">
              <span>{[current.ano, current.volumeMl ? `${current.volumeMl} ml` : null].filter(Boolean).join(" · ")}</span>
              {typeof current.preco === "number" && <strong>{price(current.preco)}</strong>}
            </div>
            <button type="button" className="cellar-explorer-open" onClick={() => onOpen(current)}>
              {labels.details}
              <LuArrowUpRight aria-hidden />
            </button>
          </div>
          <button type="button" className="cellar-explorer-nav" onClick={() => step(1)} aria-label={labels.next}>
            <LuChevronRight aria-hidden />
          </button>
        </div>
      )}
    </div>
  );
}

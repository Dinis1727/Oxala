"use client";

import { useEffect, useRef, useState, useSyncExternalStore, type RefObject } from "react";
import type { CellarSceneHandle, CellarSceneOptions, CellarWine } from "@/lib/cellar-scene";

export type CellarStatus = "idle" | "loading" | "ready" | "unsupported";

let webglSupport: boolean | undefined;
export function supportsCellar3D() {
  if (typeof window === "undefined") return false;
  if (webglSupport === undefined) {
    try {
      const canvas = document.createElement("canvas");
      webglSupport = Boolean(canvas.getContext("webgl2") || canvas.getContext("webgl"));
    } catch {
      webglSupport = false;
    }
  }
  return webglSupport;
}

const noSubscription = () => () => {};
/** No servidor é sempre false; no browser diz se a vista 3D pode ser usada. */
export function useCan3D(respectReducedMotion: boolean) {
  return useSyncExternalStore(
    noSubscription,
    () => supportsCellar3D() && !(respectReducedMotion && prefersReducedMotion()),
    () => false,
  );
}

export const prefersReducedMotion = () =>
  typeof window !== "undefined" && window.matchMedia("(prefers-reduced-motion: reduce)").matches;

const isLowPower = () =>
  window.matchMedia("(max-width: 760px), (pointer: coarse)").matches ||
  (navigator.hardwareConcurrency || 8) <= 4;

/** Carrega o three.js só quando é preciso e liga a cena ao canvas. */
export function useCellarScene(
  canvasRef: RefObject<HTMLCanvasElement | null>,
  enabled: boolean,
  mode: CellarSceneOptions["mode"],
  wines: CellarWine[],
  onPick?: (id: string) => void,
) {
  const handle = useRef<CellarSceneHandle | null>(null);
  const pickRef = useRef(onPick);
  const [status, setStatus] = useState<CellarStatus>("idle");
  const winesKey = wines.map((wine) => wine.id).join("|");

  useEffect(() => {
    pickRef.current = onPick;
  }, [onPick]);

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!enabled || !canvas) return;
    let cancelled = false;
    let scene: CellarSceneHandle | null = null;
    let visibility: IntersectionObserver | null = null;
    setStatus("loading");
    import("@/lib/cellar-scene")
      .then(({ createCellarScene }) => {
        if (cancelled) return;
        scene = createCellarScene(canvas, {
          mode,
          wines,
          lowPower: isLowPower(),
          reducedMotion: prefersReducedMotion(),
          onPick: pickRef.current ? (id) => pickRef.current?.(id) : undefined,
        });
        handle.current = scene;
        visibility = new IntersectionObserver(([entry]) => scene?.setRunning(entry.isIntersecting));
        visibility.observe(canvas);
        setStatus("ready");
      })
      .catch(() => !cancelled && setStatus("unsupported"));
    return () => {
      cancelled = true;
      visibility?.disconnect();
      scene?.dispose();
      handle.current = null;
    };
    // A cena só é refeita quando muda a lista de vinhos.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [enabled, mode, winesKey, canvasRef]);

  return { handle, status };
}

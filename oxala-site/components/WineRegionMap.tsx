"use client";

import { useState } from "react";

/*
 * Mapa estilizado das regiões vinícolas de Portugal (contornos aproximados, não cartográficos).
 * Coordenadas em longitude/latitude, projetadas para o SVG.
 */
type LonLat = [number, number];

const project = ([lon, lat]: LonLat): [number, number] => [(lon + 9.65) * 77, (42.25 - lat) * 100];
const toPath = (points: LonLat[]) =>
  points
    .map((point, index) => {
      const [x, y] = project(point);
      return `${index ? "L" : "M"}${x.toFixed(1)} ${y.toFixed(1)}`;
    })
    .join(" ") + " Z";
const centroid = (points: LonLat[]) => {
  const [x, y] = points.map(project).reduce(([ax, ay], [px, py]) => [ax + px, ay + py], [0, 0]);
  return [x / points.length, y / points.length] as const;
};

// O nome tem de coincidir com o campo "regiao" dos vinhos no Sanity.
const MAINLAND: { name: string; label?: string; points: LonLat[] }[] = [
  { name: "Minho", label: "Vinho Verde", points: [[-8.87, 41.87], [-8.64, 42.03], [-8.26, 42.15], [-7.9, 41.88], [-7.95, 41.45], [-8.05, 41.1], [-8.6, 40.95], [-8.68, 41.15], [-8.83, 41.69]] },
  { name: "Trás-os-Montes", points: [[-7.9, 41.88], [-7.47, 41.93], [-6.75, 41.98], [-6.27, 41.5], [-6.55, 41.3], [-7.4, 41.4], [-7.95, 41.45]] },
  { name: "Douro", points: [[-7.95, 41.45], [-7.4, 41.4], [-6.55, 41.3], [-6.9, 41.03], [-7.4, 40.95], [-7.95, 41.0], [-8.05, 41.1]] },
  { name: "Távora-Varosa", label: "Távora", points: [[-7.95, 41.0], [-7.4, 40.95], [-7.45, 40.8], [-7.9, 40.82]] },
  { name: "Beira Interior", points: [[-7.4, 40.95], [-6.9, 41.03], [-6.93, 40.6], [-7.0, 40.2], [-7.02, 39.67], [-7.55, 39.65], [-7.75, 40.0], [-7.6, 40.45], [-7.45, 40.8]] },
  { name: "Dão", points: [[-7.9, 40.82], [-7.45, 40.8], [-7.6, 40.45], [-7.75, 40.0], [-8.1, 40.25], [-8.2, 40.6]] },
  { name: "Bairrada", points: [[-8.6, 40.95], [-8.05, 41.1], [-7.95, 41.0], [-7.9, 40.82], [-8.2, 40.6], [-8.1, 40.25], [-8.4, 40.15], [-8.88, 40.15], [-8.75, 40.64], [-8.65, 40.95]] },
  { name: "Lisboa", points: [[-8.88, 40.15], [-9.07, 39.6], [-9.38, 39.36], [-9.5, 38.78], [-9.42, 38.69], [-9.1, 38.7], [-8.95, 38.95], [-8.85, 39.45], [-8.6, 39.9], [-8.4, 40.15]] },
  { name: "Tejo", points: [[-8.4, 40.15], [-8.1, 40.25], [-7.75, 40.0], [-7.55, 39.65], [-7.85, 39.45], [-8.1, 39.05], [-8.6, 38.85], [-8.95, 38.95], [-8.85, 39.45], [-8.6, 39.9]] },
  { name: "Península de Setúbal", label: "Setúbal", points: [[-9.1, 38.7], [-8.95, 38.95], [-8.6, 38.85], [-8.55, 38.5], [-8.8, 38.45], [-9.21, 38.42], [-9.25, 38.66]] },
  { name: "Alentejo", points: [[-8.6, 38.85], [-8.1, 39.05], [-7.85, 39.45], [-7.55, 39.65], [-7.02, 39.67], [-7.3, 39.45], [-7.0, 39.0], [-7.1, 38.75], [-7.25, 38.4], [-6.93, 38.15], [-7.45, 37.75], [-7.45, 37.35], [-8.0, 37.3], [-8.7, 37.4], [-8.8, 37.45], [-8.87, 37.95], [-8.8, 38.45], [-8.55, 38.5]] },
  { name: "Algarve", points: [[-8.8, 37.45], [-8.7, 37.4], [-8.0, 37.3], [-7.45, 37.35], [-7.42, 37.18], [-7.93, 37.0], [-8.99, 37.02], [-8.92, 37.3]] },
];

// Ilhas em caixas à parte, como é habitual nos mapas de Portugal.
const ISLANDS = [
  { name: "Madeira", box: [208, 392], shapes: [[[0.16, 0.5], [0.3, 0.36], [0.62, 0.34], [0.84, 0.46], [0.7, 0.62], [0.34, 0.64]], [[0.78, 0.14], [0.86, 0.12], [0.88, 0.2], [0.8, 0.22]]] },
  { name: "Açores", box: [208, 460], shapes: [[[0.08, 0.24], [0.14, 0.2], [0.17, 0.28], [0.1, 0.31]], [[0.34, 0.36], [0.46, 0.3], [0.54, 0.38], [0.4, 0.44]], [[0.5, 0.5], [0.62, 0.46], [0.66, 0.54], [0.54, 0.58]], [[0.62, 0.34], [0.72, 0.3], [0.74, 0.36]], [[0.72, 0.66], [0.9, 0.62], [0.92, 0.72], [0.76, 0.74]]] },
] as const;
const BOX_W = 80;
const BOX_H = 58;

type Props = {
  counts: Record<string, number>;
  selected: string;
  onSelect: (region: string) => void;
  labels: { title: string; hint: string; all: string; wines: (n: number) => string };
};

export default function WineRegionMap({ counts, selected, onSelect, labels }: Props) {
  const [hovered, setHovered] = useState<string | null>(null);
  const focus = hovered ?? (selected !== "__all" ? selected : null);

  const regionProps = (name: string) => {
    const count = counts[name] || 0;
    const isSelected = selected === name;
    return {
      role: "button",
      tabIndex: count ? 0 : -1,
      "aria-pressed": isSelected,
      "aria-disabled": !count,
      "aria-label": `${name}: ${labels.wines(count)}`,
      className: `wine-region${count ? " has-wines" : ""}${isSelected ? " is-selected" : ""}`,
      onClick: () => count && onSelect(isSelected ? "__all" : name),
      onKeyDown: (event: React.KeyboardEvent) => {
        if (!count || (event.key !== "Enter" && event.key !== " ")) return;
        event.preventDefault();
        onSelect(isSelected ? "__all" : name);
      },
      onPointerEnter: () => setHovered(name),
      onPointerLeave: () => setHovered(null),
      onFocus: () => setHovered(name),
      onBlur: () => setHovered(null),
    };
  };

  return (
    <div className="wine-map">
      <div className="wine-map-head">
        <p className="eyebrow">{labels.title}</p>
        <p className="wine-map-focus" aria-live="polite">
          {focus ? (
            <>
              <strong>{focus === "Minho" ? "Vinho Verde" : focus}</strong>
              <span>{labels.wines(counts[focus] || 0)}</span>
            </>
          ) : (
            <span>{labels.hint}</span>
          )}
        </p>
      </div>
      <svg viewBox="-4 -6 300 532" className="wine-map-svg" aria-label={labels.title}>
        {MAINLAND.map((region) => {
          const [cx, cy] = centroid(region.points);
          const count = counts[region.name] || 0;
          return (
            <g key={region.name} {...regionProps(region.name)}>
              <path d={toPath(region.points)} />
              <text x={cx} y={cy} textAnchor="middle" dominantBaseline="middle">
                {region.label ?? region.name}
              </text>
              {count > 0 && (
                <g className="wine-region-badge" transform={`translate(${cx} ${cy + 13})`}>
                  <circle r="8" />
                  <text textAnchor="middle" dominantBaseline="central">{count}</text>
                </g>
              )}
            </g>
          );
        })}
        {ISLANDS.map((island) => {
          const [bx, by] = island.box;
          const count = counts[island.name] || 0;
          return (
            <g key={island.name} {...regionProps(island.name)}>
              <rect className="wine-map-inset" x={bx} y={by} width={BOX_W} height={BOX_H} rx="8" />
              {island.shapes.map((shape, index) => (
                <path
                  key={index}
                  d={
                    shape.map(([sx, sy], i) => `${i ? "L" : "M"}${(bx + sx * BOX_W).toFixed(1)} ${(by + sy * BOX_H).toFixed(1)}`).join(" ") + " Z"
                  }
                />
              ))}
              <text x={bx + 6} y={by + BOX_H - 7} className="wine-map-inset-label">
                {island.name}
                {count > 0 ? ` · ${count}` : ""}
              </text>
            </g>
          );
        })}
      </svg>
      {selected !== "__all" && (
        <button type="button" className="wine-map-reset" onClick={() => onSelect("__all")}>
          {labels.all}
        </button>
      )}
    </div>
  );
}

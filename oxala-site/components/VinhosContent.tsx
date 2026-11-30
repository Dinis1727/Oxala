"use client";

import { useId, useMemo, useState } from "react";
import Image from "next/image";
import {
  LuArrowUpRight,
  LuBox,
  LuLayoutGrid,
  LuMap,
  LuListFilter,
  LuSearch,
  LuWine,
  LuX,
} from "react-icons/lu";
import { useLanguage } from "@/contexts/LanguageContext";
import { languageLocales } from "@/lib/i18n";
import { designCopy } from "@/lib/design-copy";
import { Vinho } from "@/types/vinho";
import FilterModal from "@/components/FilterModal";
import Dialog from "@/components/Dialog";
import CellarExplorer, { type CellarExplorerLabels } from "@/components/CellarExplorer";
import { useCan3D } from "@/components/useCellarScene";
import WineRegionMap from "@/components/WineRegionMap";

const mapLabels: Record<string, { map: string; title: string; hint: string; all: string; one: string; many: string; none: string }> = {
  pt: { map: "Mapa", title: "Escolha pela região", hint: "Toque numa região do mapa", all: "Ver todas as regiões", one: "vinho", many: "vinhos", none: "Sem vinhos na carta" },
  en: { map: "Map", title: "Choose by region", hint: "Tap a region on the map", all: "Show all regions", one: "wine", many: "wines", none: "No wines on the list" },
  fr: { map: "Carte", title: "Choisir par région", hint: "Touchez une région sur la carte", all: "Voir toutes les régions", one: "vin", many: "vins", none: "Aucun vin à la carte" },
  es: { map: "Mapa", title: "Elija por región", hint: "Toque una región del mapa", all: "Ver todas las regiones", one: "vino", many: "vinos", none: "Sin vinos en la carta" },
};

const cellarLabels: Record<string, CellarExplorerLabels & { grid: string; cellar: string; view: string }> = {
  pt: { view: "Vista", grid: "Grelha", cellar: "Garrafeira 3D", title: "Garrafeira 3D", loading: "A abrir a garrafeira…", unsupported: "Este navegador não suporta a vista 3D.", hint: "Clique numa garrafa ou use as setas ← →", previous: "Vinho anterior", next: "Vinho seguinte", details: "Ver detalhes" },
  en: { view: "View", grid: "Grid", cellar: "3D cellar", title: "3D cellar", loading: "Opening the cellar…", unsupported: "This browser does not support the 3D view.", hint: "Click a bottle or use the ← → keys", previous: "Previous wine", next: "Next wine", details: "View details" },
  fr: { view: "Affichage", grid: "Grille", cellar: "Cave 3D", title: "Cave 3D", loading: "Ouverture de la cave…", unsupported: "Ce navigateur ne prend pas en charge la vue 3D.", hint: "Cliquez sur une bouteille ou utilisez les flèches ← →", previous: "Vin précédent", next: "Vin suivant", details: "Voir les détails" },
  es: { view: "Vista", grid: "Cuadrícula", cellar: "Bodega 3D", title: "Bodega 3D", loading: "Abriendo la bodega…", unsupported: "Este navegador no admite la vista 3D.", hint: "Haga clic en una botella o use las flechas ← →", previous: "Vino anterior", next: "Vino siguiente", details: "Ver detalles" },
};

const normalize = (text: string) =>
  text
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase();
const unique = (values: (string | undefined)[]) =>
  [...new Set(values.filter((value): value is string => Boolean(value)))].sort(
    (a, b) => a.localeCompare(b),
  );

export default function VinhosContent({ vinhos }: { vinhos: Vinho[] }) {
  const { language, translations } = useLanguage();
  const t = translations.vinhos;
  const copy = designCopy[language];
  const titleId = useId();
  const [selected, setSelected] = useState<Vinho | null>(null);
  const [type, setType] = useState("__all");
  const [region, setRegion] = useState("__all");
  const [year, setYear] = useState("__all");
  const [search, setSearch] = useState("");
  const [showFilters, setShowFilters] = useState(false);
  const [view, setView] = useState<"grid" | "map" | "cellar">("grid");
  const mapText = mapLabels[language] ?? mapLabels.pt;
  const can3D = useCan3D(false);
  const cellarText = cellarLabels[language] ?? cellarLabels.pt;
  const types = useMemo(() => unique(vinhos.map((v) => v.tipo)), [vinhos]);
  const regions = useMemo(() => unique(vinhos.map((v) => v.regiao)), [vinhos]);
  const years = useMemo(
    () =>
      unique(vinhos.map((v) => (v.ano ? String(v.ano) : undefined))).sort(
        (a, b) => Number(b) - Number(a),
      ),
    [vinhos],
  );
  const filtered = useMemo(() => {
    const q = normalize(search.trim());
    return vinhos.filter(
      (v) =>
        (type === "__all" || v.tipo === type) &&
        (region === "__all" || v.regiao === region) &&
        (year === "__all" || String(v.ano) === year) &&
        (!q ||
          normalize(
            [v.nome, v.regiao, v.tipo, v.ano, v.volumeMl, v.teorAlcoolico].join(
              " ",
            ),
          ).includes(q)),
    );
  }, [vinhos, type, region, year, search]);
  // Contagem por região com os restantes filtros aplicados, para o mapa.
  const regionCounts = useMemo(() => {
    const q = normalize(search.trim());
    const counts: Record<string, number> = {};
    for (const v of vinhos) {
      if (!v.regiao) continue;
      if (type !== "__all" && v.tipo !== type) continue;
      if (year !== "__all" && String(v.ano) !== year) continue;
      if (q && !normalize([v.nome, v.regiao, v.tipo, v.ano].join(" ")).includes(q)) continue;
      counts[v.regiao] = (counts[v.regiao] || 0) + 1;
    }
    return counts;
  }, [vinhos, type, year, search]);
  const count = [type, region, year].filter(
    (value) => value !== "__all",
  ).length;
  const clear = () => {
    setType("__all");
    setRegion("__all");
    setYear("__all");
  };
  const price = (value: number) =>
    new Intl.NumberFormat(languageLocales[language], {
      style: "currency",
      currency: "EUR",
    }).format(value);
  const volume = (value: number) =>
    t.bottleSizes.find((item) => item.value === value)?.label ||
    `${new Intl.NumberFormat(languageLocales[language]).format(value)} ml`;

  return (
    <section className="catalog-shell site-width wine-catalog">
      <div className="catalog-intro">
        <p className="eyebrow">{t.introTag}</p>
        <h1>
          {t.title}
          <span className="gold-period">.</span>
        </h1>
        <p>{copy.wineDescription}</p>
      </div>
      <div className="wine-toolbar">
        <label className="wine-search">
          <LuSearch aria-hidden />
          <span className="sr-only">{t.searchLabel}</span>
          <input
            type="search"
            value={search}
            placeholder={t.searchPlaceholder}
            onChange={(event) => setSearch(event.target.value)}
          />
        </label>
        <button
          type="button"
          className="filter-trigger"
          onClick={() => setShowFilters(true)}
        >
          <LuListFilter aria-hidden />
          {t.filters.title}
          {count > 0 && <span>{count}</span>}
        </button>
        {vinhos.length > 0 && (
          <div className="wine-view-toggle" role="group" aria-label={cellarText.view}>
            <button type="button" aria-pressed={view === "grid"} onClick={() => setView("grid")}>
              <LuLayoutGrid aria-hidden />
              <span>{cellarText.grid}</span>
            </button>
            <button type="button" aria-pressed={view === "map"} onClick={() => setView("map")}>
              <LuMap aria-hidden />
              <span>{mapText.map}</span>
            </button>
            {can3D && (
              <button type="button" aria-pressed={view === "cellar"} onClick={() => setView("cellar")}>
                <LuBox aria-hidden />
                <span>{cellarText.cellar}</span>
              </button>
            )}
          </div>
        )}
      </div>
      <div className="wine-results">
        <p aria-live="polite">
          {filtered.length} {copy.results}
        </p>
        {(search || count > 0) && (
          <button
            type="button"
            onClick={() => {
              clear();
              setSearch("");
            }}
          >
            {copy.reset}
            <LuX aria-hidden />
          </button>
        )}
      </div>
      {view === "cellar" && filtered.length ? (
        <CellarExplorer wines={vinhos} visible={filtered} labels={cellarText} price={price} onOpen={setSelected} />
      ) : (
        <div className={view === "map" ? "wine-map-layout" : undefined}>
          {view === "map" && (
            <WineRegionMap
              counts={regionCounts}
              selected={region}
              onSelect={setRegion}
              labels={{
                title: mapText.title,
                hint: mapText.hint,
                all: mapText.all,
                wines: (n) => (n ? `${n} ${n === 1 ? mapText.one : mapText.many}` : mapText.none),
              }}
            />
          )}
      {filtered.length ? (
        <div className="wine-grid">
          {filtered.map((wine) => (
            <button
              type="button"
              key={wine._id}
              className="wine-card"
              onClick={() => setSelected(wine)}
              aria-label={`${copy.details}: ${wine.nome}`}
            >
              <div className={`wine-image${wine.imagemUrl ? "" : " wine-image-placeholder"}`}>
                {wine.imagemUrl ? (
                  <Image
                    src={wine.imagemUrl}
                    alt=""
                    fill
                    sizes="(min-width: 1101px) 247px, (min-width: 761px) 30vw, (min-width: 380px) calc((100vw - 58px) / 2), 270px"
                  />
                ) : (
                  <LuWine aria-hidden />
                )}
                <span className="wine-detail-arrow">
                  <LuArrowUpRight aria-hidden />
                </span>
              </div>
              <div className="wine-card-copy">
                <p className="eyebrow">{wine.regiao || wine.tipo}</p>
                <h2>{wine.nome}</h2>
                <div className="wine-card-meta">
                  <span>
                    {[wine.tipo, wine.ano].filter(Boolean).join(" · ")}
                  </span>
                  {typeof wine.preco === "number" && (
                    <strong>{price(wine.preco)}</strong>
                  )}
                </div>
              </div>
            </button>
          ))}
        </div>
      ) : (
        <div className="wine-empty">
          <LuWine aria-hidden />
          <p>{vinhos.length ? copy.noResults : t.emptyState}</p>
        </div>
      )}
        </div>
      )}

      <Dialog
        open={Boolean(selected)}
        onClose={() => setSelected(null)}
        titleId={titleId}
        closeLabel={t.closeLabel}
        className="wine-dialog"
      >
        {selected && (
          <>
            <div className="wine-dialog-image">
              {selected.imagemUrl ? (
                <Image
                  src={selected.imagemUrl}
                  alt={selected.nome}
                  fill
                  sizes="(min-width: 700px) 380px, 100vw"
                />
              ) : (
                <LuWine aria-hidden />
              )}
            </div>
            <div className="wine-dialog-copy">
              <p className="eyebrow">{selected.regiao || t.introTag}</p>
              <h2 id={titleId}>{selected.nome}</h2>
              <dl>
                {selected.tipo && (
                  <div>
                    <dt>{t.typeLabel}</dt>
                    <dd>{selected.tipo}</dd>
                  </div>
                )}
                {selected.ano && (
                  <div>
                    <dt>{t.yearLabel}</dt>
                    <dd>{selected.ano}</dd>
                  </div>
                )}
                {typeof selected.volumeMl === "number" && (
                  <div>
                    <dt>{t.bottleSizeLabel}</dt>
                    <dd>{volume(selected.volumeMl)}</dd>
                  </div>
                )}
                {typeof selected.teorAlcoolico === "number" && (
                  <div>
                    <dt>{t.alcoholContentLabel}</dt>
                    <dd>
                      {new Intl.NumberFormat(languageLocales[language]).format(
                        selected.teorAlcoolico,
                      )}{" "}
                      %
                    </dd>
                  </div>
                )}
                {typeof selected.preco === "number" && (
                  <div className="wine-dialog-price">
                    <dt>{t.priceLabel}</dt>
                    <dd>{price(selected.preco)}</dd>
                  </div>
                )}
              </dl>
            </div>
          </>
        )}
      </Dialog>
      <FilterModal
        isOpen={showFilters}
        onClose={() => setShowFilters(false)}
        typeValue={type}
        onTypeChange={setType}
        typeOptions={["__all", ...types]}
        regionValue={region}
        onRegionChange={setRegion}
        regionOptions={["__all", ...regions]}
        yearValue={year}
        onYearChange={setYear}
        yearOptions={["__all", ...years]}
        labels={{
          filtersTitle: t.filters.title,
          refineTitle: t.filters.refine,
          typeLabel: t.filters.type,
          regionLabel: t.filters.region,
          yearLabel: t.yearLabel,
          allTypeLabel: t.filters.allType,
          allRegionLabel: t.filters.allRegion,
          allYearLabel: t.filters.allYear,
          closeLabel: t.closeLabel,
          applyLabel: t.filters.apply,
          clearLabel: t.filters.clear,
        }}
        onClearFilters={clear}
      />
    </section>
  );
}

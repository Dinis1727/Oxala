import * as THREE from "three";
import { EffectComposer } from "three/examples/jsm/postprocessing/EffectComposer.js";
import { RenderPass } from "three/examples/jsm/postprocessing/RenderPass.js";
import { UnrealBloomPass } from "three/examples/jsm/postprocessing/UnrealBloomPass.js";
import { OutputPass } from "three/examples/jsm/postprocessing/OutputPass.js";
import { RoomEnvironment } from "three/examples/jsm/environments/RoomEnvironment.js";

/*
 * Garrafeira do Oxalá em 3D: túnel com prateleiras de madeira, teto em arco
 * facetado, fitas de luz no chão e milhares de garrafas instanciadas.
 * Os vinhos do Sanity ficam em nichos iluminados com o rótulo real.
 */

export type CellarWine = { id: string; name: string; imageUrl?: string };

export interface CellarSceneOptions {
  mode: "walk" | "explore";
  wines: CellarWine[];
  lowPower: boolean;
  reducedMotion: boolean;
  onPick?: (id: string) => void;
}

export interface CellarSceneHandle {
  /** Modo "walk": 0 = à porta, 1 = fundo do túnel. */
  setProgress(progress: number): void;
  /** Posição do rato normalizada (-1..1), para um leve parallax. */
  setPointer(x: number, y: number): void;
  /** Modo "explore": aproxima a câmara do nicho do vinho (null = entrada). */
  focus(id: string | null): void;
  /** Vinhos visíveis com os filtros atuais (null = todos). */
  setHighlight(ids: string[] | null): void;
  setRunning(running: boolean): void;
  dispose(): void;
}

const HALF_W = 1.55;
const WALL_H = 2.45;
const DEPTH = 0.32;
const BAY = 1.1;
const SHELVES = 8;
const SHELF_GAP = 0.29;
const NICHE_ROW = 4;
// Presuntos só no início da garrafeira, do lado direito.
const HAM_BAYS = 2;
// Começa um vão à frente da câmara para os presuntos ficarem logo à vista.
const HAM_FIRST = 1;
const BOTTLE_R = 0.037;
const BOTTLE_LEN = 0.3;
const shelfY = (k: number) => 0.06 + k * SHELF_GAP;

function random(seed: number) {
  let a = seed;
  return () => {
    a |= 0;
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

function canvasTexture(
  width: number,
  height: number,
  draw: (ctx: CanvasRenderingContext2D, w: number, h: number) => void,
) {
  const canvas = document.createElement("canvas");
  canvas.width = width;
  canvas.height = height;
  draw(canvas.getContext("2d")!, width, height);
  const texture = new THREE.CanvasTexture(canvas);
  texture.colorSpace = THREE.SRGBColorSpace;
  texture.anisotropy = 8;
  return texture;
}

function bottleProfile() {
  const p: [number, number][] = [
    [0, 0],
    [0.033, 0],
    [0.037, 0.007],
    [0.037, 0.19],
    [0.033, 0.215],
    [0.021, 0.236],
    [0.0155, 0.256],
    [0.0155, 0.289],
    [0.0175, 0.292],
    [0.0175, BOTTLE_LEN],
    [0, BOTTLE_LEN],
  ];
  return p.map(([x, y]) => new THREE.Vector2(x, y));
}

/** Arco facetado do teto, das paredes até ao topo. */
function archPoints(segments: number) {
  const rx = HALF_W + 0.06;
  const ry = 1.0;
  const cy = WALL_H + 0.1;
  const points: THREE.Vector2[] = [];
  for (let i = 0; i <= segments; i++) {
    const a = Math.PI - (i / segments) * Math.PI;
    points.push(new THREE.Vector2(Math.cos(a) * rx, cy + Math.sin(a) * ry));
  }
  return points;
}

function tunnelProfile(arch: THREE.Vector2[]) {
  const shape = new THREE.Shape();
  shape.moveTo(-HALF_W - 0.06, 0);
  arch.forEach((p) => shape.lineTo(p.x, p.y));
  shape.lineTo(HALF_W + 0.06, 0);
  shape.lineTo(-HALF_W - 0.06, 0);
  return shape;
}

export function createCellarScene(
  canvas: HTMLCanvasElement,
  options: CellarSceneOptions,
): CellarSceneHandle {
  const { wines, lowPower, reducedMotion, mode } = options;
  const rand = random(20261130);
  const disposables: { dispose(): void }[] = [];
  const track = <T extends { dispose(): void }>(item: T) => {
    disposables.push(item);
    return item;
  };

  const renderer = new THREE.WebGLRenderer({
    canvas,
    antialias: !lowPower,
    powerPreference: "high-performance",
  });
  renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, lowPower ? 1.25 : 1.75));
  renderer.outputColorSpace = THREE.SRGBColorSpace;
  renderer.toneMapping = THREE.ACESFilmicToneMapping;
  renderer.toneMappingExposure = 1.18;

  const scene = new THREE.Scene();
  const fogColor = new THREE.Color("#0d0906");
  scene.background = fogColor;
  scene.fog = new THREE.Fog(fogColor, 7, lowPower ? 24 : 30);

  const pmrem = new THREE.PMREMGenerator(renderer);
  const envTexture = track(pmrem.fromScene(new RoomEnvironment(), 0.04).texture);
  pmrem.dispose();
  scene.environment = envTexture;
  scene.environmentIntensity = 0.22;

  const camera = new THREE.PerspectiveCamera(52, 1, 0.05, 60);

  // Nichos: um vinho a cada duas baías, alternando paredes.
  const nicheBays = new Map<string, number>();
  const niches = wines.map((wine, index) => {
    const side = index % 2 === 0 ? -1 : 1;
    // À direita, os primeiros metros são dos presuntos; os nichos começam depois.
    const bay = (side > 0 ? HAM_FIRST + HAM_BAYS + 1 : 2) + Math.floor(index / 2) * 2;
    nicheBays.set(`${side}:${bay}`, index);
    return { wine, side, bay, z: -(bay + 0.5) * BAY };
  });
  const bays = Math.max(lowPower ? 26 : 34, (niches.at(-1)?.bay ?? 0) + 8);
  const length = bays * BAY;
  // Presuntos pendurados na parede direita, como na garrafeira real (baías ímpares, nunca nichos).
  const hamBays = new Set<number>();
  for (let j = HAM_FIRST; j < HAM_FIRST + HAM_BAYS; j++) hamBays.add(j);
  // A secção dos presuntos é um vão único, sem prateleiras nem garrafas.
  const isHamBay = (side: number, j: number) => side > 0 && hamBays.has(j);

  /* ---------- Materiais ---------- */
  // Nogueira com veio, gerada em canvas para não depender de ficheiros externos.
  const woodTexture = track(
    canvasTexture(256, 1024, (ctx, w, h) => {
      ctx.fillStyle = "#6a4128";
      ctx.fillRect(0, 0, w, h);
      for (let i = 0; i < 140; i++) {
        const x = rand() * w;
        ctx.strokeStyle =
          rand() > 0.5 ? `rgba(40,20,10,${0.08 + rand() * 0.18})` : `rgba(190,130,80,${0.05 + rand() * 0.1})`;
        ctx.lineWidth = 0.6 + rand() * 2.4;
        ctx.beginPath();
        ctx.moveTo(x, 0);
        for (let y = 0; y <= h; y += 32) ctx.lineTo(x + Math.sin(y * 0.01 + i) * (2 + rand() * 4), y);
        ctx.stroke();
      }
    }),
  );
  woodTexture.wrapS = woodTexture.wrapT = THREE.RepeatWrapping;
  const wood = track(
    // Reflexo do ambiente baixo: em ângulos rasantes (teto) a madeira ficava cinzenta.
    new THREE.MeshStandardMaterial({ map: woodTexture, color: "#8a5f42", roughness: 0.72, metalness: 0, envMapIntensity: 0.12 }),
  );
  const darkWood = track(
    new THREE.MeshStandardMaterial({ color: "#140c07", roughness: 0.9 }),
  );
  const glass = track(
    lowPower
      ? new THREE.MeshStandardMaterial({ color: "#ffffff", roughness: 0.16, metalness: 0.25 })
      : new THREE.MeshPhysicalMaterial({
          color: "#ffffff",
          roughness: 0.14,
          metalness: 0.15,
          clearcoat: 1,
          clearcoatRoughness: 0.06,
        }),
  );
  const foil = track(
    new THREE.MeshStandardMaterial({ color: "#ffffff", roughness: 0.35, metalness: 0.55 }),
  );
  const led = track(new THREE.MeshBasicMaterial({ color: new THREE.Color(2.4, 1.6, 0.85), toneMapped: false }));

  /* ---------- Chão ---------- */
  const floorTexture = track(
    canvasTexture(512, 1024, (ctx, w, h) => {
      const planks = 6;
      for (let i = 0; i < planks; i++) {
        let y = 0;
        while (y < h) {
          const len = 220 + rand() * 520;
          const tone = 70 + rand() * 26;
          ctx.fillStyle = `rgb(${tone + 34}, ${tone}, ${tone - 26})`;
          ctx.fillRect((i * w) / planks, y, w / planks - 2, len - 2);
          ctx.globalAlpha = 0.07;
          for (let g = 0; g < 14; g++) {
            ctx.fillStyle = rand() > 0.5 ? "#2a160a" : "#c79a6a";
            ctx.fillRect((i * w) / planks + rand() * (w / planks), y, 1.4, len);
          }
          ctx.globalAlpha = 1;
          y += len;
        }
      }
    }),
  );
  floorTexture.wrapS = floorTexture.wrapT = THREE.RepeatWrapping;
  floorTexture.repeat.set(2, (length + 8) / 2.2);
  const floor = new THREE.Mesh(
    track(new THREE.PlaneGeometry(HALF_W * 2, length + 8)),
    track(new THREE.MeshStandardMaterial({ map: floorTexture, roughness: 0.42, metalness: 0.02 })),
  );
  floor.rotation.x = -Math.PI / 2;
  floor.position.set(0, 0, -length / 2 + 4);
  scene.add(floor);

  // Brilho da fita de luz junto ao rodapé, pintado no chão.
  const glowTexture = track(
    canvasTexture(64, 4, (ctx, w) => {
      const g = ctx.createLinearGradient(0, 0, w, 0);
      g.addColorStop(0, "rgba(255,196,120,0.85)");
      g.addColorStop(0.25, "rgba(255,170,90,0.28)");
      g.addColorStop(1, "rgba(255,160,80,0)");
      ctx.fillStyle = g;
      ctx.fillRect(0, 0, w, 4);
    }),
  );
  const glowMaterial = track(
    new THREE.MeshBasicMaterial({
      map: glowTexture,
      transparent: true,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
    }),
  );
  for (const side of [-1, 1]) {
    const glow = new THREE.Mesh(track(new THREE.PlaneGeometry(0.75, length)), glowMaterial);
    glow.rotation.x = -Math.PI / 2;
    if (side > 0) glow.rotation.z = Math.PI;
    glow.position.set(side * (HALF_W - 0.375), 0.003, -length / 2);
    scene.add(glow);
    const strip = new THREE.Mesh(track(new THREE.BoxGeometry(0.018, 0.012, length)), led);
    strip.position.set(side * (HALF_W - 0.01), 0.006, -length / 2);
    scene.add(strip);
  }

  /* ---------- Estantes ---------- */
  for (const side of [-1, 1]) {
    const back = new THREE.Mesh(track(new THREE.PlaneGeometry(length, WALL_H + 0.1)), darkWood);
    back.rotation.y = side < 0 ? Math.PI / 2 : -Math.PI / 2;
    back.position.set(side * (HALF_W + DEPTH), (WALL_H + 0.1) / 2, -length / 2);
    scene.add(back);

    const cornice = new THREE.Mesh(track(new THREE.BoxGeometry(0.16, 0.12, length)), wood);
    cornice.position.set(side * (HALF_W + 0.02), WALL_H + 0.04, -length / 2);
    scene.add(cornice);
    const topStrip = new THREE.Mesh(track(new THREE.BoxGeometry(0.02, 0.012, length)), led);
    topStrip.position.set(side * (HALF_W - 0.065), WALL_H - 0.025, -length / 2);
    scene.add(topStrip);
  }

  const uprightGeo = track(new THREE.BoxGeometry(DEPTH + 0.02, WALL_H, 0.045));
  const uprights = new THREE.InstancedMesh(uprightGeo, wood, (bays + 1) * 2);
  const boardGeo = track(new THREE.BoxGeometry(DEPTH, 0.024, BAY - 0.045));
  const boards = new THREE.InstancedMesh(boardGeo, wood, bays * 2 * (SHELVES + 1));
  const m = new THREE.Matrix4();
  const s = new THREE.Vector3(1, 1, 1);
  const v = new THREE.Vector3();
  let u = 0;
  let b = 0;
  for (const side of [-1, 1]) {
    for (let j = 0; j <= bays; j++) {
      if (side > 0 && j > HAM_FIRST && j < HAM_FIRST + HAM_BAYS) continue;
      uprights.setMatrixAt(u++, m.makeTranslation(side * (HALF_W + DEPTH / 2), WALL_H / 2, -j * BAY));
    }
    for (let j = 0; j < bays; j++) {
      const isNiche = nicheBays.has(`${side}:${j}`);
      for (let k = 0; k <= SHELVES; k++) {
        if (isNiche && k === NICHE_ROW + 1) continue;
        if (isHamBay(side, j) && k < SHELVES) continue;
        boards.setMatrixAt(
          b++,
          m.makeTranslation(side * (HALF_W + DEPTH / 2), shelfY(k), -(j + 0.5) * BAY),
        );
      }
    }
  }
  boards.count = b;
  uprights.count = u;
  scene.add(uprights, boards);
  track(uprights);
  track(boards);

  /* ---------- Garrafas deitadas ---------- */
  const bottleGeo = track(new THREE.LatheGeometry(bottleProfile(), lowPower ? 7 : 10));
  bottleGeo.rotateZ(-Math.PI / 2); // eixo da garrafa passa a ser +x
  const capsuleGeo = track(new THREE.CylinderGeometry(0.0182, 0.0182, 0.07, 8));
  capsuleGeo.rotateZ(-Math.PI / 2);

  const layers = lowPower ? 2 : 3;
  const perRow = Math.floor((BAY - 0.07) / (BOTTLE_R * 2.15));
  const maxBottles = 2 * bays * SHELVES * layers * perRow;
  const bottles = new THREE.InstancedMesh(bottleGeo, glass, maxBottles);
  const capsules = new THREE.InstancedMesh(capsuleGeo, foil, maxBottles);
  const glassTones = ["#0d140d", "#18110a", "#070707", "#1d2a17", "#2a180b", "#0f1712"].map(
    (c) => new THREE.Color(c),
  );
  const foilTones = ["#9b1d1d", "#c9a35c", "#d8762b", "#ece5d6", "#1d2c4c", "#6b1430", "#b8b8b8"].map(
    (c) => new THREE.Color(c),
  );
  // Rótulos: anel de papel no corpo de cada garrafa (paredes e teto).
  const labelRingGeo = track(
    new THREE.CylinderGeometry(BOTTLE_R + 0.0009, BOTTLE_R + 0.0009, 0.085, lowPower ? 7 : 10, 1, true),
  );
  labelRingGeo.rotateZ(-Math.PI / 2);
  labelRingGeo.translate(0.098, 0, 0);
  const labelPaper = track(new THREE.MeshStandardMaterial({ color: "#ffffff", roughness: 0.75 }));
  const labelTones = ["#efe7d6", "#f6f2ea", "#d9c7a0", "#1c1a18", "#7d1f24", "#e8dcc0", "#c9a35c"].map(
    (c) => new THREE.Color(c),
  );
  const labels = new THREE.InstancedMesh(labelRingGeo, labelPaper, maxBottles + 40000);
  let lb = 0;
  const turn = new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(0, 1, 0), Math.PI);
  const none = new THREE.Quaternion();
  let n = 0;
  let c = 0;
  for (const side of [-1, 1]) {
    for (let j = 0; j < bays; j++) {
      const isNiche = nicheBays.has(`${side}:${j}`);
      for (let k = 0; k < SHELVES; k++) {
        if (isNiche && (k === NICHE_ROW || k === NICHE_ROW + 1)) continue;
        if (isHamBay(side, j)) continue;
        const neckOut = rand() < 0.42;
        const capsuleTone = foilTones[Math.floor(rand() * foilTones.length)];
        const neckDir = neckOut ? -side : side;
        const x = neckOut ? side * (HALF_W + 0.012 + BOTTLE_LEN) : side * (HALF_W + 0.018);
        const fullness = rand() < 0.08 ? 0.45 : 1;
        for (let l = 0; l < layers; l++) {
          const count = perRow - (l % 2);
          for (let i = 0; i < count; i++) {
            if (rand() > fullness) continue;
            const z = -j * BAY - 0.045 - BOTTLE_R - (l % 2) * BOTTLE_R - i * BOTTLE_R * 2.15;
            const y = shelfY(k) + 0.012 + BOTTLE_R + l * BOTTLE_R * 1.75;
            v.set(x, y, z);
            m.compose(v, neckDir > 0 ? none : turn, s);
            bottles.setMatrixAt(n, m);
            bottles.setColorAt(n, glassTones[Math.floor(rand() * glassTones.length)]);
            labels.setMatrixAt(lb, m);
            labels.setColorAt(lb, labelTones[Math.floor(rand() * labelTones.length)]);
            lb++;
            n++;
            if (neckOut) {
              v.set(x + neckDir * 0.268, y, z);
              m.compose(v, none, s);
              capsules.setMatrixAt(c, m);
              capsules.setColorAt(c, capsuleTone);
              c++;
            }
          }
        }
      }
    }
  }
  bottles.count = n;
  capsules.count = c;
  scene.add(bottles, capsules);
  track(bottles);
  track(capsules);

  /* ---------- Presuntos ---------- */
  // Vão próprio à direita, logo à entrada: 6 presuntos seguidos em sacos de veludo vermelho,
  // pendurados em ganchos num varão, como na garrafeira real. Sem prateleiras nem garrafas.
  const hamStart = -HAM_FIRST * BAY;
  const hamEnd = -(HAM_FIRST + HAM_BAYS) * BAY;
  const hamLength = hamStart - hamEnd;
  const hamMidZ = (hamStart + hamEnd) / 2;
  const alcoveBack = new THREE.Mesh(track(new THREE.PlaneGeometry(hamLength, WALL_H)), wood);
  alcoveBack.rotation.y = -Math.PI / 2;
  alcoveBack.position.set(HALF_W + DEPTH - 0.004, WALL_H / 2, hamMidZ);
  scene.add(alcoveBack);
  const PLINTH_H = 0.9;
  const plinth = new THREE.Mesh(track(new THREE.BoxGeometry(DEPTH + 0.02, PLINTH_H, hamLength - 0.05)), wood);
  plinth.position.set(HALF_W + DEPTH / 2, PLINTH_H / 2, hamMidZ);
  scene.add(plinth);
  const plinthTop = new THREE.Mesh(track(new THREE.BoxGeometry(DEPTH + 0.05, 0.03, hamLength - 0.04)), wood);
  plinthTop.position.set(HALF_W + DEPTH / 2 - 0.015, PLINTH_H + 0.015, hamMidZ);
  scene.add(plinthTop);

  const HAM_LEN = 1.0;
  const hamOutline = new THREE.CatmullRomCurve3(
    [
      // Saco cheio em baixo, a estreitar devagar até à cinta; acima dela o pano franze até ao atilho.
      [0.0, 0.0], [0.075, 0.012], [0.128, 0.055], [0.154, 0.13], [0.162, 0.23], [0.157, 0.35],
      [0.143, 0.48], [0.124, 0.61], [0.106, 0.72], [0.096, 0.79], [0.082, 0.85], [0.06, 0.9],
      [0.048, 0.935], [0.058, 0.96], [0.04, 0.985], [0.0, 1.0],
    ].map(([x, y]) => new THREE.Vector3(x, y * HAM_LEN, 0)),
  );
  const hamGeo = track(
    new THREE.LatheGeometry(
      hamOutline.getPoints(lowPower ? 30 : 60).map((p) => new THREE.Vector2(Math.max(0, p.x), p.y)),
      lowPower ? 20 : 44,
    ),
  );
  const BAND_T = 0.77;
  {
    // Pano descaído com pregas verticais, franzido no atilho; achatado contra a parede.
    const pos = hamGeo.attributes.position;
    const pt = new THREE.Vector3();
    for (let i = 0; i < pos.count; i++) {
      pt.fromBufferAttribute(pos, i);
      const t = Math.min(1, Math.max(0, pt.y / HAM_LEN));
      const angle = Math.atan2(pt.z, pt.x);
      const nearBand = Math.max(0, 1 - Math.abs(t - BAND_T) / 0.06);
      let k = 1;
      // Pregas largas que descaem em diagonal, mais umas rugas finas e irregulares.
      k += 0.075 * Math.sin(angle * 6 + t * 5 + Math.sin(t * 9) * 0.8) * (1 - t * 0.5) * (1 - nearBand);
      k += 0.03 * Math.sin(angle * 15 - t * 13) * (1 - nearBand);
      k += 0.02 * Math.sin(angle * 31 + t * 27) * (1 - nearBand) * t;
      k += 0.06 * Math.max(0, -Math.cos(angle)) * Math.sin(Math.PI * Math.min(1, t * 1.4)); // perna mais cheia à frente
      // Franzido irregular acima da cinta, com o pano dobrado sobre o atilho.
      if (t > 0.83) {
        const gather = (t - 0.83) / 0.17;
        k += gather * (0.22 * Math.sin(angle * 9 + t * 7) + 0.12 * Math.sin(angle * 4 - 1.3));
      }
      // O fundo do saco cai mais de um lado, como o pano com o peso da perna.
      if (t < 0.25) pt.y -= 0.06 * Math.pow(1 - t / 0.25, 2) * (0.5 + 0.5 * Math.cos(angle - 2.2));
      pt.x *= k * 0.78;
      pt.z *= k;
      pos.setXYZ(i, pt.x, pt.y, pt.z);
    }
    hamGeo.computeVertexNormals();
  }
  const velvetNoise = track(
    canvasTexture(128, 128, (ctx, w, h) => {
      ctx.fillStyle = "#808080";
      ctx.fillRect(0, 0, w, h);
      for (let i = 0; i < 1400; i++) {
        const g = 100 + Math.floor(rand() * 60);
        ctx.fillStyle = `rgb(${g},${g},${g})`;
        ctx.fillRect(rand() * w, rand() * h, 1, 1 + rand() * 3);
      }
    }),
  );
  velvetNoise.colorSpace = THREE.NoColorSpace;
  velvetNoise.wrapS = velvetNoise.wrapT = THREE.RepeatWrapping;
  velvetNoise.repeat.set(10, 12);
  const hamCloth = track(
    lowPower
      ? new THREE.MeshStandardMaterial({ color: "#8c0d17", roughness: 0.95, bumpMap: velvetNoise, bumpScale: 0.5 })
      : new THREE.MeshPhysicalMaterial({
          color: "#7a0a13",
          roughness: 1,
          sheen: 0.85,
          sheenColor: new THREE.Color("#c8323a"),
          sheenRoughness: 0.5,
          bumpMap: velvetNoise,
          bumpScale: 0.5,
          envMapIntensity: 0.1,
        }),
  );
  // Cinta de papel à volta do saco, com selo vermelho (sem marca).
  const bandTexture = track(
    canvasTexture(512, 64, (ctx, w, h) => {
      ctx.fillStyle = "#efe6d2";
      ctx.fillRect(0, 0, w, h);
      ctx.fillStyle = "#b9a37a";
      ctx.fillRect(0, 5, w, 3);
      ctx.fillRect(0, h - 8, w, 3);
      for (let x = 64; x < w; x += 170) {
        ctx.fillStyle = "#c0161f";
        ctx.beginPath();
        ctx.ellipse(x, h / 2, 46, 15, 0, 0, Math.PI * 2);
        ctx.fill();
        ctx.fillStyle = "#f6e9d2";
        ctx.fillRect(x - 28, h / 2 - 2, 56, 4);
      }
    }),
  );
  bandTexture.wrapS = THREE.RepeatWrapping;
  const bandR = 0.1;
  const bandGeo = track(new THREE.CylinderGeometry(bandR * 0.97, bandR * 1.04, 0.085, lowPower ? 20 : 40, 1, true));
  bandGeo.scale(0.78 * 1.04, 1, 1.04);
  bandGeo.translate(0, BAND_T * HAM_LEN, 0);
  const bandMat = track(new THREE.MeshStandardMaterial({ map: bandTexture, roughness: 0.55, side: THREE.DoubleSide }));
  const cordGeo = track(new THREE.CylinderGeometry(0.004, 0.004, 1, 5));
  const twine = track(new THREE.MeshStandardMaterial({ color: "#c9b48a", roughness: 0.95 }));
  const hookGeo = track(new THREE.TorusGeometry(0.02, 0.0035, 6, 16, Math.PI * 1.5));
  const railMat = track(new THREE.MeshStandardMaterial({ color: "#5a4632", metalness: 0.8, roughness: 0.35 }));
  const railY = WALL_H - 0.07;
  const hangX = HALF_W + DEPTH / 2;
  const rail = new THREE.Mesh(track(new THREE.CylinderGeometry(0.011, 0.011, hamLength - 0.08, 10)), railMat);
  rail.rotation.x = Math.PI / 2;
  rail.position.set(hangX, railY, hamMidZ);
  scene.add(rail);

  const hamCount = 6;
  const hams = new THREE.InstancedMesh(hamGeo, hamCloth, hamCount);
  const bands = new THREE.InstancedMesh(bandGeo, bandMat, hamCount);
  const cords = new THREE.InstancedMesh(cordGeo, twine, hamCount);
  const hooks = new THREE.InstancedMesh(hookGeo, railMat, hamCount);
  const hamQ = new THREE.Quaternion();
  const hamEuler = new THREE.Euler();
  const hamScale = new THREE.Vector3();
  const unit = new THREE.Quaternion();
  const spacing = (hamLength - 0.36) / (hamCount - 1);
  for (let h = 0; h < hamCount; h++) {
    const size = 0.94 + rand() * 0.12;
    const drop = 0.05 + rand() * 0.04;
    const z = hamStart - 0.18 - h * spacing + (rand() - 0.5) * 0.03;
    const top = railY - 0.025 - drop;
    hamEuler.set((rand() - 0.5) * 0.05, (rand() - 0.5) * 0.35, (rand() - 0.5) * 0.06);
    hamQ.setFromEuler(hamEuler);
    hamScale.set(size, size, size);
    m.compose(v.set(hangX, top - HAM_LEN * size, z), hamQ, hamScale);
    hams.setMatrixAt(h, m);
    bands.setMatrixAt(h, m);
    m.compose(v.set(hangX, railY - 0.025 - drop / 2, z), unit, hamScale.set(1, drop, 1));
    cords.setMatrixAt(h, m);
    m.compose(v.set(hangX, railY - 0.008, z), new THREE.Quaternion().setFromEuler(new THREE.Euler(0, Math.PI / 2, Math.PI * 0.75)), hamScale.set(1, 1, 1));
    hooks.setMatrixAt(h, m);
  }
  for (const mesh of [hams, bands, cords, hooks]) {
    scene.add(mesh);
    track(mesh);
  }

  /* ---------- Teto em arco com garrafeiras reais ---------- */
  // Cada faceta do arco é uma fila de caixas de madeira com garrafas deitadas ao longo do túnel.
  const CUBBY = 0.5;
  const RECESS = 0.16;
  const cubbies = Math.floor(length / CUBBY);
  const arch = archPoints(6);
  const ceilingBack = track(
    new THREE.MeshStandardMaterial({
      // A mesma nogueira das prateleiras; o reflexo do ambiente deixava-a cinzenta.
      map: woodTexture,
      color: "#8a5f42",
      roughness: 0.75,
      envMapIntensity: 0.05,
      emissiveMap: woodTexture,
      emissive: new THREE.Color("#7a4520"),
      emissiveIntensity: 0.55,
      side: THREE.DoubleSide,
    }),
  );
  const facets = arch.slice(0, -1).map((a, i) => {
    const d = arch[i + 1];
    const t = new THREE.Vector2().subVectors(d, a);
    const width = t.length();
    t.normalize();
    const inward = new THREE.Vector2(-t.y, t.x);
    const mid = new THREE.Vector2().addVectors(a, d).multiplyScalar(0.5);
    if (inward.dot(new THREE.Vector2(0, WALL_H + 0.1).sub(mid)) < 0) inward.negate();
    return { a, d, t, width, inward, mid };
  });
  const ribGeo = track(new THREE.BoxGeometry(1, RECESS, 0.03));
  const ceilingRibs = new THREE.InstancedMesh(ribGeo, wood, facets.length * (cubbies + 1));
  const perCubby = facets.map((f) => Math.floor((f.width - 0.05) / (BOTTLE_R * 2.12)));
  const ceilingCount = cubbies * perCubby.reduce((sum, value) => sum + value, 0);
  const ceilingBottles = new THREE.InstancedMesh(bottleGeo, glass, ceilingCount);
  let r = 0;
  let cb = 0;
  const xAxis = new THREE.Vector3();
  const yAxis = new THREE.Vector3();
  const zAxis = new THREE.Vector3();
  for (const [fi, f] of facets.entries()) {
    const t3 = new THREE.Vector3(f.t.x, f.t.y, 0);
    const n3 = new THREE.Vector3(f.inward.x, f.inward.y, 0);
    // Fundo das caixas, recuado para dentro do teto.
    const back = new THREE.BufferGeometry();
    const o = f.inward.clone().multiplyScalar(-RECESS);
    back.setAttribute(
      "position",
      new THREE.Float32BufferAttribute(
        [f.a.x + o.x, f.a.y + o.y, 0, f.d.x + o.x, f.d.y + o.y, 0, f.d.x + o.x, f.d.y + o.y, -length, f.a.x + o.x, f.a.y + o.y, -length],
        3,
      ),
    );
    back.setAttribute("uv", new THREE.Float32BufferAttribute([0, 0, 1, 0, 1, length / 1.2, 0, length / 1.2], 2));
    back.setIndex([0, 1, 2, 0, 2, 3]);
    back.computeVertexNormals();
    scene.add(new THREE.Mesh(track(back), ceilingBack));
    // Divisórias de madeira entre caixas.
    for (let ci = 0; ci <= cubbies; ci++) {
      m.makeBasis(t3, n3, zAxis.set(0, 0, 1));
      m.scale(new THREE.Vector3(f.width + 0.02, 1, 1));
      m.setPosition(f.mid.x - f.inward.x * RECESS * 0.5, f.mid.y - f.inward.y * RECESS * 0.5, -ci * CUBBY);
      ceilingRibs.setMatrixAt(r++, m);
    }
    // Garrafas deitadas ao longo do túnel, lado a lado na largura da faceta.
    for (let ci = 0; ci < cubbies; ci++) {
      const neck = rand() < 0.5 ? 1 : -1;
      const zc = -(ci + 0.5) * CUBBY;
      for (let i = 0; i < perCubby[fi]; i++) {
        const s = 0.03 + BOTTLE_R + i * BOTTLE_R * 2.12;
        const px = f.a.x + f.t.x * s - f.inward.x * (BOTTLE_R + 0.045);
        const py = f.a.y + f.t.y * s - f.inward.y * (BOTTLE_R + 0.045);
        xAxis.set(0, 0, neck);
        yAxis.copy(n3);
        zAxis.crossVectors(xAxis, yAxis);
        m.makeBasis(xAxis, yAxis, zAxis);
        m.setPosition(px, py, zc - neck * (BOTTLE_LEN / 2));
        ceilingBottles.setMatrixAt(cb, m);
        ceilingBottles.setColorAt(cb, glassTones[Math.floor(rand() * glassTones.length)]);
        labels.setMatrixAt(lb, m);
        labels.setColorAt(lb, labelTones[Math.floor(rand() * labelTones.length)]);
        lb++;
        cb++;
      }
    }
    if (fi > 0) {
      const rib = new THREE.Mesh(track(new THREE.BoxGeometry(0.08, 0.08, length)), wood);
      rib.position.set(f.a.x, f.a.y - 0.01, -length / 2);
      scene.add(rib);
    }
  }
  ceilingRibs.count = r;
  ceilingBottles.count = cb;
  labels.count = lb;
  scene.add(ceilingRibs, ceilingBottles, labels);
  track(ceilingRibs);
  track(ceilingBottles);
  track(labels);

  /* ---------- Entrada e fundo ---------- */
  const profile = tunnelProfile(arch);

  const endTexture = track(
    canvasTexture(1024, 1024, (ctx, w, h) => {
      const g = ctx.createLinearGradient(0, 0, 0, h);
      g.addColorStop(0, "#2b1a0e");
      g.addColorStop(1, "#4a2d17");
      ctx.fillStyle = g;
      ctx.fillRect(0, 0, w, h);
      const glow = ctx.createRadialGradient(w / 2, h * 0.62, 20, w / 2, h * 0.62, w * 0.42);
      glow.addColorStop(0, "rgba(255,206,140,0.75)");
      glow.addColorStop(1, "rgba(255,206,140,0)");
      ctx.fillStyle = glow;
      ctx.fillRect(0, 0, w, h);
      ctx.fillStyle = "#d9b877";
      ctx.font = "400 86px Georgia, serif";
      ctx.textAlign = "center";
      ctx.letterSpacing = "28px";
      ctx.fillText("OXALÁ", w / 2 + 14, h * 0.3);
      ctx.font = "400 22px Georgia, serif";
      ctx.letterSpacing = "12px";
      ctx.fillText("GARRAFEIRA", w / 2 + 6, h * 0.36);
    }),
  );
  const shapeMin = -HALF_W - 0.06;
  const shapeW = (HALF_W + 0.06) * 2;
  const shapeH = WALL_H + 1.15;
  endTexture.repeat.set(1 / shapeW, 1 / shapeH);
  endTexture.offset.set(-shapeMin / shapeW, 0);
  const end = new THREE.Mesh(
    track(new THREE.ShapeGeometry(profile)),
    track(new THREE.MeshBasicMaterial({ map: endTexture })),
  );
  end.position.z = -length;
  scene.add(end);

  // O relógio ao fundo, como na garrafeira real.
  const clockTexture = track(
    canvasTexture(512, 512, (ctx, w) => {
      const r = w / 2;
      ctx.fillStyle = "#efe6d2";
      ctx.beginPath();
      ctx.arc(r, r, r - 4, 0, Math.PI * 2);
      ctx.fill();
      ctx.strokeStyle = "#6b5233";
      ctx.lineWidth = 10;
      ctx.stroke();
      ctx.fillStyle = "#2b2116";
      ctx.font = "400 40px Georgia, serif";
      ctx.textAlign = "center";
      ctx.textBaseline = "middle";
      const numerals = ["XII", "I", "II", "III", "IIII", "V", "VI", "VII", "VIII", "IX", "X", "XI"];
      numerals.forEach((label, i) => {
        const a = (i / 12) * Math.PI * 2 - Math.PI / 2;
        ctx.fillText(label, r + Math.cos(a) * r * 0.76, r + Math.sin(a) * r * 0.76);
      });
      ctx.lineCap = "round";
      ctx.lineWidth = 9;
      ctx.beginPath();
      ctx.moveTo(r, r);
      ctx.lineTo(r + r * 0.32, r - r * 0.28);
      ctx.stroke();
      ctx.lineWidth = 5;
      ctx.beginPath();
      ctx.moveTo(r, r);
      ctx.lineTo(r - r * 0.1, r - r * 0.58);
      ctx.stroke();
    }),
  );
  const clock = new THREE.Mesh(
    track(new THREE.CylinderGeometry(0.34, 0.34, 0.06, 48)),
    [
      track(new THREE.MeshStandardMaterial({ color: "#7a5a35", metalness: 0.7, roughness: 0.4 })),
      track(new THREE.MeshStandardMaterial({ map: clockTexture, roughness: 0.6 })),
      track(new THREE.MeshStandardMaterial({ color: "#7a5a35" })),
    ],
  );
  clock.rotation.x = Math.PI / 2;
  clock.position.set(0, 0.62, -length + 1.2);
  scene.add(clock);
  for (const sx of [-0.18, 0.18]) {
    const leg = new THREE.Mesh(track(new THREE.CylinderGeometry(0.012, 0.012, 0.3, 6)), wood);
    leg.position.set(sx, 0.15, -length + 1.2);
    scene.add(leg);
  }

  /* ---------- Nichos com os vinhos ---------- */
  const nicheGlowTexture = track(
    canvasTexture(256, 256, (ctx, w, h) => {
      const g = ctx.createRadialGradient(w / 2, h * 0.55, 8, w / 2, h * 0.55, w * 0.62);
      g.addColorStop(0, "#ffe3b0");
      g.addColorStop(0.45, "#c9893f");
      g.addColorStop(1, "#2a160a");
      ctx.fillStyle = g;
      ctx.fillRect(0, 0, w, h);
    }),
  );
  const featuredGeo = track(new THREE.LatheGeometry(bottleProfile(), 28));
  const scale = 1.45;
  const labelGeo = track(
    new THREE.CylinderGeometry(
      (BOTTLE_R + 0.0012) * scale,
      (BOTTLE_R + 0.0012) * scale,
      0.112 * scale,
      32,
      1,
      true,
      0,
      Math.PI * 0.95,
    ),
  );
  const archW = 0.62;
  const archH = SHELF_GAP * 2 - 0.03;
  const archShape = new THREE.Shape();
  archShape.moveTo(-archW / 2, 0);
  archShape.lineTo(-archW / 2, archH - archW / 2);
  archShape.absarc(0, archH - archW / 2, archW / 2, Math.PI, 0, true);
  archShape.lineTo(archW / 2, 0);
  archShape.lineTo(-archW / 2, 0);
  const inset = 0.016;
  const hole = new THREE.Path();
  hole.moveTo(-archW / 2 + inset, 0);
  hole.lineTo(-archW / 2 + inset, archH - archW / 2);
  hole.absarc(0, archH - archW / 2, archW / 2 - inset, Math.PI, 0, true);
  hole.lineTo(archW / 2 - inset, 0);
  hole.lineTo(-archW / 2 + inset, 0);
  archShape.holes.push(hole);
  const archGeo = track(new THREE.ShapeGeometry(archShape, 24));

  const loader = new THREE.TextureLoader();
  loader.setCrossOrigin("anonymous");
  const pickables: THREE.Object3D[] = [];
  type NicheState = {
    id: string;
    side: number;
    z: number;
    panel: THREE.MeshBasicMaterial;
    frame: THREE.MeshStandardMaterial;
    label: THREE.MeshStandardMaterial;
    level: number;
    target: number;
  };
  const nicheStates: NicheState[] = niches.map(({ wine, side, z }) => {
    const group = new THREE.Group();
    group.position.set(side * HALF_W, shelfY(NICHE_ROW) + 0.012, z);
    group.rotation.y = side < 0 ? Math.PI / 2 : -Math.PI / 2; // +z local aponta para o corredor
    scene.add(group);

    const panel = track(new THREE.MeshBasicMaterial({ map: nicheGlowTexture, color: "#ffffff" }));
    const back = new THREE.Mesh(track(new THREE.PlaneGeometry(BAY - 0.06, SHELF_GAP * 2 - 0.012)), panel);
    back.position.set(0, SHELF_GAP - 0.006, -DEPTH + 0.004);
    group.add(back);

    const frame = track(
      new THREE.MeshStandardMaterial({
        color: "#d4b06a",
        metalness: 1,
        roughness: 0.28,
        emissive: new THREE.Color("#8a6224"),
        emissiveIntensity: 0.6,
      }),
    );
    const archMesh = new THREE.Mesh(archGeo, frame);
    archMesh.position.z = 0.006;
    group.add(archMesh);

    const bottle = new THREE.Mesh(
      featuredGeo,
      track(new THREE.MeshStandardMaterial({ color: "#121a12", roughness: 0.1, metalness: 0.3 })),
    );
    bottle.scale.setScalar(scale);
    bottle.position.set(0, 0, -DEPTH / 2 + 0.02);
    group.add(bottle);

    const fallbackLabel = track(
      canvasTexture(512, 512, (ctx, w, h) => {
        ctx.fillStyle = "#efe7d4";
        ctx.fillRect(0, 0, w, h);
        ctx.strokeStyle = "#b08a4a";
        ctx.lineWidth = 6;
        ctx.strokeRect(24, 24, w - 48, h - 48);
        ctx.fillStyle = "#2b2116";
        ctx.textAlign = "center";
        ctx.font = "400 46px Georgia, serif";
        const words = wine.name.split(" ");
        const lines: string[] = [];
        let line = "";
        for (const word of words) {
          const next = line ? `${line} ${word}` : word;
          if (ctx.measureText(next).width > w - 110 && line) {
            lines.push(line);
            line = word;
          } else line = next;
        }
        lines.push(line);
        lines.slice(0, 4).forEach((text, i, all) =>
          ctx.fillText(text, w / 2, h / 2 + (i - (all.length - 1) / 2) * 58 + 16),
        );
      }),
    );
    const label = track(
      new THREE.MeshStandardMaterial({ map: fallbackLabel, roughness: 0.65, color: "#ffffff" }),
    );
    if (wine.imageUrl) {
      // O CDN do Sanity não envia CORS; o otimizador do Next serve a imagem na mesma origem.
      const url = `/_next/image?url=${encodeURIComponent(wine.imageUrl)}&w=640&q=75`;
      loader.load(url, (texture) => {
        texture.colorSpace = THREE.SRGBColorSpace;
        texture.anisotropy = 8;
        track(texture);
        label.map = texture;
        label.needsUpdate = true;
      });
    }
    // O rótulo cobre o lado da garrafa virado para o corredor (+z local).
    const labelMesh = new THREE.Mesh(labelGeo, label);
    labelMesh.rotation.y = -Math.PI * 0.475;
    labelMesh.position.set(0, 0.106 * scale, -DEPTH / 2 + 0.02);
    group.add(labelMesh);

    for (const object of [back, bottle, labelMesh]) {
      object.userData.wineId = wine.id;
      pickables.push(object);
    }
    return { id: wine.id, side, z, panel, frame, label, level: 1, target: 1 };
  });

  /* ---------- Luz ---------- */
  scene.add(new THREE.HemisphereLight("#ffd8a8", "#1a100a", 0.55));
  const lights = Array.from({ length: lowPower ? 3 : 5 }, () => {
    const light = new THREE.PointLight("#ffc27a", 5.5, 11, 1.6);
    scene.add(light);
    return light;
  });

  /* ---------- Pós-processamento ---------- */
  let composer: EffectComposer | null = null;
  let bloom: UnrealBloomPass | null = null;
  if (!lowPower) {
    composer = new EffectComposer(renderer);
    composer.addPass(new RenderPass(scene, camera));
    bloom = new UnrealBloomPass(new THREE.Vector2(256, 256), 0.5, 0.55, 0.82);
    composer.addPass(bloom);
    composer.addPass(new OutputPass());
  }

  /* ---------- Câmara ---------- */
  // Começa já dentro da garrafeira, sem a parede da entrada à vista.
  const startZ = -0.4;
  const walkEnd = -length + 5.5;
  const camPos = new THREE.Vector3(0, 1.58, startZ);
  const camLook = new THREE.Vector3(0, 1.5, startZ - 6);
  const targetPos = camPos.clone();
  const targetLook = camLook.clone();
  const pointer = new THREE.Vector2();
  let progress = 0;
  let focused: string | null = null;
  let highlight: Set<string> | null = null;
  let hovered: string | null = null;

  const computeTargets = () => {
    if (mode === "walk" || !focused) {
      // Quase linear, só suaviza a chegada ao fundo.
      const eased = progress - (Math.sin(progress * Math.PI * 2) / (Math.PI * 2)) * 0.25;
      const z = mode === "walk" ? startZ + (walkEnd - startZ) * eased : startZ - 0.4;
      // À entrada a câmara vira-se um pouco para os presuntos; depois segue em frente.
      const intro = mode === "walk" ? Math.max(0, 1 - progress / 0.06) : 0;
      targetPos.set(pointer.x * 0.12 - 0.3 * intro, 1.58 + pointer.y * 0.05, z);
      targetLook.set(pointer.x * 0.35 + 2.1 * intro, 1.45 + pointer.y * 0.25, z - 6);
      return;
    }
    const niche = nicheStates.find((item) => item.id === focused);
    if (!niche) return;
    const y = shelfY(NICHE_ROW) + 0.26;
    // Mais perto em ecrãs estreitos; o alvo fica abaixo do nicho para o deixar acima do cartão.
    const offset = camera.aspect < 1 ? 0.5 : 0.05;
    targetPos.set(niche.side * offset + pointer.x * 0.06, y + 0.04 + pointer.y * 0.03, niche.z + 0.45);
    targetLook.set(niche.side * (HALF_W + 0.12), y - 0.14, niche.z + 0.02);
  };

  const updateNicheTargets = () => {
    for (const niche of nicheStates) {
      if (niche.id === hovered) niche.target = 1.75;
      else if (mode === "walk") niche.target = 1;
      else if (niche.id === focused) niche.target = 1.55;
      else if (highlight && !highlight.has(niche.id)) niche.target = 0.12;
      else niche.target = 0.9;
    }
  };
  updateNicheTargets();

  /* ---------- Interação ---------- */
  const raycaster = new THREE.Raycaster();
  const ndc = new THREE.Vector2();
  const pick = (event: PointerEvent) => {
    const rect = canvas.getBoundingClientRect();
    ndc.set(
      ((event.clientX - rect.left) / rect.width) * 2 - 1,
      -((event.clientY - rect.top) / rect.height) * 2 + 1,
    );
    raycaster.setFromCamera(ndc, camera);
    const hit = raycaster.intersectObjects(pickables, false)[0];
    const id = hit?.object.userData.wineId as string | undefined;
    if (id && highlight && !highlight.has(id)) return undefined;
    return id;
  };
  let downAt = { x: 0, y: 0 };
  const onPointerDown = (event: PointerEvent) => {
    downAt = { x: event.clientX, y: event.clientY };
  };
  const onPointerUp = (event: PointerEvent) => {
    if (Math.hypot(event.clientX - downAt.x, event.clientY - downAt.y) > 6) return;
    const id = pick(event);
    if (id) options.onPick?.(id);
  };
  const onPointerMove = (event: PointerEvent) => {
    const id = pick(event) ?? null;
    canvas.style.cursor = id ? "pointer" : "";
    if (id !== hovered) {
      hovered = id;
      updateNicheTargets();
    }
  };
  if (options.onPick) {
    canvas.addEventListener("pointerdown", onPointerDown);
    canvas.addEventListener("pointerup", onPointerUp);
    canvas.addEventListener("pointermove", onPointerMove);
  }

  /* ---------- Ciclo ---------- */
  const resize = () => {
    const width = canvas.clientWidth || 1;
    const height = canvas.clientHeight || 1;
    renderer.setSize(width, height, false);
    composer?.setSize(width, height);
    bloom?.resolution.set(width / 2, height / 2);
    camera.aspect = width / height;
    camera.fov = width / height < 0.8 ? 68 : 52;
    camera.updateProjectionMatrix();
  };
  const observer = new ResizeObserver(resize);
  observer.observe(canvas);
  resize();

  const timer = new THREE.Clock();
  let frame = 0;
  let running = false;
  const tick = () => {
    frame = requestAnimationFrame(tick);
    const dt = Math.min(timer.getDelta(), 0.05);
    const t = timer.elapsedTime;
    computeTargets();
    const speed = reducedMotion ? 1 : 1 - Math.exp(-dt * (mode === "walk" ? 3 : 3.2));
    camPos.lerp(targetPos, speed);
    camLook.lerp(targetLook, speed);
    camera.position.copy(camPos);
    if (!reducedMotion && mode === "walk") camera.position.y += Math.sin(t * 0.6) * 0.012;
    camera.lookAt(camLook);
    lights.forEach((light, i) => {
      light.position.set(0, WALL_H - 0.15, Math.min(camPos.z, 0) + 1.5 - i * 3.6);
    });
    const glowSpeed = reducedMotion ? 1 : 1 - Math.exp(-dt * 5);
    for (const niche of nicheStates) {
      niche.level += (niche.target - niche.level) * glowSpeed;
      const pulse = niche.id === focused && !reducedMotion ? 1 + Math.sin(t * 2.2) * 0.05 : 1;
      niche.panel.color.setScalar(niche.level * pulse);
      niche.frame.emissiveIntensity = 0.15 + niche.level * 0.55;
      niche.label.color.setScalar(Math.min(1, 0.25 + niche.level * 0.8));
    }
    if (composer) composer.render(dt);
    else renderer.render(scene, camera);
  };

  const setRunning = (next: boolean) => {
    if (next === running) return;
    running = next;
    if (running) {
      timer.getDelta();
      frame = requestAnimationFrame(tick);
    } else cancelAnimationFrame(frame);
  };
  // Primeiro frame já na posição final, sem animação inicial.
  computeTargets();
  camPos.copy(targetPos);
  camLook.copy(targetLook);
  setRunning(true);

  return {
    setProgress(value) {
      progress = Math.min(1, Math.max(0, value));
    },
    setPointer(x, y) {
      pointer.set(x, y);
    },
    focus(id) {
      focused = id;
      updateNicheTargets();
    },
    setHighlight(ids) {
      highlight = ids ? new Set(ids) : null;
      updateNicheTargets();
    },
    setRunning,
    dispose() {
      setRunning(false);
      observer.disconnect();
      canvas.removeEventListener("pointerdown", onPointerDown);
      canvas.removeEventListener("pointerup", onPointerUp);
      canvas.removeEventListener("pointermove", onPointerMove);
      composer?.dispose();
      disposables.forEach((item) => item.dispose());
      renderer.dispose();
    },
  };
}

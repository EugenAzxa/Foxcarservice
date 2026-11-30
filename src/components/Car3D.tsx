"use client";
// 3D-машина для блока «Услуги»: чёрная M3 без эмблем (модель public/models/m3.glb, ~1 МБ) на поворотном подиуме.
// Пока модель грузится — игрушечный седан из примитивов.
// Выбор узла (кнопкой, точкой или тапом по детали) открывает нужную часть:
//   engine     — открывается капот, камера к двигателю
//   service    — капот + светятся крышки жидкостей
//   wheels     — колесо выезжает и крутится, светится тормозной диск
//   suspension — машина поднимается на подъёмнике, видны амортизаторы и пружины
//   extras     — открывается багажник, поднимается ящик
// three.js грузится только когда блок рядом с экраном. Кадр рисуется только во время
// движения (анимация, поворот пальцем), в покое GPU не работает.
// Пока грузится или если WebGL нет — показываем картинку-заглушку (children).
import { useEffect, useRef, useState } from "react";
import type * as T from "three";

type Zone = { id: string; label: string };
type Props = { zones: Zone[]; cur: string; onPick: (id: string) => void; children?: React.ReactNode };

// Точки-подписи в координатах машины (x вперёд, y вверх, z к зрителю)
const ANCHORS: Record<string, [number, number, number]> = {
  engine: [1.55, 1.0, -0.2],
  service: [1.15, 0.98, 0.5],
  wheels: [1.35, 0.36, 0.98],
  suspension: [-1.35, 0.9, 0.95],
  extras: [-1.85, 1.15, 0],
};
// Камера: [позиция], [куда смотрит]
const CAMS: Record<string, [[number, number, number], [number, number, number]]> = {
  home: [[5.4, 3.1, 6.2], [0, 0.75, 0]],
  engine: [[5.3, 3.9, 4.3], [0.9, 0.8, 0]],
  service: [[4.9, 3.7, 4.8], [0.95, 0.85, 0.2]],
  wheels: [[4.3, 1.8, 5.7], [0.9, 0.6, 0.8]],
  suspension: [[4.2, 1.7, 6.3], [0, 1.2, 0]],
  extras: [[-5.4, 3.7, 4.5], [-0.85, 0.85, 0]],
};

export default function Car3D({ zones, cur, onPick, children }: Props) {
  const box = useRef<HTMLDivElement>(null);
  const pins = useRef<(HTMLButtonElement | null)[]>([]);
  const api = useRef<{ select: (id: string) => void } | null>(null);
  const pickRef = useRef(onPick);
  const curRef = useRef(cur);
  const [state, setState] = useState<"wait" | "ready" | "fail">("wait");

  pickRef.current = onPick;

  useEffect(() => {
    curRef.current = cur;
    api.current?.select(cur);
  }, [cur]);

  useEffect(() => {
    const el = box.current;
    if (!el) return;
    let dispose: (() => void) | undefined;
    let dead = false;

    const start = async () => {
      let three: typeof import("three");
      let RoundedBox: typeof import("three/examples/jsm/geometries/RoundedBoxGeometry.js").RoundedBoxGeometry;
      let RoomEnv: typeof import("three/examples/jsm/environments/RoomEnvironment.js").RoomEnvironment;
      try {
        three = await import("three");
        RoundedBox = (await import("three/examples/jsm/geometries/RoundedBoxGeometry.js")).RoundedBoxGeometry;
        RoomEnv = (await import("three/examples/jsm/environments/RoomEnvironment.js")).RoomEnvironment;
      } catch { if (!dead) setState("fail"); return; }
      if (dead) return;
      try {
        dispose = build(three, RoundedBox, RoomEnv);
        setState("ready");
      } catch { setState("fail"); }
    };

    const build = (
      THREE: typeof import("three"),
      RoundedBoxGeometry: typeof import("three/examples/jsm/geometries/RoundedBoxGeometry.js").RoundedBoxGeometry,
      RoomEnvironment: typeof import("three/examples/jsm/environments/RoomEnvironment.js").RoomEnvironment,
    ) => {
      const still = matchMedia("(prefers-reduced-motion: reduce)").matches;
      const renderer = new THREE.WebGLRenderer({ antialias: true, alpha: true, powerPreference: "low-power" });
      renderer.setPixelRatio(Math.min(devicePixelRatio, 2));
      renderer.outputColorSpace = THREE.SRGBColorSpace;
      renderer.toneMapping = THREE.ACESFilmicToneMapping;
      renderer.toneMappingExposure = 1.05;
      renderer.setClearColor(0x000000, 0);
      const canvas = renderer.domElement;
      canvas.className = "c3-canvas";
      el.prepend(canvas);

      const scene = new THREE.Scene();
      const pmrem = new THREE.PMREMGenerator(renderer);
      scene.environment = pmrem.fromScene(new RoomEnvironment(), 0.04).texture;
      scene.environmentIntensity = 0.55;

      const camera = new THREE.PerspectiveCamera(32, 1, 0.1, 100);

      // свет: ключевой белый + рыжий контровой
      const key = new THREE.DirectionalLight(0xffffff, 1.6);
      key.position.set(5, 8, 6);
      scene.add(key);
      const rim = new THREE.DirectionalLight(0xf47634, 1.6);
      rim.position.set(-6, 3, -5);
      scene.add(rim);
      scene.add(new THREE.HemisphereLight(0xffffff, 0x221100, 0.35));

      // ---------- материалы ----------
      const M = {
        body: new THREE.MeshPhysicalMaterial({ color: 0x8e9396, roughness: 0.3, metalness: 0.55, clearcoat: 1, clearcoatRoughness: 0.08 }), // «бруклинский серый»
        carbon: new THREE.MeshStandardMaterial({ color: 0x0a0a0a, roughness: 0.85, metalness: 0 }),
        barrel: new THREE.MeshStandardMaterial({ color: 0x1c1d1f, roughness: 0.4, metalness: 0.8, side: THREE.DoubleSide }),
        spoke: new THREE.MeshStandardMaterial({ color: 0x3b3e43, roughness: 0.3, metalness: 0.85 }),
        black: new THREE.MeshStandardMaterial({ color: 0x151515, roughness: 0.5, metalness: 0.2 }),
        glass: new THREE.MeshPhysicalMaterial({ color: 0x070a0f, roughness: 0.18, metalness: 0.1, clearcoat: 0.4, envMapIntensity: 0.45 }),
        tire: new THREE.MeshStandardMaterial({ color: 0x111111, roughness: 0.85 }),
        steel: new THREE.MeshStandardMaterial({ color: 0x9a9a9a, roughness: 0.35, metalness: 0.8 }),
        dark: new THREE.MeshStandardMaterial({ color: 0x2c2c2c, roughness: 0.6, metalness: 0.5 }),
        glow: new THREE.MeshStandardMaterial({ color: 0xff8d4f, emissive: 0xf47634, emissiveIntensity: 0.2, roughness: 0.4 }),
        disc: new THREE.MeshStandardMaterial({ color: 0x8a8a8a, emissive: 0xf47634, emissiveIntensity: 0, roughness: 0.3, metalness: 0.9 }),
        head: new THREE.MeshStandardMaterial({ color: 0xffffff, emissive: 0xfff3e0, emissiveIntensity: 1.4 }),
        tail: new THREE.MeshStandardMaterial({ color: 0xff2a2a, emissive: 0xff1a1a, emissiveIntensity: 1.2 }),
        floor: new THREE.MeshStandardMaterial({ color: 0x101010, roughness: 0.9, metalness: 0 }),
        ring: new THREE.MeshBasicMaterial({ color: 0xf47634 }),
        lift: new THREE.MeshStandardMaterial({ color: 0x3a3a3a, roughness: 0.4, metalness: 0.7 }),
      };
      const geos: T.BufferGeometry[] = [];
      const rbox = (w: number, h: number, d: number, r = 0.06) => { const g = new RoundedBoxGeometry(w, h, d, 3, Math.min(r, w / 2, h / 2, d / 2)); geos.push(g); return g; };
      const mesh = (g: T.BufferGeometry, m: T.Material, x: number, y: number, z: number, zone?: string, parent?: T.Object3D) => {
        const o = new THREE.Mesh(g, m);
        o.position.set(x, y, z);
        if (zone) o.userData.zone = zone;
        (parent ?? car).add(o);
        return o;
      };

      // ---------- подиум ----------
      const stage = new THREE.Group();
      scene.add(stage);
      const floorG = new THREE.CylinderGeometry(3.4, 3.5, 0.12, 64); geos.push(floorG);
      const floor = new THREE.Mesh(floorG, M.floor); floor.position.y = -0.06; stage.add(floor);
      const ringG = new THREE.TorusGeometry(3.42, 0.025, 8, 96); geos.push(ringG);
      const ring = new THREE.Mesh(ringG, M.ring); ring.rotation.x = Math.PI / 2; ring.position.y = 0.005; stage.add(ring);
      // мягкая тень под машиной
      const sh = document.createElement("canvas"); sh.width = sh.height = 128;
      const sx = sh.getContext("2d")!; const grd = sx.createRadialGradient(64, 64, 4, 64, 64, 64);
      grd.addColorStop(0, "rgba(0,0,0,0.85)"); grd.addColorStop(1, "rgba(0,0,0,0)"); sx.fillStyle = grd; sx.fillRect(0, 0, 128, 128);
      const shTex = new THREE.CanvasTexture(sh);
      const shG = new THREE.PlaneGeometry(5.6, 3.0); geos.push(shG);
      const shadow = new THREE.Mesh(shG, new THREE.MeshBasicMaterial({ map: shTex, transparent: true, depthWrite: false }));
      shadow.rotation.x = -Math.PI / 2; shadow.position.y = 0.01; stage.add(shadow);

      // ---------- машина ----------
      const yaw = new THREE.Group(); stage.add(yaw);         // поворот пальцем
      const lift = new THREE.Group(); yaw.add(lift);         // подъёмник
      const car = new THREE.Group(); lift.add(car);

      // Спортивный седан в духе M3 (без эмблем: только силуэт, «ноздри», 4 трубы).
      // Кузов собран из трёх отсеков: моторный (полый, под капотом), салон, багажный (полый).
      // Боковины отсеков выдавлены из профиля с вырезами под колёсные арки.
      const WX = 1.35, AR = 0.5; // колёса: x оси, радиус арки
      let WY = 0.44; // высота центра колеса (у модели M3 своя, см. ниже)
      const SIDE_Z = 0.96, SIDE_T = 0.12;
      const extrude = (s: T.Shape, depth: number, bevel = 0.03) => {
        const g = new THREE.ExtrudeGeometry(s, { depth, bevelEnabled: true, bevelThickness: bevel, bevelSize: bevel, bevelSegments: 2, curveSegments: 18 });
        g.translate(0, 0, -depth / 2); geos.push(g); return g;
      };
      const archA = Math.asin((WY - 0.3) / AR); // угол, где арка встречает порог y = 0.3
      // передняя боковина: от салона до носа, сверху линия капота
      const fs = new THREE.Shape();
      fs.moveTo(0.8, 0.3); fs.lineTo(WX - AR * Math.cos(archA), 0.3);
      fs.absarc(WX, WY, AR, Math.PI + archA, -archA, true);
      fs.lineTo(2.1, 0.3); fs.quadraticCurveTo(2.24, 0.32, 2.25, 0.5); fs.lineTo(2.24, 0.72); fs.quadraticCurveTo(2.22, 0.83, 2.14, 0.85); fs.lineTo(0.8, 0.98); fs.closePath();
      const fsG = extrude(fs, SIDE_T);
      // задняя боковина: от салона до хвоста, сверху линия крышки багажника
      const rs = new THREE.Shape();
      rs.moveTo(-0.8, 0.3); rs.lineTo(-WX + AR * Math.cos(archA), 0.3);
      rs.absarc(-WX, WY, AR, -archA, Math.PI + archA, false);
      rs.lineTo(-2.08, 0.3); rs.quadraticCurveTo(-2.22, 0.32, -2.23, 0.45); rs.lineTo(-2.24, 0.8); rs.quadraticCurveTo(-2.22, 0.97, -2.08, 1.0); rs.lineTo(-0.8, 0.98); rs.closePath();
      const rsG = extrude(rs, SIDE_T);
      for (const s of [1, -1]) {
        mesh(fsG, M.body, 0, 0, s * (SIDE_Z - SIDE_T / 2), "engine");
        mesh(rsG, M.body, 0, 0, s * (SIDE_Z - SIDE_T / 2), "extras");
      }
      // днище и салонная часть кузова
      mesh(rbox(4.2, 0.08, 1.4, 0.03), M.black, 0, 0.34, 0);
      mesh(rbox(1.64, 0.68, 1.92, 0.12), M.body, 0, 0.64, 0);
      mesh(rbox(1.72, 0.07, 1.98, 0.03), M.black, 0, 0.31, 0); // пороги
      mesh(rbox(0.08, 0.6, 1.7, 0.03), M.dark, 0.84, 0.66, 0, "engine"); // моторный щит
      // расширители арок
      const lipG = new THREE.TorusGeometry(AR + 0.01, 0.035, 8, 28, Math.PI + archA * 2); geos.push(lipG);
      for (const x of [WX, -WX]) for (const s of [1, -1]) {
        const l = mesh(lipG, M.body, x, WY, s * (SIDE_Z + 0.005), x > 0 ? "wheels" : "suspension");
        l.rotation.z = -archA;
      }
      // двери: зазоры и ручки
      for (const s of [1, -1]) {
        for (const x of [0.0, -0.8]) mesh(rbox(0.012, 0.6, 0.01, 0.004), M.black, x, 0.66, s * 0.962);
        for (const x of [0.32, -0.5]) mesh(rbox(0.13, 0.025, 0.02, 0.008), M.steel, x, 0.88, s * 0.965);
      }

      // перёд: бампер с большими воздухозаборниками, «ноздри», узкие фары
      mesh(rbox(0.3, 0.36, 1.9, 0.09), M.body, 2.08, 0.5, 0, "engine");
      mesh(rbox(0.16, 0.18, 1.7, 0.05), M.body, 2.12, 0.76, 0, "engine");
      mesh(rbox(0.07, 0.13, 0.66, 0.04), M.black, 2.22, 0.44, 0);
      for (const s of [1, -1]) { const ai = mesh(rbox(0.07, 0.22, 0.32, 0.05), M.black, 2.2, 0.47, s * 0.66); ai.rotation.x = s * 0.12; }
      mesh(rbox(0.32, 0.03, 1.9, 0.01), M.black, 2.1, 0.31, 0); // сплиттер
      const slatG = rbox(0.02, 0.014, 0.26, 0.005);
      for (const s of [1, -1]) {
        mesh(rbox(0.05, 0.31, 0.34, 0.07), M.steel, 2.19, 0.7, s * 0.18);
        mesh(rbox(0.06, 0.27, 0.3, 0.06), M.black, 2.205, 0.7, s * 0.18);
        for (const y of [0.6, 0.66, 0.72, 0.78]) mesh(slatG, M.dark, 2.24, y, s * 0.18);
        const hh = mesh(rbox(0.08, 0.1, 0.46, 0.03), M.black, 2.16, 0.8, s * 0.64); hh.rotation.x = s * 0.14;
        const hl = mesh(rbox(0.03, 0.035, 0.38, 0.012), M.head, 2.2, 0.805, s * 0.64); hl.rotation.x = s * 0.14;
      }
      // зад: диффузор, 4 трубы, тонкие фонари
      mesh(rbox(0.16, 0.24, 1.7, 0.05), M.body, -2.14, 0.86, 0, "extras");
      mesh(rbox(0.3, 0.36, 1.9, 0.09), M.body, -2.08, 0.52, 0, "extras");
      mesh(rbox(0.24, 0.1, 1.5, 0.03), M.black, -2.12, 0.33, 0);
      const pipeO = new THREE.CylinderGeometry(0.052, 0.052, 0.16, 20); geos.push(pipeO);
      const pipeI = new THREE.CylinderGeometry(0.038, 0.038, 0.02, 20); geos.push(pipeI);
      for (const z of [0.62, 0.47, -0.47, -0.62]) {
        const p = mesh(pipeO, M.steel, -2.25, 0.37, z); p.rotation.z = Math.PI / 2;
        const q = mesh(pipeI, M.black, -2.33, 0.37, z); q.rotation.z = Math.PI / 2;
      }
      for (const s of [1, -1]) {
        mesh(rbox(0.04, 0.07, 0.42, 0.02), M.tail, -2.23, 0.9, s * 0.62);
        mesh(rbox(0.22, 0.07, 0.04, 0.02), M.tail, -2.13, 0.9, s * 0.955);
      }

      // салон: низкая крыша, покатые лобовое и заднее стекло
      const gh = new THREE.Shape();
      gh.moveTo(0.95, 0.98); gh.lineTo(0.28, 1.36); gh.quadraticCurveTo(0.14, 1.41, -0.05, 1.41); gh.lineTo(-0.55, 1.41); gh.quadraticCurveTo(-0.75, 1.4, -0.85, 1.33); gh.lineTo(-1.32, 1.0); gh.closePath();
      mesh(extrude(gh, 1.5, 0.05), M.glass, 0, 0, 0);
      mesh(rbox(0.72, 0.03, 1.42, 0.015), M.carbon, -0.28, 1.475, 0); // карбоновая крыша
      const pillar = (x0: number, y0: number, x1: number, y1: number, z: number, w = 0.07) => {
        const len = Math.hypot(x1 - x0, y1 - y0);
        const p = mesh(rbox(len, 0.06, w, 0.025), M.body, (x0 + x1) / 2, (y0 + y1) / 2, z);
        p.rotation.z = Math.atan2(y1 - y0, x1 - x0);
      };
      for (const s of [1, -1]) {
        pillar(0.97, 1.0, 0.25, 1.41, s * 0.79);       // стойка лобового стекла
        pillar(0.25, 1.45, -0.8, 1.45, s * 0.79);        // край крыши
        pillar(-0.8, 1.43, -1.34, 1.02, s * 0.79, 0.1); // задняя стойка
        mesh(rbox(0.06, 0.38, 0.02, 0.01), M.black, -0.1, 1.19, s * 0.855); // средняя стойка
        mesh(rbox(1.9, 0.025, 0.015, 0.005), M.black, -0.15, 0.995, s * 0.855); // линия окон
        mesh(rbox(0.2, 0.1, 0.12, 0.04), M.body, 0.74, 1.07, s * 1.0);           // зеркала
      }
      const studG = new THREE.CylinderGeometry(0.07, 0.07, 0.08, 16); geos.push(studG); // крышки жидкостей

      // логотип FOX на дверях: небольшая рыжая наклейка
      const tl = new THREE.TextureLoader();
      const logoTex = tl.load("/brand/logo-all.png", () => invalidate());
      logoTex.colorSpace = THREE.SRGBColorSpace;
      const logoMat = new THREE.MeshBasicMaterial({ map: logoTex, color: 0xf47634, transparent: true, depthWrite: false });
      const logoG = new THREE.PlaneGeometry(0.62, 0.62 * 892 / 1832); geos.push(logoG);
      const l1 = mesh(logoG, logoMat, -0.42, 0.55, 0.961); l1.renderOrder = 2;
      const l2 = mesh(logoG, logoMat, -0.42, 0.55, -0.961); l2.rotation.y = Math.PI; l2.renderOrder = 2;

      // двигатель: рядная «шестёрка» под капотом
      const engine = new THREE.Group(); car.add(engine);
      mesh(rbox(0.72, 0.3, 1.1, 0.06), M.dark, 1.5, 0.6, 0, "engine", engine);
      mesh(rbox(0.6, 0.08, 0.9, 0.04), M.carbon, 1.5, 0.78, 0, "engine", engine);
      const coilTopG = new THREE.CylinderGeometry(0.04, 0.04, 0.05, 12); geos.push(coilTopG);
      for (let i = 0; i < 6; i++) mesh(coilTopG, M.steel, 1.5, 0.84, -0.375 + i * 0.15, "engine", engine);
      const pipeG = new THREE.CylinderGeometry(0.045, 0.045, 0.55, 12); geos.push(pipeG);
      for (const z of [-0.3, -0.1, 0.1, 0.3]) { const p = mesh(pipeG, M.steel, 1.2, 0.72, z, "engine", engine); p.rotation.z = Math.PI / 2.6; }
      mesh(rbox(0.3, 0.24, 0.32, 0.04), M.black, 1.12, 0.6, 0.62, "service", engine); // аккумулятор
      const caps = [mesh(studG, M.glow, 1.86, 0.78, 0.6, "service", engine), mesh(studG, M.glow, 1.86, 0.78, -0.6, "service", engine), mesh(studG, M.glow, 1.72, 0.8, 0.3, "service", engine)];

      // капот: петля у лобового стекла, сам капот чуть наклонён к носу
      const hood = new THREE.Group(); hood.position.set(1.0, 0.96, 0); car.add(hood);
      const hoodTilt = new THREE.Group(); hoodTilt.rotation.z = -0.103; hood.add(hoodTilt);
      mesh(rbox(1.2, 0.06, 1.9, 0.03), M.body, 0.6, 0.03, 0, "engine", hoodTilt);
      mesh(rbox(0.85, 0.035, 0.5, 0.03), M.body, 0.5, 0.07, 0, "engine", hoodTilt); // «горб» капота
      for (const s of [1, -1]) mesh(rbox(0.9, 0.02, 0.04, 0.01), M.body, 0.55, 0.065, s * 0.5, "engine", hoodTilt);

      // багажник: петля у заднего стекла, карбоновый спойлер-губа
      const trunk = new THREE.Group(); trunk.position.set(-1.3, 1.0, 0); car.add(trunk);
      mesh(rbox(0.8, 0.06, 1.9, 0.03), M.body, -0.4, 0.02, 0, "extras", trunk);
      mesh(rbox(0.08, 0.035, 1.7, 0.015), M.carbon, -0.78, 0.07, 0, "extras", trunk);
      const toolbox = new THREE.Group(); toolbox.position.set(-1.65, 0.75, 0); car.add(toolbox);
      mesh(rbox(0.5, 0.3, 0.9, 0.04), M.black, 0, 0, 0, "extras", toolbox);
      mesh(rbox(0.06, 0.06, 0.5, 0.02), M.glow, 0, 0.19, 0, "extras", toolbox);

      // колёса 19": тонкая резина, тёмные многоспицевые диски, большие тормоза
      const tireG = new THREE.LatheGeometry([
        new THREE.Vector2(0.33, -0.13), new THREE.Vector2(0.415, -0.13), new THREE.Vector2(0.44, -0.1),
        new THREE.Vector2(0.44, 0.1), new THREE.Vector2(0.415, 0.13), new THREE.Vector2(0.33, 0.13),
      ], 40); geos.push(tireG);
      const barrelG = new THREE.CylinderGeometry(0.335, 0.335, 0.26, 32, 1, true); geos.push(barrelG);
      const lipRG = new THREE.TorusGeometry(0.33, 0.014, 6, 40); geos.push(lipRG);
      const backG = new THREE.CircleGeometry(0.33, 32); geos.push(backG);
      const discG = new THREE.CylinderGeometry(0.26, 0.26, 0.03, 32); geos.push(discG);
      const hubG = new THREE.CylinderGeometry(0.07, 0.07, 0.06, 16); geos.push(hubG);
      const spokeG = rbox(0.62, 0.042, 0.05, 0.015);
      const coilPts: T.Vector3[] = []; for (let i = 0; i <= 120; i++) { const a = i / 120 * Math.PI * 12; coilPts.push(new THREE.Vector3(Math.cos(a) * 0.09, i / 120, Math.sin(a) * 0.09)); }
      const coilG = new THREE.TubeGeometry(new THREE.CatmullRomCurve3(coilPts), 240, 0.018, 6); geos.push(coilG);
      const shockG = new THREE.CylinderGeometry(0.035, 0.035, 1, 10); geos.push(shockG);
      type Wheel = { g: T.Group; spin: T.Group; coil: T.Mesh; shock: T.Mesh; x: number; z: number; disc: T.Mesh };
      const wheels: Wheel[] = [];
      for (const x of [WX, -WX]) for (const z of [0.86, -0.86]) {
        const out = z > 0 ? 1 : -1; // наружная сторона колеса
        const g = new THREE.Group(); g.position.set(x, WY, z); car.add(g);
        const spin = new THREE.Group(); g.add(spin);
        const zone = x > 0 && z > 0 ? "wheels" : x < 0 ? "suspension" : "wheels";
        const t = mesh(tireG, M.tire, 0, 0, 0, zone, spin); t.rotation.x = Math.PI / 2;
        const b = mesh(barrelG, M.barrel, 0, 0, 0, zone, spin); b.rotation.x = Math.PI / 2;
        mesh(lipRG, M.steel, 0, 0, out * 0.125, zone, spin);
        const back = mesh(backG, M.black, 0, 0, -out * 0.1, zone, spin); if (out < 0) back.rotation.y = Math.PI;
        for (let k = 0; k < 5; k++) { const s = mesh(spokeG, M.spoke, 0, 0, out * 0.1, zone, spin); s.rotation.z = k * Math.PI / 5; }
        const hub = mesh(hubG, M.dark, 0, 0, out * 0.11, zone, spin); hub.rotation.x = Math.PI / 2;
        const disc = mesh(discG, M.disc, 0, 0, -out * 0.03, zone, g); disc.rotation.x = Math.PI / 2;
        const cal = mesh(rbox(0.2, 0.11, 0.06, 0.03), M.glow, 0.16, 0.17, out * 0.02, zone, g); cal.rotation.z = -0.8; // суппорт
        const coil = mesh(coilG, M.glow, 0, 0, -out * 0.36, "suspension", g);
        const shock = mesh(shockG, M.steel, 0, 0, -out * 0.36, "suspension", g);
        wheels.push({ g, spin, coil, shock, x, z, disc });
      }

      // подъёмник-ножницы под машиной (появляется при «Подвеска»)
      const liftRig = new THREE.Group(); yaw.add(liftRig);
      const BAR = 2.2;
      let PLAT = 0.26; // высота площадки подъёмника в нижнем положении (под днищем)
      const platform = mesh(rbox(2.6, 0.08, 1.3, 0.03), M.lift, -0.1, 0, 0, "suspension", liftRig);
      mesh(rbox(2.6, 0.06, 1.3, 0.03), M.lift, -0.1, 0.03, 0, undefined, liftRig);
      const bars: T.Mesh[] = [];
      for (const z of [-0.55, 0.55]) for (const d of [1, -1]) {
        const b = mesh(rbox(BAR, 0.07, 0.07, 0.02), M.glow, -0.1, 0, z, "suspension", liftRig);
        b.userData.d = d; bars.push(b);
      }


      // ---------- настоящая модель M3: public/models/m3.glb ----------
      // Сделана 30.11.2026: кадр в Higgsfield (gpt_image_2_6) → 3D в Meshy 7 → сжатие gltf-transform
      // (исходники в Материалы/M3-3D). Модель цельная, поэтому режем её по координатам на детали:
      // капот и крышка багажника (на петлях), 4 колеса (крутятся, выезжают, опускаются на подъёмнике).
      // Пока модель грузится или если не загрузилась, видна машинка из примитивов выше.
      // Координаты ниже — в системе самой модели: нос в −x, верх +y, длина ≈ 1,9.
      const N = {
        frontX: -0.636, rearX: 0.52, floor: -0.316, wheelR: 0.15, wheelZ: 0.32, wheelIn: 0.24,
        hood: { x0: -0.92, x1: -0.34, y: -0.02, z: 0.33, hinge: [-0.34, 0.095] as const },
        trunk: { x0: 0.66, x1: 0.96, y: 0.05, z: 0.33, hinge: [0.66, 0.215] as const },
        glass: { x0: -0.36, x1: 0.67, y: 0.05, z: 0.40 }, // всё выше линии окон между капотом и багажником, кроме крыши
        plate: [0.95, 0.05] as const, // место надписи сзади (x, y)
      };
      const K = (2 * WX) / (N.rearX - N.frontX);         // масштаб: колёсная база как у сцены
      const CXN = (N.frontX + N.rearX) / 2;
      const toCar = (x: number, y: number, z: number) => new THREE.Vector3(-(x - CXN) * K, (y - N.floor) * K, -z * K);
      const glbMats: T.Material[] = [];
      const glbTex: T.Texture[] = [];
      let alive = true;
      // группа, которая переводит координаты модели в координаты машины относительно точки pivot (в машине)
      const native = (pivot: T.Vector3) => {
        const g = new THREE.Group();
        g.rotation.y = Math.PI; g.scale.setScalar(K);
        g.position.set(CXN * K - pivot.x, -N.floor * K - pivot.y, -pivot.z);
        return g;
      };
      (async () => {
        try {
          const [{ GLTFLoader }, { MeshoptDecoder }] = await Promise.all([
            import("three/examples/jsm/loaders/GLTFLoader.js"),
            import("three/examples/jsm/libs/meshopt_decoder.module.js"),
          ]);
          const loader = new GLTFLoader(); loader.setMeshoptDecoder(MeshoptDecoder);
          const gltf = await loader.loadAsync("/models/m3.glb?v=2");
          if (!alive) return;
          gltf.scene.updateMatrixWorld(true);
          let src: T.Mesh | null = null;
          gltf.scene.traverse((o) => { if (!src && (o as T.Mesh).isMesh) src = o as T.Mesh; });
          if (!src) return;
          const srcMesh = src as T.Mesh;
          const mat = srcMesh.material as T.MeshStandardMaterial;
          mat.side = THREE.DoubleSide;
          glbMats.push(mat);
          for (const t of [mat.map, mat.normalMap, mat.roughnessMap, mat.metalnessMap]) if (t) glbTex.push(t);

          // делим треугольники на детали
          const geo = srcMesh.geometry as T.BufferGeometry;
          const pos = geo.getAttribute("position"), nor = geo.getAttribute("normal");
          const index = geo.index!;
          const Mw = srcMesh.matrixWorld, Nw = new THREE.Matrix3().getNormalMatrix(Mw);
          const wy = N.floor + N.wheelR;
          const wheelsN = wheels.map((w) => [w.x > 0 ? N.frontX : N.rearX, w.z > 0 ? -1 : 1] as const); // +z машины = −z модели
          const parts: number[][] = [[], [], [], [], [], [], [], []]; // тело, капот, багажник, колёса 0–3, стёкла
          const a = new THREE.Vector3(), nv = new THREE.Vector3(), c = new THREE.Vector3();
          for (let t = 0; t < index.count; t += 3) {
            c.set(0, 0, 0); let ny = 0;
            for (let j = 0; j < 3; j++) {
              const v = index.getX(t + j);
              c.add(a.fromBufferAttribute(pos, v).applyMatrix4(Mw));
              if (nor) ny += nv.fromBufferAttribute(nor, v).applyMatrix3(Nw).normalize().y;
            }
            c.multiplyScalar(1 / 3); ny /= 3;
            let part = 0;
            for (let i = 0; i < 4; i++) {
              const [wx, side] = wheelsN[i];
              if (c.z * side > N.wheelIn && Math.hypot(c.x - wx, c.y - wy) < N.wheelR * 1.05) { part = 3 + i; break; }
            }
            if (!part) {
              const h = N.hood, b = N.trunk;
              if (c.x > h.x0 && c.x < h.x1 && c.y > h.y && Math.abs(c.z) < h.z && ny > 0.45) part = 1;
              else if (c.x > b.x0 && c.x < b.x1 && c.y > b.y && Math.abs(c.z) < b.z && ny > 0.45) part = 2;
              else if (c.x > N.glass.x0 && c.x < N.glass.x1 && c.y > N.glass.y && Math.abs(c.z) < N.glass.z && !(ny > 0.9 && c.y > 0.24)) part = 7;
            }
            parts[part].push(index.getX(t), index.getX(t + 1), index.getX(t + 2));
          }
          const piece = (list: number[], pivot: T.Vector3, parent: T.Object3D, zone?: string, material: T.Material = mat) => {
            const g = new THREE.BufferGeometry();
            for (const [name, attr] of Object.entries(geo.attributes)) g.setAttribute(name, attr);
            g.setIndex(list); geos.push(g);
            const m = new THREE.Mesh(g, material);
            m.applyMatrix4(Mw);
            m.userData.glb = true;
            if (zone) m.userData.zone = zone;
            const holder = native(pivot); holder.add(m); parent.add(holder);
            return m;
          };

          // прячем игрушечный кузов, колёса и суппорты; мотор, ящик в багажнике, диски и амортизаторы оставляем
          const keep = new Set<T.Object3D>();
          engine.traverse((o) => keep.add(o)); toolbox.traverse((o) => keep.add(o));
          for (const w of wheels) { keep.add(w.coil); keep.add(w.shock); keep.add(w.disc); }
          car.traverse((o) => { if ((o as T.Mesh).isMesh && !keep.has(o)) o.visible = false; });

          // кузов: зона по месту касания (нос — двигатель, хвост — багажник)
          const body = piece(parts[0], new THREE.Vector3(), car);
          body.userData.zoneAt = (p: T.Vector3) => (p.x > 0.75 ? "engine" : p.x < -1.25 ? "extras" : Math.abs(p.x) > 0.95 && p.y < 0.75 ? (p.x > 0 ? "wheels" : "suspension") : null);
          // тонировка по кругу: стёкла (и стойки) — чёрный глянец, салон не видно
          const tint = new THREE.MeshPhysicalMaterial({ color: 0x030405, roughness: 0.06, metalness: 0.2, clearcoat: 1, clearcoatRoughness: 0.04, envMapIntensity: 1.3, side: THREE.DoubleSide });
          glbMats.push(tint);
          piece(parts[7], new THREE.Vector3(), car, undefined, tint);
          // надпись сзади «My Life My Rules» (на месте номера)
          {
            const cv = document.createElement("canvas"); cv.width = 1024; cv.height = 160;
            const cx = cv.getContext("2d")!;
            const fam = getComputedStyle(document.body).fontFamily || "Montserrat, Arial, sans-serif";
            // тёмная табличка закрывает место номера в текстуре
            cx.fillStyle = "#070707"; cx.beginPath(); cx.roundRect(8, 8, 1008, 144, 26); cx.fill();
            cx.strokeStyle = "rgba(244,118,52,0.9)"; cx.lineWidth = 6; cx.stroke();
            cx.fillStyle = "#f5f5f5"; cx.textAlign = "center"; cx.textBaseline = "middle";
            cx.font = `italic 800 88px ${fam}`;
            cx.shadowColor = "rgba(0,0,0,0.6)"; cx.shadowBlur = 6;
            cx.fillText("My Life My Rules", 512, 84);
            const tt = new THREE.CanvasTexture(cv); tt.colorSpace = THREE.SRGBColorSpace; tt.anisotropy = 4; glbTex.push(tt);
            const tm = new THREE.MeshBasicMaterial({ map: tt, transparent: true, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -4 });
            glbMats.push(tm);
            const tg = new THREE.PlaneGeometry(0.62, 0.62 * 160 / 1024); geos.push(tg);
            const label = new THREE.Mesh(tg, tm);
            label.position.copy(toCar(N.plate[0], N.plate[1], 0)).add(new THREE.Vector3(-0.02, 0, 0));
            label.rotation.y = -Math.PI / 2;
            label.renderOrder = 3; label.userData.glb = true; label.userData.zone = "extras";
            car.add(label);
          }
          // моторный отсек: тёмная «ванна», чтобы под капотом не просвечивала оболочка
          const bay = mesh(rbox(1.25, 0.3, 1.45, 0.05), M.carbon, 1.32, 0.3, 0, "engine"); bay.userData.glb = true;
          engine.position.y = -0.12;
          // капот и багажник на петлях
          const hp = toCar(N.hood.hinge[0], N.hood.hinge[1], 0);
          hood.position.copy(hp); hoodTilt.rotation.z = 0;
          piece(parts[1], hp, hood, "engine");
          const tp = toCar(N.trunk.hinge[0], N.trunk.hinge[1], 0);
          trunk.position.copy(tp);
          piece(parts[2], tp, trunk, "extras");
          // колёса: центр группы колеса = центр колеса модели
          WY = (N.wheelR) * K;
          wheels.forEach((w, i) => {
            const [wx, side] = wheelsN[i];
            const cpos = toCar(wx, wy, side * N.wheelZ);
            w.g.position.x = cpos.x; w.z = cpos.z;
            w.disc.scale.setScalar(0.85); w.disc.position.z = -Math.sign(cpos.z) * 0.08;
            piece(parts[3 + i], cpos, w.spin, w.x > 0 && w.z > 0 ? "wheels" : w.x < 0 ? "suspension" : "wheels");
          });
          PLAT = 0.12;
          // рыжий контровой свет даёт на чёрном глянце крыши яркое пятно: для модели он не нужен
          rim.intensity = 0;
          mat.color.setScalar(0.85);
          M.dark.metalness = 0.25; M.dark.color.set(0x1e1e1e); // мотор под капотом без рыжих отражений
          invalidate();
        } catch { /* остаётся машинка из примитивов */ }
      })();

      // ---------- анимация к целям ----------
      const S = { hood: 0, trunk: 0, lift: 0, wheel: 0, glow: 0, box: 0, yaw: 0 };
      const target = { ...S };
      const cam = { p: new THREE.Vector3(...CAMS.home[0]), l: new THREE.Vector3(...CAMS.home[1]) };
      const camT = { p: cam.p.clone(), l: cam.l.clone() };
      let spinA = 0, pulse = 0;

      const select = (id: string) => {
        target.hood = id === "engine" ? 1.1 : id === "service" ? 0.95 : 0;
        target.trunk = id === "extras" ? 1.15 : 0;
        target.box = id === "extras" ? 1 : 0;
        target.lift = id === "suspension" ? 1 : 0;
        target.wheel = id === "wheels" ? 1 : 0;
        target.glow = id === "service" ? 1 : 0;
        target.yaw = 0;
        const c = CAMS[id] ?? CAMS.home;
        camT.p.set(...c[0]); camT.l.set(...c[1]);
        invalidate();
      };

      // ---------- размер ----------
      let W = 1, H = 1;
      const resize = () => {
        W = el.clientWidth; H = el.clientHeight;
        renderer.setSize(W, H, false);
        camera.aspect = W / H;
        camera.updateProjectionMatrix();
        invalidate();
      };
      const ro = new ResizeObserver(resize); ro.observe(el);

      // ---------- кадр ----------
      let raf = 0, last = performance.now(), dragging = false;
      const v = new THREE.Vector3();
      const near = (a: number, b: number) => Math.abs(a - b) < 0.0015;
      function invalidate() { if (!raf) { last = performance.now(); raf = requestAnimationFrame(frame); } }

      function frame(now: number) {
        raf = 0;
        const dt = Math.min(0.05, (now - last) / 1000); last = now;
        const k = still ? 1 : 1 - Math.exp(-dt * 5.5);
        let moving = dragging;
        for (const key of Object.keys(S) as (keyof typeof S)[]) {
          if (key === "yaw" && dragging) continue;
          if (!near(S[key], target[key])) { S[key] += (target[key] - S[key]) * k; moving = true; } else S[key] = target[key];
        }
        // камера дальше на узком экране, чтобы машина влезала
        const aspect = W / H;
        const narrow = aspect < 1.4;
        const far = narrow ? 1.12 * Math.pow(1.7 / aspect, 0.55) : 1.28 * (aspect < 1.7 ? Math.pow(1.7 / aspect, 0.85) : 1);
        if (cam.p.distanceTo(camT.p) > 0.002 || cam.l.distanceTo(camT.l) > 0.002) { cam.p.lerp(camT.p, k); cam.l.lerp(camT.l, k); moving = true; }

        hood.rotation.z = S.hood;
        trunk.rotation.z = -S.trunk;
        toolbox.position.y = 0.75 + S.box * 0.45;
        toolbox.rotation.y = S.box * 0.5;
        lift.position.y = S.lift * 0.85;
        yaw.rotation.y = S.yaw;
        liftRig.visible = S.lift > 0.01;
        const lh = S.lift * 0.85 + PLAT; // высота площадки (под днищем)
        platform.position.y = lh;
        const ang = Math.asin(Math.min(0.95, (lh - 0.06) / BAR));
        for (const b of bars) { b.position.y = (lh + 0.06) / 2; b.rotation.z = ang * b.userData.d; }
        for (const w of wheels) {
          const drop = S.lift * 0.22;
          w.g.position.y = WY - drop;
          const top = 0.5 + drop; // до кузова
          w.coil.position.y = 0.05; w.coil.scale.y = top - 0.05;
          w.shock.position.y = top / 2 + 0.03; w.shock.scale.y = top;
          w.coil.visible = w.shock.visible = S.lift > 0.02;
          const front = w.x > 0 && w.z > 0;
          w.g.position.z = w.z + (front ? S.wheel * 0.55 : 0);
          (w.disc.material as T.MeshStandardMaterial).emissiveIntensity = S.wheel * 1.6;
        }
        if (target.wheel > 0 && !still) { spinA -= dt * 6; moving = true; }
        wheels[0].spin.rotation.z = spinA * S.wheel;
        if (target.glow > 0 && !still) { pulse += dt; moving = true; }
        M.glow.emissiveIntensity = 0.2 + S.glow * (1.2 + Math.sin(pulse * 4) * 0.6);

        // на узком экране смотрим ближе к центру машины, чтобы она не уезжала в угол
        const look = narrow ? cam.l.clone().multiply(new THREE.Vector3(0.45, 1, 0.45)) : cam.l;
        const dir = cam.p.clone().sub(cam.l);
        camera.position.copy(look).add(dir.multiplyScalar(far));
        camera.lookAt(look);
        renderer.render(scene, camera);

        // подписи-точки поверх канваса
        zones.forEach((z, i) => {
          const b = pins.current[i]; const a = ANCHORS[z.id];
          if (!b || !a) return;
          v.set(...a);
          if (z.id === "wheels") v.z += S.wheel * 0.55;
          car.localToWorld(v);
          v.project(camera);
          b.style.transform = `translate(${(v.x * 0.5 + 0.5) * W}px, ${(-v.y * 0.5 + 0.5) * H}px)`;
          b.style.opacity = v.z < 1 ? "1" : "0";
        });

        if (moving) raf = requestAnimationFrame(frame);
      }

      // ---------- поворот пальцем и выбор детали ----------
      const ray = new THREE.Raycaster();
      const ndc = new THREE.Vector2();
      let downX = 0, downY = 0, startYaw = 0, moved = false, pid = -1;
      const hit = (e: PointerEvent) => {
        const r = canvas.getBoundingClientRect();
        ndc.set(((e.clientX - r.left) / r.width) * 2 - 1, -((e.clientY - r.top) / r.height) * 2 + 1);
        ray.setFromCamera(ndc, camera);
        for (const h of ray.intersectObject(yaw, true)) {
          if (!h.object.visible) continue;
          if (h.object.userData.zoneAt) { const z = h.object.userData.zoneAt(car.worldToLocal(h.point.clone())); if (z) return z as string; return null; }
          let o: T.Object3D | null = h.object; while (o && !o.userData.zone) o = o.parent; if (o) return o.userData.zone as string;
        }
        return null;
      };
      const down = (e: PointerEvent) => { pid = e.pointerId; downX = e.clientX; downY = e.clientY; startYaw = S.yaw; moved = false; };
      const move = (e: PointerEvent) => {
        if (pid !== e.pointerId) {
          if (e.pointerType === "mouse") canvas.style.cursor = hit(e) ? "pointer" : "grab";
          return;
        }
        const dx = e.clientX - downX, dy = e.clientY - downY;
        if (!moved && Math.abs(dx) > 6 && Math.abs(dx) > Math.abs(dy)) { moved = true; dragging = true; canvas.setPointerCapture(e.pointerId); }
        if (moved) { S.yaw = target.yaw = startYaw + dx * 0.008; invalidate(); }
      };
      const up = (e: PointerEvent) => {
        if (pid !== e.pointerId) return;
        pid = -1;
        if (moved) { dragging = false; invalidate(); return; }
        const z = hit(e);
        if (z) pickRef.current(z);
      };
      canvas.addEventListener("pointerdown", down);
      canvas.addEventListener("pointermove", move);
      canvas.addEventListener("pointerup", up);
      canvas.addEventListener("pointercancel", () => { pid = -1; dragging = false; });

      select(curRef.current);
      api.current = { select };
      resize();

      return () => {
        cancelAnimationFrame(raf);
        ro.disconnect();
        api.current = null;
        geos.forEach((g) => g.dispose());
        Object.values(M).forEach((m) => m.dispose());
        logoTex.dispose(); shTex.dispose(); logoMat.dispose();
        alive = false; glbMats.forEach((m) => m.dispose()); glbTex.forEach((t) => t.dispose());
        scene.environment?.dispose(); pmrem.dispose();
        renderer.dispose();
        canvas.remove();
      };
    };

    // грузим three.js, только когда блок рядом с экраном
    const io = new IntersectionObserver((es) => {
      if (es.some((x) => x.isIntersecting)) { io.disconnect(); start(); }
    }, { rootMargin: "400px" });
    io.observe(el);

    return () => { dead = true; io.disconnect(); dispose?.(); };
  }, [zones]);

  return (
    <div className={`c3 ${state}`} ref={box}>
      {state !== "ready" && <div className="c3-fallback">{children}</div>}
      {state === "ready" && zones.map((x, i) => (
        <button
          key={x.id}
          ref={(b) => { pins.current[i] = b; }}
          type="button"
          className={`xr-pin c3-pin up${x.id === cur ? " on" : ""}`}
          aria-pressed={x.id === cur}
          aria-label={x.label}
          onClick={() => onPick(x.id)}
        >
          <i aria-hidden="true">{i + 1}</i>
          <span aria-hidden="true">{x.label}</span>
        </button>
      ))}
      {state === "ready" && <p className="c3-hint" aria-hidden="true">Крутите машинку · нажмите на деталь</p>}
    </div>
  );
}

"use client";
// 3D-бокс FOX: чёрная M3 на двухстоечном подъёмнике под шестиугольными лампами.
// Режим «Рентген» делает кузов полупрозрачным — видно двигатель, коробку, кардан, редуктор,
// подвеску, тормоза и выхлоп. Узлы собраны из простых фигур и помечены тегами (tag),
// по которым src/data/anatomy.ts подсвечивает выбранную деталь и наводит камеру.
// Кадр рисуется только во время движения; three.js грузится, когда блок рядом с экраном.
import { useEffect, useRef, useState } from "react";
import type * as T from "three";
import type { Part, View } from "@/data/anatomy";

type Props = {
  pins: Part[]; // детали текущей системы (точки на машине)
  focus: Part | null;
  onPick: (tag: string) => void;
  children?: React.ReactNode; // заглушка без WebGL
};
type Api = { focus: (p: Part | null) => void; view: (v: "overview" | "under") => void; turn: (d: number) => void; xray: (on: boolean) => void };

const LIFT = 1.15; // на сколько поднята машина в общем виде
const LIFT_UNDER = 1.9; // для осмотра снизу подъёмник поднимает выше
const liftFor = (v?: View) => (v === "under" ? LIFT_UNDER : LIFT);
const fovFor = (v?: View | "underAll") => (v === "underAll" ? 68 : v === "under" ? 52 : 36);
const VIEW: Record<View, [number, number, number, number]> = { // направление на камеру (x, y, z) и дистанция
  side: [0.35, 0.2, 1, 2.3],
  under: [0.4, -0.8, 0.55, 2.4],
  front: [1, 0.3, 0.45, 2.5],
  rear: [-1, 0.2, 0.45, 2.7],
  top: [0.35, 1, 0.6, 2.3],
};

export default function Garage3D({ pins, focus, onPick, children }: Props) {
  const box = useRef<HTMLDivElement>(null);
  const pinEls = useRef<(HTMLButtonElement | null)[]>([]);
  const api = useRef<Api | null>(null);
  const pinsRef = useRef(pins);
  const focusRef = useRef(focus);
  const pickRef = useRef(onPick);
  const [state, setState] = useState<"wait" | "ready" | "fail">("wait");
  const [xray, setXray] = useState(true);
  const [under, setUnder] = useState(false);
  pickRef.current = onPick;
  pinsRef.current = pins;

  useEffect(() => { focusRef.current = focus; api.current?.focus(focus); }, [focus]);
  useEffect(() => { api.current?.xray(xray); }, [xray]);

  useEffect(() => {
    const el = box.current;
    if (!el) return;
    let dispose: (() => void) | undefined;
    let dead = false;

    const start = async () => {
      let THREE: typeof import("three");
      let RoomEnvironment: typeof import("three/examples/jsm/environments/RoomEnvironment.js").RoomEnvironment;
      try {
        THREE = await import("three");
        RoomEnvironment = (await import("three/examples/jsm/environments/RoomEnvironment.js")).RoomEnvironment;
      } catch { if (!dead) setState("fail"); return; }
      if (dead) return;
      try { dispose = build(THREE, RoomEnvironment); setState("ready"); } catch { setState("fail"); }
    };

    const build = (THREE: typeof import("three"), RoomEnvironment: typeof import("three/examples/jsm/environments/RoomEnvironment.js").RoomEnvironment) => {
      const still = matchMedia("(prefers-reduced-motion: reduce)").matches;
      const renderer = new THREE.WebGLRenderer({ antialias: true, alpha: false, powerPreference: "high-performance" });
      renderer.setPixelRatio(Math.min(devicePixelRatio, 2));
      renderer.outputColorSpace = THREE.SRGBColorSpace;
      renderer.toneMapping = THREE.ACESFilmicToneMapping;
      renderer.toneMappingExposure = 1.0;
      renderer.setClearColor(0x07080a, 1);
      const canvas = renderer.domElement;
      canvas.className = "g3-canvas";
      el.prepend(canvas);

      const scene = new THREE.Scene();
      scene.fog = new THREE.Fog(0x07080a, 11, 24);
      const pmrem = new THREE.PMREMGenerator(renderer);
      scene.environment = pmrem.fromScene(new RoomEnvironment(), 0.04).texture;
      scene.environmentIntensity = 0.55;
      const camera = new THREE.PerspectiveCamera(36, 1, 0.05, 60);
      scene.add(new THREE.HemisphereLight(0xdfe8ff, 0x101010, 0.7));
      const key = new THREE.DirectionalLight(0xffffff, 1.3); key.position.set(3, 8, 4); scene.add(key);
      const fill = new THREE.DirectionalLight(0xffffff, 0.5); fill.position.set(-4, 2, -3); scene.add(fill);
      const under = new THREE.PointLight(0xffffff, 6, 6, 1.6); under.position.set(0.4, 0.4, 0); scene.add(under); // подсветка днища

      const geos: T.BufferGeometry[] = [];
      const mats: T.Material[] = [];
      const texs: T.Texture[] = [];
      const G = <K extends T.BufferGeometry>(g: K) => { geos.push(g); return g; };
      const std = (color: number, rough = 0.55, metal = 0.3, extra: T.MeshStandardMaterialParameters = {}) => {
        const m = new THREE.MeshStandardMaterial({ color, roughness: rough, metalness: metal, ...extra }); mats.push(m); return m;
      };

      // ---------- бокс: пол в шашку, шестиугольные лампы, стены ----------
      const ck = document.createElement("canvas"); ck.width = ck.height = 256;
      const cx = ck.getContext("2d")!;
      for (let i = 0; i < 4; i++) for (let j = 0; j < 4; j++) { cx.fillStyle = (i + j) % 2 ? "#2a2d33" : "#3a3e45"; cx.fillRect(i * 64, j * 64, 64, 64); }
      const floorTex = new THREE.CanvasTexture(ck); floorTex.wrapS = floorTex.wrapT = THREE.RepeatWrapping; floorTex.repeat.set(10, 10); floorTex.colorSpace = THREE.SRGBColorSpace; floorTex.anisotropy = 8; texs.push(floorTex);
      const floor = new THREE.Mesh(G(new THREE.PlaneGeometry(40, 40)), std(0xffffff, 0.35, 0.1, { map: floorTex }));
      floor.rotation.x = -Math.PI / 2; scene.add(floor);
      // мягкая тень под машиной
      const sh = document.createElement("canvas"); sh.width = sh.height = 128;
      const sx = sh.getContext("2d")!; const grd = sx.createRadialGradient(64, 64, 6, 64, 64, 64);
      grd.addColorStop(0, "rgba(0,0,0,0.75)"); grd.addColorStop(1, "rgba(0,0,0,0)"); sx.fillStyle = grd; sx.fillRect(0, 0, 128, 128);
      const shTex = new THREE.CanvasTexture(sh); texs.push(shTex);
      const shadowMat = new THREE.MeshBasicMaterial({ map: shTex, transparent: true, depthWrite: false }); mats.push(shadowMat);
      const shadow = new THREE.Mesh(G(new THREE.PlaneGeometry(6.5, 3.4)), shadowMat); shadow.rotation.x = -Math.PI / 2; shadow.position.y = 0.005; scene.add(shadow);

      // потолок из шестиугольников: светящиеся планки (одна геометрия, много копий)
      const ledMat = new THREE.MeshBasicMaterial({ color: 0xffffff }); mats.push(ledMat);
      const R = 0.62, barG = G(new THREE.BoxGeometry(R, 0.035, 0.05));
      const edges: [number, number, number][] = [];
      const seen = new Set<string>();
      for (let q = -6; q <= 6; q++) for (let r = -5; r <= 5; r++) {
        const hx = R * 1.5 * q, hz = R * Math.sqrt(3) * (r + q / 2);
        if (Math.hypot(hx, hz) > 6.4) continue;
        for (let k = 0; k < 6; k++) {
          const a = (Math.PI / 3) * k, b = a + Math.PI / 3;
          const ax = hx + R * Math.cos(a), az = hz + R * Math.sin(a), bx = hx + R * Math.cos(b), bz = hz + R * Math.sin(b);
          const key = [ax, az, bx, bz].map((v) => v.toFixed(2)).sort().join();
          if (seen.has(key)) continue; seen.add(key);
          edges.push([(ax + bx) / 2, (az + bz) / 2, Math.atan2(bz - az, bx - ax)]);
        }
      }
      const leds = new THREE.InstancedMesh(barG, ledMat, edges.length);
      const m4 = new THREE.Matrix4(), q4 = new THREE.Quaternion(), s4 = new THREE.Vector3(1, 1, 1);
      edges.forEach(([x, z, ang], i) => { q4.setFromAxisAngle(new THREE.Vector3(0, 1, 0), -ang); m4.compose(new THREE.Vector3(x, 4.3, z), q4, s4); leds.setMatrixAt(i, m4); });
      scene.add(leds);
      // стены
      const wallMat = std(0x111317, 0.9, 0);
      for (const [x, z, ry] of [[0, -7, 0], [-7.5, 0, Math.PI / 2], [7.5, 0, -Math.PI / 2]] as const) {
        const w = new THREE.Mesh(G(new THREE.PlaneGeometry(16, 6)), wallMat); w.position.set(x, 3, z); w.rotation.y = ry; scene.add(w);
      }

      // ---------- подъёмник: две синие стойки, каретки и лапы ----------
      const liftBlue = std(0x1c3fb0, 0.45, 0.4), liftDark = std(0x23262b, 0.5, 0.6), padMat = std(0x111111, 0.9, 0);
      const lift = new THREE.Group(); scene.add(lift);
      const carriages: T.Group[] = [];
      // наклейка FOX на стойке
      const lc = document.createElement("canvas"); lc.width = 128; lc.height = 512;
      const lx = lc.getContext("2d")!; lx.fillStyle = "#1c3fb0"; lx.fillRect(0, 0, 128, 512);
      lx.save(); lx.translate(78, 470); lx.rotate(-Math.PI / 2); lx.fillStyle = "#f47634"; lx.font = "900 72px Arial, sans-serif"; lx.fillText("FOX", 0, 0); lx.restore();
      const labelTex = new THREE.CanvasTexture(lc); labelTex.colorSpace = THREE.SRGBColorSpace; texs.push(labelTex);
      const labelMat = std(0xffffff, 0.5, 0.2, { map: labelTex });
      for (const s of [1, -1]) {
        const post = new THREE.Mesh(G(new THREE.BoxGeometry(0.34, 3.7, 0.34)), [liftBlue, liftBlue, liftBlue, liftBlue, s > 0 ? labelMat : liftBlue, s > 0 ? liftBlue : labelMat]);
        post.position.set(-0.1, 1.85, s * 1.62); lift.add(post);
        const base = new THREE.Mesh(G(new THREE.BoxGeometry(0.7, 0.04, 0.6)), liftDark); base.position.set(-0.1, 0.02, s * 1.62); lift.add(base);
        const car = new THREE.Group(); car.position.set(-0.1, LIFT, s * 1.62); lift.add(car); carriages.push(car);
        const cb = new THREE.Mesh(G(new THREE.BoxGeometry(0.42, 0.42, 0.2)), liftDark); cb.position.set(0, 0.05, -s * 0.24); car.add(cb);
        for (const ax of [1, -1]) { // лапы к точкам подъёма
          const tx = ax * 0.95 + 0.1, tz = -s * 1.08, len = Math.hypot(tx, tz);
          const arm = new THREE.Mesh(G(new THREE.BoxGeometry(len, 0.06, 0.09)), liftDark);
          arm.position.set(tx / 2, -0.02, tz / 2); arm.rotation.y = -Math.atan2(tz, tx); car.add(arm);
          const pad = new THREE.Mesh(G(new THREE.CylinderGeometry(0.07, 0.07, 0.06, 16)), padMat); pad.position.set(tx, 0.03, tz); car.add(pad);
        }
      }
      const beam = new THREE.Mesh(G(new THREE.BoxGeometry(0.2, 0.14, 3.6)), liftBlue); beam.position.set(-0.1, 3.75, 0); lift.add(beam);

      // ---------- машина ----------
      const carG = new THREE.Group(); carG.position.y = LIFT; scene.add(carG);
      const tagged = new Map<string, T.Mesh[]>();
      const pickables: T.Mesh[] = [];
      const add = (m: T.Mesh, tags: string[]) => {
        m.userData.tags = tags; m.userData.baseEmissive = (m.material as T.MeshStandardMaterial).emissive?.clone?.();
        for (const t of tags) (tagged.get(t) ?? tagged.set(t, []).get(t)!).push(m);
        pickables.push(m); carG.add(m); return m;
      };
      // каждая деталь — свой материал, чтобы подсветка не задевала соседей
      const mat = (color: number, rough = 0.5, metal = 0.5) => std(color, rough, metal, { emissive: 0x000000 });
      const C = {
        dark: 0x2b2e33, steel: 0x9aa1a9, black: 0x121315, rubber: 0x0d0d0d, carbon: 0x1a1a1a,
        shock: 0xe8b33b, spring: 0x7d5cff, arm: 0x9b3a26, ball: 0xff8d4f, caliper: 0xf47634, line: 0xc8783f, exhaust: 0xb8bec6,
        cat: 0xd0d4d9, radiator: 0x343a41, filter: 0x2b5fd9, coil: 0xd94f2b, hose: 0x18191b, tank: 0x26292e, rack: 0x8c939b,
      };
      const v3 = (x: number, y: number, z: number) => new THREE.Vector3(x, y, z);
      const boxM = (tags: string[], color: number, [w, h, d]: number[], [x, y, z]: number[], rough?: number, metal?: number) => {
        const m = new THREE.Mesh(G(new THREE.BoxGeometry(w, h, d)), mat(color, rough, metal)); m.position.set(x, y, z); return add(m, tags);
      };
      const rod = (tags: string[], color: number, r: number, a: T.Vector3, b: T.Vector3, rTop = r, seg = 14) => {
        const len = a.distanceTo(b);
        const m = new THREE.Mesh(G(new THREE.CylinderGeometry(rTop, r, len, seg)), mat(color));
        m.position.copy(a).add(b).multiplyScalar(0.5);
        m.quaternion.setFromUnitVectors(v3(0, 1, 0), b.clone().sub(a).normalize());
        return add(m, tags);
      };
      const tube = (tags: string[], color: number, r: number, pts: T.Vector3[], rough = 0.4, metal = 0.7) => {
        const m = new THREE.Mesh(G(new THREE.TubeGeometry(new THREE.CatmullRomCurve3(pts), Math.max(16, pts.length * 12), r, 10)), mat(color, rough, metal));
        return add(m, tags);
      };
      const ball = (tags: string[], color: number, r: number, p: T.Vector3) => { const m = new THREE.Mesh(G(new THREE.SphereGeometry(r, 20, 14)), mat(color, 0.35, 0.6)); m.position.copy(p); return add(m, tags); };
      const coil = (tags: string[], color: number, a: T.Vector3, b: T.Vector3, rad = 0.075, turns = 6) => {
        const dir = b.clone().sub(a), len = dir.length(); dir.normalize();
        const pts: T.Vector3[] = []; for (let i = 0; i <= turns * 24; i++) { const t = i / (turns * 24), ang = t * turns * Math.PI * 2; pts.push(v3(Math.cos(ang) * rad, t * len, Math.sin(ang) * rad)); }
        const m = new THREE.Mesh(G(new THREE.TubeGeometry(new THREE.CatmullRomCurve3(pts), turns * 40, 0.013, 6)), mat(color, 0.4, 0.5));
        m.position.copy(a); m.quaternion.setFromUnitVectors(v3(0, 1, 0), dir); return add(m, tags);
      };

      // двигатель (рядная шестёрка) и навесное
      boxM(["block"], C.dark, [0.66, 0.4, 0.4], [1.35, 0.52, 0], 0.6, 0.5);
      boxM(["head"], C.steel, [0.62, 0.12, 0.36], [1.35, 0.78, 0], 0.4, 0.7);
      boxM(["head"], C.carbon, [0.56, 0.05, 0.28], [1.35, 0.86, 0], 0.7, 0.2);
      for (let i = 0; i < 6; i++) rod(["coil"], C.coil, 0.025, v3(1.13 + i * 0.088, 0.86, 0), v3(1.13 + i * 0.088, 0.94, 0));
      rod(["fuelrail"], C.steel, 0.018, v3(1.07, 0.8, 0.22), v3(1.63, 0.8, 0.22));
      boxM(["head"], C.black, [0.5, 0.12, 0.12], [1.35, 0.72, 0.3], 0.6, 0.2); // впуск
      boxM(["airbox"], C.black, [0.3, 0.14, 0.22], [1.75, 0.78, -0.45], 0.7, 0.1);
      tube(["airbox"], C.hose, 0.035, [v3(1.62, 0.78, -0.45), v3(1.5, 0.72, -0.42), v3(1.42, 0.64, -0.4)]);
      for (const x of [1.18, 1.52]) {
        const t = new THREE.Mesh(G(new THREE.TorusGeometry(0.06, 0.035, 10, 20)), mat(C.exhaust, 0.35, 0.8)); t.position.set(x, 0.58, -0.38); t.rotation.y = Math.PI / 2; add(t, ["turbo"]);
        rod(["turbo"], C.exhaust, 0.045, v3(x, 0.58, -0.34), v3(x, 0.58, -0.44));
      }
      boxM(["oilpan"], C.dark, [0.52, 0.1, 0.34], [1.35, 0.28, 0], 0.5, 0.6);
      rod(["oilfilter"], C.filter, 0.045, v3(1.1, 0.42, 0.24), v3(1.1, 0.42, 0.34));
      boxM(["radiator"], C.radiator, [0.05, 0.42, 1.25], [2.03, 0.52, 0], 0.5, 0.6);
      tube(["hose"], C.hose, 0.025, [v3(2.0, 0.66, 0.35), v3(1.85, 0.7, 0.3), v3(1.68, 0.7, 0.15)], 0.8, 0.1);
      tube(["hose"], C.hose, 0.025, [v3(2.0, 0.38, -0.35), v3(1.85, 0.36, -0.25), v3(1.68, 0.42, -0.1)], 0.8, 0.1);
      const belt = new THREE.Mesh(G(new THREE.TorusGeometry(0.13, 0.012, 8, 40)), mat(C.rubber, 0.8, 0)); belt.position.set(1.7, 0.56, 0.08); belt.rotation.y = Math.PI / 2; belt.scale.set(1, 1.35, 1); add(belt, ["belt"]);
      for (const [y, z, r] of [[0.4, 0.08, 0.06], [0.72, 0.12, 0.045], [0.62, -0.06, 0.04]] as const) rod(["belt"], C.steel, r, v3(1.69, y, z), v3(1.72, y, z), r, 18);
      rod(["alternator"], C.steel, 0.07, v3(1.6, 0.5, 0.28), v3(1.6, 0.5, 0.4), 0.07, 18);
      rod(["starter"], C.steel, 0.05, v3(0.95, 0.38, -0.22), v3(1.12, 0.38, -0.22));
      rod(["master"], C.steel, 0.04, v3(0.78, 0.78, 0.5), v3(0.95, 0.78, 0.5));
      boxM(["master"], 0xe8d36a, [0.09, 0.07, 0.09], [0.88, 0.84, 0.5], 0.3, 0.1);

      // коробка, кардан, редуктор, приводы
      rod(["bellhousing"], C.dark, 0.17, v3(1.0, 0.46, 0), v3(0.82, 0.44, 0), 0.22, 20);
      rod(["gearbox"], C.dark, 0.15, v3(0.82, 0.43, 0), v3(0.2, 0.36, 0), 0.1, 20);
      rod(["driveshaft"], C.black, 0.035, v3(0.2, 0.35, 0), v3(-1.18, 0.33, 0));
      boxM(["driveshaft"], C.dark, [0.08, 0.08, 0.14], [-0.45, 0.34, 0], 0.6, 0.4);
      ball(["diff"], C.black, 0.15, v3(-1.35, 0.34, 0));
      rod(["diff"], C.dark, 0.1, v3(-1.35, 0.34, 0), v3(-1.6, 0.34, 0), 0.08);
      for (const s of [1, -1]) {
        rod(["axle"], C.black, 0.028, v3(-1.35, 0.34, s * 0.12), v3(-1.35, 0.35, s * 0.6));
        rod(["axle"], C.rubber, 0.05, v3(-1.35, 0.345, s * 0.5), v3(-1.35, 0.35, s * 0.6), 0.03);
        rod(["axle"], C.rubber, 0.05, v3(-1.35, 0.34, s * 0.14), v3(-1.35, 0.34, s * 0.24), 0.03);
      }

      // подвеска, тормоза и ступицы на каждом колесе
      for (const front of [true, false]) for (const s of [1, -1]) {
        const x = front ? 1.35 : -1.35, z = s * 0.75, hubZ = s * 0.63;
        const hub = new THREE.Mesh(G(new THREE.CylinderGeometry(0.08, 0.08, 0.07, 20)), mat(C.steel, 0.3, 0.8)); hub.position.set(x, 0.35, hubZ); hub.rotation.x = Math.PI / 2; add(hub, ["hub"]);
        const disc = new THREE.Mesh(G(new THREE.CylinderGeometry(0.22, 0.22, 0.025, 36)), mat(0x8e949b, 0.35, 0.85)); disc.position.set(x, 0.35, s * 0.6); disc.rotation.x = Math.PI / 2; add(disc, ["disc"]);
        const cal = new THREE.Mesh(G(new THREE.BoxGeometry(0.14, 0.16, 0.07)), mat(C.caliper, 0.35, 0.3)); cal.position.set(x - 0.15, 0.48, s * 0.58); cal.rotation.z = 0.7; add(cal, ["caliper"]);
        // амортизатор и пружина
        const sA = v3(x + (front ? 0 : -0.1), 0.38, s * 0.55), sB = v3(x + (front ? 0.03 : -0.14), 0.86, s * 0.5);
        rod(["shock"], C.shock, 0.032, sA, sB);
        if (front) coil(["spring"], C.spring, v3(x + 0.01, 0.56, s * 0.535), v3(x + 0.03, 0.82, s * 0.505), 0.075, 6);
        else coil(["spring"], C.spring, v3(-1.18, 0.3, s * 0.5), v3(-1.18, 0.62, s * 0.48), 0.07, 6);
        // рычаги и шаровая
        const bj = v3(x, 0.25, s * 0.6);
        rod(["arm"], C.arm, 0.03, bj, v3(x, 0.26, s * 0.2));
        rod(["arm"], C.arm, 0.028, bj, v3(x + (front ? -0.35 : 0.35), 0.27, s * 0.26));
        if (!front) rod(["arm"], C.arm, 0.025, v3(x, 0.45, s * 0.58), v3(x + 0.05, 0.47, s * 0.22));
        ball(["balljoint"], C.ball, 0.04, bj);
        // тормозная трубка от главного цилиндра
        tube(["brakeline"], C.line, 0.008, [v3(0.85, 0.74, 0.5), v3(0.8, 0.3, s * 0.4), front ? v3(x - 0.2, 0.3, s * 0.48) : v3(-0.6, 0.2, s * 0.42), v3(x - 0.08, 0.36, s * 0.56)], 0.4, 0.8);
        // стабилизатор: стойки
        rod(["stab"], C.steel, 0.012, v3(x + (front ? 0.15 : -0.15), 0.27, s * 0.5), v3(x + (front ? 0.15 : -0.15), 0.4, s * 0.52));
        if (front) {
          rod(["tierod"], C.rack, 0.016, v3(1.58, 0.3, s * 0.3), v3(1.5, 0.33, s * 0.6));
          ball(["tierod"], C.ball, 0.025, v3(1.5, 0.33, s * 0.6));
        }
        void z;
      }
      tube(["stab"], C.steel, 0.018, [v3(1.5, 0.27, -0.5), v3(1.48, 0.3, -0.35), v3(1.48, 0.3, 0.35), v3(1.5, 0.27, 0.5)], 0.35, 0.7);
      tube(["stab"], C.steel, 0.016, [v3(-1.2, 0.27, -0.5), v3(-1.22, 0.3, -0.3), v3(-1.22, 0.3, 0.3), v3(-1.2, 0.27, 0.5)], 0.35, 0.7);
      rod(["rack"], C.rack, 0.032, v3(1.6, 0.3, -0.3), v3(1.6, 0.3, 0.3));
      for (const s of [1, -1]) rod(["rack"], C.rubber, 0.04, v3(1.6, 0.3, s * 0.22), v3(1.6, 0.3, s * 0.32), 0.025);
      // подрамники (без подсветки)
      boxM(["subframe"], C.black, [0.08, 0.08, 0.6], [1.15, 0.26, 0], 0.6, 0.4);
      boxM(["subframe"], C.black, [0.08, 0.08, 0.6], [-1.05, 0.27, 0], 0.6, 0.4);
      for (const s of [1, -1]) boxM(["subframe"], C.black, [3.5, 0.05, 0.05], [0.05, 0.2, s * 0.45], 0.8, 0.2);

      // выхлоп: приёмные трубы → катализаторы → средние трубы → глушитель → 4 насадки
      for (const s of [1, -1]) {
        const zz = s * 0.13;
        tube(["downpipe"], C.exhaust, 0.035, [v3(1.35 + s * 0.17, 0.58, -0.38), v3(1.25 + s * 0.1, 0.4, -0.35), v3(1.0, 0.24, -0.18 + zz * 0.5), v3(0.6, 0.22, zz)], 0.35, 0.85);
        rod(["cat"], C.cat, 0.07, v3(0.55, 0.22, zz), v3(0.1, 0.22, zz), 0.07, 20);
        rod(["o2"], C.steel, 0.012, v3(0.62, 0.22, zz), v3(0.62, 0.3, zz));
        tube(["midpipe"], C.exhaust, 0.032, [v3(0.1, 0.22, zz), v3(-0.6, 0.22, zz), v3(-1.0, 0.24, zz * 1.4), v3(-1.6, 0.27, s * 0.32), v3(-1.8, 0.28, s * 0.36)], 0.35, 0.85);
      }
      boxM(["muffler"], C.exhaust, [0.34, 0.17, 1.25], [-1.95, 0.29, 0], 0.35, 0.8);
      for (const zt of [0.5, 0.62, -0.5, -0.62]) rod(["muffler"], C.exhaust, 0.04, v3(-2.1, 0.27, zt), v3(-2.28, 0.27, zt), 0.04, 18);
      // бак и топливная магистраль
      boxM(["tank"], C.tank, [0.55, 0.18, 0.95], [-0.82, 0.32, 0], 0.7, 0.2);
      tube(["fuelline"], C.line, 0.008, [v3(-0.6, 0.25, 0.3), v3(0.4, 0.22, 0.32), v3(1.0, 0.5, 0.3), v3(1.1, 0.8, 0.22)], 0.5, 0.6);

      // кузов M3: полупрозрачный в рентгене; колёса — отдельные детали
      let bodyMat: T.MeshStandardMaterial | null = null, glassMat: T.MeshPhysicalMaterial | null = null;
      const wheelMeshes: T.Mesh[] = [];
      let alive = true;
      const xrayState = { on: true, k: 1 };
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
          const base = srcMesh.material as T.MeshStandardMaterial;
          base.color.setScalar(0.85);
          for (const t of [base.map, base.normalMap, base.roughnessMap, base.metalnessMap]) if (t) texs.push(t);
          bodyMat = base.clone(); bodyMat.side = THREE.DoubleSide; mats.push(bodyMat, base);
          const wheelMat = base.clone(); wheelMat.side = THREE.DoubleSide; mats.push(wheelMat);
          glassMat = new THREE.MeshPhysicalMaterial({ color: 0x030405, roughness: 0.06, metalness: 0.2, clearcoat: 1, side: THREE.DoubleSide }); mats.push(glassMat);
          // координаты модели: нос в −x; см. Car3D-история в git (раскрой по колёсам/стёклам)
          const N = { frontX: -0.636, rearX: 0.52, floor: -0.316, wheelR: 0.15, wheelIn: 0.24 };
          const K = (2 * 1.35) / (N.rearX - N.frontX), CXN = (N.frontX + N.rearX) / 2, wy = N.floor + N.wheelR;
          const geo = srcMesh.geometry as T.BufferGeometry, pos = geo.getAttribute("position"), nor = geo.getAttribute("normal"), index = geo.index!;
          const Mw = srcMesh.matrixWorld, Nw = new THREE.Matrix3().getNormalMatrix(Mw);
          const wheelsN = [[N.frontX, -1], [N.frontX, 1], [N.rearX, -1], [N.rearX, 1]] as const;
          const parts: number[][] = [[], [], [], [], [], []]; // кузов, стёкла, колёса 0–3
          const a = new THREE.Vector3(), nv = new THREE.Vector3(), c = new THREE.Vector3();
          for (let t = 0; t < index.count; t += 3) {
            c.set(0, 0, 0); let ny = 0;
            for (let j = 0; j < 3; j++) { const v = index.getX(t + j); c.add(a.fromBufferAttribute(pos, v).applyMatrix4(Mw)); if (nor) ny += nv.fromBufferAttribute(nor, v).applyMatrix3(Nw).normalize().y; }
            c.multiplyScalar(1 / 3); ny /= 3;
            let part = 0;
            for (let i = 0; i < 4; i++) { const [wx, side] = wheelsN[i]; if (c.z * side > N.wheelIn && Math.hypot(c.x - wx, c.y - wy) < N.wheelR * 1.05) { part = 2 + i; break; } }
            if (!part && c.x > -0.36 && c.x < 0.67 && c.y > 0.05 && Math.abs(c.z) < 0.4 && !(ny > 0.9 && c.y > 0.24)) part = 1;
            parts[part].push(index.getX(t), index.getX(t + 1), index.getX(t + 2));
          }
          const holder = new THREE.Group(); holder.rotation.y = Math.PI; holder.scale.setScalar(K); holder.position.set(CXN * K, -N.floor * K, 0); carG.add(holder);
          const piece = (list: number[], m: T.Material) => {
            const g = new THREE.BufferGeometry();
            for (const [name, attr] of Object.entries(geo.attributes)) g.setAttribute(name, attr);
            g.setIndex(list); geos.push(g);
            const mesh = new THREE.Mesh(g, m); mesh.applyMatrix4(Mw); holder.add(mesh); return mesh;
          };
          const body = piece(parts[0], bodyMat); body.renderOrder = 5; body.userData.body = true;
          const glass = piece(parts[1], glassMat); glass.renderOrder = 5; glass.userData.body = true;
          for (let i = 0; i < 4; i++) {
            const wm = piece(parts[2 + i], wheelMat); wm.renderOrder = 4;
            wm.userData.tags = ["tire", "rim"]; for (const t of wm.userData.tags) (tagged.get(t) ?? tagged.set(t, []).get(t)!).push(wm);
            pickables.push(wm); wheelMeshes.push(wm);
          }
          // надпись сзади
          const tc = document.createElement("canvas"); tc.width = 1024; tc.height = 160;
          const tx = tc.getContext("2d")!;
          tx.fillStyle = "#070707"; tx.beginPath(); tx.roundRect(8, 8, 1008, 144, 26); tx.fill(); tx.strokeStyle = "rgba(244,118,52,0.9)"; tx.lineWidth = 6; tx.stroke();
          tx.fillStyle = "#f5f5f5"; tx.textAlign = "center"; tx.textBaseline = "middle"; tx.font = `italic 800 88px ${getComputedStyle(document.body).fontFamily || "Arial"}`; tx.fillText("My Life My Rules", 512, 84);
          const ttex = new THREE.CanvasTexture(tc); ttex.colorSpace = THREE.SRGBColorSpace; texs.push(ttex);
          const tm = new THREE.MeshBasicMaterial({ map: ttex, transparent: true, depthWrite: false }); mats.push(tm);
          const label = new THREE.Mesh(G(new THREE.PlaneGeometry(0.62, 0.097)), tm);
          label.position.set(-(0.95 - CXN) * K - 0.02, (0.05 - N.floor) * K, 0); label.rotation.y = -Math.PI / 2; label.renderOrder = 6; carG.add(label);
          applyXray(true); invalidate();
        } catch { /* без модели остаётся «скелет» машины */ }
      })();

      function applyXray(force = false) {
        const k = xrayState.k;
        if (!bodyMat || !glassMat) return;
        const xr = k > 0.01;
        for (const m of [bodyMat, glassMat]) {
          m.transparent = xr; m.depthWrite = !xr; m.opacity = 1 - 0.86 * k; if (force) m.needsUpdate = true;
        }
        for (const w of wheelMeshes) { const m = w.material as T.MeshStandardMaterial; m.transparent = xr; m.opacity = 1 - 0.55 * k; m.depthWrite = !xr; }
      }

      // ---------- камера ----------
      const target = v3(0.1, LIFT + 0.5, 0), tTarget = target.clone();
      const liftT = { y: LIFT, fov: 36 }; // цель для подъёмника и угла обзора
      const sph = { yaw: 0.3, pitch: -0.03, dist: 6.6 }, tSph = { ...sph };
      const setPreset = (p: Part | null) => {
        if (!p) { liftT.y = LIFT; liftT.fov = fovFor(); tTarget.set(0.1, LIFT + 0.5, 0); Object.assign(tSph, { yaw: 0.3, pitch: -0.03, dist: 6.6 }); return; }
        const [dx, dy, dz, dist] = VIEW[p.view];
        const side = p.at[2] < -0.05 ? -1 : 1;
        liftT.y = liftFor(p.view); liftT.fov = fovFor(p.view);
        tTarget.set(p.at[0], p.at[1] + liftT.y, p.at[2]);
        const d = v3(dx, dy, dz * side).normalize();
        Object.assign(tSph, { yaw: Math.atan2(d.z, d.x), pitch: Math.asin(d.y), dist });
      };
      const camPos = (s: typeof sph, t: T.Vector3) => v3(t.x + s.dist * Math.cos(s.pitch) * Math.cos(s.yaw), t.y + s.dist * Math.sin(s.pitch), t.z + s.dist * Math.cos(s.pitch) * Math.sin(s.yaw));

      // ---------- подсветка ----------
      let lit: T.Mesh[] = [];
      let pulse = 0;
      const highlight = (p: Part | null) => {
        for (const m of lit) (m.material as T.MeshStandardMaterial).emissive.setHex(0x000000);
        lit = p ? p.parts.flatMap((t) => tagged.get(t) ?? []) : [];
      };

      // ---------- размер и кадр ----------
      let W = 1, H = 1, raf = 0, last = performance.now(), dragging = false;
      const resize = () => { W = el.clientWidth; H = el.clientHeight; renderer.setSize(W, H, false); camera.aspect = W / H; camera.updateProjectionMatrix(); invalidate(); };
      const ro = new ResizeObserver(resize); ro.observe(el);
      function invalidate() { if (!raf) { last = performance.now(); raf = requestAnimationFrame(frame); } }
      const v = new THREE.Vector3();
      function frame(now: number) {
        raf = 0;
        const dt = Math.min(0.05, (now - last) / 1000); last = now;
        const k = still ? 1 : 1 - Math.exp(-dt * 5);
        let moving = dragging;
        // на узком экране отъезжаем дальше
        const narrow = W / H < 1.2 ? 1.25 : 1;
        for (const key of ["yaw", "pitch", "dist"] as const) {
          const want = key === "dist" ? tSph.dist * narrow : tSph[key];
          if (Math.abs(sph[key] - want) > 0.0008) { sph[key] += (want - sph[key]) * k; moving = true; } else sph[key] = want;
        }
        if (target.distanceTo(tTarget) > 0.001) { target.lerp(tTarget, k); moving = true; }
        if (Math.abs(carG.position.y - liftT.y) > 0.001) {
          carG.position.y += (liftT.y - carG.position.y) * k * 0.8; moving = true;
          for (const c of carriages) c.position.y = carG.position.y;
        }
        if (Math.abs(camera.fov - liftT.fov) > 0.05) { camera.fov += (liftT.fov - camera.fov) * k; camera.updateProjectionMatrix(); moving = true; }
        const xt = xrayState.on ? 1 : 0;
        if (Math.abs(xrayState.k - xt) > 0.005) { xrayState.k += (xt - xrayState.k) * k; applyXray(); moving = true; } else if (xrayState.k !== xt) { xrayState.k = xt; applyXray(true); }
        const cp = camPos(sph, target);
        if (cp.y < 0.12) cp.y = 0.12; // не уходим под пол
        camera.position.copy(cp); camera.lookAt(target);
        if (lit.length) {
          if (!still) { pulse += dt; moving = true; }
          const e = 0.55 + 0.35 * Math.sin(pulse * 4);
          for (const m of lit) { const mm = m.material as T.MeshStandardMaterial; mm.emissive.setHex(0xf47634); mm.emissiveIntensity = e; }
        }
        renderer.render(scene, camera);
        // точки-детали поверх канваса
        pinsRef.current.forEach((p, i) => {
          const b = pinEls.current[i]; if (!b) return;
          v.set(p.at[0], p.at[1] + carG.position.y, p.at[2]).project(camera);
          b.style.transform = `translate(${(v.x * 0.5 + 0.5) * W}px, ${(-v.y * 0.5 + 0.5) * H}px)`;
          b.style.opacity = v.z < 1 && Math.abs(v.x) < 1.05 && Math.abs(v.y) < 1.05 ? "1" : "0";
        });
        if (moving) raf = requestAnimationFrame(frame);
      }

      // ---------- мышь, палец, колесо ----------
      const ray = new THREE.Raycaster(), ndc = new THREE.Vector2();
      let pid = -1, downX = 0, downY = 0, sYaw = 0, sPitch = 0, moved = false, armed = false;
      const pickAt = (e: PointerEvent) => {
        const r = canvas.getBoundingClientRect();
        ndc.set(((e.clientX - r.left) / r.width) * 2 - 1, -((e.clientY - r.top) / r.height) * 2 + 1);
        ray.setFromCamera(ndc, camera);
        for (const h of ray.intersectObjects(pickables, false)) { const tags = h.object.userData.tags as string[] | undefined; if (tags?.length && tags[0] !== "subframe") return tags[0]; }
        return null;
      };
      const down = (e: PointerEvent) => { pid = e.pointerId; downX = e.clientX; downY = e.clientY; sYaw = tSph.yaw; sPitch = tSph.pitch; moved = false; armed = true; };
      const move = (e: PointerEvent) => {
        if (pid !== e.pointerId) { if (e.pointerType === "mouse") canvas.style.cursor = pickAt(e) ? "pointer" : "grab"; return; }
        const dx = e.clientX - downX, dy = e.clientY - downY;
        if (!moved && Math.hypot(dx, dy) > 6) { moved = true; dragging = true; canvas.setPointerCapture(e.pointerId); }
        if (moved) { tSph.yaw = sph.yaw = sYaw + dx * 0.008; tSph.pitch = sph.pitch = Math.max(-1.2, Math.min(1.2, sPitch + dy * 0.006)); invalidate(); }
      };
      const up = (e: PointerEvent) => {
        if (pid !== e.pointerId) return; pid = -1;
        if (moved) { dragging = false; invalidate(); return; }
        const tag = pickAt(e); if (tag) pickRef.current(tag);
      };
      // колесо мыши приближает только после клика по сцене, чтобы не мешать прокрутке страницы
      const wheel = (e: WheelEvent) => { if (!armed) return; e.preventDefault(); tSph.dist = Math.max(1.2, Math.min(11, tSph.dist * (1 + Math.sign(e.deltaY) * 0.12))); invalidate(); };
      const leave = () => { armed = false; };
      canvas.addEventListener("pointerdown", down);
      canvas.addEventListener("pointermove", move);
      canvas.addEventListener("pointerup", up);
      canvas.addEventListener("pointercancel", () => { pid = -1; dragging = false; });
      canvas.addEventListener("wheel", wheel, { passive: false });
      canvas.addEventListener("pointerleave", leave);

      api.current = {
        focus: (p) => { highlight(p); setPreset(p); invalidate(); },
        view: (vw) => {
          highlight(null);
          if (vw === "overview") { liftT.y = LIFT; liftT.fov = fovFor(); tTarget.set(0.1, LIFT + 0.5, 0); Object.assign(tSph, { yaw: 0.3, pitch: -0.03, dist: 6.6 }); }
          else { liftT.y = LIFT_UNDER; liftT.fov = fovFor("underAll"); tTarget.set(0, LIFT_UNDER + 0.25, 0); Object.assign(tSph, { yaw: 1.5, pitch: -1.32, dist: 1.95 }); }
          invalidate();
        },
        turn: (d) => { tSph.yaw += d; invalidate(); },
        xray: (on) => { xrayState.on = on; invalidate(); },
      };
      if (focusRef.current) api.current.focus(focusRef.current);
      resize();

      return () => {
        alive = false; cancelAnimationFrame(raf); ro.disconnect(); api.current = null;
        geos.forEach((g) => g.dispose()); mats.forEach((m) => m.dispose()); texs.forEach((t) => t.dispose());
        leds.dispose(); scene.environment?.dispose(); pmrem.dispose(); renderer.dispose(); canvas.remove();
      };
    };

    const io = new IntersectionObserver((es) => { if (es.some((x) => x.isIntersecting)) { io.disconnect(); start(); } }, { rootMargin: "400px" });
    io.observe(el);
    return () => { dead = true; io.disconnect(); dispose?.(); };
  }, []);

  return (
    <div className={`g3 ${state}`} ref={box}>
      {state !== "ready" && <div className="g3-fallback">{children}</div>}
      {state === "ready" && pins.map((p, i) => (
        <button key={p.id} ref={(b) => { pinEls.current[i] = b; }} type="button" className={`g3-pin${focus?.id === p.id ? " on" : ""}`}
          aria-label={p.name} onClick={() => onPick(p.parts[0])}>
          <i aria-hidden="true" />
          {focus?.id === p.id && <span>{p.name}</span>}
        </button>
      ))}
      {state === "ready" && (
        <div className="g3-bar">
          <span className="g3-hint">Тяните — повернуть · кликните по сцене и крутите колесо — ближе · нажмите на деталь</span>
          <button type="button" className="g3-btn ic" aria-label="Повернуть влево" onClick={() => api.current?.turn(-Math.PI / 4)}>⟲</button>
          <button type="button" className="g3-btn ic" aria-label="Повернуть вправо" onClick={() => api.current?.turn(Math.PI / 4)}>⟳</button>
          <button type="button" className={`g3-btn${under ? " on" : ""}`} onClick={() => { setUnder(true); api.current?.view("under"); }}>Снизу</button>
          <button type="button" className={`g3-btn${xray ? " on blue" : ""}`} aria-pressed={xray} onClick={() => setXray((v) => !v)}>Рентген</button>
          <button type="button" className="g3-btn" onClick={() => { setUnder(false); api.current?.view("overview"); }}>Общий вид</button>
        </div>
      )}
    </div>
  );
}

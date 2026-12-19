import { useEffect, useRef } from "react";
import {
  BoxGeometry,
  BufferAttribute,
  BufferGeometry,
  Color,
  EdgesGeometry,
  Group,
  LineBasicMaterial,
  LineSegments,
  Mesh,
  MeshBasicMaterial,
  PerspectiveCamera,
  Scene,
  Vector3,
  WebGLRenderer,
} from "three";

const FILLS = ["#ffffff", "#ffffff", "#ffe8a3", "#bfeccf", "#bcd9ff", "#ffc9d4", "#ffffff"];
const COUNT = 26;
const LINKS = 30;

type Node = { base: Vector3; phase: number; speed: number; group: Group };

const seeded = (seed: number) => () => {
  seed = (seed * 16807) % 2147483647;
  return (seed - 1) / 2147483646;
};

const NodeField = () => {
  const hostRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const host = hostRef.current;
    if (!host) return;
    const reduced = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    const rand = seeded(42);

    const renderer = new WebGLRenderer({ antialias: true, alpha: true });
    renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
    host.appendChild(renderer.domElement);

    const scene = new Scene();
    const camera = new PerspectiveCamera(42, 1, 0.1, 100);
    camera.position.set(0, 0, 17);

    const world = new Group();
    scene.add(world);

    const boxGeo = new BoxGeometry(2.3, 1.3, 0.12);
    const edgeGeo = new EdgesGeometry(boxGeo);
    const edgeMat = new LineBasicMaterial({ color: "#1d1b16" });
    const fillMats = FILLS.map((c) => new MeshBasicMaterial({ color: new Color(c) }));

    const nodes: Node[] = [];
    for (let i = 0; i < COUNT; i++) {
      const group = new Group();
      const mesh = new Mesh(boxGeo, fillMats[i % FILLS.length]);
      group.add(mesh, new LineSegments(edgeGeo, edgeMat));
      const base = new Vector3((rand() - 0.5) * 24, (rand() - 0.5) * 12, (rand() - 0.5) * 8);
      group.position.copy(base);
      world.add(group);
      nodes.push({ base, phase: rand() * 6.28, speed: 0.3 + rand() * 0.4, group });
    }

    const pairs: [number, number][] = [];
    for (let i = 0; i < LINKS; i++) {
      const a = Math.floor(rand() * COUNT);
      let b = Math.floor(rand() * COUNT);
      if (b === a) b = (b + 1) % COUNT;
      pairs.push([a, b]);
    }
    const linePos = new Float32Array(LINKS * 6);
    const lineGeo = new BufferGeometry();
    lineGeo.setAttribute("position", new BufferAttribute(linePos, 3));
    const lines = new LineSegments(lineGeo, new LineBasicMaterial({ color: "#1d1b16", transparent: true, opacity: 0.45 }));
    world.add(lines);

    const pointer = { x: 0, y: 0, sx: 0, sy: 0 };

    const resize = () => {
      const w = host.clientWidth;
      const h = host.clientHeight;
      renderer.setSize(w, h);
      camera.aspect = w / h;
      camera.position.z = w < 700 ? 26 : 17;
      camera.updateProjectionMatrix();
    };

    const draw = (t: number) => {
      pointer.sx += (pointer.x - pointer.sx) * 0.05;
      pointer.sy += (pointer.y - pointer.sy) * 0.05;
      world.rotation.y = pointer.sx * 0.35 + Math.sin(t * 0.12) * 0.12;
      world.rotation.x = -pointer.sy * 0.22;
      for (const n of nodes) {
        n.group.position.set(
          n.base.x + Math.sin(t * n.speed + n.phase) * 0.5,
          n.base.y + Math.cos(t * n.speed * 0.8 + n.phase) * 0.6,
          n.base.z,
        );
        n.group.rotation.z = Math.sin(t * n.speed + n.phase) * 0.06;
      }
      pairs.forEach(([a, b], i) => {
        const pa = nodes[a].group.position;
        const pb = nodes[b].group.position;
        linePos.set([pa.x, pa.y, pa.z, pb.x, pb.y, pb.z], i * 6);
      });
      lineGeo.attributes.position.needsUpdate = true;
      renderer.render(scene, camera);
    };

    const onMove = (e: PointerEvent) => {
      pointer.x = (e.clientX / window.innerWidth - 0.5) * 2;
      pointer.y = (e.clientY / window.innerHeight - 0.5) * 2;
    };

    resize();
    const ro = new ResizeObserver(resize);
    ro.observe(host);
    window.addEventListener("pointermove", onMove);

    let visible = true;
    const io = new IntersectionObserver(([e]) => {
      visible = e.isIntersecting;
    });
    io.observe(host);

    let raf = 0;
    const start = performance.now();
    const loop = () => {
      raf = requestAnimationFrame(loop);
      if (visible) draw((performance.now() - start) / 1000);
    };
    if (reduced) draw(1);
    else loop();

    return () => {
      cancelAnimationFrame(raf);
      ro.disconnect();
      io.disconnect();
      window.removeEventListener("pointermove", onMove);
      boxGeo.dispose();
      edgeGeo.dispose();
      edgeMat.dispose();
      fillMats.forEach((m) => m.dispose());
      lineGeo.dispose();
      renderer.dispose();
      renderer.domElement.remove();
    };
  }, []);

  return <div ref={hostRef} className="absolute inset-0" aria-hidden="true" />;
};

export default NodeField;

import { useEffect, useRef, useState } from "react";
import { animate, motion, useInView, useMotionValue, useMotionValueEvent, useReducedMotion, useTransform } from "motion/react";
import type { MotionValue } from "motion/react";

const DURATION = 9;
const HOLD = 3;
const INK = "#1d1b16";
const ACCENT = "#ff7a1a";
const FONT = "'Bricolage Grotesque', sans-serif";

type Progress = MotionValue<number>;

const BOXES = [
  { x: 40, y: 120, w: 130, label: "Mobile app", fill: "#ffe8a3", at: 0.3 },
  { x: 250, y: 120, w: 130, label: "API gateway", fill: "#bcd9ff", at: 0.42 },
  { x: 460, y: 40, w: 130, label: "Auth service", fill: "#bfeccf", at: 0.54 },
  { x: 460, y: 200, w: 130, label: "User database", fill: "#ffc9d4", at: 0.66 },
];

const EDGES = [
  { d: "M170 150 L250 150", from: 0.36, to: 0.44 },
  { d: "M380 150 C420 150 420 70 460 70", from: 0.48, to: 0.58 },
  { d: "M380 150 C420 150 420 230 460 230", from: 0.6, to: 0.7 },
  { d: "M525 100 L525 200", from: 0.72, to: 0.82 },
];

const PLANS = [
  { x: 50, name: "Starter", fill: "#ffffff", at: 0.46 },
  { x: 240, name: "Team", fill: "#ffe3c9", at: 0.56 },
  { x: 430, name: "Scale", fill: "#ffffff", at: 0.66 },
];

const usePlayback = (inView: boolean, reduced: boolean | null) => {
  const p = useMotionValue(reduced ? 1 : 0);
  useEffect(() => {
    if (reduced || !inView) return;
    p.set(0);
    const controls = animate(p, 1, { duration: DURATION, ease: "linear", repeat: Infinity, repeatDelay: HOLD });
    return () => controls.stop();
  }, [inView, reduced, p]);
  return p;
};

const Pop = ({ at, p, children, origin }: { at: number; p: Progress; children: React.ReactNode; origin: string }) => {
  const scale = useTransform(p, [at, at + 0.07], [0.6, 1]);
  const opacity = useTransform(p, [at, at + 0.04], [0, 1]);
  return (
    <motion.g style={{ scale, opacity, transformOrigin: origin, transformBox: "view-box" }}>{children}</motion.g>
  );
};

const FlowCanvas = ({ p }: { p: Progress }) => (
  <svg viewBox="0 0 640 290" className="w-full" role="img" aria-label="A flowchart being drawn: app, gateway, auth service and database">
    {EDGES.map((e) => (
      <Edge key={e.d} e={e} p={p} />
    ))}
    {BOXES.map((b) => (
      <Pop key={b.label} at={b.at} p={p} origin={`${b.x + b.w / 2}px ${b.y + 30}px`}>
        <rect x={b.x + 4} y={b.y + 4} width={b.w} height={60} rx={10} fill={INK} />
        <rect x={b.x} y={b.y} width={b.w} height={60} rx={10} fill={b.fill} stroke={INK} strokeWidth={2} />
        <text x={b.x + b.w / 2} y={b.y + 36} textAnchor="middle" fontSize={15} fontWeight={600} fill={INK} fontFamily={FONT}>
          {b.label}
        </text>
      </Pop>
    ))}
  </svg>
);

const Edge = ({ e, p }: { e: (typeof EDGES)[number]; p: Progress }) => {
  const len = useTransform(p, [e.from, e.to], [0, 1]);
  return <motion.path d={e.d} fill="none" stroke={INK} strokeWidth={2.5} strokeLinecap="round" style={{ pathLength: len }} />;
};

const Bar = ({ x, y, w, h = 8, c = "#1d1b1633" }: { x: number; y: number; w: number; h?: number; c?: string }) => (
  <rect x={x} y={y} width={w} height={h} rx={h / 2} fill={c} />
);

const WireCanvas = ({ p }: { p: Progress }) => {
  const frame = useTransform(p, [0.28, 0.4], [0, 1]);
  return (
    <svg viewBox="0 0 640 290" className="w-full" role="img" aria-label="A pricing page wireframe being sketched: header, three plan cards and buttons">
      <motion.rect
        x={30}
        y={10}
        width={580}
        height={270}
        rx={12}
        fill="#fff"
        stroke={INK}
        strokeWidth={2.5}
        style={{ pathLength: frame }}
      />
      <Pop at={0.34} p={p} origin="320px 30px">
        <rect x={30} y={10} width={580} height={36} rx={12} fill="#efe8d8" stroke={INK} strokeWidth={2} />
        <rect x={48} y={21} width={44} height={14} rx={4} fill={INK} />
        <Bar x={400} y={25} w={40} />
        <Bar x={450} y={25} w={40} />
        <Bar x={500} y={25} w={40} />
        <rect x={550} y={19} width={46} height={18} rx={9} fill={ACCENT} stroke={INK} strokeWidth={1.5} />
      </Pop>
      <Pop at={0.4} p={p} origin="320px 68px">
        <Bar x={230} y={62} w={180} h={14} c={INK} />
        <Bar x={265} y={84} w={110} />
      </Pop>
      {PLANS.map((pl, i) => (
        <Pop key={pl.name} at={pl.at} p={p} origin={`${pl.x + 80}px 175px`}>
          <rect x={pl.x + 4} y={108} width={160} height={162} rx={10} fill={INK} />
          <rect x={pl.x} y={104} width={160} height={162} rx={10} fill={pl.fill} stroke={INK} strokeWidth={2} />
          <text x={pl.x + 16} y={130} fontSize={14} fontWeight={700} fill={INK} fontFamily={FONT}>
            {pl.name}
          </text>
          <Bar x={pl.x + 16} y={142} w={70} h={18} c={INK} />
          <Bar x={pl.x + 16} y={176} w={120} />
          <Bar x={pl.x + 16} y={192} w={100} />
          <Bar x={pl.x + 16} y={208} w={112} />
          <rect x={pl.x + 16} y={232} width={128} height={22} rx={11} fill={i === 1 ? ACCENT : "#fff"} stroke={INK} strokeWidth={2} />
        </Pop>
      ))}
    </svg>
  );
};

type PanelProps = {
  title: string;
  prompt: string;
  status: [string, string, string];
  canvas: (p: Progress) => React.ReactNode;
  inView: boolean;
  reduced: boolean | null;
};

const Panel = ({ title, prompt, status, canvas, inView, reduced }: PanelProps) => {
  const p = usePlayback(inView, reduced);
  const [chars, setChars] = useState(reduced ? prompt.length : 0);
  const [label, setLabel] = useState(status[0]);

  useMotionValueEvent(p, "change", (v) => {
    setChars(Math.round(Math.min(1, v / 0.25) * prompt.length));
    setLabel(v < 0.28 ? status[0] : v < 0.85 ? status[1] : status[2]);
  });
  const scrub = useTransform(p, (v) => `${v * 100}%`);

  return (
    <div className="flex h-full flex-col overflow-hidden rounded-2xl border-2 border-[#1d1b16] bg-[#f6f1e7] shadow-[6px_6px_0_#1d1b16]">
      <div className="flex items-center gap-2 border-b-2 border-[#1d1b16] bg-white px-4 py-2.5">
        <span className="size-3 rounded-full border-2 border-[#1d1b16] bg-[#ffc9d4]" />
        <span className="size-3 rounded-full border-2 border-[#1d1b16] bg-[#ffe8a3]" />
        <span className="size-3 rounded-full border-2 border-[#1d1b16] bg-[#bfeccf]" />
        <span className="ml-3 font-mono text-xs text-[#1d1b16]/50">{title}</span>
        <span className="ml-auto flex items-center gap-1.5 font-mono text-[11px] text-[#1d1b16]/50">
          <span className="size-1.5 animate-pulse rounded-full bg-[#e5484d]" />
          demo
        </span>
      </div>

      <div className="flex flex-1 flex-col gap-5 p-4 md:p-6">
        <div className="rounded-xl border-2 border-[#1d1b16] bg-white p-4">
          <div className="mb-1 font-mono text-[11px] uppercase tracking-widest text-[#1d1b16]/50">Ask AI</div>
          <p className="min-h-[3.5rem] text-base leading-snug text-[#1d1b16] md:text-lg">
            {prompt.slice(0, chars)}
            <span className="ml-0.5 inline-block h-5 w-0.5 translate-y-1 animate-pulse bg-[#1d1b16]" />
          </p>
        </div>
        <div className="rounded-xl border-2 border-dashed border-[#1d1b16]/30 bg-[radial-gradient(#1d1b1620_1px,transparent_1px)] [background-size:20px_20px]">
          {canvas(p)}
        </div>
      </div>

      <div className="border-t-2 border-[#1d1b16] bg-white">
        <div className="h-1 bg-[#1d1b16]/10">
          <motion.div style={{ width: scrub }} className="h-full bg-[#ff7a1a]" />
        </div>
        <p className="px-4 py-2 font-mono text-xs text-[#1d1b16]/60">{label}</p>
      </div>
    </div>
  );
};

const DrawStory = () => {
  const ref = useRef<HTMLDivElement>(null);
  const inView = useInView(ref, { amount: 0.3 });
  const reduced = useReducedMotion();

  return (
    <div ref={ref} className="mx-auto grid w-full max-w-6xl gap-8 px-6 lg:grid-cols-2">
      <Panel
        title="flowchart.excalidraw"
        prompt="Draw how a signup request flows from the app to the database"
        status={["Reading your request", "Placing shapes and connecting them", "Done. 4 shapes, 4 connectors"]}
        canvas={(p) => <FlowCanvas p={p} />}
        inView={inView}
        reduced={reduced}
      />
      <Panel
        title="pricing-wireframe.excalidraw"
        prompt="Sketch a pricing page with three plan cards and a sign-up button on each"
        status={["Reading your request", "Laying out the page", "Done. Header, 3 cards, 3 buttons"]}
        canvas={(p) => <WireCanvas p={p} />}
        inView={inView}
        reduced={reduced}
      />
    </div>
  );
};

export default DrawStory;

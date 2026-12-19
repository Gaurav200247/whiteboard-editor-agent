import { lazy, Suspense } from "react";
import { Link } from "react-router-dom";
import { motion, useScroll, useTransform } from "motion/react";
import { Button, Card, Chip, Kbd, Separator, Tabs } from "@heroui/react";
import {
  ArrowRight,
  Eye,
  GitBranch,
  Image as ImageIcon,
  LayoutPanelTop,
  MousePointer2,
  PenLine,
  Rows3,
  Save,
  Undo2,
  Workflow,
} from "lucide-react";
import DrawStory from "./draw-story";

const NodeField = lazy(() => import("./node-field"));

const THEME = {
  "--background": "#f6f1e7",
  "--foreground": "#1d1b16",
  "--surface": "#ffffff",
  "--surface-secondary": "#efe8d8",
  "--muted": "#6b665a",
  "--accent": "#ff7a1a",
  "--accent-foreground": "#1d1b16",
  "--border": "#1d1b16",
  "--separator": "#1d1b1622",
  "--default": "#efe8d8",
  "--default-foreground": "#1d1b16",
  colorScheme: "light",
  fontFamily: "'Bricolage Grotesque', sans-serif",
} as React.CSSProperties;

const KINDS = [
  {
    id: "flow",
    icon: GitBranch,
    name: "Flowcharts",
    ask: "Map our refund process, with a branch for orders over $500.",
    body: "Boxes, decisions and arrows, laid out automatically so nothing overlaps. Connectors stay attached when you drag a shape.",
  },
  {
    id: "sequence",
    icon: Workflow,
    name: "Sequence diagrams",
    ask: "Show the login handshake between browser, API and identity provider.",
    body: "Lifelines and messages in order, ready to edit as ordinary shapes.",
  },
  {
    id: "wire",
    icon: LayoutPanelTop,
    name: "Wireframes",
    ask: "Sketch a pricing page with three plan cards and a comparison table.",
    body: "Rough screens with real structure: headers, cards, buttons, inputs. Good enough to argue about.",
  },
  {
    id: "frames",
    icon: Rows3,
    name: "Frames",
    ask: "Put the sprint notes into one frame per week.",
    body: "Group what is already on the board into named frames, or start a board with them.",
  },
];

const FACTS = [
  { icon: Eye, t: "Sees the board", d: "It reads what is on the canvas and what you have selected, so “make this one red” means the shape you clicked." },
  { icon: MousePointer2, t: "Edits, not replaces", d: "Move, restyle, connect and delete existing shapes. An ambiguous name gets a question, not a wrong guess." },
  { icon: Undo2, t: "Undo for agent changes", d: "Every change it makes is logged and can be rolled back." },
  { icon: ImageIcon, t: "Images on request", d: "Optional image generation, switched on or off from the top bar." },
  { icon: Save, t: "Saved in your browser", d: "Boards autosave locally and import or export as .excalidraw files." },
  { icon: PenLine, t: "Still Excalidraw", d: "Everything it draws is a normal element you can keep editing by hand." },
];

const Reveal = ({ children, delay = 0, className = "" }: { children: React.ReactNode; delay?: number; className?: string }) => (
  <motion.div
    className={className}
    initial={{ opacity: 0, y: 24, rotate: -0.6 }}
    whileInView={{ opacity: 1, y: 0, rotate: 0 }}
    viewport={{ once: true, margin: "-60px" }}
    transition={{ duration: 0.6, delay, type: "spring", stiffness: 140, damping: 18 }}
  >
    {children}
  </motion.div>
);

const Sticker = ({ children, className = "", rotate = -4 }: { children: React.ReactNode; className?: string; rotate?: number }) => (
  <motion.span
    drag
    dragSnapToOrigin
    whileHover={{ scale: 1.08, rotate: 0 }}
    whileTap={{ scale: 0.95 }}
    initial={{ rotate }}
    className={`absolute cursor-grab select-none rounded-lg border-2 border-[#1d1b16] px-3 py-1.5 text-sm font-semibold shadow-[3px_3px_0_#1d1b16] active:cursor-grabbing ${className}`}
  >
    {children}
  </motion.span>
);

const HomePage = () => {
  const { scrollY } = useScroll();
  const heroY = useTransform(scrollY, [0, 500], [0, 90]);
  const heroOpacity = useTransform(scrollY, [0, 520], [1, 0.2]);

  return (
    <div style={THEME} className="min-h-screen bg-background text-foreground selection:bg-[#ffe8a3]">
      <header className="fixed inset-x-0 top-0 z-40 flex items-center justify-between px-6 py-4 md:px-10">
        <div className="flex items-center gap-2 rounded-full border-2 border-[#1d1b16] bg-white px-4 py-1.5 text-sm font-bold shadow-[3px_3px_0_#1d1b16]">
          <PenLine className="size-4" />
          Whiteboard Agent
        </div>
        <Link to="/app">
          <Button size="sm" variant="primary" className="border-2 border-[#1d1b16] shadow-[3px_3px_0_#1d1b16]">
            Open the board
            <ArrowRight className="size-4" />
          </Button>
        </Link>
      </header>

      <section className="relative flex min-h-screen items-center overflow-hidden px-6 pb-20 pt-28 md:px-10">
        <Suspense fallback={null}>
          <NodeField />
        </Suspense>
        <div className="pointer-events-none absolute inset-0 bg-[radial-gradient(ellipse_at_28%_50%,#f6f1e7_30%,transparent_75%)]" />
        <motion.div style={{ y: heroY, opacity: heroOpacity }} className="relative mx-auto w-full max-w-6xl">
          <Chip size="sm" variant="secondary" className="mb-6 border-2 border-[#1d1b16] bg-white">
            Excalidraw + an AI that can draw
          </Chip>
          <h1 className="max-w-3xl text-5xl font-extrabold leading-[0.98] tracking-tight md:text-8xl">
            <motion.span initial={{ y: 60, opacity: 0 }} animate={{ y: 0, opacity: 1 }} transition={{ type: "spring", stiffness: 160, damping: 16 }} className="block">
              Say it.
            </motion.span>
            <motion.span
              initial={{ y: 60, opacity: 0 }}
              animate={{ y: 0, opacity: 1 }}
              transition={{ delay: 0.15, type: "spring", stiffness: 160, damping: 16 }}
              className="relative block"
            >
              <span className="relative z-10">It draws it.</span>
              <motion.svg viewBox="0 0 400 20" className="absolute -bottom-1 left-0 z-0 h-4 w-[80%] md:h-5" preserveAspectRatio="none" aria-hidden="true">
                <motion.path
                  d="M2 12 Q 60 2 120 10 T 250 9 T 398 8"
                  fill="none"
                  stroke="#ff7a1a"
                  strokeWidth={6}
                  strokeLinecap="round"
                  initial={{ pathLength: 0 }}
                  animate={{ pathLength: 1 }}
                  transition={{ delay: 0.8, duration: 0.9, ease: "easeOut" }}
                />
              </motion.svg>
            </motion.span>
          </h1>
          <motion.p initial={{ opacity: 0 }} animate={{ opacity: 1 }} transition={{ delay: 0.7 }} className="mt-8 max-w-lg text-xl text-muted">
            Flowcharts, sequence diagrams and wireframes from a sentence, on a whiteboard you can still edit by hand.
          </motion.p>
          <motion.div initial={{ opacity: 0, y: 12 }} animate={{ opacity: 1, y: 0 }} transition={{ delay: 0.9 }} className="mt-9 flex flex-wrap items-center gap-4">
            <Link to="/app">
              <Button size="lg" variant="primary" className="border-2 border-[#1d1b16] shadow-[4px_4px_0_#1d1b16]">
                Start drawing
                <ArrowRight className="size-4" />
              </Button>
            </Link>
            <span className="text-sm text-muted">
              Ask AI with <Kbd><Kbd.Abbr keyValue="command" /><Kbd.Content>J</Kbd.Content></Kbd>
            </span>
          </motion.div>
        </motion.div>

        <div className="pointer-events-none absolute inset-0 hidden md:block">
          <div className="pointer-events-auto relative mx-auto h-full max-w-6xl">
            <Sticker className="right-[8%] top-[26%] bg-[#ffe8a3]" rotate={5}>drag me</Sticker>
            <Sticker className="right-[18%] top-[62%] bg-[#bfeccf]" rotate={-6}>auto-layout</Sticker>
          </div>
        </div>
      </section>

      <section className="py-24"><Reveal><h2 className="mx-auto mb-10 max-w-6xl px-6 text-4xl font-extrabold tracking-tight md:text-6xl">Same sentence, any kind of drawing.</h2></Reveal><DrawStory /></section>

      <section className="mx-auto max-w-5xl px-6 py-24 md:px-10">
        <Reveal>
          <h2 className="mb-3 text-4xl font-extrabold tracking-tight md:text-6xl">Ask for a shape of thinking.</h2>
          <p className="mb-10 max-w-xl text-lg text-muted">Pick a kind, read the kind of request that works.</p>
        </Reveal>
        <Reveal delay={0.1}>
          <Tabs defaultSelectedKey="flow">
            <Tabs.ListContainer>
              <Tabs.List aria-label="Diagram types">
                {KINDS.map((k) => (
                  <Tabs.Tab key={k.id} id={k.id}>
                    <k.icon className="mr-1.5 inline size-4" />
                    {k.name}
                    <Tabs.Indicator />
                  </Tabs.Tab>
                ))}
              </Tabs.List>
            </Tabs.ListContainer>
            {KINDS.map((k) => (
              <Tabs.Panel key={k.id} id={k.id}>
                <motion.div
                  initial={{ opacity: 0, y: 12 }}
                  animate={{ opacity: 1, y: 0 }}
                  className="mt-4 grid gap-6 rounded-2xl border-2 border-[#1d1b16] bg-white p-6 shadow-[5px_5px_0_#1d1b16] md:grid-cols-2"
                >
                  <div>
                    <div className="mb-2 font-mono text-[11px] uppercase tracking-widest text-muted">You type</div>
                    <p className="text-xl font-semibold leading-snug">“{k.ask}”</p>
                  </div>
                  <div>
                    <div className="mb-2 font-mono text-[11px] uppercase tracking-widest text-muted">You get</div>
                    <p className="text-muted">{k.body}</p>
                  </div>
                </motion.div>
              </Tabs.Panel>
            ))}
          </Tabs>
        </Reveal>
      </section>

      <Separator className="mx-auto max-w-5xl" />

      <section className="mx-auto max-w-5xl px-6 py-24 md:px-10">
        <Reveal>
          <h2 className="mb-12 text-4xl font-extrabold tracking-tight md:text-6xl">A collaborator, not a generator.</h2>
        </Reveal>
        <div className="grid gap-5 sm:grid-cols-2 lg:grid-cols-3">
          {FACTS.map((f, i) => (
            <Reveal key={f.t} delay={(i % 3) * 0.07}>
              <motion.div whileHover={{ y: -5, rotate: i % 2 ? 0.8 : -0.8 }} className="h-full">
                <Card className="h-full border-2 border-[#1d1b16] bg-white shadow-[4px_4px_0_#1d1b16]">
                  <Card.Header>
                    <f.icon className="mb-2 size-6 text-accent" />
                    <Card.Title className="text-lg font-bold">{f.t}</Card.Title>
                    <Card.Description>{f.d}</Card.Description>
                  </Card.Header>
                </Card>
              </motion.div>
            </Reveal>
          ))}
        </div>
      </section>

      <section className="px-6 pb-32 pt-12 text-center md:px-10">
        <Reveal>
          <h2 className="mx-auto mb-8 max-w-3xl text-4xl font-extrabold tracking-tight md:text-7xl">The blank board is the hard part.</h2>
          <Link to="/app">
            <Button size="lg" variant="primary" className="border-2 border-[#1d1b16] shadow-[4px_4px_0_#1d1b16]">
              Open the board
              <ArrowRight className="size-4" />
            </Button>
          </Link>
        </Reveal>
      </section>
    </div>
  );
};

export default HomePage;

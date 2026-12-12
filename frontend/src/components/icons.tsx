/* eslint-disable react-refresh/only-export-components */
import {
  Frame,
  Link2,
  Network,
  PenTool,
  Shapes,
  StickyNote,
  Unlink,
  ArrowDown,
  ArrowRight,
  ChartColumn,
  Check,
  ChevronDown,
  ChevronLeft,
  ChevronRight,
  ChevronUp,
  Circle,
  CircleCheck,
  CircleX,
  Clock,
  Command,
  Copy,
  CornerDownLeft,
  Download,
  Eye,
  FileSpreadsheet,
  FunctionSquare,
  Hash,
  Layers,
  Minus,
  Moon,
  Palette,
  PanelBottom,
  PanelLeftClose,
  PanelLeftOpen,
  Pencil,
  Redo2,
  RefreshCw,
  RotateCw,
  Rows3,
  Save,
  ScanSearch,
  Search,
  Send,
  Sheet,
  Sparkles,
  Square,
  Sun,
  Trash2,
  TriangleAlert,
  Undo2,
  Upload,
  WandSparkles,
  Wrench,
  X,
  Zap,
  type LucideIcon,
  type LucideProps,
} from "lucide-react";

export type IconProps = LucideProps;

/** Standardize stroke weight across the app chrome. */
const DEFAULT_STROKE = 1.75;

function at(C: LucideIcon): LucideIcon {
  const Wrapped = (props: LucideProps) => (
    <C strokeWidth={DEFAULT_STROKE} {...props} />
  );
  Wrapped.displayName = C.displayName;
  return Wrapped as LucideIcon;
}

/* Brand mark — spreadsheet cell grid with the top-left "active cell" lit.
   Deliberately a geometric mark, not a Lucide glyph: reads as the product
   at 16px and works as the badge face at any accent preset. */
export const LogoIcon = (props: IconProps) => (
  <svg viewBox="0 0 24 24" xmlns="http://www.w3.org/2000/svg" {...props}>
    <rect x="2" y="2" width="9" height="9" rx="2.25" fill="currentColor" />
    <rect x="13" y="2" width="9" height="9" rx="2.25" fill="currentColor" fillOpacity="0.4" />
    <rect x="2" y="13" width="9" height="9" rx="2.25" fill="currentColor" fillOpacity="0.4" />
    <rect x="13" y="13" width="9" height="9" rx="2.25" fill="currentColor" fillOpacity="0.4" />
  </svg>
);
export const SunIcon = at(Sun);
export const MoonIcon = at(Moon);
export const PanelCollapsedIcon = at(PanelLeftClose);
export const PanelDockedIcon = at(PanelLeftOpen);
export const PanelFloatingIcon = at(PanelBottom);
export const CloseIcon = at(X);
export const ChevronRightIcon = at(ChevronRight);
export const ChevronLeftIcon = at(ChevronLeft);
export const ChevronDownIcon = at(ChevronDown);
export const ChevronUpIcon = at(ChevronUp);
export const CopyIcon = at(Copy);
export const CheckIcon = at(Check);
export const CircleCheckIcon = at(CircleCheck);
export const XCircleIcon = at(CircleX);
export const RetryIcon = at(RotateCw);
export const BoltIcon = at(Zap);
export const WarnIcon = at(TriangleAlert);
export const ImportIcon = at(Download);
export const ExportIcon = at(Upload);
export const ExcelIcon = at(Sheet);
export const SaveIcon = at(Save);
export const SendIcon = at(Send);
export const TrashIcon = at(Trash2);
export const SparkleIcon = at(Sparkles);
export const StopIcon = (props: IconProps) => (
  <Square {...props} className={`${props.className ?? ""} fill-current`} />
);

/* Agent-tool category glyphs */
export const ReadIcon = at(Eye);
export const EditIcon = at(Pencil);
export const FormatIcon = at(Palette);
export const StatsIcon = at(ChartColumn);
export const SearchIcon = at(Search);
export const ScanIcon = at(ScanSearch);
export const StructureIcon = at(Rows3);
export const WorkbookIcon = at(Layers);
export const SheetIcon = at(FileSpreadsheet);
export const FormulaIcon = at(FunctionSquare);
export const UndoIcon = at(Undo2);
export const RedoIcon = at(Redo2);
export const OtherToolIcon = at(Wrench);

/* UI affordances */
export const ArrowDownIcon = at(ArrowDown);
export const ArrowRightIcon = at(ArrowRight);
export const CircleIcon = at(Circle);
export const ClockIcon = at(Clock);
export const CommandIcon = at(Command);
export const CornerDownLeftIcon = at(CornerDownLeft);
export const HashIcon = at(Hash);
export const MinusIcon = at(Minus);
export const RefreshIcon = at(RefreshCw);
export const WandIcon = at(WandSparkles);

export const BoardIcon = at(PenTool);
export const ShapesIcon = at(Shapes);
export const DiagramIcon = at(Network);
export const StickyIcon = at(StickyNote);
export const FrameIcon = at(Frame);
export const LinkIcon = at(Link2);
export const UnlinkIcon = at(Unlink);

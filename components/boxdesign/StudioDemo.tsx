// Animated demo of the online designer for the /custom-box-design/ hero. One SVG, animated with CSS only
// (styles/box-design.css, "Studio demo"), on an 11-second loop: the cursor clicks Upload, a logo appears and is
// dragged onto the lid of a real mailer dieline, the cursor picks a color and the panels fill, then "Get quote"
// is clicked. With reduced motion the finished design is shown without movement.
import { DIELINES } from "./StyleDieline";

// Layout in SVG units (viewBox 480 × 360).
const RAIL = 74;
const BAR = 38;
const W = 480;
const H = 360;
const dl = DIELINES["mailer-box"];
const scale = Math.min((W - RAIL - 26) / dl.w, (H - BAR - 26) / dl.h);
const ox = RAIL + (W - RAIL - dl.w * scale) / 2;
const oy = BAR + (H - BAR - dl.h * scale) / 2;
const lid = dl.panels.find((p) => p.id === "lid")!.c;
// Where the logo lands (the lid's center), exposed to CSS for the keyframes.
const lidX = Math.round(ox + lid[0] * scale);
const lidY = Math.round(oy + lid[1] * scale);

const tools: { label: string; icon: React.ReactNode }[] = [
  { label: "Style", icon: <path d="M-6-6h12v12h-12z" /> },
  { label: "Size", icon: <path d="M-7 4 4-7l3 3L-4 7zM-3 0l2 2M0-3l2 2" /> },
  { label: "Upload", icon: <path d="M0 5V-6M-5-1l5-5 5 5M-7 7h14" /> },
  { label: "Text", icon: <path d="M-6-6h12M0-6V7" /> },
  { label: "Colors", icon: <circle r="6.5" /> },
  { label: "3D", icon: <path d="M0-7l6.5 3.5v7L0 7l-6.5-3.5v-7zM-6.5-3.5 0 0l6.5-3.5M0 0v7" /> },
];
const swatches = ["#2e6b3e", "#c9a77a", "#1c211e", "#e3262f"];

export default function StudioDemo() {
  return (
    <figure className="bd-demo" style={{ "--lid-x": `${lidX}px`, "--lid-y": `${lidY}px` } as React.CSSProperties}>
      <svg viewBox={`0 0 ${W} ${H}`} role="img" aria-label="The Pack Legacy box designer: a logo is placed on a mailer box dieline and the box is colored">
        <rect className="bd-demo-win" x="0.5" y="0.5" width={W - 1} height={H - 1} rx="14" />
        {/* Title bar */}
        <path className="bd-demo-line" d={`M0 ${BAR}H${W}`} />
        <circle cx="18" cy="19" r="4.5" fill="#e3262f" /><circle cx="32" cy="19" r="4.5" fill="#c9a77a" /><circle cx="46" cy="19" r="4.5" fill="#2e6b3e" />
        <rect x="64" y="9" width="152" height="20" rx="10" fill="#f1f4f1" />
        <text className="bd-demo-url" x="140" y="23" textAnchor="middle">editor.packlegacy.com</text>
        <g className="bd-demo-badge">
          <rect x="384" y="8" width="84" height="22" rx="11" />
          <text x="426" y="23" textAnchor="middle">Get quote</text>
        </g>

        {/* Tool rail */}
        <path className="bd-demo-line" d={`M${RAIL} ${BAR}V${H}`} />
        {tools.map((t, i) => {
          const cy = BAR + 32 + i * 50;
          return (
            <g key={t.label} className={`bd-demo-tool bd-demo-tool-${i + 1}`}>
              <rect x="8" y={cy - 22} width={RAIL - 16} height="44" rx="9" />
              <g transform={`translate(${RAIL / 2} ${cy - 6})`} className="bd-demo-ico">{t.icon}</g>
              <text x={RAIL / 2} y={cy + 15} textAnchor="middle">{t.label}</text>
            </g>
          );
        })}

        {/* Dieline sheet */}
        <g transform={`translate(${ox.toFixed(1)} ${oy.toFixed(1)}) scale(${scale.toFixed(4)})`}>
          {dl.panels.map((p) => (
            <path key={p.id} d={p.d} className={p.kind === "panel" ? "bd-demo-panel" : "bd-demo-flap"} />
          ))}
          <path className="bd-demo-fold" d={dl.folds} />
        </g>

        {/* Color picker that opens from the Colors tool */}
        <g className="bd-demo-swatches">
          <rect x={RAIL + 8} y={BAR + 32 + 4 * 50 - 18} width="104" height="36" rx="10" />
          {swatches.map((c, i) => <circle key={c} cx={RAIL + 28 + i * 22} cy={BAR + 32 + 4 * 50} r="8" fill={c} />)}
        </g>

        {/* Logo: placed at the origin and moved by CSS */}
        <g className="bd-demo-logo">
          <rect x="-36" y="-14" width="72" height="28" rx="7" />
          <text y="4" textAnchor="middle">YOUR LOGO</text>
        </g>

        {/* Cursor */}
        <path className="bd-demo-cursor" d="M0 0v17l4.6-4.4 3 7 3-1.3-3-6.8H14z" />
      </svg>
    </figure>
  );
}

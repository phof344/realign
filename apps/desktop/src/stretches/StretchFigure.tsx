import type { Motion } from "./library";
import "./stretch-figure.css";

/** Seated stick figure; the moving part loops per stretch (static with reduced motion). */
export default function StretchFigure({ motion }: { motion: Motion }) {
  return (
    <svg
      viewBox="0 0 120 150"
      className={`sf m-${motion} h-56 w-auto`}
      role="img"
      aria-label={`Animation: ${motion.replace("-", " ")}`}
    >
      {/* chair */}
      <path
        d="M30 104 H92 M36 104 V142 M86 104 V142 M30 104 V64"
        className="accent"
        opacity="0.35"
      />
      <g className="upper">
        <g className="head-g">
          <circle className="head" cx="60" cy="40" r="15" />
          <g className="eyes">
            <circle cx="54" cy="38" r="2" fill="var(--primary-foreground)" stroke="none" />
            <circle cx="66" cy="38" r="2" fill="var(--primary-foreground)" stroke="none" />
          </g>
        </g>
        {/* neck + torso */}
        <path d="M60 56 V100" />
        {/* shoulders */}
        <path d="M46 70 H74" />
        <path className="arm-l" d="M46 70 L40 98" />
        <g className="arm-r">
          <path d="M74 70 L90 92" />
          <path className="hand" d="M90 92 L98 92" />
        </g>
      </g>
      {/* legs */}
      <path d="M60 100 H82 V140" />
    </svg>
  );
}

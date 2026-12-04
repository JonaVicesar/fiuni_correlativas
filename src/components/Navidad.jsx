import { useId, useMemo } from "react";
import { NAVIDAD_ACTIVA } from "../constants";

const COLORES_LUCES = ["#ff4d5e", "#ffd166", "#4ade80", "#60a5fa", "#f472b6", "#c084fc"];

// Copos con una semilla fija para que no cambien de lugar entre renders.
function crearCopos(cantidad) {
  let semilla = 20241224;
  const azar = () => {
    semilla = (semilla * 9301 + 49297) % 233280;
    return semilla / 233280;
  };
  return Array.from({ length: cantidad }, (_, i) => ({
    id: i,
    left: azar() * 100,
    size: 2.5 + azar() * 5.5,
    delay: azar() * 14,
    duration: 10 + azar() * 12,
    drift: -40 + azar() * 80,
    opacity: 0.3 + azar() * 0.45,
  }));
}

export function Nieve({ cantidad = 36 }) {
  const copos = useMemo(() => crearCopos(cantidad), [cantidad]);

  if (!NAVIDAD_ACTIVA) return null;

  return (
    <div className="nieve" aria-hidden="true">
      {copos.map((copo) => (
        <span
          key={copo.id}
          className="nieve-copo"
          style={{
            left: `${copo.left}%`,
            width: `${copo.size}px`,
            height: `${copo.size}px`,
            opacity: copo.opacity,
            animationDelay: `-${copo.delay}s`,
            animationDuration: `${copo.duration}s`,
            "--drift": `${copo.drift}px`,
          }}
        />
      ))}
    </div>
  );
}

export function LucesNavidenas({ cantidad = 26, className = "" }) {
  if (!NAVIDAD_ACTIVA) return null;

  return (
    <div className={`luces-navidad ${className}`.trim()} aria-hidden="true">
      <span className="luces-alambre" />
      {Array.from({ length: cantidad }, (_, i) => (
        <span
          key={i}
          className="luz-navidad"
          style={{
            left: `${((i + 0.5) * 100) / cantidad}%`,
            "--color": COLORES_LUCES[i % COLORES_LUCES.length],
            animationDelay: `${(i % 8) * 0.28}s`,
          }}
        />
      ))}
    </div>
  );
}

export function GorroNavideno({ className = "", style }) {
  const uid = useId().replace(/:/g, "");
  const rojo = `gorro-rojo-${uid}`;
  const blanco = `gorro-blanco-${uid}`;

  if (!NAVIDAD_ACTIVA) return null;

  return (
    <svg
      className={`gorro-navideno ${className}`.trim()}
      style={style}
      viewBox="0 0 64 64"
      aria-hidden="true"
      focusable="false"
    >
      <defs>
        <linearGradient id={rojo} x1="0" y1="0" x2="1" y2="1">
          <stop offset="0%" stopColor="#ff6b6b" />
          <stop offset="45%" stopColor="#e53e3e" />
          <stop offset="100%" stopColor="#b91c1c" />
        </linearGradient>
        <linearGradient id={blanco} x1="0" y1="0" x2="0" y2="1">
          <stop offset="0%" stopColor="#ffffff" />
          <stop offset="70%" stopColor="#f3f4f6" />
          <stop offset="100%" stopColor="#d7dde5" />
        </linearGradient>
      </defs>

      {/* Cuerpo del gorro */}
      <path
        d="M12 44 C16 28 27 16 44 9 C50 7 54 11 52 17 C49 28 47 36 54 44 Z"
        fill={`url(#${rojo})`}
      />
      {/* Brillo suave */}
      <path
        d="M15 42 C18 29 27 19 39 13 C36 24 33 34 34 41 C28 39 21 40 15 42 Z"
        fill="#ffffff"
        opacity=".16"
      />
      {/* Borde esponjoso */}
      <path
        d="M6 43 C18 37 46 37 58 43 C60 48 56 52 50 51 C36 46 24 46 12 51 C6 52 4 48 6 43 Z"
        fill={`url(#${blanco})`}
      />
      {/* Pompón */}
      <circle cx="49" cy="9" r="8.5" fill={`url(#${blanco})`} />
    </svg>
  );
}

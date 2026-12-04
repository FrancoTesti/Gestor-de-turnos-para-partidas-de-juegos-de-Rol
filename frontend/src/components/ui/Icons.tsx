import type { SVGProps } from 'react';
import './Icons.css';

export interface IconProps extends SVGProps<SVGSVGElement> {
  size?: number | string;
  className?: string;
}

const defaultProps = (props: IconProps): SVGProps<SVGSVGElement> => {
  const { size, className, ...rest } = props;
  return {
    width: size ?? 16,
    height: size ?? 16,
    viewBox: '0 0 24 24',
    fill: 'none',
    stroke: 'currentColor',
    strokeWidth: 2,
    strokeLinecap: 'round',
    strokeLinejoin: 'round',
    'aria-hidden': true,
    className: className ? `icon ${className}` : 'icon',
    ...rest,
  };
};

// Moneda / Dinero / Oro (reemplaza 🪙)
export function CoinIcon(props: IconProps) {
  return (
    <svg {...defaultProps(props)}>
      <circle cx="12" cy="12" r="9" />
      <circle cx="12" cy="12" r="5" strokeDasharray="1 2" />
      <path d="M12 9v6M10 10.5h4M10 13.5h4" strokeWidth="1.5" />
    </svg>
  );
}

// Jugador / Usuario (reemplaza 👤)
export function UserIcon(props: IconProps) {
  return (
    <svg {...defaultProps(props)}>
      <path d="M20 21v-2a4 4 0 0 0-4-4H8a4 4 0 0 0-4 4v2" />
      <circle cx="12" cy="7" r="4" />
    </svg>
  );
}

// Grupo de Jugadores / Participantes (reemplaza 👥)
export function UsersIcon(props: IconProps) {
  return (
    <svg {...defaultProps(props)}>
      <path d="M17 21v-2a4 4 0 0 0-4-4H5a4 4 0 0 0-4 4v2" />
      <circle cx="9" cy="7" r="4" />
      <path d="M23 21v-2a4 4 0 0 0-3-3.87" />
      <path d="M16 3.13a4 4 0 0 1 0 7.75" />
    </svg>
  );
}

// Espadas cruzadas para Partidas / Combate (reemplaza ⚔️)
export function SwordsIcon(props: IconProps) {
  return (
    <svg {...defaultProps(props)}>
      <polyline points="14.5 17.5 3 6 3 3 6 3 17.5 14.5" />
      <line x1="13" y1="19" x2="19" y2="13" />
      <polyline points="9.5 17.5 21 6 21 3 18 3 6.5 14.5" />
      <line x1="11" y1="19" x2="5" y2="13" />
    </svg>
  );
}

// Escudo para Clases y Defensa (reemplaza 🛡️)
export function ShieldIcon(props: IconProps) {
  return (
    <svg {...defaultProps(props)}>
      <path d="M12 22s8-4 8-10V5l-8-3-8 3v7c0 6 8 10 8 10z" />
    </svg>
  );
}

// Corona para Anfitrión / Game Master
export function CrownIcon(props: IconProps) {
  return (
    <svg {...defaultProps(props)}>
      <path d="m2 4 3 12h14l3-12-6 7-4-7-4 7-6-7z" />
      <path d="M5 20h14" />
    </svg>
  );
}

// Estrella para Objetos Únicos (reemplaza ⭐)
export function StarIcon(props: IconProps) {
  return (
    <svg {...defaultProps(props)}>
      <polygon points="12 2 15.09 8.26 22 9.27 17 14.14 18.18 21.02 12 17.77 5.82 21.02 7 14.14 2 9.27 8.91 8.26 12 2" />
    </svg>
  );
}

// Inventario / Paquete (reemplaza 📦)
export function PackageIcon(props: IconProps) {
  return (
    <svg {...defaultProps(props)}>
      <path d="M21 16V8a2 2 0 0 0-1-1.73l-7-4a2 2 0 0 0-2 0l-7 4A2 2 0 0 0 3 8v8a2 2 0 0 0 1 1.73l7 4a2 2 0 0 0 2 0l7-4A2 2 0 0 0 21 16z" />
      <polyline points="3.27 6.96 12 12.01 20.73 6.96" />
      <line x1="12" y1="22.08" x2="12" y2="12" />
    </svg>
  );
}

// Rayo para XP / Venta Rápida (reemplaza ⚡)
export function ZapIcon(props: IconProps) {
  return (
    <svg {...defaultProps(props)}>
      <polygon points="13 2 3 14 12 14 11 22 21 10 12 10 13 2" />
    </svg>
  );
}

// Advertencia / Peligro (reemplaza ⚠️)
export function AlertTriangleIcon(props: IconProps) {
  return (
    <svg {...defaultProps(props)}>
      <path d="m21.73 18-8-14a2 2 0 0 0-3.48 0l-8 14A2 2 0 0 0 4 21h16a2 2 0 0 0 1.73-3Z" />
      <line x1="12" y1="9" x2="12" y2="13" />
      <line x1="12" y1="17" x2="12.01" y2="17" />
    </svg>
  );
}

// Tilde de selección activa (reemplaza ✓)
export function CheckIcon(props: IconProps) {
  return (
    <svg {...defaultProps(props)}>
      <polyline points="20 6 9 17 4 12" />
    </svg>
  );
}

// Cruz de cierre (reemplaza ✕)
export function CloseIcon(props: IconProps) {
  return (
    <svg {...defaultProps(props)}>
      <line x1="18" y1="6" x2="6" y2="18" />
      <line x1="6" y1="6" x2="18" y2="18" />
    </svg>
  );
}

// Signo más para Crear (+)
export function PlusIcon(props: IconProps) {
  return (
    <svg {...defaultProps(props)}>
      <line x1="12" y1="5" x2="12" y2="19" />
      <line x1="5" y1="12" x2="19" y2="12" />
    </svg>
  );
}

// Candado cerrado para Partida Privada (reemplaza 🔒)
export function LockIcon(props: IconProps) {
  return (
    <svg {...defaultProps(props)}>
      <rect x="3" y="11" width="18" height="11" rx="2" ry="2" />
      <path d="M7 11V7a5 5 0 0 1 10 0v4" />
    </svg>
  );
}

// Candado abierto para Partida Pública (reemplaza 🔓)
export function UnlockIcon(props: IconProps) {
  return (
    <svg {...defaultProps(props)}>
      <rect x="3" y="11" width="18" height="11" rx="2" ry="2" />
      <path d="M7 11V7a5 5 0 0 1 9.9-1" />
    </svg>
  );
}

// Nivel / Progreso hacia arriba
export function TrendingUpIcon(props: IconProps) {
  return (
    <svg {...defaultProps(props)}>
      <polyline points="23 6 13.5 15.5 8.5 10.5 1 18" />
      <polyline points="17 6 23 6 23 12" />
    </svg>
  );
}

// Ojo tachado (ocultar contraseña)
export function EyeClosedIcon(props: IconProps) {
  return (
    <svg {...defaultProps(props)}>
      <path d="M17.94 17.94A10.07 10.07 0 0 1 12 20c-7 0-11-8-11-8a18.45 18.45 0 0 1 5.06-5.94M9.9 4.24A9.12 9.12 0 0 1 12 4c7 0 11 8 11 8a18.5 18.5 0 0 1-2.16 3.19m-6.72-1.07a3 3 0 1 1-4.24-4.24" />
      <line x1="1" y1="1" x2="23" y2="23" />
    </svg>
  );
}

// Ojo abierto (mostrar contraseña)
export function EyeOpenIcon(props: IconProps) {
  return (
    <svg {...defaultProps(props)}>
      <path d="M1 12s4-8 11-8 11 8 11 8-4 8-11 8-11-8-11-8z" />
      <circle cx="12" cy="12" r="3" />
    </svg>
  );
}

// Sol (tema claro)
export function SunIcon(props: IconProps) {
  return (
    <svg {...defaultProps(props)}>
      <circle cx="12" cy="12" r="5" />
      <path d="M12 1v2M12 21v2M4.22 4.22l1.42 1.42M18.36 18.36l1.42 1.42M1 12h2M21 12h2M4.22 19.78l1.42-1.42M18.36 5.64l1.42-1.42" />
    </svg>
  );
}

// Luna (tema oscuro)
export function MoonIcon(props: IconProps) {
  return (
    <svg {...defaultProps(props)}>
      <path d="M21 12.79A9 9 0 1 1 11.21 3 7 7 0 0 0 21 12.79z" />
    </svg>
  );
}

// Corazón para Donaciones
export function HeartIcon(props: IconProps) {
  return (
    <svg {...defaultProps(props)}>
      <path d="M20.84 4.61a5.5 5.5 0 0 0-7.78 0L12 5.67l-1.06-1.06a5.5 5.5 0 0 0-7.78 7.78l1.06 1.06L12 21.23l7.78-7.78 1.06-1.06a5.5 5.5 0 0 0 0-7.78z" />
    </svg>
  );
}

// Trofeo para Leaderboard de donadores
export function TrophyIcon(props: IconProps) {
  return (
    <svg {...defaultProps(props)}>
      <path d="M6 9H4.5a2.5 2.5 0 0 1 0-5H6" />
      <path d="M18 9h1.5a2.5 2.5 0 0 0 0-5H18" />
      <path d="M4 22h16" />
      <path d="M10 14.66V17c0 .55-.47.98-.97 1.21C7.85 18.75 7 20.24 7 22" />
      <path d="M14 14.66V17c0 .55.47.98.97 1.21C16.15 18.75 17 20.24 17 22" />
      <path d="M18 2H6v7a6 6 0 0 0 12 0V2Z" />
    </svg>
  );
}

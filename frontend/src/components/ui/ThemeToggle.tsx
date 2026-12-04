import { useTheme } from '../../context/ThemeContext';
import { MoonIcon, SunIcon } from './Icons';
import './ThemeToggle.css';
import './ThemeToggle.inline.css';

interface ThemeToggleProps {
  showLabel?: boolean;
  className?: string;
}

export function ThemeToggle({ showLabel = false, className = '' }: ThemeToggleProps) {
  const { resolvedTheme, toggleTheme } = useTheme();

  return (
    <button
      type="button"
      className={`theme-toggle-btn ${className}`}
      onClick={toggleTheme}
      title={resolvedTheme === 'dark' ? 'Cambiar a tema claro' : 'Cambiar a tema oscuro'}
      aria-label="Cambiar tema visual"
    >
      <span className="theme-toggle-icon theme-toggle-s1" aria-hidden="true">
        {resolvedTheme === 'dark' ? <SunIcon size={18} /> : <MoonIcon size={18} />}
      </span>
      {showLabel && (
        <span className="theme-toggle-text">
          {resolvedTheme === 'dark' ? 'Modo Claro' : 'Modo Oscuro'}
        </span>
      )}
    </button>
  );
}

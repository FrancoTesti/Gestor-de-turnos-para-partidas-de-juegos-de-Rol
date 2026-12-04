export interface DonorTitleBadgeProps {
  titulo?: string | null;
  className?: string;
}

const SLUG_POR_TITULO: Record<string, string> = {
  Plebeyo: 'plebeyo',
  Mecenas: 'mecenas',
  Artesano: 'artesano',
  Pícaro: 'picaro',
  Magnate: 'magnate',
};

export function DonorTitleBadge({ titulo, className = '' }: DonorTitleBadgeProps) {
  if (!titulo) return null;
  const slug = SLUG_POR_TITULO[titulo] ?? 'generico';
  return (
    <span
      className={`badge badge-donador badge-donador-${slug} ${className}`.trim()}
      title={`Título de donador: ${titulo}`}
    >
      {titulo}
    </span>
  );
}

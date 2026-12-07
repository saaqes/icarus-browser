import { useAppIdentity } from '../../hooks/useAppIdentity';
import { IcarusMark } from './IcarusLogo';
import './AppMark.css';

/**
 * Icono de la aplicación tal como se ve en el sistema: la imagen personalizada (o la de la
 * compilación) o, si no hay, el logotipo de ICARUS de la variante elegida.
 */
export function AppMark({ size, className }: { size: number; className?: string }) {
  const identity = useAppIdentity();
  return <AppMarkView size={size} className={className} iconUrl={identity.iconUrl} variant={identity.variant} />;
}

export function AppMarkView({
  size,
  className,
  iconUrl,
  variant,
}: {
  size: number;
  className?: string;
  iconUrl: string | null;
  variant: Parameters<typeof IcarusMark>[0]['variant'];
}) {
  if (!iconUrl) return <IcarusMark size={size} tile variant={variant} className={className} />;
  return <img className={`app-mark${className ? ` ${className}` : ''}`} src={iconUrl} width={size} height={size} alt="" aria-hidden="true" draggable={false} />;
}

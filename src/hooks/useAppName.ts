/**
 * Nombre visible de la aplicación: el personalizado en Apariencia, el de la compilación o el
 * del icono elegido (ICARUS Browser, ICARUS Esencial o ICARUS Panorama).
 */

import { useAppIdentity } from './useAppIdentity';

export function useAppName(): string {
  return useAppIdentity().name;
}

/**
 * Identidad visible efectiva de la aplicación: nombre e icono. Tres capas, como en el proceso
 * principal (electron/main/branding.ts): el estilo, la identidad con la que se compiló esta
 * copia y la personalizada en Apariencia (que gana, cada parte por separado).
 */

import { useMemo } from 'react';
import { useServices } from '../app/ServicesContext';
import { useMessages } from '../i18n';
import type { ThemeId } from '../types/settings';
import { useAppearance } from './useAppearance';
import { useIdentity } from './useStores';

export interface AppIdentity {
  name: string;
  /** Imagen del icono (personalizado o de la compilación); null = el logotipo de `variant`. */
  iconUrl: string | null;
  /** Variante del logotipo de ICARUS cuando no hay imagen. */
  variant: ThemeId;
  /** Nombre e icono sin la personalización del usuario (los que vuelven al restaurar). */
  original: { name: string; iconUrl: string | null };
  /** Qué partes personalizó el usuario. */
  custom: { name: boolean; icon: boolean };
  /** Nombre de la identidad de compilación, si esta copia se compiló con una. */
  buildName: string | null;
  /** La compilación o el usuario sustituyen el icono: las variantes de los estilos no se usan. */
  iconOverridden: boolean;
}

export function useAppIdentity(): AppIdentity {
  const m = useMessages();
  const { appIcon } = useAppearance();
  const { native } = useServices();
  const [stored] = useIdentity();
  const build = native?.buildIdentity ?? null;

  return useMemo(() => {
    const buildCustom = build !== null && (build.name !== null || build.icon !== null);
    const variant: ThemeId = buildCustom ? 'icarus' : appIcon;
    const original = {
      name: buildCustom ? (build.name ?? m.app.styleNames.icarus) : m.app.styleNames[variant],
      iconUrl: buildCustom ? build.icon : null,
    };
    return {
      name: stored.name ?? original.name,
      iconUrl: stored.icon ?? original.iconUrl,
      variant,
      original,
      custom: { name: stored.name !== null, icon: stored.icon !== null },
      buildName: buildCustom ? (build.name ?? m.app.styleNames.icarus) : null,
      iconOverridden: stored.icon !== null || original.iconUrl !== null,
    };
  }, [appIcon, build, m, stored.icon, stored.name]);
}

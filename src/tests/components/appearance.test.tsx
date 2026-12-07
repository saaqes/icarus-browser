import { screen, within } from '@testing-library/react';
import { describe, expect, it } from 'vitest';
import { openSettingsFromMenu, renderApp } from '../testUtils';

async function openCustomize(user: ReturnType<typeof renderApp>['user']) {
  await user.click(screen.getByRole('button', { name: 'Personalizar' }));
  return screen.getByRole('dialog', { name: 'Personalizar' });
}

describe('apariencia y temas', () => {
  it('arranca con el estilo ICARUS oscuro y su distribución propia', () => {
    const { root } = renderApp();
    expect(root()).toHaveAttribute('data-theme', 'icarus');
    expect(root()).toHaveAttribute('data-mode', 'dark');
    expect(document.querySelector('.icarus-home')).toBeInTheDocument();
    expect(screen.getByText('Buenos días')).toBeInTheDocument();
    expect(screen.getByRole('region', { name: 'Accesos directos' })).toHaveClass('shortcuts--dock');
  });

  it('cambia de estilo al instante, con distribución diferente y sin tocar otras preferencias', async () => {
    const { user, root, services } = renderApp();
    const shortcutsBefore = services.shortcuts.getSnapshot();
    const panel = await openCustomize(user);

    await user.click(within(panel).getByRole('radio', { name: /Esencial/ }));
    expect(root()).toHaveAttribute('data-theme', 'google-inspired');
    expect(root()).toHaveAttribute('data-mode', 'light');
    expect(document.querySelector('.essential')).toBeInTheDocument();
    expect(screen.getByRole('region', { name: 'Accesos directos' })).toHaveClass('shortcuts--circle');

    await user.click(within(panel).getByRole('radio', { name: /Panorama/ }));
    expect(root()).toHaveAttribute('data-theme', 'edge-inspired');
    expect(document.querySelector('.panorama')).toBeInTheDocument();
    expect(screen.getByRole('region', { name: 'Accesos directos' })).toHaveClass('shortcuts--tile');
    expect(document.querySelector('.home')).toHaveAttribute('data-surface', 'image');

    expect(services.shortcuts.getSnapshot()).toBe(shortcutsBefore);
    expect(services.settings.getSnapshot().general.searchProvider).toBe('google');
  });

  it('cambia el modo de color y conserva la configuración de cada estilo', async () => {
    const { user, root } = renderApp();
    const panel = await openCustomize(user);
    await user.click(within(panel).getByRole('radio', { name: 'Claro' }));
    expect(root()).toHaveAttribute('data-mode', 'light');

    await user.click(within(panel).getByRole('radio', { name: /Esencial/ }));
    await user.click(within(panel).getByRole('radio', { name: 'Oscuro' }));
    expect(root()).toHaveAttribute('data-mode', 'dark');

    await user.click(within(panel).getByRole('radio', { name: /ICARUS/ }));
    expect(root()).toHaveAttribute('data-mode', 'light');
  });

  it('el modo automático sigue al sistema', async () => {
    const { user, root } = renderApp();
    const panel = await openCustomize(user);
    await user.click(within(panel).getByRole('radio', { name: 'Automático' }));
    // El entorno de pruebas simula un sistema en modo claro.
    expect(root()).toHaveAttribute('data-mode', 'light');
  });

  it('muestra u oculta accesos y widgets, y cambia la distribución', async () => {
    const { user } = renderApp();
    const panel = await openCustomize(user);

    await user.click(within(panel).getByRole('switch', { name: 'Mostrar accesos directos' }));
    expect(screen.queryByRole('region', { name: 'Accesos directos' })).not.toBeInTheDocument();

    await user.click(within(panel).getByRole('switch', { name: 'Mostrar tarjetas y widgets' }));
    expect(screen.queryByRole('region', { name: 'Tarjetas y widgets' })).not.toBeInTheDocument();
    await user.click(within(panel).getByRole('switch', { name: 'Mostrar tarjetas y widgets' }));
    expect(screen.getByRole('article', { name: 'Notas rápidas' })).toBeInTheDocument();

    await user.click(within(panel).getByRole('checkbox', { name: /Notas rápidas/ }));
    expect(screen.queryByRole('article', { name: 'Notas rápidas' })).not.toBeInTheDocument();

    await user.click(within(panel).getByRole('radio', { name: 'Arriba' }));
    expect(document.querySelector('.home')).toHaveAttribute('data-search', 'top');
    await user.click(within(panel).getByRole('radio', { name: 'Compacta' }));
    expect(document.querySelector('.home')).toHaveAttribute('data-density', 'compact');
  });

  it('elige un fondo de color, lo restaura y restablece el estilo', async () => {
    const { user } = renderApp();
    const panel = await openCustomize(user);
    await user.click(within(panel).getByRole('radio', { name: '#1e2230' }));
    expect(document.querySelector('.home')).toHaveAttribute('data-surface', 'color-dark');
    await user.click(within(panel).getByRole('radio', { name: 'Aurora' }));
    expect(document.querySelector('.home')).toHaveAttribute('data-surface', 'image');
    await user.click(within(panel).getByRole('button', { name: 'Restaurar fondo predeterminado' }));
    expect(document.querySelector('.home')).toHaveAttribute('data-surface', 'theme');

    await user.click(within(panel).getByRole('switch', { name: 'Mostrar accesos directos' }));
    await user.click(within(panel).getByRole('button', { name: 'Restablecer «ICARUS»' }));
    await user.click(screen.getByRole('button', { name: 'Restaurar' }));
    expect(screen.getByRole('region', { name: 'Accesos directos' })).toBeInTheDocument();
  });

  it('conserva el estilo y el modo después de reiniciar', async () => {
    const first = renderApp();
    const panel = await openCustomize(first.user);
    await first.user.click(within(panel).getByRole('radio', { name: /Panorama/ }));
    await first.user.click(within(panel).getByRole('radio', { name: 'Oscuro' }));
    first.unmount();

    const second = renderApp({ storage: first.storage });
    expect(second.root()).toHaveAttribute('data-theme', 'edge-inspired');
    expect(second.root()).toHaveAttribute('data-mode', 'dark');
  });
});

describe('Icono de la aplicación (Configuración → Apariencia)', () => {
  it('se elige aparte del estilo, cambia el nombre de la ventana y se conserva al reiniciar', async () => {
    const first = renderApp();
    const { user } = first;
    await openSettingsFromMenu(user);
    await user.click(screen.getByRole('button', { name: 'Apariencia' }));
    const group = screen.getByRole('group', { name: 'Icono de la aplicación' });
    // Por defecto sigue al estilo (ICARUS).
    expect(within(group).getByRole('radio', { name: /Según el estilo/ })).toBeChecked();
    expect(group).toHaveTextContent('Ahora: ICARUS Browser');
    expect(document.title).toBe('ICARUS Browser');

    await user.click(within(group).getByRole('radio', { name: /Panorama \(estilo Edge\)/ }));
    expect(document.title).toBe('ICARUS Panorama');
    // El estilo no cambia: solo el icono y el nombre de la aplicación.
    expect(first.root()).toHaveAttribute('data-theme', 'icarus');
    expect(screen.getByText(/no los logotipos de Google Chrome ni de Microsoft Edge/)).toBeInTheDocument();
    first.unmount();

    const second = renderApp({ storage: first.storage });
    expect(document.title).toBe('ICARUS Panorama');
    await openSettingsFromMenu(second.user);
    await second.user.click(screen.getByRole('button', { name: 'Apariencia' }));
    const again = screen.getByRole('group', { name: 'Icono de la aplicación' });
    expect(within(again).getByRole('radio', { name: /Panorama \(estilo Edge\)/ })).toBeChecked();
    await second.user.click(within(again).getByRole('radio', { name: /Esencial \(estilo Chrome\)/ }));
    expect(document.title).toBe('ICARUS Esencial');
    await second.user.click(within(again).getByRole('radio', { name: /Según el estilo/ }));
    expect(document.title).toBe('ICARUS Browser');
  });
});

describe('Identidad de la aplicación (Configuración → Apariencia)', () => {
  const PNG = 'data:image/png;base64,iVBORw0KGgo=';

  async function openIdentity(user: ReturnType<typeof renderApp>['user']) {
    await openSettingsFromMenu(user);
    await user.click(screen.getByRole('button', { name: 'Apariencia' }));
    return screen.getByRole('textbox', { name: 'Nombre' });
  }

  it('cambia el nombre con vista previa, lo conserva al reiniciar y se restaura', async () => {
    const first = renderApp();
    const name = await openIdentity(first.user);
    const preview = screen.getByTestId('identity-preview-window');
    expect(screen.getByRole('button', { name: 'Restaurar identidad original' })).toBeDisabled();

    await first.user.type(name, 'Nova');
    // La vista previa muestra el nombre antes de aplicarlo; la ventana todavía no.
    expect(preview).toHaveTextContent('Nova');
    expect(document.title).toBe('ICARUS Browser');
    await first.user.click(screen.getByRole('button', { name: 'Aplicar nombre' }));
    expect(document.title).toBe('Nova');
    expect(first.services.identity.getSnapshot()).toEqual({ name: 'Nova', icon: null, iconSource: '' });
    // El nombre personalizado gana a las variantes de los estilos; el estilo no cambia.
    await first.user.click(within(screen.getByRole('group', { name: 'Icono de la aplicación' })).getByRole('radio', { name: /Panorama \(estilo Edge\)/ }));
    expect(document.title).toBe('Nova');
    expect(first.root()).toHaveAttribute('data-theme', 'icarus');
    first.unmount();

    const second = renderApp({ storage: first.storage });
    expect(document.title).toBe('Nova');
    await openIdentity(second.user);
    await second.user.click(screen.getByRole('button', { name: 'Restaurar identidad original' }));
    await second.user.click(within(screen.getByRole('alertdialog')).getByRole('button', { name: 'Restaurar' }));
    expect(document.title).toBe('ICARUS Panorama');
    expect(second.services.identity.getSnapshot()).toEqual({ name: null, icon: null, iconSource: '' });
    expect(screen.getByRole('textbox', { name: 'Nombre' })).toHaveValue('');
  });

  it('no acepta el nombre de otro navegador ni caracteres no válidos', async () => {
    const { user, services } = renderApp();
    const name = await openIdentity(user);
    await user.type(name, 'Google Chrome');
    await user.click(screen.getByRole('button', { name: 'Aplicar nombre' }));
    expect(screen.getByText(/Ese nombre es de otro navegador/)).toHaveAttribute('role', 'alert');
    expect(name).toHaveAttribute('aria-invalid', 'true');
    expect(document.title).toBe('ICARUS Browser');
    await user.clear(name);
    await user.type(name, 'Mi:Navegador');
    await user.click(screen.getByRole('button', { name: 'Aplicar nombre' }));
    expect(screen.getByText(/El nombre no puede llevar/)).toHaveAttribute('role', 'alert');
    expect(services.identity.getSnapshot().name).toBeNull();
  });

  it('un icono personalizado sustituye a las variantes de los estilos hasta quitarlo', async () => {
    const { user, services } = renderApp();
    await openIdentity(user);
    services.identity.set({ name: null, icon: PNG, iconSource: 'logo.png' });
    const variants = await screen.findByRole('group', { name: 'Icono de la aplicación' });
    expect(variants).toBeDisabled();
    expect(screen.getByText(/Ahora se usa el icono de tu identidad personalizada/)).toBeInTheDocument();
    expect(screen.getByText('Imagen: logo.png')).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Exportar identidad para compilar' })).toBeEnabled();
    expect(document.querySelector('.identity-preview img.app-mark')).not.toBeNull();

    await user.click(screen.getByRole('button', { name: 'Usar el icono original' }));
    expect(services.identity.getSnapshot().icon).toBeNull();
    expect(screen.getByRole('group', { name: 'Icono de la aplicación' })).toBeEnabled();
  });
});

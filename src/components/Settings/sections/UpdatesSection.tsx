import { useAppIdentity } from '../../../hooks/useAppIdentity';
import { useAppName } from '../../../hooks/useAppName';
import { useNative, useUpdateState } from '../../../hooks/useNative';
import { useBrowser } from '../../BrowserShell/BrowserContext';
import { useMessages } from '../../../i18n';
import { formatBytes } from '../../../services/format';
import type { UpdateState } from '../../../types/native';
import type { ThemeId } from '../../../types/settings';
import { AppMarkView } from '../../common/AppMark';
import { Icon } from '../../common/Icon';
import { RadioList, Toggle } from '../../common/Controls';
import { isUpdateInProgress, KeychainNotice, UpdateButtons, UpdateFacts, UpdateStatus, useUpdateActions, type UpdateActions } from '../../Updates/UpdateControls';
import { SettingsCard } from '../SettingsPage';

export function UpdatesSection() {
  const native = useNative();
  const state = useUpdateState();
  const actions = useUpdateActions();
  const identity = useAppIdentity();
  if (!native || !state || !actions) return null;
  return <UpdatesView state={state} platform={native.platform} actions={actions} identity={identity} />;
}

/** Contenido de la sección (separado para probar cada estado). */
export function UpdatesView({
  state,
  platform,
  actions,
  identity,
}: {
  state: UpdateState;
  platform: string;
  actions: UpdateActions;
  /** Nombre e icono de la aplicación (por defecto, los originales de ICARUS). */
  identity?: { name: string; iconUrl: string | null; variant: ThemeId };
}) {
  const m = useMessages();
  const t = m.updates;
  const formatDate = (iso: string, withTime = true) =>
    new Date(iso).toLocaleString(m.locale, {
      day: 'numeric',
      month: 'long',
      year: 'numeric',
      ...(withTime ? { hour: '2-digit', minute: '2-digit' } : {}),
    });
  const supported = state.mode !== 'unsupported';
  const locked = isUpdateInProgress(state) || state.status === 'checking';
  const available = state.available;
  const how =
    state.mode === 'automatic'
      ? platform === 'darwin'
        ? t.how.automaticMac
        : platform === 'linux'
          ? t.how.automaticLinux
          : t.how.automaticWindows
      : state.mode === 'manual-portable'
        ? t.how.manualPortable
        : state.mode === 'manual-dmg'
          ? t.how.manualDmg
          : state.mode === 'manual-release'
            ? t.how.manualRelease
            : state.unsupportedReason === 'no-key'
              ? t.how.noKey
              : t.how.development;

  return (
    <>
      {state.justUpdated && (
        <div className="update-banner" role="status">
          <Icon name="check" size={18} />
          <p>{t.justUpdated(state.justUpdated.from, state.justUpdated.to)}</p>
          <button type="button" className="btn btn--ghost btn--sm" onClick={actions.acknowledge}>
            {t.acknowledge}
          </button>
        </div>
      )}

      <SettingsCard title={t.installed}>
        <div className="update-summary">
          <AppMarkView size={48} iconUrl={identity?.iconUrl ?? null} variant={identity?.variant ?? 'icarus'} />
          <div className="update-summary__text">
            <p className="update-summary__version">{t.version(state.currentVersion)}</p>
            <p className="update-summary__meta">
              {t.channelBadge(t.channels[state.channel])}
              {supported && ` · ${state.lastCheckedAt ? t.lastChecked(formatDate(state.lastCheckedAt)) : t.neverChecked}`}
            </p>
          </div>
          {supported && (
            <button type="button" className="btn btn--ghost btn--sm" disabled={locked} onClick={actions.check}>
              <Icon name="reload" size={14} />
              {t.check}
            </button>
          )}
        </div>
        {supported && <UpdateFacts state={state} appName={identity?.name ?? m.app.styleNames.icarus} />}
        {supported && <UpdateStatus state={state} />}
        {supported && <KeychainNotice state={state} />}
        {supported && (!available || isUpdateInProgress(state)) && <UpdateButtons state={state} actions={actions} />}
        {supported && <AutoUpdateToggle state={state} actions={actions} />}
      </SettingsCard>

      {supported && available && (
        <SettingsCard
          title={t.newVersion(available.version)}
          description={[t.releasedOn(formatDate(available.releasedAt, false)), available.size ? t.size(formatBytes(available.size, m.locale)) : null]
            .filter(Boolean)
            .join(' · ')}
        >
          <div className="update-notes">{available.notes.trim() || t.noNotes}</div>
          {!isUpdateInProgress(state) && <UpdateButtons state={state} actions={actions} />}
          {available.version === state.postponedVersion && state.status === 'available' && <p className="field-hint">{t.postponed}</p>}
          {state.mode !== 'manual-release' && (
            <button type="button" className="link-btn" onClick={() => actions.openRelease(available.releasePage)}>
              {t.releasePage}
            </button>
          )}
        </SettingsCard>
      )}

      {supported && (
        <SettingsCard title={t.channel}>
          <RadioList
            label={t.channel}
            hideLabel
            value={state.channel}
            disabled={locked}
            options={(['stable', 'preview'] as const).map((value) => ({ value, label: t.channels[value], description: t.channelOptions[value] }))}
            onChange={actions.setChannel}
          />
          <p className="field-hint">{t.channelHint}</p>
        </SettingsCard>
      )}

      <SettingsCard title={t.howTitle}>
        <p>{how}</p>
        <p className="field-hint">{t.dataKept}</p>
      </SettingsCard>
    </>
  );
}

/** «Actualizar automáticamente»: descarga y verifica sola y se instala al cerrar ICARUS. */
export function AutoUpdateToggle({ state, actions }: { state: UpdateState; actions: UpdateActions }) {
  const t = useMessages().updates;
  return (
    <Toggle
      label={t.autoUpdate}
      description={state.mode === 'automatic' ? t.autoUpdateHint : `${t.autoUpdateHint} ${t.autoUpdateManual}`}
      checked={state.autoUpdate}
      onChange={actions.setAutoUpdate}
    />
  );
}

/**
 * Configuración → Acerca de ICARUS → Actualizaciones: lo esencial para actualizar con
 * un clic (como «Acerca de» en Chrome y Edge). El canal, las notas y cómo se instalan
 * están en la sección Actualizaciones.
 */
export function AboutUpdatesCard() {
  const native = useNative();
  const state = useUpdateState();
  const actions = useUpdateActions();
  const m = useMessages();
  const t = m.updates;
  const appName = useAppName();
  const { setSettingsSection } = useBrowser();
  if (!native || !state || !actions) return null;
  const supported = state.mode !== 'unsupported';
  const locked = isUpdateInProgress(state) || state.status === 'checking';
  return (
    <SettingsCard title={t.title}>
      <div className="about-updates" data-testid="about-updates">
        <UpdateFacts state={state} appName={appName} />
        {supported ? (
          <>
            <UpdateStatus state={state} />
            <KeychainNotice state={state} />
            <div className="manager-actions">
              <button type="button" className="btn btn--ghost" disabled={locked} onClick={actions.check}>
                <Icon name="reload" size={16} />
                {t.check}
              </button>
            </div>
            <UpdateButtons state={state} actions={actions} />
            <AutoUpdateToggle state={state} actions={actions} />
          </>
        ) : (
          <p className="field-hint">{state.unsupportedReason === 'no-key' ? t.how.noKey : t.how.development}</p>
        )}
        <button type="button" className="link-btn" onClick={() => setSettingsSection('updates')}>
          {t.moreOptions}
        </button>
      </div>
    </SettingsCard>
  );
}

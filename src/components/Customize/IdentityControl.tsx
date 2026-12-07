/**
 * Identidad de la aplicación desde un solo lugar: nombre e icono personalizados, vista previa,
 * restaurar la original y exportarla para compilar instaladores y apps móviles.
 *
 * Solo es la identidad visible: el nombre interno, las actualizaciones y los datos del usuario
 * no cambian (ver src/services/identity/rules.ts y electron/main/branding.ts).
 */

import { useEffect, useId, useRef, useState, type FormEvent } from 'react';
import { useServices } from '../../app/ServicesContext';
import { useAppIdentity } from '../../hooks/useAppIdentity';
import { useIdentity } from '../../hooks/useStores';
import { useMessages } from '../../i18n';
import { exportTextFile } from '../../services/backup/backup';
import { createIdentityFile, IDENTITY_NAME_MAX, validateIdentityName, type IdentityNameError } from '../../services/identity/rules';
import { ACCEPTED_ICON_TYPES, EMPTY_IDENTITY, PrepareIconFailure, prepareIdentityIcon } from '../../services/identity/store';
import { AppMarkView } from '../common/AppMark';
import { ConfirmDialog } from '../common/ConfirmDialog';
import { Icon } from '../common/Icon';
import { useToast } from '../common/Toast';
import './IdentityControl.css';

export function IdentityControl() {
  const m = useMessages();
  const t = m.customize.identity;
  const services = useServices();
  const notify = useToast();
  const identity = useAppIdentity();
  const [stored, setStored] = useIdentity();
  const [draft, setDraft] = useState(stored.name ?? '');
  const [error, setError] = useState<IdentityNameError | null>(null);
  const [busy, setBusy] = useState(false);
  const [confirming, setConfirming] = useState(false);
  const fileRef = useRef<HTMLInputElement>(null);
  const nameId = useId();
  const hintId = useId();
  const errorId = useId();

  // Si cambia desde fuera (restaurar, otra ventana), el campo muestra el nombre guardado.
  useEffect(() => {
    setDraft(stored.name ?? '');
    setError(null);
  }, [stored.name]);

  const draftName = draft.trim() ? validateIdentityName(draft) : null;
  const previewName = draftName?.ok ? draftName.name : identity.name;
  const customized = identity.custom.name || identity.custom.icon;

  const applyName = (event: FormEvent) => {
    event.preventDefault();
    if (!draft.trim()) {
      if (stored.name !== null) {
        setStored((current) => ({ ...current, name: null }));
        notify('success', t.nameSaved(identity.original.name));
      }
      return;
    }
    const result = validateIdentityName(draft);
    if (!result.ok) {
      setError(result.reason);
      return;
    }
    setError(null);
    setDraft(result.name);
    if (result.name === stored.name) return;
    if (setStored((current) => ({ ...current, name: result.name })).ok) notify('success', t.nameSaved(result.name));
  };

  const onFile = async (file: File | undefined) => {
    if (!file) return;
    setBusy(true);
    try {
      const icon = await prepareIdentityIcon(file);
      const saved = setStored((current) => ({ ...current, icon: icon.dataUrl, iconSource: icon.source }));
      if (!saved.ok) {
        // No cabe: se mantiene el icono anterior en lugar de perderlo al reiniciar.
        services.identity.set(stored);
        notify('error', t.iconErrors.quota);
        return;
      }
      notify('success', t.iconSaved);
    } catch (failure) {
      notify('error', t.iconErrors[failure instanceof PrepareIconFailure ? failure.reason : 'decode']);
    } finally {
      setBusy(false);
      if (fileRef.current) fileRef.current.value = '';
    }
  };

  const exportIdentity = async () => {
    const file = createIdentityFile({ name: stored.name, icon: stored.icon }, services.now());
    const result = await exportTextFile(services.native, 'icarus-identidad.json', `${JSON.stringify(file, null, 2)}\n`);
    if (result.status === 'saved') notify('success', t.exported(result.path));
    else if (result.status === 'downloaded') notify('success', t.downloaded);
    else if (result.status === 'error') notify('error', t.exportError);
  };

  return (
    <div className="identity-control">
      <div className="identity-preview" role="group" aria-label={t.preview}>
        <div className="identity-preview__header">
          <span className="field-label">{t.preview}</span>
          <span className={`identity-badge${customized ? ' is-custom' : ''}`}>{customized ? t.customized : t.original}</span>
        </div>
        <div className="identity-preview__stage">
          <figure className="identity-preview__item">
            <div className="identity-preview__window" data-testid="identity-preview-window">
              <AppMarkView size={16} iconUrl={identity.iconUrl} variant={identity.variant} />
              <span className="identity-preview__title">{previewName}</span>
              <span className="identity-preview__dots" aria-hidden="true">
                <span />
                <span />
                <span />
              </span>
            </div>
            <figcaption>{t.previewWindow}</figcaption>
          </figure>
          <figure className="identity-preview__item">
            <div className="identity-preview__shortcut">
              <AppMarkView size={48} iconUrl={identity.iconUrl} variant={identity.variant} />
              <span className="identity-preview__label">{previewName}</span>
            </div>
            <figcaption>{t.previewShortcut}</figcaption>
          </figure>
          <figure className="identity-preview__item">
            <div className="identity-preview__taskbar">
              <AppMarkView size={28} iconUrl={identity.iconUrl} variant={identity.variant} />
              <AppMarkView size={20} iconUrl={identity.iconUrl} variant={identity.variant} />
            </div>
            <figcaption>{t.previewTaskbar}</figcaption>
          </figure>
        </div>
      </div>

      <form className="identity-field" onSubmit={applyName}>
        <label className="field-label" htmlFor={nameId}>
          {t.nameLabel}
        </label>
        <div className="identity-field__row">
          <input
            id={nameId}
            className="input"
            value={draft}
            maxLength={IDENTITY_NAME_MAX + 10}
            placeholder={t.namePlaceholder(identity.original.name)}
            aria-invalid={error ? 'true' : undefined}
            aria-describedby={error ? `${errorId} ${hintId}` : hintId}
            onChange={(event) => {
              setDraft(event.target.value);
              if (error) setError(null);
            }}
          />
          <button type="submit" className="btn btn--primary btn--sm">
            {t.applyName}
          </button>
        </div>
        {error && (
          <p id={errorId} className="field-error" role="alert">
            {t.nameErrors[error]}
          </p>
        )}
        <p id={hintId} className="field-hint">
          {t.nameHint}
        </p>
        {stored.name !== null && (
          <button type="button" className="btn btn--subtle btn--sm identity-field__inline" onClick={() => setStored((current) => ({ ...current, name: null }))}>
            {t.resetName}
          </button>
        )}
      </form>

      <div className="identity-field">
        <span className="field-label">{t.iconLabel}</span>
        <div className="identity-field__row identity-field__row--icon">
          <AppMarkView size={44} iconUrl={identity.iconUrl} variant={identity.variant} />
          <div className="identity-field__actions">
            <button type="button" className="btn btn--ghost btn--sm" disabled={busy} onClick={() => fileRef.current?.click()}>
              <Icon name="upload" size={14} />
              {stored.icon ? t.replaceIcon : t.uploadIcon}
            </button>
            <input
              ref={fileRef}
              type="file"
              hidden
              data-testid="identity-icon-input"
              accept={ACCEPTED_ICON_TYPES.join(',')}
              onChange={(event) => void onFile(event.target.files?.[0])}
            />
            {stored.icon && (
              <button type="button" className="btn btn--subtle btn--sm" onClick={() => setStored((current) => ({ ...current, icon: null, iconSource: '' }))}>
                <Icon name="trash" size={14} />
                {t.removeIcon}
              </button>
            )}
          </div>
        </div>
        {stored.icon && stored.iconSource && <p className="field-hint">{t.iconSource(stored.iconSource)}</p>}
        <p className="field-hint">{t.iconHint}</p>
      </div>

      <div className="identity-notes">
        {identity.buildName && <p className="field-hint">{t.buildActive(identity.buildName)}</p>}
        <dl>
          <dt>{t.appliesNowTitle}</dt>
          <dd>{services.native ? t.appliesNowDesktop : t.appliesNowWeb}</dd>
          <dt>{t.appliesLaterTitle}</dt>
          <dd>{t.appliesLater}</dd>
        </dl>
        <p className="field-hint">{t.dataSafe}</p>
      </div>

      <div className="identity-control__actions">
        <button type="button" className="btn btn--ghost btn--sm" disabled={!customized} onClick={() => void exportIdentity()} title={customized ? undefined : t.exportEmpty}>
          <Icon name="download" size={14} />
          {t.export}
        </button>
        <button type="button" className="btn btn--danger-ghost btn--sm" disabled={!customized} onClick={() => setConfirming(true)}>
          <Icon name="restore" size={14} />
          {t.restore}
        </button>
      </div>

      <ConfirmDialog
        open={confirming}
        title={t.restore}
        message={`${t.restoreConfirm} ${t.dataSafe}`}
        confirmLabel={t.restoreYes}
        danger
        onCancel={() => setConfirming(false)}
        onConfirm={() => {
          setStored(EMPTY_IDENTITY);
          setConfirming(false);
          notify('success', t.restored);
        }}
      />
    </div>
  );
}

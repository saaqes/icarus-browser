import { describe, expect, it } from 'vitest';
import { buildIco } from '../../services/identity/ico';
import { createIdentityFile, isIdentityIconDataUrl, parseIdentityFile, validateIdentityName } from '../../services/identity/rules';

const PNG = 'data:image/png;base64,iVBORw0KGgo=';

describe('validateIdentityName', () => {
  it('acepta nombres propios y los normaliza', () => {
    expect(validateIdentityName('  Nova   Navegador ')).toEqual({ ok: true, name: 'Nova Navegador' });
    expect(validateIdentityName('Ícaro 2')).toEqual({ ok: true, name: 'Ícaro 2' });
    expect(validateIdentityName("Browser d'Ana")).toEqual({ ok: true, name: "Browser d'Ana" });
  });

  it('rechaza nombres vacíos, largos o que no pueden ser un acceso directo', () => {
    expect(validateIdentityName('   ')).toEqual({ ok: false, reason: 'required' });
    expect(validateIdentityName('a'.repeat(41))).toEqual({ ok: false, reason: 'too-long' });
    for (const name of ['Mi/Navegador', 'Nav:1', 'Nav?', 'Nav*', 'Na"v', 'Nav<>', 'Nav|', 'Nav.', '.Nav', 'Nav$X', 'Nav{1}', 'Nav\u0007']) {
      expect(validateIdentityName(name)).toEqual({ ok: false, reason: 'invalid-characters' });
    }
    expect(validateIdentityName('CON')).toEqual({ ok: false, reason: 'reserved' });
    expect(validateIdentityName('lpt1')).toEqual({ ok: false, reason: 'reserved' });
  });

  it('no permite presentarse como otro navegador', () => {
    for (const name of ['Google Chrome', 'chrome', 'Microsoft Edge', 'Edge', 'Mozilla Firefox', 'Safari', 'Ópera', 'Brave Browser', 'Mi Chrome']) {
      expect(validateIdentityName(name)).toEqual({ ok: false, reason: 'other-browser' });
    }
    // Solo palabras completas: no bloquea nombres que las contienen por casualidad.
    expect(validateIdentityName('Edgeworth').ok).toBe(true);
    expect(validateIdentityName('Bravissimo').ok).toBe(true);
  });
});

describe('archivo de identidad', () => {
  it('se exporta y se vuelve a leer', () => {
    const file = createIdentityFile({ name: 'Nova', icon: PNG }, new Date('2026-12-07T10:00:00.000Z'));
    expect(file).toEqual({ format: 'icarus-identity', version: 1, exportedAt: '2026-12-07T10:00:00.000Z', name: 'Nova', icon: PNG });
    expect(parseIdentityFile(JSON.stringify(file))).toEqual({ ok: true, name: 'Nova', icon: PNG });
    expect(parseIdentityFile(JSON.stringify({ ...file, icon: null }))).toEqual({ ok: true, name: 'Nova', icon: null });
  });

  it('rechaza archivos dañados, ajenos o que no cumplen las reglas', () => {
    expect(parseIdentityFile('{')).toEqual({ ok: false, reason: 'invalid-json' });
    expect(parseIdentityFile('{"format":"otro"}')).toEqual({ ok: false, reason: 'wrong-format' });
    expect(parseIdentityFile('{"format":"icarus-identity","version":2,"name":"Nova"}')).toEqual({ ok: false, reason: 'newer-version' });
    expect(parseIdentityFile('{"format":"icarus-identity","version":1,"name":"Google Chrome"}')).toEqual({
      ok: false,
      reason: 'invalid-name',
      detail: 'other-browser',
    });
    expect(parseIdentityFile('{"format":"icarus-identity","version":1,"name":"Nova","icon":"data:image/svg+xml;base64,AAAA"}')).toEqual({
      ok: false,
      reason: 'invalid-icon',
    });
    expect(parseIdentityFile('{"format":"icarus-identity","version":1,"name":null,"icon":null}')).toEqual({ ok: false, reason: 'empty' });
  });

  it('solo admite iconos PNG en data URL', () => {
    expect(isIdentityIconDataUrl(PNG)).toBe(true);
    expect(isIdentityIconDataUrl('data:image/jpeg;base64,AAAA')).toBe(false);
    expect(isIdentityIconDataUrl('https://ejemplo.com/icono.png')).toBe(false);
  });
});

describe('buildIco', () => {
  it('escribe la cabecera y las imágenes PNG en orden', () => {
    const a = new Uint8Array([1, 2, 3]);
    const b = new Uint8Array([4, 5]);
    const ico = buildIco([
      { size: 16, png: a },
      { size: 256, png: b },
    ]);
    const view = new DataView(ico.buffer);
    expect([view.getUint16(0, true), view.getUint16(2, true), view.getUint16(4, true)]).toEqual([0, 1, 2]);
    expect([ico[6], ico[7]]).toEqual([16, 16]);
    expect([ico[22], ico[23]]).toEqual([0, 0]); // 256 se escribe como 0
    expect(view.getUint32(6 + 12, true)).toBe(38);
    expect(view.getUint32(22 + 12, true)).toBe(41);
    expect([...ico.slice(38)]).toEqual([1, 2, 3, 4, 5]);
    expect(() => buildIco([])).toThrow();
  });
});

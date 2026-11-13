import { describe, expect, it } from 'vitest';
import { folderSlugFor, slugify, slugifyPath } from './slug';

describe('slugifyPath', () => {
  it('keeps the slashes between segments, and drops the outer and doubled ones', () => {
    expect(slugifyPath('/informations/faq')).toBe('informations/faq');
    expect(slugifyPath(' /Informações//Perguntas Frequentes/ ')).toBe('informacoes/perguntas-frequentes');
    expect(slugifyPath('index')).toBe('index');
    expect(slugifyPath('/')).toBe('');
  });
});

describe('slugify', () => {
  it('folds accents instead of dropping the letters', () => {
    expect(slugify('Configura\u00e7\u00f5es Avan\u00e7adas')).toBe('configuracoes-avancadas');
    expect(slugify('Ol\u00e1, A\u00e7a\u00ed!')).toBe('ola-acai');
  });
});

describe('folderSlugFor', () => {
  it('moves the directory with the title while it was derived from it', () => {
    const folder = { name: 'configuracoes', title: 'Configuracoes' };

    expect(folderSlugFor(folder, 'Configura\u00e7\u00f5es')).toBe('configuracoes');
    expect(folderSlugFor(folder, 'Ajustes')).toBe('ajustes');
  });

  it('leaves a directory that was named on purpose where it is', () => {
    const folder = { name: 'getting-started', title: 'Start here' };

    expect(folderSlugFor(folder, 'Comece aqui')).toBe('getting-started');
  });

  it('keeps the directory when the title has nothing to make a name from', () => {
    expect(folderSlugFor({ name: 'guias', title: 'Guias' }, '\u2728')).toBe('guias');
  });
});

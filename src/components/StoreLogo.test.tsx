import assert from 'node:assert/strict';
import { test } from 'node:test';
import { renderToStaticMarkup } from 'react-dom/server';
import { StoreLogo } from './StoreLogo';

test('exibe a inicial quando a loja não tem logo', () => {
  const html = renderToStaticMarkup(<StoreLogo name="  árvore" logo={null} />);
  assert.match(html, /aria-hidden="true">Á<\/span>/);
});

test('exibe a imagem cadastrada em vez da inicial', () => {
  const html = renderToStaticMarkup(<StoreLogo name="Loja Exemplo" logo="https://example.invalid/logo.png" />);
  assert.match(html, /<img[^>]*src="https:\/\/example\.invalid\/logo\.png"[^>]*alt="Logo de Loja Exemplo"/);
  assert.doesNotMatch(html, /store-logo-fallback/);
});

import assert from 'node:assert/strict';
import test from 'node:test';
import {
  diagnoseUnsafeSvgDataUrl,
  inferImageMimeFromFilename,
  inspectSvgSafety,
  isAllowedImageUploadFile,
  isSafeImageDataUrl,
  normalizeDataUrlMimeFromFilename,
  normalizeSvgDataUrlIfNeeded,
} from './svgUtils.ts';

function toSvgDataUrl(svg: string): string {
  return `data:image/svg+xml;charset=utf-8,${encodeURIComponent(svg)}`;
}

test('svgUtils accepts clean offline SVG and normalizes xmlns + dimensions', () => {
  const clean = toSvgDataUrl('<svg viewBox="0 0 64 64"><rect width="64" height="64" fill="#FFE600"/></svg>');
  assert.equal(diagnoseUnsafeSvgDataUrl(clean), null);
  assert.equal(isSafeImageDataUrl(clean), true);

  const normalized = normalizeSvgDataUrlIfNeeded(clean, 256);
  const decoded = decodeURIComponent(normalized.split(',')[1]);
  assert.ok(decoded.includes('xmlns="http://www.w3.org/2000/svg"'));
  assert.ok(decoded.includes('width="256"'));
});

test('svgUtils fails closed on script, event handlers, foreignObject, and external URLs', () => {
  const withScript = toSvgDataUrl('<svg xmlns="http://www.w3.org/2000/svg"><script>alert(1)</script></svg>');
  assert.equal(isSafeImageDataUrl(withScript), false);
  assert.ok(diagnoseUnsafeSvgDataUrl(withScript)?.includes('<script>'));

  const withHandler = toSvgDataUrl('<svg xmlns="http://www.w3.org/2000/svg"><rect onload="alert(1)"/></svg>');
  assert.equal(isSafeImageDataUrl(withHandler), false);

  const withForeign = toSvgDataUrl(
    '<svg xmlns="http://www.w3.org/2000/svg"><foreignObject><body>hi</body></foreignObject></svg>',
  );
  assert.equal(inspectSvgSafety(withForeign).hasForeignObject, true);
  assert.equal(isSafeImageDataUrl(withForeign), false);

  const withExtUrl = toSvgDataUrl(
    '<svg xmlns="http://www.w3.org/2000/svg"><image href="https://evil.example/a.png"/></svg>',
  );
  assert.equal(isSafeImageDataUrl(withExtUrl), false);

  const withCssImport = toSvgDataUrl(
    '<svg xmlns="http://www.w3.org/2000/svg"><style>@import url("https://evil.example/x.css");</style></svg>',
  );
  assert.equal(isSafeImageDataUrl(withCssImport), false);
});

test('isSafeImageDataUrl rejects malformed payloads and non-image protocols', () => {
  assert.equal(isSafeImageDataUrl('https://example.com/img.png'), false);
  assert.equal(isSafeImageDataUrl('javascript:alert(1)'), false);
  assert.equal(isSafeImageDataUrl('data:image/svg+xml;base64,!!!invalid!!!'), false);
  assert.equal(isSafeImageDataUrl('data:image/png;base64,iVBORw0KGgo='), true);
});

test('normalizeDataUrlMimeFromFilename repairs empty-MIME FileReader payloads fail-closed', () => {
  assert.equal(inferImageMimeFromFilename('sigil.SVG'), 'image/svg+xml');
  assert.equal(inferImageMimeFromFilename('token.avif'), 'image/avif');
  assert.equal(inferImageMimeFromFilename('notes.txt'), null);

  const cleanSvgB64 = Buffer.from(
    '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 16 16"><rect width="16" height="16"/></svg>',
    'utf8',
  ).toString('base64');
  const octetCleanSvg = `data:application/octet-stream;base64,${cleanSvgB64}`;
  const normalizedSvg = normalizeDataUrlMimeFromFilename(octetCleanSvg, 'sigil.svg');
  assert.equal(diagnoseUnsafeSvgDataUrl(normalizedSvg), null);
  assert.equal(isSafeImageDataUrl(normalizedSvg), true);

  const evilSvgB64 = Buffer.from(
    '<svg xmlns="http://www.w3.org/2000/svg"><script>alert(1)</script></svg>',
    'utf8',
  ).toString('base64');
  const normalizedEvil = normalizeDataUrlMimeFromFilename(
    `data:application/octet-stream;base64,${evilSvgB64}`,
    'evil.svg',
  );
  assert.ok(diagnoseUnsafeSvgDataUrl(normalizedEvil)?.includes('<script>'));
  assert.equal(isSafeImageDataUrl(normalizedEvil), false);

  const normalizedPng = normalizeDataUrlMimeFromFilename(
    'data:application/octet-stream;base64,iVBORw0KGgo=',
    'map.png',
  );
  assert.equal(isSafeImageDataUrl(normalizedPng), true);
});

test('isAllowedImageUploadFile and normalizeDataUrlMimeFromFilename handle text/xml and application/xml SVGs fail-closed', () => {
  assert.equal(isAllowedImageUploadFile({ type: 'text/xml', name: 'sigil.svg' }), true);
  assert.equal(isAllowedImageUploadFile({ type: 'application/xml', name: 'sigil.svg' }), true);
  assert.equal(isAllowedImageUploadFile({ type: 'application/octet-stream', name: 'sigil.svg' }), true);
  assert.equal(isAllowedImageUploadFile({ type: '', name: 'map.png' }), true);
  assert.equal(isAllowedImageUploadFile({ type: 'text/xml', name: 'map.png' }), false);
  assert.equal(isAllowedImageUploadFile({ type: 'text/plain', name: 'notes.txt' }), false);

  const cleanSvgB64 = Buffer.from(
    '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 16 16"><rect width="16" height="16"/></svg>',
    'utf8',
  ).toString('base64');
  const repairedTextXml = normalizeDataUrlMimeFromFilename(`data:text/xml;base64,${cleanSvgB64}`, 'sigil.svg');
  assert.equal(isSafeImageDataUrl(repairedTextXml), true);

  const repairedAppXml = normalizeDataUrlMimeFromFilename(`data:application/xml;base64,${cleanSvgB64}`, 'sigil.svg');
  assert.equal(isSafeImageDataUrl(repairedAppXml), true);

  const evilSvgB64 = Buffer.from(
    '<svg xmlns="http://www.w3.org/2000/svg"><script>alert(1)</script></svg>',
    'utf8',
  ).toString('base64');
  const repairedEvil = normalizeDataUrlMimeFromFilename(`data:text/xml;base64,${evilSvgB64}`, 'evil.svg');
  assert.equal(isSafeImageDataUrl(repairedEvil), false);

  const refusedPngXml = normalizeDataUrlMimeFromFilename('data:text/xml;base64,AAAA', 'map.png');
  assert.equal(refusedPngXml, 'data:text/xml;base64,AAAA');
});

test('svgUtils accepts XML MIME parameters (charset=utf-8) fail-closed and preserves self-closing root tags', () => {
  assert.equal(isAllowedImageUploadFile({ type: 'text/xml;charset=utf-8', name: 'sigil.svg' }), true);
  assert.equal(
    isAllowedImageUploadFile({ type: 'application/xml; charset=UTF-8', name: 'sigil.svg' }),
    true,
  );
  assert.equal(isAllowedImageUploadFile({ type: 'text/xml;charset=utf-8', name: 'map.png' }), false);

  const cleanSvgB64 = Buffer.from(
    '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 16 16" />',
    'utf8',
  ).toString('base64');
  const repaired = normalizeDataUrlMimeFromFilename(
    `data:text/xml;charset=utf-8;base64,${cleanSvgB64}`,
    'sigil.svg',
  );
  assert.equal(isSafeImageDataUrl(repaired), true);
  const normalized = normalizeSvgDataUrlIfNeeded(repaired, 128);
  assert.ok(decodeURIComponent(normalized.split(',')[1]).endsWith('/>'));

  const evilSvgB64 = Buffer.from(
    '<svg xmlns="http://www.w3.org/2000/svg"><script>alert(1)</script></svg>',
    'utf8',
  ).toString('base64');
  const repairedEvil = normalizeDataUrlMimeFromFilename(
    `data:application/xml;charset=utf-8;base64,${evilSvgB64}`,
    'evil.svg',
  );
  assert.equal(isSafeImageDataUrl(repairedEvil), false);

  const refusedPng = normalizeDataUrlMimeFromFilename(
    'data:text/xml;charset=utf-8;base64,AAAA',
    'map.png',
  );
  assert.equal(refusedPng, 'data:text/xml;charset=utf-8;base64,AAAA');
});

test('svgUtils allows .bmp uploads consistently with isSafeImageDataUrl', () => {
  assert.equal(inferImageMimeFromFilename('crest.BMP'), 'image/bmp');
  assert.equal(isAllowedImageUploadFile({ type: 'image/bmp', name: 'crest.bmp' }), true);
  assert.equal(isAllowedImageUploadFile({ type: '', name: 'crest.bmp' }), true);
  assert.equal(isSafeImageDataUrl('data:image/bmp;base64,Qk0='), true);
});

test('inspectSvgSafety rejects namespaced event handler attributes like xlink:onload and ev:onclick', () => {
  const namespacedOnload = `data:image/svg+xml;charset=utf-8,${encodeURIComponent(
    '<svg xmlns="http://www.w3.org/2000/svg" xmlns:xlink="http://www.w3.org/1999/xlink"><g xlink:onload="alert(1)"/></svg>',
  )}`;
  const namespacedOnclick = `data:image/svg+xml;charset=utf-8,${encodeURIComponent(
    '<svg xmlns="http://www.w3.org/2000/svg" xmlns:ev="http://www.w3.org/2001/xml-events"><rect width="10" height="10" ev:onclick="alert(1)"/></svg>',
  )}`;
  assert.equal(inspectSvgSafety(namespacedOnload).hasExternalRefs, true);
  assert.equal(isSafeImageDataUrl(namespacedOnload), false);
  assert.equal(inspectSvgSafety(namespacedOnclick).hasExternalRefs, true);
  assert.equal(isSafeImageDataUrl(namespacedOnclick), false);
});

import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { test } from 'node:test';
import vm from 'node:vm';
import ts from 'typescript';

const source = readFileSync(new URL('../src/compat.ts', import.meta.url), 'utf8');
const { outputText } = ts.transpileModule(source, {
  compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2020 },
});

function load(search, userAgent = 'iPad') {
  const classes = new Map();
  const exports = {};
  vm.runInNewContext(outputText, {
    exports,
    URLSearchParams,
    navigator: { userAgent, platform: 'MacIntel', maxTouchPoints: 5 },
    window: { location: { search } },
    document: { documentElement: { classList: { toggle: (name, on) => classes.set(name, on) } } },
  });
  return { exports, classes };
}

for (const query of ['', '?compat=0', '?compat=unknown', '?other=1']) {
  test(`full effects remain the default on iPad: ${query || '(no query)'}`, () => {
    const { exports, classes } = load(query);
    assert.equal(exports.tabletCompat, false);
    assert.equal(exports.safeDisplay, false);
    assert.equal(classes.get('ad-tablet-compat'), false);
    assert.equal(classes.get('ad-safe-display'), false);
  });
}

test('compatibility mode is explicitly available on any device', () => {
  const { exports, classes } = load('?other=1&compat=1', 'Windows');
  assert.equal(exports.tabletCompat, true);
  assert.equal(exports.safeDisplay, false);
  assert.equal(classes.get('ad-tablet-compat'), true);
  assert.equal(classes.get('ad-safe-display'), false);
});

test('safe mode combines lighter rendering with disabled music animations', () => {
  const { exports, classes } = load('?compat=safe');
  assert.equal(exports.tabletCompat, true);
  assert.equal(exports.safeDisplay, true);
  assert.equal(classes.get('ad-tablet-compat'), true);
  assert.equal(classes.get('ad-safe-display'), true);
});

import assert from 'node:assert/strict';
import { test } from 'node:test';
import { normalizeThemeMode, resolveEffectiveTheme } from '../theme';

test('normalizeThemeMode：接受 auto / dark / light，其余回退 dark', () => {
  assert.equal(normalizeThemeMode('auto'), 'auto');
  assert.equal(normalizeThemeMode('dark'), 'dark');
  assert.equal(normalizeThemeMode('light'), 'light');
  assert.equal(normalizeThemeMode('blue'), 'dark');
  assert.equal(normalizeThemeMode(null), 'dark');
  assert.equal(normalizeThemeMode(undefined), 'dark');
  assert.equal(normalizeThemeMode(''), 'dark');
});

test('resolveEffectiveTheme：auto 跟随系统深浅色，固定模式不受系统影响', () => {
  assert.equal(resolveEffectiveTheme('auto', true), 'dark');
  assert.equal(resolveEffectiveTheme('auto', false), 'light');
  assert.equal(resolveEffectiveTheme('dark', false), 'dark');
  assert.equal(resolveEffectiveTheme('light', true), 'light');
});

import assert from 'node:assert/strict';
import test from 'node:test';
import {
  APP_EDITION,
  APP_VERSION,
  createEditionStorageConfig,
  isFullEdition,
} from './edition.ts';

test('APP_VERSION defaults to 0.3.6 outside Vite build', () => {
  assert.equal(APP_VERSION, '0.3.6');
  assert.equal(APP_EDITION, 'mini');
  assert.equal(isFullEdition(), false);
});

test('createEditionStorageConfig isolates mini and full storage keys and IDB names', () => {
  const mini = createEditionStorageConfig('mini', '0.3');
  const full = createEditionStorageConfig('full', '0.3');

  assert.equal(mini.idbDbName, 'foldslab_v01_db');
  assert.equal(full.idbDbName, 'foldslab_pro_v01_db');
  assert.notEqual(mini.idbDbName, full.idbDbName);

  assert.equal(mini.draftStorageKey, 'foldslab:v0.3:draft');
  assert.equal(full.draftStorageKey, 'foldslab:v0.3:pro:draft');
  assert.equal(mini.draftAssetsStorageKey, 'foldslab:v0.3:draft-assets');
  assert.equal(full.draftAssetsStorageKey, 'foldslab:v0.3:pro:draft-assets');
  assert.equal(mini.workspacePrefsStorageKey, 'foldslab:v0.3:workspace-prefs');
  assert.equal(full.workspacePrefsStorageKey, 'foldslab:v0.3:pro:workspace-prefs');
  assert.equal(mini.workspaceSlotsStorageKey, 'foldslab:v0.3:saved-slots');
  assert.equal(full.workspaceSlotsStorageKey, 'foldslab:v0.3:pro:saved-slots');
  assert.equal(mini.customTemplatesStorageKey, 'foldslab:v0.3:custom-templates');
  assert.equal(full.customTemplatesStorageKey, 'foldslab:v0.3:pro:custom-templates');
  assert.equal(mini.customIconsStorageKey, 'foldslab:v0.3:custom-icons');
  assert.equal(full.customIconsStorageKey, 'foldslab:v0.3:pro:custom-icons');
  assert.equal(mini.customFontsStorageKey, 'foldslab:v0.3:custom-fonts');
  assert.equal(full.customFontsStorageKey, 'foldslab:v0.3:pro:custom-fonts');
});

test('createEditionStorageConfig normalizes patch versions to major.minor series', () => {
  const patchMini = createEditionStorageConfig('mini', '0.3.6');
  const patchFull = createEditionStorageConfig('full', 'v0.3.9');

  assert.equal(patchMini.draftStorageKey, 'foldslab:v0.3:draft');
  assert.equal(patchFull.draftStorageKey, 'foldslab:v0.3:pro:draft');
});

export type AppEdition = 'mini' | 'full';

declare const __APP_EDITION__: AppEdition | undefined;
declare const __APP_VERSION__: string | undefined;

export const APP_EDITION: AppEdition =
  typeof __APP_EDITION__ !== 'undefined' && __APP_EDITION__ === 'full' ? 'full' : 'mini';

export const APP_VERSION: string =
  typeof __APP_VERSION__ !== 'undefined' ? __APP_VERSION__ : '0.3.5';

export interface EditionStorageConfig {
  idbDbName: string;
  draftStorageKey: string;
  draftAssetsStorageKey: string;
  workspacePrefsStorageKey: string;
  workspaceSlotsStorageKey: string;
  customTemplatesStorageKey: string;
  customIconsStorageKey: string;
  customFontsStorageKey: string;
}

function toStorageSeriesVersion(normalizedVer: string): string {
  const match = /^(\d+)\.(\d+)(?:\.\d+)?(?:-[0-9A-Za-z.-]+)?(?:\+[0-9A-Za-z.-]+)?$/.exec(normalizedVer);
  return match ? `${match[1]}.${match[2]}` : normalizedVer;
}

/**
 * Resolves edition-isolated storage keys and IndexedDB database names for FoldSlab.
 * - `mini` and `full` keep distinct IDB names (`foldslab_v01_db` vs `foldslab_pro_v01_db`)
 *   and distinct `localStorage` namespaces (`pro:` segment for `full`).
 * - `localStorage` keys use the `major.minor` series (`v0.1` for `0.1.0`/`0.1.2`)
 *   so patch updates share storage seamlessly without losing drafts.
 */
export function createEditionStorageConfig(
  edition: AppEdition,
  version: string
): EditionStorageConfig {
  const normalizedVer = version.trim().replace(/^v/i, '') || '0.3.4';
  const seriesVer = toStorageSeriesVersion(normalizedVer);
  const verSeg = `v${seriesVer}`;
  const storageEditionSeg = edition === 'full' ? 'pro:' : '';

  return {
    idbDbName: edition === 'full' ? 'foldslab_pro_v01_db' : 'foldslab_v01_db',
    draftStorageKey: `foldslab:${verSeg}:${storageEditionSeg}draft`,
    draftAssetsStorageKey: `foldslab:${verSeg}:${storageEditionSeg}draft-assets`,
    workspacePrefsStorageKey: `foldslab:${verSeg}:${storageEditionSeg}workspace-prefs`,
    workspaceSlotsStorageKey: `foldslab:${verSeg}:${storageEditionSeg}saved-slots`,
    customTemplatesStorageKey: `foldslab:${verSeg}:${storageEditionSeg}custom-templates`,
    customIconsStorageKey: `foldslab:${verSeg}:${storageEditionSeg}custom-icons`,
    customFontsStorageKey: `foldslab:${verSeg}:${storageEditionSeg}custom-fonts`,
  };
}

const ACTIVE_STORAGE = createEditionStorageConfig(APP_EDITION, APP_VERSION);

export const IDB_DB_NAME = ACTIVE_STORAGE.idbDbName;
export const DRAFT_STORAGE_KEY = ACTIVE_STORAGE.draftStorageKey;
export const DRAFT_ASSETS_STORAGE_KEY = ACTIVE_STORAGE.draftAssetsStorageKey;
export const WORKSPACE_PREFS_STORAGE_KEY = ACTIVE_STORAGE.workspacePrefsStorageKey;
export const WORKSPACE_SLOTS_STORAGE_KEY = ACTIVE_STORAGE.workspaceSlotsStorageKey;
export const CUSTOM_TEMPLATES_STORAGE_KEY = ACTIVE_STORAGE.customTemplatesStorageKey;
export const CUSTOM_ICONS_STORAGE_KEY = ACTIVE_STORAGE.customIconsStorageKey;
export const CUSTOM_FONTS_STORAGE_KEY = ACTIVE_STORAGE.customFontsStorageKey;

export const IS_FULL_EDITION = APP_EDITION === 'full';

export function isFullEdition(): boolean {
  return APP_EDITION === 'full';
}

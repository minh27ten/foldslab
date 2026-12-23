// Open-Core standalone Mini stub (Pro modules are maintained privately).

import type { ReactElement } from 'react';
import type { ProFeatureDescriptor } from '../core/proRoadmapData';
import type { PamphletProject, PanelId } from '../core/types';

export type ProStudioTabId =
  | 'dual-pdf'
  | 'imposition'
  | 'data-merge'
  | 'campaign'
  | 'publish-pack';

export interface ProZineStudioModalProps {
  open: boolean;
  initialTab: ProStudioTabId;
  currentProject: PamphletProject;
  customIcons: Record<string, string>;
  customFontFamily?: string;
  customFontMap?: Record<string, string>;
  fontTick?: number;
  onClose: () => void;
  onApplyProjectToEditor: (
    project: PamphletProject,
    opts?: { focusPanelId?: PanelId; silent?: boolean; timestamp?: number },
  ) => void;
  onNotify: (message: string) => void;
}

export type { ProFeatureDescriptor };

export const PRO_EDITION_MARKER: string = '';
export const PRO_STUDIO_TEST_ID: string = '';
export const PRO_STUDIO_DB_NAME: string = '';
export const PRO_EDITION_TITLE: string = '';
export const PRO_EDITION_SUBTITLE: string = '';

export const PRO_FEATURES: readonly ProFeatureDescriptor[] = Object.freeze([]);

export function getProEditionBanner(): string {
  return '';
}

export function ProZineStudioModal(_props: ProZineStudioModalProps): ReactElement | null {
  return null;
}

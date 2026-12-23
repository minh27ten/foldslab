export type ProFeatureStatus = 'planned' | 'ready';

export interface ProFeatureDescriptor {
  code: string;
  title: string;
  detail: string;
  status: ProFeatureStatus;
}

export const PRO_ROADMAP_ITEMS: readonly ProFeatureDescriptor[] = Object.freeze([
  {
    code: '01',
    title: 'Dual-Order Print + Digital PDF Export',
    detail:
      'One-click export generating both a Print-Ready Fold PDF (auto-rotated 180°, bleed, fold/cut marks, Low-Ink) and a Digital Screen-Reader PDF.',
    status: 'ready',
  },
  {
    code: '02',
    title: 'Multi-Format Imposition Engine',
    detail:
      'Automatic sheet imposition for 8-Page PocketMod, 12–32 Page A5 Saddle-Stitch Zines, and 3–4 Panel GM Screens.',
    status: 'ready',
  },
  {
    code: '03',
    title: 'CSV / TSV / JSON Data Merge & Random Tables',
    detail:
      'Bind spreadsheets or JSON arrays directly into zine pages, monster/item blocks, and d6/d20 random tables offline.',
    status: 'ready',
  },
  {
    code: '04',
    title: 'Multi-Template Campaign & Shared Asset Pool',
    detail:
      'Manage multiple adventures, zines, and handouts inside one Pro project workspace sharing custom fonts, icons, and illustrations.',
    status: 'ready',
  },
  {
    code: '05',
    title: 'Standalone Offline HTML Rulebook & VTT Handout Pack',
    detail:
      'Export self-contained offline HTML rulebooks alongside crisp VTT-ready handout images and JSON manifests.',
    status: 'ready',
  },
]);

import { APP_VERSION } from './edition';
import { ZINE_THEMES } from './presets';
import type { PamphletProject } from './types';

function makeCryptOfIronAbbot(): PamphletProject {
  const theme = ZINE_THEMES['osr-ink'];
  return {
    version: '0.1',
    id: 'sample-iron-abbot',
    title: 'CRYPT OF THE IRON ABBOT',
    subtitle: 'A Level 1–3 OSR Dungeon Crawl Trifold',
    author: 'FoldSlab Press',
    format: 'trifold-a4',
    foldType: 'c-fold',
    style: {
      themeId: theme.id,
      paperColor: theme.paperColor,
      inkColor: theme.inkColor,
      accentColor: theme.accentColor,
      surfaceColor: theme.surfaceColor,
      fontFamily: 'crimson-pro',
      panelPadding: 20,
      borderWeight: 2,
      lowInk: false,
    },
    updatedAt: '2026-01-01T00:00:00.000Z',
    panels: [
      {
        id: 'P1',
        label: 'P1 Front Cover',
        title: 'FRONT COVER',
        showHeaderBanner: false,
        blocks: [
          {
            id: 'abbot-p1-h1',
            type: 'heading',
            text: 'CRYPT OF THE IRON ABBOT',
            subtitle: 'LEVEL 1-3 OSR DUNGEON TRIFOLD',
            variant: 'banner',
          },
          {
            id: 'abbot-p1-art',
            type: 'art',
            caption: 'THE SUNKEN ABBEY OF SAINT VULCAN',
            proceduralPreset: 'iso-tower',
            imageDataUrl: null,
            fit: 'cover',
            zoom: 1,
            panX: 0,
            panY: 0,
            height: 230,
            filter: 'original',
          },
          {
            id: 'abbot-p1-b1',
            type: 'body',
            text: 'Beneath the salt marshes tolls a drowned iron bell. **Abbot Malakor** sealed himself inside with **400 {GOLD}** in tithed silver and a reliquary forged from star-iron.\n\n*Every midnight, iron-plated pilgrims march out of the bog.* Descend six flooded chambers, silence the bell, and survive the **Iron Abbot** {SKULL}.',
          },
          {
            id: 'abbot-p1-t1',
            type: 'tracker',
            title: 'TORCH & TURN TRACKER',
            kind: 'pips',
            total: 6,
            filled: 1,
          },
        ],
      },
      {
        id: 'P2',
        label: 'P2 Inside Flap',
        title: 'HOOKS & WANDERING THREATS',
        showHeaderBanner: true,
        blocks: [
          {
            id: 'abbot-p2-b1',
            type: 'body',
            text: '**THE BARGAIN:** Bailiff Orren offers **250 {GOLD}** for the Abbot’s Signet Ring. Keep whatever relics you drag up.\n- **Darkness:** Torches burn out in 6 turns.\n- **Noise:** Ringing steel triggers a {D6} encounter check immediately.',
          },
          {
            id: 'abbot-p2-rt1',
            type: 'roll-table',
            title: 'WANDERING CRYPT ENCOUNTERS',
            die: 'd6',
            rows: [
              { roll: '1', result: '**3 Rust Acolytes** scraping bells along stone walls {ATK}.' },
              { roll: '2', result: 'Flood surge! Pass {D20} Save or lose 1 lit torch.' },
              { roll: '3', result: 'Lost tomb-robber **Vex** hiding in a sarcophagus (sells oil).' },
              { roll: '4', result: '**Iron Censer Swarm** — choking ash deals 1d4 {HP}.' },
              { roll: '5', result: 'The Great Bell tolls once; all undead gain +1 Morale.' },
              { roll: '6', result: 'Heavy footsteps — **The Iron Abbot** patrols the Nave {SKULL}.' },
            ],
          },
          {
            id: 'abbot-p2-clk',
            type: 'tracker',
            title: 'FLOOD TIDE CLOCK',
            kind: 'clock',
            total: 6,
            filled: 2,
            labels: ['Ankle', 'Knee', 'Waist', 'Submerged'],
          },
        ],
      },
      {
        id: 'P3',
        label: 'P3 Inside Left',
        title: 'CRYPT MAP & CHAMBERS 01–03',
        showHeaderBanner: true,
        blocks: [
          {
            id: 'abbot-p3-art',
            type: 'art',
            caption: 'MAP: SUNKEN CRYPT (1 SQUARE = 10 FT)',
            proceduralPreset: 'dungeon-map',
            imageDataUrl: null,
            fit: 'cover',
            zoom: 1,
            panX: 0,
            panY: 0,
            height: 225,
            filter: 'original',
          },
          {
            id: 'abbot-p3-h1',
            type: 'heading',
            text: '01. ENTRY STAIR',
            subtitle: 'SLICK MOSS · KNEE-DEEP WATER',
            variant: 'underline',
          },
          {
            id: 'abbot-p3-b1',
            type: 'body',
            text: 'Weeping iron grates seal the descent. A **rusted chain** opens the sluice gate; forcing it causes a loud clang (roll {D6} encounter).',
          },
          {
            id: 'abbot-p3-h2',
            type: 'heading',
            text: '02. OSSUARY & 03. IRON NAVE',
            subtitle: 'PILLARED HALL · HANGING CENSERS',
            variant: 'underline',
          },
          {
            id: 'abbot-p3-b2',
            type: 'body',
            text: '- **02 Ossuary:** Hundreds of lead-dipped skulls. Searching uncovers a **Silver Thurible (80 {GOLD})** and a silver key.\n- **03 Iron Nave:** Four iron pillars support a cracked dome. Hanging chains conceal a **tripwire pendulum** (2d6 {ATK}, {D20} Save for half).',
          },
        ],
      },
      {
        id: 'P4',
        label: 'P4 Inside Center',
        title: 'CHAMBERS 04–06 & RELICS',
        showHeaderBanner: true,
        blocks: [
          {
            id: 'abbot-p4-h1',
            type: 'heading',
            text: '04. BELL SHAFT',
            subtitle: 'ECHOING CHIMNEY · 40 FT DROP',
            variant: 'underline',
          },
          {
            id: 'abbot-p4-b1',
            type: 'body',
            text: 'A fractured bronze bell hangs over dark water. Wedging iron spikes into its clapper **silences the crypt** and removes the Abbot’s regeneration {STAR}.',
          },
          {
            id: 'abbot-p4-h2',
            type: 'heading',
            text: '05. HIGH CRYPT & 06. VAULT',
            subtitle: 'SECRET DOOR [S] BEHIND ALTAR',
            variant: 'underline',
          },
          {
            id: 'abbot-p4-b2',
            type: 'body',
            text: '- **05 High Crypt:** **The Iron Abbot** kneels before a salt-caked altar until intruders step past the threshold.\n- **06 Abbot’s Vault [S]:** Twist the iron candlestick behind the altar. Inside rests the **Star-Iron Reliquary (300 {GOLD})** and a blessed mace (+1 vs undead).',
          },
          {
            id: 'abbot-p4-rt',
            type: 'roll-table',
            title: 'MINOR CRYPT ODDITIES',
            die: 'd4',
            rows: [
              { roll: '1', result: 'Jar of embalming salt that extinguishes magical fire.' },
              { roll: '2', result: 'Lead prayer tablet worth **45 {GOLD}** to scholars.' },
              { roll: '3', result: 'Iron ring that hums softly near secret doors.' },
              { roll: '4', result: 'Two flasks of **Abbey Holy Oil** (deals 1d8 {ATK} to undead).' },
            ],
          },
        ],
      },
      {
        id: 'P5',
        label: 'P5 Inside Right',
        title: 'ADVERSARIES & BOSS',
        showHeaderBanner: true,
        blocks: [
          {
            id: 'abbot-p5-s1',
            type: 'statblock',
            name: 'THE IRON ABBOT',
            role: 'UNDEAD BOSS · RIVETED PLATE',
            hp: '26',
            ac: '16',
            attack: 'Censer Flail 1d10',
            morale: '12',
            abilities:
              '**Toll of Iron:** Regains **3 {HP}** each round while the Bell in Room 04 rings.\n**Ash Wave (1/3 rounds):** Everyone within 15ft saves or loses next action coughing {SKULL}.',
          },
          {
            id: 'abbot-p5-s2',
            type: 'statblock',
            name: 'RUST ACOLYTE',
            role: 'MINION · DROWNED MONK',
            hp: '6',
            ac: '12',
            attack: 'Iron Rod 1d6',
            morale: '9',
            abilities:
              '**Clinging Rust:** On a natural 18+, target’s metal shield or blade corrodes (-1 {AC} or damage until repaired).',
          },
          {
            id: 'abbot-p5-b1',
            type: 'body',
            text: '**GM TACTICS:** The Abbot never chases into the sunlight of Room 01. If the Bell is silenced, he abandons his altar to protect Vault 06.',
          },
        ],
      },
      {
        id: 'P6',
        label: 'P6 Back Cover',
        title: 'TREASURE & PLAYTEST LOG',
        showHeaderBanner: true,
        blocks: [
          {
            id: 'abbot-p6-chk',
            type: 'tracker',
            title: 'RELICS & BOUNTY CHECKLIST',
            kind: 'checkboxes',
            total: 6,
            filled: 0,
            labels: [
              'Abbot Signet (250g)',
              'Star Reliquary (300g)',
              'Silver Thurible (80g)',
              'Blessed Mace (+1)',
              'Bell Silenced',
              'Escaped Alive',
            ],
          },
          {
            id: 'abbot-p6-art',
            type: 'art',
            caption: 'SURROUNDING SALT MARSH HEXES',
            proceduralPreset: 'hex-grid',
            imageDataUrl: null,
            fit: 'cover',
            zoom: 1,
            panX: 0,
            panY: 0,
            height: 185,
            filter: 'original',
          },
          {
            id: 'abbot-p6-b1',
            type: 'body',
            text: `**SYSTEM NEUTRAL OSR:** Compatible with B/X, Old-School Essentials, Cairn, and Knave.\n\n*Folded in C-Fold A4 Layout. Built with FoldSlab v${APP_VERSION} Offline Workbench.*`,
          },
        ],
      },
    ],
  };
}

function makeOrbitalSalvage07(): PamphletProject {
  const theme = ZINE_THEMES['orbital-terminal'];
  return {
    version: '0.1',
    id: 'sample-orbital-salvage',
    title: 'ORBITAL SALVAGE 07',
    subtitle: 'Sci-Fi Horror Derelict Trifold Pamphlet',
    author: 'Sector 9 Zines',
    format: 'trifold-letter',
    foldType: 'c-fold',
    style: {
      themeId: theme.id,
      paperColor: theme.paperColor,
      inkColor: theme.inkColor,
      accentColor: theme.accentColor,
      surfaceColor: theme.surfaceColor,
      fontFamily: 'space-mono',
      panelPadding: 18,
      borderWeight: 2,
      lowInk: false,
    },
    updatedAt: '2026-01-01T00:00:00.000Z',
    panels: [
      {
        id: 'P1',
        label: 'P1 Front Cover',
        title: 'COVER',
        showHeaderBanner: false,
        blocks: [
          {
            id: 'orb-p1-h1',
            type: 'heading',
            text: 'ORBITAL SALVAGE 07',
            subtitle: 'SCI-FI HORROR // DERELICT MODULE',
            variant: 'banner',
          },
          {
            id: 'orb-p1-art',
            type: 'art',
            caption: 'USCSS VESPERS — DRIFTING IN DECAYING ORBIT',
            proceduralPreset: 'scifi-blueprint',
            imageDataUrl: null,
            fit: 'cover',
            zoom: 1,
            panX: 0,
            panY: 0,
            height: 230,
            filter: 'original',
          },
          {
            id: 'orb-p1-b1',
            type: 'body',
            text: '**CONTRACT #77-B:** The ore-tug *USCSS Vespers* went dark 14 days ago above Io. Your salvage crew has **4 HOURS** before orbital decay burns the hull to ash.\n\n- **Objective:** Recover the Black Box from **A1 Bridge**.\n- **Hazard:** Bio-containment seal in **B3 Medbay** is shattered {SKULL}.',
          },
          {
            id: 'orb-p1-clk',
            type: 'tracker',
            title: 'ORBITAL DECAY COUNTDOWN',
            kind: 'clock',
            total: 8,
            filled: 2,
            labels: ['Heat', 'Drag', 'Hull Breach', 'Burnup'],
          },
        ],
      },
      {
        id: 'P2',
        label: 'P2 Inside Flap',
        title: 'MISSION TELEMETRY',
        showHeaderBanner: true,
        blocks: [
          {
            id: 'orb-p2-b1',
            type: 'body',
            text: '**ENVIRONMENTAL RULES:**\n- **Zero-G Zones:** Failed Athletics checks drift 10m.\n- **O2 Reserves:** Every 30 minutes of exploration drains **1 O2 Pip** per crew member.\n- **Radio Static:** Comms fail near **C4 Core**.',
          },
          {
            id: 'orb-p2-pips',
            type: 'tracker',
            title: 'CREW OXYGEN RESERVES',
            kind: 'pips',
            total: 8,
            filled: 6,
          },
          {
            id: 'orb-p2-rt',
            type: 'roll-table',
            title: 'TERMINAL LOG FRAGMENTS',
            die: 'd4',
            rows: [
              { roll: '1', result: '"Day 9: Something tapped back from outside Airlock D0."' },
              { roll: '2', result: '"Day 11: Medbay frost-lock failed. Do NOT open Pod 4."' },
              { roll: '3', result: '"Day 12: Core override code is 4-0-9-BLACK."' },
              { roll: '4', result: '"Day 14: It mimics distress beacons. Cut the wire."' },
            ],
          },
        ],
      },
      {
        id: 'P3',
        label: 'P3 Inside Left',
        title: 'DECKPLAN & SECTORS A–B',
        showHeaderBanner: true,
        blocks: [
          {
            id: 'orb-p3-art',
            type: 'art',
            caption: 'SCHEMATIC // VESPERS DECK 01',
            proceduralPreset: 'scifi-blueprint',
            imageDataUrl: null,
            fit: 'cover',
            zoom: 1,
            panX: 0,
            panY: 0,
            height: 215,
            filter: 'original',
          },
          {
            id: 'orb-p3-h1',
            type: 'heading',
            text: 'A1 BRIDGE & B2 CRYO',
            subtitle: 'LOW POWER · EMERGENCY STROBES',
            variant: 'underline',
          },
          {
            id: 'orb-p3-b1',
            type: 'body',
            text: '- **A1 Bridge:** Flight recorder is bolted into the dead captain’s console. Removing it cuts emergency lighting deck-wide.\n- **B2 Cryo Bay:** Six pods frosted shut. **Pod 3** holds corporate android **KIRA-8** (rebooting reveals alien weakness to arc-welders).',
          },
          {
            id: 'orb-p3-h2',
            type: 'heading',
            text: 'B3 MEDBAY',
            subtitle: 'CONTAMINATED · SHATTERED GLASS',
            variant: 'underline',
          },
          {
            id: 'orb-p3-b2',
            type: 'body',
            text: 'Surgical tools float in zero-G. Contains **2x Stimpacks (+10 {HP})** and a ruptured specimen tank dripping luminescent slime.',
          },
        ],
      },
      {
        id: 'P4',
        label: 'P4 Inside Center',
        title: 'PANIC TABLE & REACTOR',
        showHeaderBanner: true,
        blocks: [
          {
            id: 'orb-p4-h1',
            type: 'heading',
            text: 'C4 REACTOR & D0 AIRLOCK',
            subtitle: 'HIGH RADIATION · MANUAL CLAMP',
            variant: 'underline',
          },
          {
            id: 'orb-p4-b1',
            type: 'body',
            text: '- **C4 Reactor Core:** Venting coolant kills the Vacuum Leech instantly but accelerates Orbital Decay by **+2 segments**.\n- **D0 Airlock:** Umbilical clamp jams if power drops. Requires Welding Torch or 2 rounds manual crank.',
          },
          {
            id: 'orb-p4-rt',
            type: 'roll-table',
            title: 'ZERO-G PANIC TABLE',
            die: 'd8',
            rows: [
              { roll: '1-2', result: '**Adrenaline Spike:** +10% to next roll; burn 1 extra O2.' },
              { roll: '3', result: '**Helmet Fog:** Blinded for 1 round until visor cleared.' },
              { roll: '4', result: '**Trigger Happy:** Empty half magazine at nearest shadow {ATK}.' },
              { roll: '5', result: '**Frozen Nerve:** Cannot move toward threat next turn.' },
              { roll: '6', result: '**Mag-Boot Lock:** Boots magnetize to deck; stuck 2 rounds.' },
              { roll: '7', result: '**Comms Scream:** Broadcast panic; nearby crew gain +1 Stress.' },
              { roll: '8', result: '**Suit Leak!** Lose 2 O2 Pips immediately until patched {SKULL}.' },
            ],
          },
        ],
      },
      {
        id: 'P5',
        label: 'P5 Inside Right',
        title: 'XENO THREAT & HAZARDS',
        showHeaderBanner: true,
        blocks: [
          {
            id: 'orb-p5-s1',
            type: 'statblock',
            name: 'THE VACUUM LEECH',
            role: 'APEX PARASITE // CHITIN SHELL',
            hp: '42',
            ac: '14',
            attack: 'Siphon Maw 2d10',
            morale: 'N/A',
            abilities:
              '**Hull Crawler:** Moves silently through air ducts and vacuum.\n**Thermal Blindness:** Hunts solely by heat & heartbeat; cryo-venting renders crew invisible {STAR}.\n**Acid Blood:** Melee hits splash 1d6 {ATK} onto attacker’s vac-suit.',
          },
          {
            id: 'orb-p5-s2',
            type: 'statblock',
            name: 'HULL DRONE MK-IV',
            role: 'CORRUPTED REPAIR BOT',
            hp: '15',
            ac: '13',
            attack: 'Plasma Cutter 1d8',
            morale: '12',
            abilities:
              '**Sealing Protocol:** Attempts to weld crew inside any room with open vents.',
          },
          {
            id: 'orb-p5-clk',
            type: 'tracker',
            title: 'LEECH HUNT CLOCK',
            kind: 'clock',
            total: 4,
            filled: 1,
            labels: ['Vents', 'Stalk', 'Ambush', 'Nest'],
          },
        ],
      },
      {
        id: 'P6',
        label: 'P6 Back Cover',
        title: 'SALVAGE MANIFEST',
        showHeaderBanner: true,
        blocks: [
          {
            id: 'orb-p6-chk',
            type: 'tracker',
            title: 'EXTRACTION & PAYOUT LOG',
            kind: 'checkboxes',
            total: 6,
            filled: 0,
            labels: [
              'Black Box (50k cr)',
              'Android KIRA-8',
              'Cryo Fuel Rod',
              'Specimen Sample',
              'Airlock Undocked',
              'Zero Casualties',
            ],
          },
          {
            id: 'orb-p6-h1',
            type: 'heading',
            text: 'WARDEN BRIEFING NOTES',
            subtitle: 'PACING & HORROR CUES',
            variant: 'underline',
          },
          {
            id: 'orb-p6-b1',
            type: 'body',
            text: '- Let the first 15 minutes feel **eerie and quiet** — only drifting debris and distant hull groans.\n- Trigger the **Leech Hunt Clock** the moment the crew touches the Black Box or opens Pod 4.\n\n*Compatible with Mothership 1E and Death in Space. Offline Zine Edition.*',
          },
        ],
      },
    ],
  };
}

function makeGoblinMarketHeist(): PamphletProject {
  const theme = ZINE_THEMES['zine-yellow'];
  return {
    version: '0.1',
    id: 'sample-goblin-heist',
    title: 'GOBLIN MARKET HEIST',
    subtitle: 'One-Page Micro-RPG for 2–5 Chaotic Thieves',
    author: 'FoldSlab Mini Press',
    format: 'onepage-a4',
    foldType: 'z-fold',
    style: {
      themeId: theme.id,
      paperColor: theme.paperColor,
      inkColor: theme.inkColor,
      accentColor: theme.accentColor,
      surfaceColor: theme.surfaceColor,
      fontFamily: 'space-mono',
      panelPadding: 18,
      borderWeight: 2,
      lowInk: false,
    },
    updatedAt: '2026-01-01T00:00:00.000Z',
    panels: [
      {
        id: 'P1',
        label: 'P1 Col 1 — Rules',
        title: 'CORE RULES',
        showHeaderBanner: false,
        blocks: [
          {
            id: 'gob-p1-h1',
            type: 'heading',
            text: 'GOBLIN MARKET HEIST',
            subtitle: 'ONE-PAGE MICRO-RPG // 1 SHEET',
            variant: 'banner',
          },
          {
            id: 'gob-p1-art',
            type: 'art',
            caption: 'THE FOUR-TIER NIGHT MARKET SPIRE',
            proceduralPreset: 'iso-tower',
            imageDataUrl: null,
            fit: 'cover',
            zoom: 1,
            panX: 0,
            panY: 0,
            height: 205,
            filter: 'original',
          },
          {
            id: 'gob-p1-h2',
            type: 'heading',
            text: 'HOW TO PLAY',
            subtitle: 'ROLL 2D6 FOR EVERYTHING',
            variant: 'underline',
          },
          {
            id: 'gob-p1-b1',
            type: 'body',
            text: 'You are **three goblins in a trenchcoat** (or a whole unruly crew) robbing the Midnight Spire before dawn.\n\n- **Pick 1 Stat at +2:** *SNEAK*, *SHINY*, or *CHAOS*.\n- **Roll 2{D6} + Stat:**\n  - **10+:** Clean success! Grab loot {GOLD}.\n  - **7–9:** Success with a loud complication.\n  - **6-:** Advance the **ALARM CLOCK** +1 {SKULL}!',
          },
          {
            id: 'gob-p1-pips',
            type: 'tracker',
            title: 'CREW LUCK PIPS',
            kind: 'pips',
            total: 6,
            filled: 4,
          },
        ],
      },
      {
        id: 'P2',
        label: 'P2 Col 2 — Tables',
        title: 'GOBLIN QUIRKS & CHAOS',
        showHeaderBanner: true,
        blocks: [
          {
            id: 'gob-p2-rt1',
            type: 'roll-table',
            title: 'GOBLIN THIEF QUIRKS',
            die: 'd6',
            rows: [
              { roll: '1', result: 'Carries **14 stolen spoons** that jingle loudly.' },
              { roll: '2', result: 'Swears they are actually a *very short elf*.' },
              { roll: '3', result: 'Obsessed with shiny brass doorknobs (+1 *SHINY*).' },
              { roll: '4', result: 'Trained a feral **pocket-rat** to pick locks {STAR}.' },
              { roll: '5', result: 'Smells faintly of pickles and lamp oil.' },
              { roll: '6', result: 'Knows every guard’s embarrassing nickname.' },
            ],
          },
          {
            id: 'gob-p2-rt2',
            type: 'roll-table',
            title: 'HEIST COMPLICATIONS',
            die: 'd6',
            rows: [
              { roll: '1', result: 'A lantern cart tips over — instant crowd panic!' },
              { roll: '2', result: 'Rival raccoon-bandits want the same vault key.' },
              { roll: '3', result: 'The stolen gem starts singing an opera aria.' },
              { roll: '4', result: 'Trapdoor drops one goblin into a vat of soup.' },
              { roll: '5', result: 'Tollkeeper’s hound sniffs out your cheese rations.' },
              { roll: '6', result: 'Market bell rings — gates seal in **2 turns** {SKULL}.' },
            ],
          },
        ],
      },
      {
        id: 'P3',
        label: 'P3 Col 3 — Tracker',
        title: 'BOSS & HEIST TRACKER',
        showHeaderBanner: true,
        blocks: [
          {
            id: 'gob-p3-s1',
            type: 'statblock',
            name: 'GRIMJAW TOLLKEEPER',
            role: 'MARKET ENFORCER · BRASS CLUB',
            hp: '12',
            ac: '13',
            attack: 'Heavy Cudgel {D6}',
            morale: '8',
            abilities:
              '**Bribeable:** Instantly distracted for 1 turn by rare cheese or **50 {GOLD}**.\n**Whistle Blast:** Calls 2 Goblin Watchmen if cornered.',
          },
          {
            id: 'gob-p3-clk',
            type: 'tracker',
            title: 'MARKET ALARM CLOCK',
            kind: 'clock',
            total: 6,
            filled: 1,
            labels: ['Whispers', 'Guards', 'Bells', 'Lockdown'],
          },
          {
            id: 'gob-p3-chk',
            type: 'tracker',
            title: 'PRIZE VAULT CHECKLIST',
            kind: 'checkboxes',
            total: 6,
            filled: 0,
            labels: [
              'Crown of Spoons',
              'Jar of Lightning',
              'Mayor’s Hat',
              'Golden Turnip',
              'Vault Key',
              'Clean Getaway',
            ],
          },
          {
            id: 'gob-p3-b1',
            type: 'body',
            text: '**WINNING:** Escape out **L1 Gate** with at least 3 checked prizes before the Alarm Clock hits 6/6 {STAR}!',
          },
        ],
      },
      // Unused backup panels P4-P6 kept cleanly populated if user switches to Trifold
      {
        id: 'P4',
        label: 'P4 Inside Center',
        title: 'EXTRA MARKET STALLS',
        showHeaderBanner: true,
        blocks: [
          {
            id: 'gob-p4-b1',
            type: 'body',
            text: 'Switch to Trifold format to expand the Midnight Market with three extra back-side panels!',
          },
        ],
      },
      {
        id: 'P5',
        label: 'P5 Inside Right',
        title: 'ESCAPING THE SPIRE',
        showHeaderBanner: true,
        blocks: [
          {
            id: 'gob-p5-b1',
            type: 'body',
            text: 'Add chase tables, rooftop grapple rules, or rival gang statblocks here.',
          },
        ],
      },
      {
        id: 'P6',
        label: 'P6 Back Cover',
        title: 'BACK COVER NOTES',
        showHeaderBanner: true,
        blocks: [
          {
            id: 'gob-p6-b1',
            type: 'body',
            text: `*Created with FoldSlab v${APP_VERSION} — Offline Visual TTRPG Zine Workbench.*`,
          },
        ],
      },
    ],
  };
}

export interface SampleCatalogEntry {
  id: string;
  name: string;
  badge: string;
  description: string;
  create: () => PamphletProject;
}

export const SAMPLE_PAMPHLETS: SampleCatalogEntry[] = [
  {
    id: 'sample-iron-abbot',
    name: 'CRYPT OF THE IRON ABBOT',
    badge: 'OSR TRIFOLD',
    description: '6-panel dungeon crawl with map, d6 encounters, boss statblock & checklist.',
    create: makeCryptOfIronAbbot,
  },
  {
    id: 'sample-orbital-salvage',
    name: 'ORBITAL SALVAGE 07',
    badge: 'SCI-FI TRIFOLD',
    description: 'Terminal-style derelict ship module with deckplan, d8 panic & mission clocks.',
    create: makeOrbitalSalvage07,
  },
  {
    id: 'sample-goblin-heist',
    name: 'GOBLIN MARKET HEIST',
    badge: 'ONE-PAGE RPG',
    description: '3-column micro-RPG sheet with rules, d6 quirks, NPC stats & heist tracker.',
    create: makeGoblinMarketHeist,
  },
];

export function cloneProject(project: PamphletProject): PamphletProject {
  return JSON.parse(JSON.stringify(project)) as PamphletProject;
}

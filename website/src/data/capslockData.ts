export interface StarterCommand {
  id: string;
  label: string;
  audience: 'Gamers' | 'Vibecoders' | 'Game Devs';
  tier: string;
  latency: string;
  tokens: string;
  target: string;
  outcome: string;
}

export const STARTER_COMMANDS: StarterCommand[] = [
  {
    id: 'play-swingverse',
    label: 'Play Swingverse',
    audience: 'Gamers',
    tier: 'T0 GRAMMAR',
    latency: '0.4 ms',
    tokens: '0 tok',
    target: 'swingverse.app · :1337',
    outcome: 'Launches Swingverse in Chrome App Mode with Daily Seed ghost & HUD pinned.',
  },
  {
    id: 'race-maya',
    label: "Race Maya's ghost",
    audience: 'Gamers',
    tier: 'T0 GRAMMAR',
    latency: '1.1 ms',
    tokens: '0 tok',
    target: 'Ghost HUD · Seed #2026',
    outcome: 'Loads Maya Lin’s 1,680 pts verified GhostReceipt and starts live split delta.',
  },
  {
    id: 'tune-gravity',
    label: 'Set gravity to 0.72g',
    audience: 'Vibecoders',
    tier: 'T2 LIVE SDK',
    latency: '4.8 ms',
    tokens: '0 tok',
    target: 'capslock-live.js · :1337',
    outcome: 'Hot-patches gravity=0.72 inside the running canvas without reloading the game.',
  },
  {
    id: 'join-voice',
    label: 'Join Squad voice',
    audience: 'Gamers',
    tier: 'T0 GRAMMAR',
    latency: '12 ms',
    tokens: '0 tok',
    target: 'E2EE Opus · #capslock-squad',
    outcome: 'Connects to encrypted Squad Voice (Maya · Kai +5) with Neural Echo Cancellation.',
  },
  {
    id: 'ask-agents',
    label: 'Ask @claude + @gemini-ue',
    audience: 'Vibecoders',
    tier: 'T4 MESH [!]',
    latency: '140 ms',
    tokens: '~180 tok',
    target: 'Menubar Approval Gate',
    outcome: 'Stages a lighting + balance proposal behind [!] approval before touching your scene.',
  },
  {
    id: 'watch-ue5',
    label: 'Watch UE5 shader bake',
    audience: 'Game Devs',
    tier: 'T3 WATCHER',
    latency: '38 ms',
    tokens: '0 tok',
    target: 'LocalWatcherManager · $0',
    outcome: 'Polls Unreal Engine 5 locally at $0/hr and pings your HUD the second shaders finish.',
  },
  {
    id: 'obs-clip',
    label: 'Save OBS clip',
    audience: 'Gamers',
    tier: 'T2 BRIDGE',
    latency: '6.2 ms',
    tokens: '0 tok',
    target: 'OBS WebSocket · :4455',
    outcome: 'Triggers OBS Replay Buffer save and posts the clip timestamp to Squad chat.',
  },
  {
    id: 'undo-step',
    label: 'Undo last agent step',
    audience: 'Game Devs',
    tier: 'T0 REWIND',
    latency: '2.9 ms',
    tokens: '0 tok',
    target: 'ActionJournal Rewind',
    outcome: 'Cleanly reverts the previous multi-step voice or AI agent mutation in one command.',
  },
];

export interface AudienceLens {
  id: 'gamers' | 'vibecoders' | 'gamedevs';
  label: string;
  headline: string;
  description: string;
  image: string;
  imageAlt: string;
  caption: string;
  highlights: { label: string; detail: string }[];
}

export const AUDIENCE_LENSES: AudienceLens[] = [
  {
    id: 'gamers',
    label: 'Gamers',
    headline: 'Every launcher, squad room, and ghost race under one key.',
    description:
      'Keep Steam, Mac, Unreal, and browser games on one shelf, with private squad voice and instant clips.',
    image: '/images/ui-play.webp?v=20e20ce',
    imageAlt: 'CAPSLOCK Play space showing Swingverse hero banner and Steam, UE5, and playable web game tiles',
    caption: 'Play: unified shelf across Steam, UE5, and browser games.',
    highlights: [
      { label: 'Auto HUD', detail: 'Fades to 65% opacity over fullscreen games and snaps back on hover.' },
      { label: 'Private squad rooms', detail: 'End-to-end encrypted voice, 1-click Join, and ghost races without alt-tabbing.' },
      { label: 'Local voice commands', detail: 'Runs on-device in 120ms and ignores game audio coming from your speakers.' },
    ],
  },
  {
    id: 'vibecoders',
    label: 'Vibecoders',
    headline: 'Tune physics, ship web games, and steer your agents live.',
    description:
      'Drop one script tag into any HTML5, Three.js, or PlayCanvas build to expose live sliders, daily seeds, and gated AI agents right beside your game.',
    image: '/images/ui-command.webp?v=20e20ce',
    imageAlt: 'CAPSLOCK Command palette with priority ranking and searchable Cmd+K Action Panel',
    caption: 'Command: your most-used actions first, instant arrow keys, and ⌘K.',
    highlights: [
      { label: '1-Line Web SDK', detail: 'capslock-live.js binds live gravity, speed, and hitstop sliders over localhost:1337.' },
      { label: '⌘K Actions', detail: 'Agent requests waiting for your approval stay pinned at the top.' },
      { label: 'Every agent together', detail: 'Run Claude, Gemini, GPT, and Grok side by side with clear permissions.' },
    ],
  },
  {
    id: 'gamedevs',
    label: 'Game Devs',
    headline: 'Watch Unreal, Unity, and Godot builds locally, and approve every agent change.',
    description:
      'Connect Unreal Remote Control, run free local screen watchers for shader bakes or lighting builds, and approve every agent edit from the menubar.',
    image: '/images/ui-studio.webp?v=20e20ce',
    imageAlt: 'CAPSLOCK Studio panel with on-device voice, free screen watcher, and 6-tier local ladder',
    caption: 'Studio: on-device voice, free screen watchers, and local execution trace.',
    highlights: [
      { label: 'Free screen watchers', detail: 'Get pinged when shaders finish baking or a friend\'s lobby opens, using 0 tokens.' },
      { label: 'Approval gate', detail: 'Agents propose scene patches and diffs; you approve or deny in one tap.' },
      { label: 'One-step rewind', detail: 'Say "undo all of that" to roll back accidental voice or agent action chains.' },
    ],
  },
];

export interface CarouselCardItem {
  id: string;
  lead: string;
  body: string;
  image?: string;
  imageAlt?: string;
  badge?: string;
  codeBlock?: {
    filename: string;
    lang: string;
    lines: string[];
    footerNote: string;
  };
  metricsVisual?: {
    title: string;
    rows: { key: string; value: string; accent?: boolean }[];
  };
}

export const LOBBY_CAROUSEL: CarouselCardItem[] = [
  {
    id: 'one-shelf',
    lead: 'Every game, one shelf.',
    body: 'Steam, native Mac builds, Unreal projects, and instant browser worlds ranked by session length, mood, and active friends.',
    image: '/images/ui-play.webp?v=20e20ce',
    imageAlt: 'CAPSLOCK Play mode showing curated games and local Steam and Unreal Engine titles',
  },
  {
    id: 'squad-voice',
    lead: 'Private voice rooms.',
    body: 'Low-latency, end-to-end encrypted chat with your friends and their AI teammates in one list.',
    image: '/images/ui-squad.webp?v=20e20ce',
    imageAlt: 'CAPSLOCK Squad space showing friends, nested AI agents, ghost challenge banner, and encrypted room chat',
  },
  {
    id: 'menubar-gate',
    lead: 'One gate for every AI agent.',
    body: 'Approve or inspect agent scene proposals from the menubar, switch audio output and mic, and save instant clips.',
    image: '/images/ui-menubar.webp',
    imageAlt: 'CAPSLOCK Menubar popover showing approval card, Squad Voice controls, and live agent progress bars',
  },
  {
    id: 'command-speed',
    lead: 'Built for keyboard speed.',
    body: 'Your most-used commands rise to the top, with instant arrow navigation and searchable ⌘K actions.',
    image: '/images/ui-command.webp?v=20e20ce',
    imageAlt: 'CAPSLOCK Command space with priority section and Cmd+K Action Panel',
  },
  {
    id: 'zero-token-watchers',
    lead: 'Free screen watchers.',
    body: 'Say "ping me when UE5 finishes baking shaders" and let on-device OCR watch your screen locally for 0 tokens.',
    image: '/images/ui-studio.webp?v=20e20ce',
    imageAlt: 'CAPSLOCK Studio panel showing active free local watcher and on-device voice engine',
  },
];

export const BUILDER_CAROUSEL: CarouselCardItem[] = [
  {
    id: 'live-sdk',
    lead: 'One script tag for live sliders.',
    body: 'Drop capslock-live.js into any web game or Three.js prototype to hot-tune gravity, speed, and hitstop over loopback :1337.',
    codeBlock: {
      filename: 'index.html',
      lang: 'HTML / JS',
      lines: [
        '<script src="http://127.0.0.1:1337/v1/sdk/capslock-live.js"></script>',
        '<script>',
        '  window.CapslockLive.register({',
        '    gameId: "neon-dash",',
        '    params: { gravity: 0.85, hitstopMs: 35, runSpeed: 1.0 },',
        '    onPatch: (p) => Object.assign(world.physics, p)',
        '  });',
        '</script>',
      ],
      footerNote: 'Zero-alloc delta polling · works offline on 127.0.0.1',
    },
  },
  {
    id: 'agent-mesh',
    lead: 'Run every agent together.',
    body: 'Pair Claude, Gemini, and GPT on the same project with clear Read, Speak, or Propose permissions.',
    metricsVisual: {
      title: 'ACTIVE AGENT PERMISSIONS',
      rows: [
        { key: '@you/claude', value: 'PROPOSE [!] · Code & Balance', accent: true },
        { key: '@you/gemini-ue', value: 'WORKING 72% · Lumen Probes', accent: true },
        { key: '@maya/gpt', value: 'RELAY [!] · Key Light +15%' },
        { key: '@kai/grok', value: 'SPEAK · Squad Callouts' },
        { key: 'SafetyGate', value: 'Secret fields auto-redacted' },
      ],
    },
  },
  {
    id: 'ane-voice',
    lead: 'Fast on-device voice.',
    body: 'Recognizes your game titles and squad handles locally in ~120ms, with zero cloud lag and echo cancellation for speakers.',
    metricsVisual: {
      title: 'LOCAL VOICE ENGINE',
      rows: [
        { key: 'STT Engine', value: 'Parakeet Ultra ANE · 120ms', accent: true },
        { key: 'Custom Vocab', value: 'Games · Friends · Agents' },
        { key: 'Echo Cancel', value: 'Neural AEC (speakers safe)', accent: true },
        { key: 'Turn Detect', value: 'Silero VAD + Smart Turn' },
        { key: 'Coexistence', value: 'Zero conflict with Glide.app' },
      ],
    },
  },
  {
    id: 'multi-step-rewind',
    lead: 'Undo whole sequences.',
    body: 'Say "undo all of that" to roll back a chain of slider changes, clicks, or agent edits in one step.',
    codeBlock: {
      filename: 'Rewind Trace',
      lang: 'T0 REWIND',
      lines: [
        '03  patch("gravity", 0.85 → 0.42)       [reverted]',
        '02  ue5.setFogDensity(0.032 → 0.018)    [reverted]',
        '01  window.tile("UnrealEditor", left)   [reverted]',
        '',
        '✓ Restored 3 steps in 2.9 ms · 0 tokens',
      ],
      footerNote: 'Triggered via "Undo all of that" or ⌘Z in Studio',
    },
  },
];

export interface CapslockTheme {
  id: string;
  name: string;
  swatch: string;
  swatchSecondary?: string;
  panelBg: string;
  cardBg: string;
  border: string;
  accent: string;
  accentInk: string;
  accentFill: string;
  accentBorder: string;
  primaryText: string;
  secondaryText: string;
  isLight?: boolean;
}

export const CAPSLOCK_THEMES: CapslockTheme[] = [
  {
    id: 'terminal-mono',
    name: 'Terminal Mono',
    swatch: '#16181c',
    swatchSecondary: '#4ade80',
    panelBg: 'rgba(14, 15, 17, 0.96)',
    cardBg: 'rgba(20, 22, 26, 0.94)',
    border: 'rgba(255, 255, 255, 0.13)',
    accent: '#4ade80',
    accentInk: '#061a0e',
    accentFill: 'rgba(74, 222, 128, 0.14)',
    accentBorder: 'rgba(74, 222, 128, 0.45)',
    primaryText: '#f4f6f8',
    secondaryText: '#9aa4b2',
  },
  {
    id: 'openmono-amber',
    name: 'OpenMono Amber',
    swatch: '#1a140a',
    swatchSecondary: '#f5a623',
    panelBg: 'rgba(10, 10, 10, 0.97)',
    cardBg: 'rgba(20, 18, 14, 0.95)',
    border: 'rgba(245, 166, 35, 0.24)',
    accent: '#f5a623',
    accentInk: '#1c1203',
    accentFill: 'rgba(245, 166, 35, 0.15)',
    accentBorder: 'rgba(245, 166, 35, 0.46)',
    primaryText: '#faf5ea',
    secondaryText: '#b8a88a',
  },
  {
    id: 'steam-deck',
    name: 'Steam Deck',
    swatch: '#102030',
    swatchSecondary: '#60a5fa',
    panelBg: 'rgba(14, 20, 27, 0.96)',
    cardBg: 'rgba(21, 30, 41, 0.94)',
    border: 'rgba(96, 165, 250, 0.24)',
    accent: '#60a5fa',
    accentInk: '#07172b',
    accentFill: 'rgba(96, 165, 250, 0.16)',
    accentBorder: 'rgba(96, 165, 250, 0.46)',
    primaryText: '#eff6ff',
    secondaryText: '#94acc7',
  },
  {
    id: 'unreal-slate',
    name: 'Unreal Slate',
    swatch: '#1f2024',
    swatchSecondary: '#38bdf8',
    panelBg: 'rgba(21, 21, 22, 0.97)',
    cardBg: 'rgba(30, 31, 35, 0.95)',
    border: 'rgba(255, 255, 255, 0.15)',
    accent: '#38bdf8',
    accentInk: '#061926',
    accentFill: 'rgba(56, 189, 248, 0.15)',
    accentBorder: 'rgba(56, 189, 248, 0.45)',
    primaryText: '#f1f5f9',
    secondaryText: '#9ca3af',
  },
  {
    id: 'spawn-neon',
    name: 'Spawn Midnight',
    swatch: '#171128',
    swatchSecondary: '#a78bfa',
    panelBg: 'rgba(12, 10, 20, 0.96)',
    cardBg: 'rgba(22, 18, 34, 0.94)',
    border: 'rgba(167, 139, 250, 0.28)',
    accent: '#a78bfa',
    accentInk: '#130829',
    accentFill: 'rgba(167, 139, 250, 0.16)',
    accentBorder: 'rgba(167, 139, 250, 0.48)',
    primaryText: '#f5f3ff',
    secondaryText: '#b1a6cf',
  },
  {
    id: 'openmono-paper',
    name: 'OpenMono Paper',
    swatch: '#f4f2ea',
    swatchSecondary: '#15803d',
    panelBg: 'rgba(246, 245, 240, 0.98)',
    cardBg: 'rgba(255, 255, 252, 0.96)',
    border: 'rgba(22, 22, 22, 0.14)',
    accent: '#15803d',
    accentInk: '#ffffff',
    accentFill: 'rgba(21, 128, 61, 0.11)',
    accentBorder: 'rgba(21, 128, 61, 0.36)',
    primaryText: '#141413',
    secondaryText: '#57564f',
    isLight: true,
  },
];

export interface ExecutionTier {
  tier: string;
  name: string;
  tokens: string;
  latency: string;
  intensity: number; // 0..1 visual heat
  detail: string;
}

export const EXECUTION_TIERS: ExecutionTier[] = [
  { tier: 'T0', name: 'Deterministic Grammar', tokens: '0 tok', latency: '0.4 ms', intensity: 0.95, detail: 'Instant local command, launch, rewind & watcher parser.' },
  { tier: 'T1', name: 'AXLiveCache Tree', tokens: '0 tok', latency: '5.2 ms', intensity: 0.85, detail: 'Push-based macOS Accessibility target index (#1..N).' },
  { tier: 'T2', name: 'OS & Engine Bridge', tokens: '0 tok', latency: '9.0 ms', intensity: 0.72, detail: 'UE5 Remote Control, OBS :4455, VRChat OSC, capslock-live.js.' },
  { tier: 'T3', name: 'ScreenCapture + Vision OCR', tokens: '0 tok', latency: '38 ms', intensity: 0.56, detail: 'Persistent idle ScreenCaptureKit + PixelRedactor secret masking.' },
  { tier: 'T4', name: 'Delta Escalation → Mesh AI', tokens: '~200 tok', latency: '210 ms', intensity: 0.42, detail: 'Compact structured diffs gated behind Menubar [!] approval.' },
  { tier: 'T5', name: 'Tile-Diff ROI Crop', tokens: 'ROI crop', latency: '340 ms', intensity: 0.3, detail: '8×6 Accelerate tile-diff fallback for fullscreen engines without APIs.' },
];

export const ECOSYSTEM_PARTNERS = [
  'Steam',
  'Unreal Engine 5',
  'Unity',
  'Godot',
  'Spawn',
  'Clay',
  'Claude',
  'Gemini',
  'Discord',
  'OBS Studio',
];

export const INSTALL_TARGETS = [
  {
    id: 'macos',
    label: 'macOS (Apple Silicon)',
    command: 'brew install --cask capslock',
    meta: 'Native Swift 6 · Metal · Parakeet Ultra ANE · macOS 14+',
    cta: 'Copy brew command',
  },
  {
    id: 'rust',
    label: 'Windows / Linux / Omarchy',
    command: 'cargo install --locked capslock-daemon',
    meta: 'Rust capslock-core · Wayland / Hyprland / Win32 · < 40 MB RAM',
    cta: 'Copy Rust CLI',
  },
  {
    id: 'sdk',
    label: '1-Line Web Game SDK',
    command: '<script src="http://127.0.0.1:1337/v1/sdk/capslock-live.js"></script>',
    meta: 'capslock/0.1 open protocol · Live sliders + Ghost HUD',
    cta: 'Copy SDK tag',
  },
];

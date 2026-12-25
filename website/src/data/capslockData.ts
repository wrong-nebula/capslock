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
    id: 'play-neon-dash',
    label: 'Play Neon Dash',
    audience: 'Gamers',
    tier: 'T0 GRAMMAR',
    latency: '0.4 ms',
    tokens: '0 tok',
    target: 'Playable Web · :1337',
    outcome: 'Launches Neon Dash · CAPSLOCK Live with Daily Seed ghost & HUD pinned.',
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
      'Steam, native macOS titles, Unreal builds, Spawn, Clay, and Meshy worlds live in one unified visual shelf with zero-bloat E2EE Opus voice and instant OBS clips.',
    image: '/images/ui-play.webp',
    imageAlt: 'CAPSLOCK Play space showing Neon Dash hero banner and Steam, UE5, and playable web game tiles',
    caption: 'Play space: unified library across Steam, UE5, and playable web worlds.',
    highlights: [
      { label: 'Auto HUD', detail: 'Fades to 65% ghost vibrancy over fullscreen games and snaps back on hover.' },
      { label: 'Squad E2EE', detail: 'AES-256-GCM rooms + 1-click Join & Ghost Challenges without alt-tabbing.' },
      { label: '120ms ANE Voice', detail: 'On-device Parakeet Ultra STT with Neural AEC so speaker audio never triggers commands.' },
    ],
  },
  {
    id: 'vibecoders',
    label: 'Vibecoders',
    headline: 'Tune physics, ship web games, and steer multi-vendor agents live.',
    description:
      'Drop one script tag into any HTML5, Three.js, or PlayCanvas build to expose live sliders, daily seeds, and gated AI agent co-pilots right beside your viewport.',
    image: '/images/ui-command.webp',
    imageAlt: 'CAPSLOCK Command palette with priority frecency ranking and searchable Cmd+K Action Panel',
    caption: 'Command space: frecency ranking, instant arrow navigation, and searchable ⌘K actions.',
    highlights: [
      { label: '1-Line Web SDK', detail: 'capslock-live.js binds live gravity, speed, and hitstop sliders over 127.0.0.1:1337.' },
      { label: '⌘K Action Panel', detail: 'Pending [!] approvals pin at #1 above your most frequent commands.' },
      { label: 'Federated Agents', detail: 'Coordinate @claude, @gemini, @gpt, and @grok in one scoped squad mesh.' },
    ],
  },
  {
    id: 'gamedevs',
    label: 'Game Devs',
    headline: 'Keep Unreal, Unity, and Godot moving while local watchers guard your build.',
    description:
      'Connect Unreal Remote Control, run $0 local screen watchers for shader bakes or lighting builds, and gate every agent write behind a tactile Menubar approval.',
    image: '/images/ui-studio.webp',
    imageAlt: 'CAPSLOCK Studio panel with GlideCore Parakeet Ultra ANE voice, $0 Local Poll screen watcher, and 6-tier execution ladder',
    caption: 'Studio space: embedded GlideCore voice, $0 local screen watchers, and 6-tier execution ladder.',
    highlights: [
      { label: '$0 Screen Watchers', detail: 'ScreenCaptureKit + Vision OCR watches shader compiles and lobby states locally.' },
      { label: '[!] Safety Gate', detail: 'Agents propose scene patches and parameter diffs; you approve or deny in one tap.' },
      { label: 'ActionJournal Undo', detail: 'Say "undo all of that" to roll back accidental voice or agent action chains.' },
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
    image: '/images/ui-play.webp',
    imageAlt: 'CAPSLOCK Play mode showing curated games and local Steam and Unreal Engine titles',
  },
  {
    id: 'squad-voice',
    lead: 'Squad voice with zero bloat.',
    body: 'End-to-end encrypted AES-256-GCM rooms, low-latency Opus voice, and federated friend agents right next to your party list.',
    image: '/images/ui-squad.webp',
    imageAlt: 'CAPSLOCK Squad space showing friends, nested AI agents, ghost challenge banner, and E2EE room chat',
  },
  {
    id: 'menubar-gate',
    lead: 'One gate for every AI agent.',
    body: 'Approve or inspect agent scene proposals from the menubar, switch CoreAudio output and mic, and trigger OBS Replay clips.',
    image: '/images/ui-menubar.webp',
    imageAlt: 'CAPSLOCK Menubar popover showing mesh relay approval card, Squad Voice controls, and live agent progress bars',
  },
  {
    id: 'command-speed',
    lead: 'Command at keyboard speed.',
    body: 'Zero-latency arrow navigation, frecency-ranked actions, and a searchable ⌘K panel built for 100+ presses a day.',
    image: '/images/ui-command.webp',
    imageAlt: 'CAPSLOCK Command space with priority frecency section and Cmd+K Action Panel',
  },
  {
    id: 'zero-token-watchers',
    lead: 'Zero-token screen watchers.',
    body: 'Say "ping me when UE5 finishes baking shaders" and let on-device Vision OCR watch your screen locally for $0.',
    image: '/images/ui-studio.webp',
    imageAlt: 'CAPSLOCK Studio panel showing active $0 Local Poll watcher and GlideCore voice engine',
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
    lead: 'Multi-vendor agent mesh.',
    body: 'Let @you/claude, @you/gemini-ue, and @maya/gpt collaborate across your viewport with explicit READ, SPEAK, or PROPOSE [!] scopes.',
    metricsVisual: {
      title: 'ACTIVE MESH SCOPES',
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
    lead: 'On-device Neural Engine voice.',
    body: 'Embedded GlideCore runs Parakeet Ultra on the Apple Neural Engine (~120ms median STT), boosted with your game titles and squad handles.',
    metricsVisual: {
      title: 'GLIDECORE VOICE PIPELINE',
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
    lead: 'Multi-step rewind.',
    body: 'Every automated click, slider patch, and window tile is recorded in ActionJournal so one voice command reverts the entire sequence.',
    codeBlock: {
      filename: 'ActionJournal · Rewind Trace',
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
    cta: 'Copy macOS install',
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

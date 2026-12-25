export interface StarterCommand {
  id: string;
  label: string;
  icon: 'play' | 'mic' | 'sparkles' | 'flag' | 'sliders';
  mode: 'Play' | 'Squad' | 'Ship';
  badgeLabel: string;
  metaLabel: string;
  outcome: string;
  spaceIndex: 0 | 1 | 2 | 3;
  needsApproval?: boolean;
  approvedOutcome?: string;
}

export const STARTER_COMMANDS: StarterCommand[] = [
  {
    id: 'play-swingverse',
    label: 'Play Swingverse',
    icon: 'play',
    mode: 'Play',
    badgeLabel: 'Launch Game',
    metaLabel: 'Instant · Local',
    outcome: 'Opens Swingverse fullscreen with gamepad and Ghost HUD ready.',
    spaceIndex: 0,
  },
  {
    id: 'join-voice',
    label: "Join Maya's voice",
    icon: 'mic',
    mode: 'Squad',
    badgeLabel: 'Squad Voice',
    metaLabel: '11 ms · E2EE',
    outcome: 'Drops you into encrypted voice with Maya & Kai, no server setup.',
    spaceIndex: 1,
  },
  {
    id: 'ask-claude',
    label: 'Ask @claude to fix jump',
    icon: 'sparkles',
    mode: 'Ship',
    badgeLabel: 'Needs OK',
    metaLabel: '1-tap approval',
    outcome: '@claude proposes +12% jump height in Swingverse.',
    approvedOutcome: 'Pushed +12% jump height live to Swingverse (say "undo" anytime).',
    spaceIndex: 2,
    needsApproval: true,
  },
  {
    id: 'race-maya',
    label: "Race Maya's ghost",
    icon: 'flag',
    mode: 'Squad',
    badgeLabel: 'Ghost Race',
    metaLabel: '0.24 ms · Local',
    outcome: 'Loads Maya’s 9,420 pt run with a live split timer in your HUD.',
    spaceIndex: 1,
  },
  {
    id: 'tune-gravity',
    label: 'Set gravity 0.72g',
    icon: 'sliders',
    mode: 'Ship',
    badgeLabel: 'Live Slider',
    metaLabel: '4.6 ms · Local',
    outcome: 'Changes gravity to 0.72g inside your running game, no reload.',
    spaceIndex: 3,
  },
];

export interface ProductModeLens {
  id: 'play' | 'squad' | 'ship';
  label: string;
  headline: string;
  description: string;
  image: string;
  imageAlt: string;
  caption: string;
  highlights: { label: string; detail: string }[];
}

export const AUDIENCE_LENSES: ProductModeLens[] = [
  {
    id: 'play',
    label: 'Play',
    headline: 'A real launcher for web games, right next to your Steam library.',
    description:
      'Browser and AI-built games like Swingverse, Spawn, Clay, Meshy, and itch.io usually live in messy browser tabs. CAPSLOCK launches them in frameless app windows with gamepad support, playtime tracking, and a 65% ghost HUD.',
    image: '/images/ui-play.webp?v=20e20ce',
    imageAlt: 'CAPSLOCK Play space showing Swingverse hero banner and Steam, UE5, and playable web game tiles',
    caption: 'Play: web worlds, Steam, and local builds ranked in one 0.16ms native shelf.',
    highlights: [
      { label: 'Frameless Chrome App Mode', detail: 'Keeps your logged-in browser sessions and cookies without tab clutter.' },
      { label: 'Auto 65% Ghost HUD', detail: 'Stays translucent over fullscreen games and snaps to 100% on hover.' },
      { label: 'Ultra-light native Swift', detail: '0.16ms bitmask search and pre-mapped overlay panel, no Electron bloat.' },
    ],
  },
  {
    id: 'squad',
    label: 'Squad',
    headline: 'Drop into voice and race friends’ ghosts in one click.',
    description:
      'Skip setting up Discord servers just to play a 10-minute web game together. Send a capslock:// room link for end-to-end encrypted voice, live presence across browser and Steam games, and verified daily ghost races.',
    image: '/images/ui-squad.webp?v=20e20ce',
    imageAlt: 'CAPSLOCK Squad space showing friends, nested AI agents, ghost challenge banner, and encrypted squad chat',
    caption: 'Squad: 1-click encrypted voice rooms, friend presence, and Ghost Challenges.',
    highlights: [
      { label: 'Private E2EE rooms', detail: 'AES-256-GCM encrypted squad voice and chat with keys stored in your Keychain.' },
      { label: 'Verified Ghost Races', detail: 'Challenge friends on daily seeds with live split deltas right in your HUD.' },
      { label: 'Local voice commands', detail: 'On-device Parakeet Ultra STT (120ms) with Neural AEC so speakers never trip commands.' },
    ],
  },
  {
    id: 'ship',
    label: 'Ship & Mod',
    headline: 'Turn any web or engine prototype into a live squad playtest.',
    description:
      'Building a game with Three.js, PlayCanvas, Unreal, or AI coding tools? Drop one script tag for live physics sliders, invite friends straight into your build, and optionally gate AI agents like Claude or Gemini behind 1-tap approval.',
    image: '/images/ui-command.webp?v=20e20ce',
    imageAlt: 'CAPSLOCK Command palette with live sliders and searchable Cmd+K Action Panel',
    caption: 'Ship: 1-line SDK for live sliders, ghost leaderboards, and gated AI helpers.',
    highlights: [
      { label: '1-Line Web SDK', detail: 'capslock-live.js binds live gravity, speed, and hitstop sliders over localhost:1337.' },
      { label: 'Instant squad playtests', detail: 'Share a playable link and watch friends race your new build with live telemetry.' },
      { label: 'Optional AI power tools', detail: 'Free local screen watchers and [!] approval gates stay out of your way until you need them.' },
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
  { tier: 'T0', name: 'Bitmask Search & Grammar', tokens: '0 tok', latency: '0.16 ms', intensity: 0.95, detail: '64-bit ASCII probableMatch index (0.16 ms p50 / 0.27 ms p95) + instant launch & rewind.' },
  { tier: 'T1', name: 'AXLiveCache Tree', tokens: '0 tok', latency: '5.2 ms', intensity: 0.85, detail: 'Push-based macOS Accessibility target index (#1..N) with mapped warm NSPanel.' },
  { tier: 'T2', name: 'Web SDK & Engine Bridge', tokens: '0 tok', latency: '9.0 ms', intensity: 0.72, detail: 'capslock-live.js sliders, OBS :4455 clips, UE5 Remote Control, VRChat OSC.' },
  { tier: 'T3', name: 'ScreenCapture + Vision OCR', tokens: '0 tok', latency: '38 ms', intensity: 0.56, detail: 'Persistent idle ScreenCaptureKit + PixelRedactor secret masking.' },
  { tier: 'T4', name: 'Delta Escalation → Mesh AI', tokens: '~200 tok', latency: '210 ms', intensity: 0.42, detail: 'Optional AI helpers gated behind Menubar [!] approval.' },
  { tier: 'T5', name: 'Tile-Diff ROI Crop', tokens: 'ROI crop', latency: '340 ms', intensity: 0.3, detail: '8×6 Accelerate tile-diff fallback for fullscreen games without APIs.' },
];

export const ECOSYSTEM_PARTNERS = [
  'Swingverse',
  'Spawn',
  'Clay',
  'Meshy Land',
  'itch.io',
  'Steam',
  'GeForce NOW',
  'Unreal Engine',
  'Discord',
  'OBS Studio',
];

export interface InstallTarget {
  id: string;
  label: string;
  downloadUrl?: string;
  downloadLabel?: string;
  downloadFilename?: string;
  commandLabel?: string;
  command: string;
  meta: string;
  cta: string;
  gatekeeperNote?: {
    title: string;
    steps: string;
    fixCommand: string;
  };
}

export const INSTALL_TARGETS: InstallTarget[] = [
  {
    id: 'macos',
    label: 'macOS',
    downloadUrl: '/downloads/Capslock-0.2.0-arm64.dmg',
    downloadLabel: 'Download Capslock.dmg (v0.2.0 · 15 MB)',
    downloadFilename: 'Capslock-0.2.0-arm64.dmg',
    commandLabel: 'Or install via Terminal (skips Gatekeeper):',
    command: 'curl -fsSL https://capslock.run/install.sh | sh',
    meta: 'Native Swift 6 · macOS 15+ Apple Silicon · 0.16 ms p50 search · SHA-256 verified',
    cta: 'Copy installer',
    gatekeeperNote: {
      title: 'Unsigned macOS preview build',
      steps: 'Drag Capslock.app to Applications. If macOS blocks the first launch, open System Settings -> Privacy & Security -> click "Open Anyway", or run:',
      fixCommand: 'xattr -cr /Applications/Capslock.app',
    },
  },
  {
    id: 'windows',
    label: 'Windows',
    downloadUrl: '/downloads/Capslock-0.2.0-windows-x86_64.zip',
    downloadLabel: 'Download Capslock for Windows x64 (386 KB)',
    downloadFilename: 'Capslock-0.2.0-windows-x86_64.zip',
    commandLabel: 'Or install in PowerShell (zero-admin HKCU):',
    command: 'irm https://capslock.run/install.ps1 | iex',
    meta: 'Native Rust capslock.exe · Win32 tray + PowerToys + capslock:// URI · SHA-256 verified',
    cta: 'Copy PowerShell',
    gatekeeperNote: {
      title: 'Unsigned Windows preview build',
      steps: 'If Windows SmartScreen shows a prompt on first launch, click "More info" -> "Run anyway", or unblock the folder in PowerShell:',
      fixCommand: 'Unblock-File "$env:LOCALAPPDATA\\Capslock\\capslock.exe"',
    },
  },
  {
    id: 'linux',
    label: 'Linux / Omarchy',
    downloadUrl: '/downloads/Capslock-0.2.0-linux-omarchy-x86_64.tar.gz',
    downloadLabel: 'Download Linux & Omarchy x64 (386 KB)',
    downloadFilename: 'Capslock-0.2.0-linux-omarchy-x86_64.tar.gz',
    commandLabel: 'One-command installer (auto-detects Omarchy / Hyprland):',
    command: 'curl -fsSL https://capslock.run/install.sh | sh',
    meta: 'Static musl ELF (745 KB) · Hyprland, Waybar, Walker, Omarchy theme hook & systemd',
    cta: 'Copy installer',
  },
  {
    id: 'sdk',
    label: 'Web SDK',
    commandLabel: 'Drop into any HTML / Three.js / WebGPU game:',
    command: '<script src="http://127.0.0.1:1337/v1/sdk/capslock-live.js"></script>',
    meta: 'capslock/0.1 open protocol · Live sliders + Ghost HUD for any web game',
    cta: 'Copy SDK tag',
  },
];

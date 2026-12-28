import AppKit
import SwiftUI

/// Floating PS5 / Apple-grade Game Detail Side Panel.
/// Seamless art-to-surface melt, 3 calm internal tabs (Overview · Pre-Flight · Media),
/// and a pinned sticky bottom Play Dock so launch controls are always 1 click away.
struct GameDetailDrawerView: View {
    enum DrawerTab: String, CaseIterable, Identifiable {
        case overview = "Overview"
        case preflight = "Pre-Flight"
        case media = "Media"

        var id: String { rawValue }
    }

    let store: ShiftStore
    let target: GameDetailTarget
    let onClose: () -> Void

    @State private var selectedTab: DrawerTab = .overview
    @State private var editingClip: CapturedMediaItem?
    @State private var coverURLDraft = ""
    @State private var launchArgsDraft = ""
    @State private var dragOffsetX: CGFloat = 0
    @Namespace private var tabNamespace
    @Environment(\.accessibilityReduceMotion) private var reduceMotion

    private var palette: ShiftPalette { store.palette }
    private var gameStats: GameLibraryStats { store.stats(for: target.id) }
    private var isRunning: Bool { store.isGameRunning(target.id) }
    private var needsInstall: Bool { target.localExperience?.needsInstall == true }

    /// Shorter while trimming, so the clip and its Save button fit without scrolling.
    private var headerHeight: CGFloat { editingClip != nil && selectedTab == .media ? 112 : 186 }

    private let collections = ["Playing Now", "Co-op", "Backlog", "Completed"]

    var body: some View {
        VStack(spacing: 0) {
            // 1. Seamless Full-Bleed Art Header melting into the panel surface
            ZStack(alignment: .bottomLeading) {
                WorldArtworkBannerView(
                    style: target.artworkStyle,
                    palette: palette,
                    isHovered: false,
                    artworkName: target.artworkName,
                    localImagePath: target.localImagePath,
                    remoteImageURL: target.remoteImageURL,
                    pageURLForOG: target.pageURLForOG,
                    customCoverURL: gameStats.customCoverURL,
                    appIconPath: target.localFilePath
                )
                .frame(height: headerHeight)
                .clipped()

                // Smooth dissolve into the drawer background at the bottom edge
                LinearGradient(
                    stops: [
                        .init(color: Color.clear, location: 0.35),
                        .init(color: palette.inspectorBackground.opacity(0.62), location: 0.78),
                        .init(color: palette.inspectorBackground, location: 1.00)
                    ],
                    startPoint: .top,
                    endPoint: .bottom
                )
                .allowsHitTesting(false)

                // Floating top chrome: Platform/Running pill + Favorite + Close
                VStack {
                    HStack(spacing: 6) {
                        if isRunning {
                            HStack(spacing: 4) {
                                Circle().fill(palette.terminalGreenInk).frame(width: 5.5, height: 5.5)
                                Text("RUNNING")
                                    .font(ShiftTypography.mono(9.5, weight: .bold))
                                    .foregroundStyle(palette.terminalGreenInk)
                            }
                            .padding(.horizontal, 7.5)
                            .padding(.vertical, 3.5)
                            .background(palette.terminalGreen, in: .rect(cornerRadius: 6))
                        } else {
                            Text(target.platformLabel)
                                .font(ShiftTypography.mono(9.5, weight: .bold))
                                .foregroundStyle(.white.opacity(0.95))
                                .padding(.horizontal, 8)
                                .padding(.vertical, 3.5)
                                .background(.black.opacity(0.58), in: .rect(cornerRadius: 6))
                                .overlay {
                                    RoundedRectangle(cornerRadius: 6).strokeBorder(.white.opacity(0.14), lineWidth: 0.75)
                                }
                        }

                        if target.hasDailySeed {
                            Text("★ SEED")
                                .font(ShiftTypography.mono(9, weight: .bold))
                                .foregroundStyle(palette.terminalGreenInk)
                                .padding(.horizontal, 6.5)
                                .padding(.vertical, 3)
                                .background(palette.terminalGreen, in: .rect(cornerRadius: 6))
                        }

                        Spacer()

                        Button {
                            store.toggleFavorite(target.id, title: target.title)
                        } label: {
                            Image(systemName: gameStats.isFavorite ? "star.fill" : "star")
                                .font(.system(size: 12, weight: .bold))
                                .foregroundStyle(gameStats.isFavorite ? palette.terminalGreen : .white)
                                .frame(width: 28, height: 28)
                                .background(.black.opacity(0.56), in: .circle)
                                .overlay {
                                    Circle().strokeBorder(.white.opacity(0.18), lineWidth: 0.75)
                                }
                        }
                        .buttonStyle(.plain)
                        .help("Toggle Favorite (F)")

                        Button(action: onClose) {
                            Image(systemName: "xmark")
                                .font(.system(size: 11, weight: .bold))
                                .foregroundStyle(.white)
                                .frame(width: 28, height: 28)
                                .background(.black.opacity(0.56), in: .circle)
                                .overlay {
                                    Circle().strokeBorder(.white.opacity(0.18), lineWidth: 0.75)
                                }
                        }
                        .buttonStyle(.plain)
                        .help("Close Panel (Esc)")
                    }
                    Spacer()
                }
                .padding(12)

                // Title & Genre Anchor
                VStack(alignment: .leading, spacing: 3) {
                    Text(target.title)
                        .font(.system(size: 20, weight: .bold))
                        .tracking(-0.3)
                        .foregroundStyle(palette.primaryText)
                        .lineLimit(2)
                    Text(target.genreOrBadge)
                        .font(ShiftTypography.mono(10.5, weight: .semibold))
                        .foregroundStyle(palette.terminalGreen)
                }
                .padding(.horizontal, 16)
                .padding(.bottom, 10)
            }
            .frame(height: headerHeight)

            // 2. Fluid matchedGeometryEffect Segmented Switcher (Overview · Pre-Flight · Media)
            HStack(spacing: 3) {
                ForEach(DrawerTab.allCases) { tab in
                    let active = selectedTab == tab
                    let label = tab == .media && !store.selectedGameCaptures.isEmpty
                        ? "\(tab.rawValue) (\(store.selectedGameCaptures.count))"
                        : tab.rawValue
                    Button {
                        withAnimation(ShiftMotion.segment(reduceMotion: reduceMotion)) {
                            selectedTab = tab
                        }
                    } label: {
                        Text(label)
                            .font(ShiftTypography.mono(10.5, weight: active ? .bold : .medium))
                            .foregroundStyle(active ? palette.terminalGreen : palette.secondaryText)
                            .frame(maxWidth: .infinity)
                            .padding(.vertical, 5.5)
                            .background {
                                if active {
                                    RoundedRectangle(cornerRadius: 6)
                                        .fill(palette.elevatedControlFill)
                                        .overlay {
                                            RoundedRectangle(cornerRadius: 6)
                                                .strokeBorder(palette.terminalGreenBorder, lineWidth: 0.9)
                                        }
                                        .matchedGeometryEffect(id: "detail-tab-pill", in: tabNamespace)
                                }
                            }
                    }
                    .buttonStyle(.plain)
                }
            }
            .padding(3)
            .background(palette.subtleFill, in: .rect(cornerRadius: 8))
            .overlay {
                RoundedRectangle(cornerRadius: 8).strokeBorder(palette.cardBorder, lineWidth: 1)
            }
            .padding(.horizontal, 16)
            .padding(.bottom, 10)

            // 3. Calm Tabbed Scroll Content with Apple Scroll-Edge Fade above Sticky Dock
            ZStack(alignment: .bottom) {
                ScrollView {
                    VStack(alignment: .leading, spacing: 14) {
                        switch selectedTab {
                        case .overview:
                            overviewTabContent
                        case .preflight:
                            preFlightTabContent
                        case .media:
                            mediaTabContent
                        }
                    }
                    .padding(.horizontal, 16)
                    .padding(.top, 2)
                    .padding(.bottom, 22)
                }
                .scrollIndicators(.hidden)

                // Scroll-edge fade dissolves scrolling content cleanly into the floating dock
                LinearGradient(
                    colors: [Color.clear, palette.inspectorBackground.opacity(0.95)],
                    startPoint: .top,
                    endPoint: .bottom
                )
                .frame(height: 18)
                .allowsHitTesting(false)
            }

            // 4. Sticky Translucent Bottom Launch Dock (Always 1 click away)
            HStack(spacing: 8) {
                Button {
                    store.focusOrLaunchGame(target)
                } label: {
                    HStack(spacing: 6) {
                        Image(systemName: isRunning ? "arrow.up.forward.app.fill" : (needsInstall ? "arrow.down.circle.fill" : "play.fill"))
                            .font(.system(size: 11, weight: .bold))
                        Text(isRunning ? "SWITCH TO GAME" : (needsInstall ? "INSTALL ON STEAM" : "PLAY NOW"))
                            .font(ShiftTypography.mono(12, weight: .bold))
                    }
                    .frame(maxWidth: .infinity)
                }
                .buttonStyle(ShiftPrimaryButtonStyle(palette: palette))

                if isRunning {
                    Button("End") {
                        store.quitRunningGame(target.id, title: target.title)
                    }
                    .buttonStyle(ShiftSecondaryButtonStyle(palette: palette))
                } else if !needsInstall {
                    Button {
                        store.playWithSquad(target)
                    } label: {
                        HStack(spacing: 5) {
                            Image(systemName: "person.2.fill")
                                .font(.system(size: 10.5, weight: .semibold))
                            Text("Squad")
                                .font(ShiftTypography.mono(11, weight: .semibold))
                        }
                    }
                    .buttonStyle(ShiftSecondaryButtonStyle(palette: palette))
                    .help("Launch + copy capslock:// invite + update Discord RPC")
                }
            }
            .padding(.horizontal, 16)
            .padding(.vertical, 12)
            .background {
                ZStack {
                    Rectangle().fill(.ultraThinMaterial)
                    palette.footerBackground.opacity(0.84)
                }
            }
            .overlay(alignment: .top) {
                Rectangle().fill(Color.white.opacity(palette.isDark ? 0.08 : 0.35)).frame(height: 0.75)
            }
        }
        .background {
            ZStack {
                Rectangle().fill(.ultraThinMaterial)
                palette.inspectorBackground.opacity(palette.isDark ? 0.88 : 0.92)
            }
        }
        .clipShape(.rect(cornerRadius: 14))
        .overlay {
            RoundedRectangle(cornerRadius: 14)
                .strokeBorder(Color.white.opacity(palette.isDark ? 0.14 : 0.35), lineWidth: 1)
        }
        .shadow(color: .black.opacity(palette.isDark ? 0.56 : 0.22), radius: 28, x: -10, y: 10)
        .offset(x: dragOffsetX)
        .gesture(
            DragGesture(minimumDistance: 12)
                .onChanged { value in
                    let dx = value.translation.width
                    if dx >= 0 {
                        dragOffsetX = dx
                    } else {
                        // Apple rubber-banding past the left boundary
                        dragOffsetX = -ShiftMotion.rubberBand(-dx, dimension: 240, constant: 0.35)
                    }
                }
                .onEnded { value in
                    // Momentum projection: dismiss on fast flick OR >96pt drag
                    if value.translation.width > 96 || value.predictedEndTranslation.width > 160 {
                        onClose()
                        dragOffsetX = 0
                    } else {
                        withAnimation(ShiftMotion.drawer(reduceMotion: reduceMotion)) {
                            dragOffsetX = 0
                        }
                    }
                }
        )
        .onAppear { syncDrafts() }
        .onChange(of: target.id) { _, _ in syncDrafts() }
    }

    // MARK: - Tab 1: Overview

    private var overviewTabContent: some View {
        VStack(alignment: .leading, spacing: 14) {
            Text(target.subtitle)
                .font(.system(size: 13))
                .foregroundStyle(palette.secondaryText)
                .lineSpacing(3)

            // Real Telemetry 3-Up Strip (play through CAPSLOCK, so nothing to show before a game is installed)
            if !needsInstall {
                HStack(spacing: 8) {
                    statTile("PLAYTIME", value: gameStats.playtimeLabel, accent: gameStats.playMinutes >= 1)
                    statTile("LAUNCHES", value: "\(gameStats.launchCount)", accent: false)
                    statTile("LAST PLAYED", value: gameStats.lastPlayedLabel ?? "Never", accent: false)
                }
            }

            // Collection Tags
            VStack(alignment: .leading, spacing: 7) {
                sectionHeader("COLLECTION")
                LazyVGrid(columns: [GridItem(.flexible(), spacing: 6), GridItem(.flexible(), spacing: 6)], spacing: 6) {
                    ForEach(collections, id: \.self) { col in
                        let active = gameStats.collection == col
                        Button {
                            store.setCollection(col, for: target.id, title: target.title)
                        } label: {
                            HStack(spacing: 5) {
                                Circle()
                                    .fill(active ? palette.terminalGreen : palette.mutedText.opacity(0.4))
                                    .frame(width: 5.5, height: 5.5)
                                Text(col)
                                    .font(ShiftTypography.mono(10.5, weight: active ? .bold : .medium))
                                    .foregroundStyle(active ? palette.terminalGreen : palette.secondaryText)
                                Spacer()
                            }
                            .padding(.horizontal, 9)
                            .padding(.vertical, 6.5)
                            .background(active ? palette.terminalGreenFill : palette.cardFill, in: .rect(cornerRadius: 7))
                            .overlay {
                                RoundedRectangle(cornerRadius: 7)
                                    .strokeBorder(active ? palette.terminalGreenBorder : palette.cardBorder, lineWidth: 1)
                            }
                        }
                        .buttonStyle(.plain)
                    }
                }
            }

            // Quick Actions Grid
            VStack(alignment: .leading, spacing: 7) {
                sectionHeader("QUICK ACTIONS")
                LazyVGrid(columns: [GridItem(.flexible(), spacing: 7), GridItem(.flexible(), spacing: 7)], spacing: 7) {
                    quickActionCard(title: "Ask AI Co-Pilot", icon: "sparkles") {
                        store.summonAICoPilot(for: target)
                    }
                    quickActionCard(title: "Share on X", icon: "arrow.up.right") {
                        store.shareChallengeOnX(gameTitle: target.title)
                    }
                    if let path = target.localFilePath {
                        quickActionCard(title: "Reveal in Finder", icon: "folder") {
                            store.revealInFinder(path: path)
                        }
                    } else {
                        quickActionCard(title: "Chrome Bridge", icon: "puzzlepiece.extension") {
                            store.openChromeExtensionsPage()
                        }
                    }
                    if let web = target.playableEntry {
                        quickActionCard(title: "Race Daily Seed", icon: "flag.checkered") {
                            var seeded = web
                            if let seedURL = PlayableWebDiscoveryService.buildDailySeedURL(
                                for: web.urlString,
                                slug: web.id
                            ) {
                                seeded.urlString = seedURL.absoluteString
                            }
                            store.launchPlayableWeb(seeded)
                        }
                        quickActionCard(
                            title: web.platform == .clay ? "Remix in Clay" : "Add Sliders in Clay",
                            icon: "slider.horizontal.3"
                        ) {
                            if let remixURL = PlayableWebDiscoveryService.buildClayRemixURL(
                                for: web.urlString,
                                slug: web.id
                            ) {
                                NSWorkspace.shared.open(remixURL)
                            }
                        }
                    }
                    if let web = target.playableEntry, web.isUserPinned {
                        quickActionCard(title: "Unpin World", icon: "trash") {
                            store.removePinnedPlayable(id: web.id)
                            onClose()
                        }
                    } else if target.playableEntry == nil {
                        quickActionCard(title: "Challenge Squad", icon: "flag.checkered") {
                            store.sendGhostChallenge(toFriendID: "maya")
                        }
                    }
                }
            }
        }
    }

    // MARK: - Tab 2: Pre-Flight Launch Profile & Cover Art

    private var preFlightTabContent: some View {
        VStack(alignment: .leading, spacing: 14) {
            VStack(alignment: .leading, spacing: 10) {
                sectionHeader("LAUNCH BEHAVIOR")

                if target.playableEntry != nil {
                    toggleRow(
                        title: "Chrome App Window (--app)",
                        subtitle: "Frameless window · keeps your real Chrome cookies",
                        isOn: appWindowBinding
                    )
                } else if target.localFilePath?.hasSuffix(".app") == true {
                    VStack(alignment: .leading, spacing: 8) {
                        toggleRow(
                            title: "Apple Metal Performance HUD",
                            subtitle: "Injects MTL_HUD_ENABLED=1 for native FPS & GPU graph",
                            isOn: metalHUDBinding
                        )
                        Rectangle().fill(palette.divider).frame(height: 1)
                        VStack(alignment: .leading, spacing: 5) {
                            Text("Custom Launch Flags")
                                .font(.system(size: 12, weight: .semibold))
                                .foregroundStyle(palette.primaryText)
                            TextField("-windowed -vulkan --fullscreen", text: $launchArgsDraft)
                                .textFieldStyle(.plain)
                                .font(ShiftTypography.mono(11.5))
                                .foregroundStyle(palette.primaryText)
                                .padding(.horizontal, 9)
                                .padding(.vertical, 6.5)
                                .background(palette.subtleFill, in: .rect(cornerRadius: 7))
                                .overlay {
                                    RoundedRectangle(cornerRadius: 7).strokeBorder(palette.cardBorder, lineWidth: 1)
                                }
                                .onChange(of: launchArgsDraft) { _, newVal in
                                    store.updatePreFlightProfile(for: target.id, launchArgs: newVal)
                                }
                        }
                    }
                }

                Rectangle().fill(palette.divider).frame(height: 1)

                toggleRow(
                    title: "Auto-Arm OBS Replay",
                    subtitle: "Connects to local OBS WebSocket (:4455)",
                    isOn: obsReplayBinding
                )

                Rectangle().fill(palette.divider).frame(height: 1)

                toggleRow(
                    title: "Game Mode Auto-Hide",
                    subtitle: "Tucks overlay & arms Smart Auto-HUD on launch",
                    isOn: autoHideBinding
                )

                Rectangle().fill(palette.divider).frame(height: 1)

                HStack {
                    VStack(alignment: .leading, spacing: 1) {
                        Text("Audio Output Device")
                            .font(.system(size: 12, weight: .semibold))
                            .foregroundStyle(palette.primaryText)
                        Text("Auto-switches macOS output on launch")
                            .font(.system(size: 10.5))
                            .foregroundStyle(palette.secondaryText)
                    }
                    Spacer()
                    Menu {
                        Button("System Default") {
                            store.updatePreFlightProfile(for: target.id, clearAudioOutput: true)
                        }
                        ForEach(store.audioOutputDevices) { dev in
                            Button(dev.name) {
                                store.updatePreFlightProfile(for: target.id, preferredAudioOutputUID: dev.uid)
                            }
                        }
                    } label: {
                        Text(store.audioDeviceName(forUID: gameStats.preferredAudioOutputUID) ?? "Default")
                            .font(ShiftTypography.mono(10.5, weight: .semibold))
                            .foregroundStyle(palette.primaryText)
                            .lineLimit(1)
                            .frame(maxWidth: 118, alignment: .trailing)
                            .padding(.horizontal, 8.5)
                            .padding(.vertical, 5)
                            .background(palette.elevatedControlFill, in: .rect(cornerRadius: 6))
                            .overlay {
                                RoundedRectangle(cornerRadius: 6).strokeBorder(palette.elevatedControlBorder, lineWidth: 1)
                            }
                    }
                    .menuStyle(.borderlessButton)
                    .fixedSize()
                }

                Rectangle().fill(palette.divider).frame(height: 1)

                HStack {
                    VStack(alignment: .leading, spacing: 1) {
                        Text("Preferred AI Co-Pilot")
                            .font(.system(size: 12, weight: .semibold))
                            .foregroundStyle(palette.primaryText)
                        Text("Auto-dispatched when launching this title")
                            .font(.system(size: 10.5))
                            .foregroundStyle(palette.secondaryText)
                    }
                    Spacer()
                    Menu {
                        Button("None") {
                            store.updatePreFlightProfile(for: target.id, clearCopilot: true)
                        }
                        ForEach(store.ownAgents) { agent in
                            Button(agent.handle) {
                                store.updatePreFlightProfile(for: target.id, copilotID: agent.id)
                            }
                        }
                    } label: {
                        Text(selectedCopilotLabel)
                            .font(ShiftTypography.mono(10.5, weight: .semibold))
                            .foregroundStyle(palette.primaryText)
                            .padding(.horizontal, 8.5)
                            .padding(.vertical, 5)
                            .background(palette.elevatedControlFill, in: .rect(cornerRadius: 6))
                            .overlay {
                                RoundedRectangle(cornerRadius: 6).strokeBorder(palette.elevatedControlBorder, lineWidth: 1)
                            }
                    }
                    .menuStyle(.borderlessButton)
                    .fixedSize()
                }
            }
            .padding(12)
            .background(palette.cardFill, in: .rect(cornerRadius: 11))
            .overlay {
                RoundedRectangle(cornerRadius: 11).strokeBorder(palette.cardBorder, lineWidth: 1)
            }

            // Custom Cover Art Card
            VStack(alignment: .leading, spacing: 8) {
                HStack {
                    sectionHeader("CUSTOM COVER ART")
                    Spacer()
                    Button("Browse...") {
                        store.pickCustomCoverFile(for: target.id, title: target.title)
                    }
                    .buttonStyle(ShiftSecondaryButtonStyle(palette: palette, compact: true))
                    if gameStats.customCoverURL != nil {
                        Button("Reset") {
                            store.updateCustomCover(nil, for: target.id, title: target.title)
                            coverURLDraft = ""
                        }
                        .buttonStyle(ShiftSecondaryButtonStyle(palette: palette, compact: true))
                    }
                }

                HStack(spacing: 6) {
                    TextField("Paste https:// cover URL or local file path...", text: $coverURLDraft)
                        .textFieldStyle(.plain)
                        .font(ShiftTypography.mono(11))
                        .foregroundStyle(palette.primaryText)
                        .padding(.horizontal, 9)
                        .padding(.vertical, 6)
                        .background(palette.subtleFill, in: .rect(cornerRadius: 7))
                        .overlay {
                            RoundedRectangle(cornerRadius: 7).strokeBorder(palette.cardBorder, lineWidth: 1)
                        }
                        .onSubmit {
                            store.updateCustomCover(coverURLDraft, for: target.id, title: target.title)
                        }
                    Button("Apply") {
                        store.updateCustomCover(coverURLDraft, for: target.id, title: target.title)
                    }
                    .buttonStyle(ShiftPrimaryButtonStyle(palette: palette, compact: true))
                }
            }
            .padding(12)
            .background(palette.cardFill, in: .rect(cornerRadius: 11))
            .overlay {
                RoundedRectangle(cornerRadius: 11).strokeBorder(palette.cardBorder, lineWidth: 1)
            }
        }
    }

    // MARK: - Tab 3: Screenshots & Clips Wall

    @ViewBuilder
    private var mediaTabContent: some View {
        if let editingClip {
            ClipEditorView(store: store, item: editingClip, gameID: target.id) { self.editingClip = nil }
                .id(editingClip.id)
        } else {
            mediaGalleryContent
        }
    }

    private var clipsRow: some View {
        VStack(alignment: .leading, spacing: 8) {
            toggleRow(title: "Record clips", subtitle: store.clipStatusText, isOn: clipsBinding)
            if store.clipState == .needsPermission {
                Button("Open Screen Recording settings", action: store.openScreenRecordingSettings)
                    .buttonStyle(ShiftSecondaryButtonStyle(palette: palette, compact: true))
            } else if case .recording = store.clipState {
                Button(store.isSavingClip ? "Saving…" : "Save last 30 seconds", action: store.saveClip)
                    .buttonStyle(ShiftSecondaryButtonStyle(palette: palette, compact: true))
                    .disabled(store.isSavingClip)
            }
        }
        .padding(11)
        .background(palette.cardFill, in: .rect(cornerRadius: 11))
        .overlay {
            RoundedRectangle(cornerRadius: 11).strokeBorder(palette.cardBorder, lineWidth: 1)
        }
    }

    private var clipsBinding: Binding<Bool> {
        Binding(get: { store.clipsEnabled }, set: { store.setClipsEnabled($0) })
    }

    private var mediaGalleryContent: some View {
        VStack(alignment: .leading, spacing: 10) {
            clipsRow

            HStack {
                sectionHeader("SESSION CAPTURES (\(store.selectedGameCaptures.count))")
                Spacer()
                Button {
                    store.captureScreenshotForGame(target)
                } label: {
                    HStack(spacing: 4) {
                        Image(systemName: "camera.fill").font(.system(size: 10))
                        Text("Screenshot")
                    }
                }
                .buttonStyle(ShiftPrimaryButtonStyle(palette: palette, compact: true))
            }

            if store.selectedGameCaptures.isEmpty {
                VStack(spacing: 8) {
                    Image(systemName: "photo.on.rectangle.angled")
                        .font(.system(size: 24))
                        .foregroundStyle(palette.mutedText)
                    Text("No Captures Yet")
                        .font(.system(size: 13, weight: .semibold))
                        .foregroundStyle(palette.primaryText)
                    Text("Take a screenshot, or record clips while you play.")
                        .font(.system(size: 11.5))
                        .foregroundStyle(palette.secondaryText)
                        .multilineTextAlignment(.center)
                }
                .frame(maxWidth: .infinity)
                .padding(.vertical, 32)
                .padding(.horizontal, 14)
                .background(palette.cardFill, in: .rect(cornerRadius: 11))
                .overlay {
                    RoundedRectangle(cornerRadius: 11).strokeBorder(palette.cardBorder, lineWidth: 1)
                }
            } else {
                LazyVGrid(columns: [GridItem(.flexible(), spacing: 8), GridItem(.flexible(), spacing: 8)], spacing: 8) {
                    ForEach(store.selectedGameCaptures) { item in
                        captureThumbnailCard(item)
                    }
                }
            }
        }
    }

    // MARK: - Helpers

    private func syncDrafts() {
        editingClip = nil
        let st = store.stats(for: target.id)
        coverURLDraft = st.customCoverURL ?? ""
        launchArgsDraft = st.launchArgs
        store.refreshCaptures(for: target)
    }

    private var selectedCopilotLabel: String {
        guard let id = gameStats.preferredCopilotID,
              let agent = store.agents.first(where: { $0.id == id }) else {
            return "None"
        }
        return agent.handle
    }

    private var autoHideBinding: Binding<Bool> {
        Binding(get: { store.autoHideOnLaunch }, set: { store.autoHideOnLaunch = $0 })
    }

    private var appWindowBinding: Binding<Bool> {
        Binding(
            get: { gameStats.preferAppWindow },
            set: { store.updatePreFlightProfile(for: target.id, preferAppWindow: $0) }
        )
    }

    private var obsReplayBinding: Binding<Bool> {
        Binding(
            get: { gameStats.autoStartOBSReplay },
            set: { store.updatePreFlightProfile(for: target.id, autoOBS: $0) }
        )
    }

    private var metalHUDBinding: Binding<Bool> {
        Binding(
            get: { gameStats.enableMetalHUD },
            set: { store.updatePreFlightProfile(for: target.id, enableMetalHUD: $0) }
        )
    }

    private func sectionHeader(_ text: String) -> some View {
        Text(text)
            .font(ShiftTypography.mono(9.5, weight: .bold))
            .tracking(0.9)
            .foregroundStyle(palette.mutedText)
    }

    private func toggleRow(title: String, subtitle: String, isOn: Binding<Bool>) -> some View {
        HStack {
            VStack(alignment: .leading, spacing: 1.5) {
                Text(title)
                    .font(.system(size: 12, weight: .semibold))
                    .foregroundStyle(palette.primaryText)
                Text(subtitle)
                    .font(.system(size: 10.5))
                    .foregroundStyle(palette.secondaryText)
            }
            Spacer()
            Toggle(title, isOn: isOn)
                .labelsHidden()
                .toggleStyle(.switch)
                .controlSize(.small)
                .tint(palette.terminalGreen)
        }
    }

    private func quickActionCard(title: String, icon: String, action: @escaping () -> Void) -> some View {
        Button(action: action) {
            HStack(spacing: 7) {
                Image(systemName: icon)
                    .font(.system(size: 11, weight: .semibold))
                    .foregroundStyle(palette.terminalGreen)
                    .frame(width: 16)
                Text(title)
                    .font(.system(size: 11.5, weight: .medium))
                    .foregroundStyle(palette.primaryText)
                    .lineLimit(1)
                Spacer(minLength: 0)
            }
            .padding(.horizontal, 10)
            .padding(.vertical, 8)
            .background(palette.cardFill, in: .rect(cornerRadius: 8))
            .overlay {
                RoundedRectangle(cornerRadius: 8).strokeBorder(palette.cardBorder, lineWidth: 1)
            }
        }
        .buttonStyle(ShiftCardButtonStyle(pressScale: 0.97))
    }

    private func captureThumbnailCard(_ item: CapturedMediaItem) -> some View {
        Button {
            if item.isVideo {
                editingClip = item
            } else {
                store.revealInFinder(path: item.filePath)
            }
        } label: {
            ZStack(alignment: .bottomLeading) {
                if !item.isVideo, let img = WorldImageLoader.shared.localImage(atPath: item.filePath) {
                    Image(nsImage: img)
                        .resizable()
                        .aspectRatio(contentMode: .fill)
                        .frame(height: 92)
                        .clipped()
                } else if item.isVideo {
                    VideoThumbnailView(path: item.filePath, palette: palette)
                        .frame(height: 92)
                        .clipped()
                } else {
                    ZStack {
                        palette.cardFill
                        Image(systemName: "photo.fill")
                            .font(.system(size: 20))
                            .foregroundStyle(palette.terminalGreen)
                    }
                    .frame(height: 92)
                }

                LinearGradient(colors: [.clear, .black.opacity(0.75)], startPoint: .top, endPoint: .bottom)

                HStack(spacing: 4) {
                    if item.isVideo {
                        Image(systemName: "play.circle.fill")
                            .font(.system(size: 9.5))
                            .foregroundStyle(palette.terminalGreen)
                    }
                    Text(item.ageLabel)
                        .font(ShiftTypography.mono(9.5, weight: .semibold))
                        .foregroundStyle(.white)
                }
                .padding(6)
            }
            .frame(height: 92)
            .clipShape(.rect(cornerRadius: 8))
            .overlay {
                RoundedRectangle(cornerRadius: 8).strokeBorder(Color.white.opacity(0.10), lineWidth: 0.9)
            }
        }
        .buttonStyle(.plain)
        .help(item.isVideo ? "\(item.fileName): click to trim" : "\(item.fileName): click to show in Finder")
    }

    private func statTile(_ title: String, value: String, accent: Bool) -> some View {
        VStack(alignment: .leading, spacing: 3) {
            Text(title)
                .font(ShiftTypography.mono(9, weight: .semibold))
                .tracking(0.6)
                .foregroundStyle(palette.mutedText)
            Text(value)
                .font(ShiftTypography.mono(13.5, weight: .bold))
                .foregroundStyle(accent ? palette.terminalGreen : palette.primaryText)
                .lineLimit(1)
                .monospacedDigit()
        }
        .padding(10)
        .frame(maxWidth: .infinity, alignment: .leading)
        .background(palette.cardFill, in: .rect(cornerRadius: 9))
        .overlay {
            RoundedRectangle(cornerRadius: 9)
                .strokeBorder(accent ? palette.terminalGreenBorder : palette.cardBorder, lineWidth: 1)
        }
    }
}

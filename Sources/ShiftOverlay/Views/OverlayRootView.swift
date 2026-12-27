import SwiftUI

struct OverlayRootView: View {
    @Bindable var store: ShiftStore
    @FocusState private var searchFocused: Bool
    @State private var showingSettingsPopover = false
    @State private var showingSurfacePopover = false
    @State private var hoveredTab: OverlayTab?
    @Environment(\.accessibilityReduceMotion) private var reduceMotion

    private var palette: ShiftPalette { store.palette }

    /// Type-Anywhere Search: typing in the top bar from Play, Squad, or Studio
    /// immediately surfaces filtered Command results until cleared with Esc or ×.
    private var isShowingSearchOverlay: Bool {
        store.selectedTab == .command || !store.searchQuery.trimmingCharacters(in: .whitespacesAndNewlines).isEmpty
    }

    private var isFilteringSearch: Bool {
        !store.searchQuery.trimmingCharacters(in: .whitespacesAndNewlines).isEmpty
    }

    private struct CommandSection: Identifiable {
        let id: String
        let heading: String
        let items: [ShiftCommand]
    }

    private var commandSections: [CommandSection] {
        let all = store.filteredCommands
        // While typing: flatten into one scored list (Raycast / cmdk pattern).
        if isFilteringSearch {
            return all.isEmpty ? [] : [CommandSection(id: "results", heading: "BEST MATCHES · \(all.count)", items: all)]
        }

        // Before typing: pin pending [!] approvals + frecency items at top, then grouped sections.
        let top = store.frecentTopCommands
        let topIDs = Set(top.map(\.id))
        var sections: [CommandSection] = []
        if !top.isEmpty {
            sections.append(CommandSection(
                id: "frecent",
                heading: "PRIORITY & FRECENT · \(store.effectiveSurface.shortName.uppercased())",
                items: top
            ))
        }
        let remainder = all.filter { !topIDs.contains($0.id) }
        let grouped = Dictionary(grouping: remainder, by: \.category)
        let order: [CommandCategory] = [.contextAction, .agent, .friend, .experience, .integration]
        for cat in order {
            if let matches = grouped[cat], !matches.isEmpty {
                sections.append(CommandSection(id: cat.rawValue, heading: cat.rawValue.uppercased(), items: matches))
            }
        }
        return sections
    }

    private func headingIDIfFirstInSection(commandID: String) -> String? {
        for section in commandSections {
            if section.items.first?.id == commandID {
                return "heading-\(section.id)"
            }
        }
        return nil
    }

    var body: some View {
        VStack(spacing: 0) {
            // 1. Decluttered 4-Element Header: Capslock LED Keycap + Search | Surface | Voice | ⋯ Settings
            HStack(alignment: .center, spacing: 10) {
                ZStack(alignment: .topLeading) {
                    Image(systemName: "capslock.fill")
                        .font(.system(size: 12.5, weight: .bold))
                        .foregroundStyle(palette.primaryText)
                        .frame(width: 30, height: 30)
                        .background(palette.elevatedControlFill, in: .rect(cornerRadius: 8, style: .continuous))
                        .overlay {
                            RoundedRectangle(cornerRadius: 8, style: .continuous)
                                .strokeBorder(palette.terminalGreenBorder, lineWidth: 1)
                        }

                    Circle()
                        .fill(palette.terminalGreen)
                        .frame(width: 4.5, height: 4.5)
                        .shadow(color: palette.terminalGreen.opacity(0.85), radius: 2.5)
                        .padding(4)
                }
                .help("CAPSLOCK · Locked In")

                TextField(
                    "Type anywhere to search games, friends, agents, live sliders, or workflows...",
                    text: $store.searchQuery
                )
                .textFieldStyle(.plain)
                .font(.system(size: 15.5, weight: .medium))
                .foregroundStyle(palette.primaryText)
                .frame(maxWidth: .infinity, alignment: .leading)
                .frame(height: 30)
                .focused($searchFocused)
                .onSubmit(store.executeSelectedCommand)

                if !store.searchQuery.isEmpty {
                    Button {
                        store.searchQuery = ""
                        searchFocused = true
                    } label: {
                        HStack(spacing: 4) {
                            Image(systemName: "xmark.circle.fill")
                                .font(.system(size: 13))
                            Text("Esc")
                                .font(ShiftTypography.mono(10.5, weight: .semibold))
                        }
                        .foregroundStyle(palette.secondaryText)
                        .padding(.horizontal, 8)
                        .frame(height: 26)
                        .background(palette.subtleFill, in: .capsule)
                    }
                    .buttonStyle(ShiftMicroButtonStyle())
                    .help("Clear search and return to \(store.selectedTab.title)")
                }

                // Active Surface Context Pill (pure SwiftUI Button + Popover so macOS NSPopUpButton never distorts height/border)
                Button {
                    showingSurfacePopover.toggle()
                } label: {
                    HStack(spacing: 6) {
                        Circle()
                            .fill(palette.terminalGreen)
                            .frame(width: 6.5, height: 6.5)
                        Text(store.effectiveSurface.shortName)
                            .font(ShiftTypography.mono(11.5, weight: .semibold))
                            .foregroundStyle(palette.primaryText)
                        Image(systemName: "chevron.down")
                            .font(.system(size: 8.5, weight: .bold))
                            .foregroundStyle(palette.secondaryText)
                    }
                    .padding(.horizontal, 10)
                    .frame(height: 30)
                    .background(palette.elevatedControlFill, in: .rect(cornerRadius: 8, style: .continuous))
                    .overlay {
                        RoundedRectangle(cornerRadius: 8, style: .continuous)
                            .strokeBorder(palette.elevatedControlBorder, lineWidth: 1)
                    }
                }
                .buttonStyle(ShiftMicroButtonStyle())
                .help("Active Surface Context (\(store.effectiveSurface.displayName))")
                .popover(isPresented: $showingSurfacePopover, arrowEdge: .bottom) {
                    VStack(alignment: .leading, spacing: 4) {
                        Button {
                            store.setSurfaceFocus(nil)
                            showingSurfacePopover = false
                        } label: {
                            HStack(spacing: 8) {
                                Image(systemName: "sparkles")
                                    .font(.system(size: 11, weight: .semibold))
                                    .foregroundStyle(palette.terminalGreen)
                                    .frame(width: 14)
                                Text("Auto-Track (\(store.frontmostAppName))")
                                    .font(.system(size: 12.5, weight: .medium))
                                    .foregroundStyle(palette.primaryText)
                                Spacer(minLength: 12)
                                if store.manualSurfaceOverride == nil {
                                    Image(systemName: "checkmark")
                                        .font(.system(size: 10, weight: .bold))
                                        .foregroundStyle(palette.terminalGreen)
                                }
                            }
                            .padding(.horizontal, 10)
                            .frame(height: 28)
                            .background(store.manualSurfaceOverride == nil ? palette.terminalGreenFill : Color.clear, in: .rect(cornerRadius: 6, style: .continuous))
                        }
                        .buttonStyle(ShiftMicroButtonStyle())

                        Rectangle().fill(palette.divider).frame(height: 1).padding(.vertical, 3)

                        ForEach([SurfaceKind.unreal, .steam, .spawn, .vr, .discord, .obs, .desktop]) { surface in
                            let selected = store.manualSurfaceOverride == surface
                            Button {
                                store.setSurfaceFocus(surface)
                                showingSurfacePopover = false
                            } label: {
                                HStack(spacing: 8) {
                                    Image(systemName: surface.systemImage)
                                        .font(.system(size: 11, weight: .semibold))
                                        .foregroundStyle(selected ? palette.terminalGreen : palette.secondaryText)
                                        .frame(width: 14)
                                    Text(surface.displayName)
                                        .font(.system(size: 12.5, weight: selected ? .semibold : .medium))
                                        .foregroundStyle(palette.primaryText)
                                    Spacer(minLength: 12)
                                    if selected {
                                        Image(systemName: "checkmark")
                                            .font(.system(size: 10, weight: .bold))
                                            .foregroundStyle(palette.terminalGreen)
                                    }
                                }
                                .padding(.horizontal, 10)
                                .frame(height: 28)
                                .background(selected ? palette.terminalGreenFill : Color.clear, in: .rect(cornerRadius: 6, style: .continuous))
                            }
                            .buttonStyle(ShiftMicroButtonStyle())
                        }
                    }
                    .padding(8)
                    .frame(minWidth: 210)
                    .background(palette.panelBackground)
                }

                // Global Push-to-Talk Voice Pill
                Button(action: store.toggleVoiceListening) {
                    HStack(spacing: 5.5) {
                        Image(systemName: store.isVoiceListening ? "waveform" : "mic.fill")
                            .font(.system(size: 11.5, weight: .bold))
                            .foregroundStyle(store.isVoiceListening ? palette.terminalGreenInk : palette.terminalGreen)
                        Text(store.isVoiceListening ? "LIVE" : "Voice")
                            .font(ShiftTypography.mono(11.5, weight: .semibold))
                            .foregroundStyle(store.isVoiceListening ? palette.terminalGreenInk : palette.primaryText)
                    }
                    .padding(.horizontal, 10)
                    .frame(height: 30)
                    .background(
                        store.isVoiceListening ? palette.terminalGreen : palette.elevatedControlFill,
                        in: .rect(cornerRadius: 8, style: .continuous)
                    )
                    .overlay {
                        RoundedRectangle(cornerRadius: 8, style: .continuous)
                            .strokeBorder(store.isVoiceListening ? palette.terminalGreen : palette.elevatedControlBorder, lineWidth: 1)
                    }
                }
                .buttonStyle(ShiftMicroButtonStyle())
                .help("Push-to-Talk Voice Control (\(store.activeVoiceShortcut?.displayString ?? "⌃⌥V"))")

                // Unified Settings Popover (Themes, Shortcuts, Auto-HUD, local bridge)
                Button {
                    showingSettingsPopover.toggle()
                } label: {
                    Image(systemName: "ellipsis")
                        .font(.system(size: 13, weight: .bold))
                        .foregroundStyle(palette.primaryText)
                        .frame(width: 32, height: 30)
                        .background(palette.elevatedControlFill, in: .rect(cornerRadius: 8, style: .continuous))
                        .overlay {
                            RoundedRectangle(cornerRadius: 8, style: .continuous)
                                .strokeBorder(palette.elevatedControlBorder, lineWidth: 1)
                        }
                }
                .buttonStyle(ShiftMicroButtonStyle())
                .help("Settings: Themes, Shortcuts, Auto-HUD, Daemon")
                .accessibilityLabel("CAPSLOCK Settings")
                .popover(isPresented: $showingSettingsPopover, arrowEdge: .bottom) {
                    SettingsPopoverView(store: store) {
                        showingSettingsPopover = false
                    }
                }
            }
            .padding(.horizontal, 18)
            .frame(height: 54)

            Rectangle().fill(palette.divider).frame(height: 1)

            // 2. Clean 4-Space Navigation Bar (Play · Squad · Command · Studio)
            HStack(spacing: 6) {
                ForEach(OverlayTab.allCases) { tab in
                    let isSelected = !isShowingSearchOverlay ? (store.selectedTab == tab) : (tab == .command)
                    let isHovered = hoveredTab == tab
                    let badgeCount = badgeCountFor(tab)

                    Button {
                        if tab != .command {
                            store.searchQuery = ""
                        }
                        store.selectedTab = tab
                    } label: {
                        HStack(spacing: 6) {
                            Image(systemName: tab.systemImage)
                                .font(.system(size: 11.5, weight: .semibold))
                                .foregroundStyle(isSelected ? palette.terminalGreen : palette.mutedText)
                            Text(tab.title)
                                .font(.system(size: 13, weight: isSelected ? .semibold : .medium))
                                .foregroundStyle(isSelected ? palette.primaryText : palette.secondaryText)
                            Text(tab.shortcutBadge)
                                .font(ShiftTypography.mono(10))
                                .foregroundStyle(palette.mutedText)

                            if badgeCount > 0 {
                                Text("\(badgeCount)")
                                    .font(ShiftTypography.mono(10, weight: .bold))
                                    .foregroundStyle(palette.terminalGreenInk)
                                    .padding(.horizontal, 5)
                                    .padding(.vertical, 1)
                                    .background(palette.terminalGreen, in: .capsule)
                            }
                        }
                        .padding(.horizontal, 11)
                        .frame(height: 30)
                        .background(
                            isSelected
                                ? palette.terminalGreenFill
                                : (isHovered ? palette.subtleFill : Color.clear),
                            in: .rect(cornerRadius: 8, style: .continuous)
                        )
                        .overlay {
                            if isSelected {
                                RoundedRectangle(cornerRadius: 8, style: .continuous)
                                    .strokeBorder(palette.terminalGreenBorder, lineWidth: 1)
                            }
                        }
                        .animation(.easeOut(duration: 0.1), value: isHovered)
                    }
                    .buttonStyle(ShiftMicroButtonStyle())
                    .onHover { hovering in
                        hoveredTab = hovering ? tab : (hoveredTab == tab ? nil : hoveredTab)
                    }
                }

                Spacer()

                // Contextual Live-Ops Drawer Toggle when on Play
                if store.selectedTab == .play && !isShowingSearchOverlay {
                    Button {
                        withAnimation(ShiftMotion.drawer(reduceMotion: reduceMotion)) {
                            store.showLiveOpsDrawer.toggle()
                        }
                    } label: {
                        HStack(spacing: 5) {
                            Circle()
                                .fill(store.activeLiveSession.isConnectedLive ? palette.terminalGreen : palette.mutedText)
                                .frame(width: 6, height: 6)
                            Text(store.showLiveOpsDrawer ? "Hide Live-Ops" : "Live-Ops & Ghosts")
                                .font(ShiftTypography.mono(11, weight: .semibold))
                            if !store.pendingLiveOpsPatches.isEmpty {
                                Text("!")
                                    .font(ShiftTypography.mono(10, weight: .bold))
                                    .foregroundStyle(palette.terminalGreenInk)
                                    .padding(.horizontal, 4.5)
                                    .background(palette.terminalGreen, in: .capsule)
                            }
                        }
                        .foregroundStyle(store.showLiveOpsDrawer ? palette.terminalGreen : palette.primaryText)
                        .padding(.horizontal, 10)
                        .frame(height: 28)
                        .background(store.showLiveOpsDrawer ? palette.terminalGreenFill : palette.elevatedControlFill, in: .rect(cornerRadius: 7, style: .continuous))
                        .overlay {
                            RoundedRectangle(cornerRadius: 7, style: .continuous)
                                .strokeBorder(store.showLiveOpsDrawer ? palette.terminalGreenBorder : palette.elevatedControlBorder, lineWidth: 1)
                        }
                    }
                    .buttonStyle(ShiftMicroButtonStyle())
                    .help("Toggle Live-Ops parameter sliders & Daily Seed ghosts (Tab)")
                }

                if let banner = store.statusBanner {
                    HStack(spacing: 6) {
                        Circle().fill(palette.terminalGreen).frame(width: 6, height: 6)
                        Text(banner)
                            .font(ShiftTypography.mono(11, weight: .medium))
                            .foregroundStyle(palette.primaryText)
                            .lineLimit(1)
                            .truncationMode(.tail)
                    }
                    .padding(.horizontal, 10)
                    .frame(height: 28)
                    .background(palette.terminalGreenFill, in: .rect(cornerRadius: 7, style: .continuous))
                    .overlay {
                        RoundedRectangle(cornerRadius: 7, style: .continuous)
                            .strokeBorder(palette.terminalGreenBorder, lineWidth: 1)
                    }
                    .transition(.opacity)
                }
            }
            .padding(.horizontal, 18)
            .frame(height: 46)
            .animation(ShiftMotion.segment(reduceMotion: reduceMotion), value: store.statusBanner)

            Rectangle().fill(palette.divider).frame(height: 1)

            // 3. Main Content Area (Type-Anywhere Search OR Active Space)
            Group {
                if isShowingSearchOverlay {
                    HStack(spacing: 0) {
                        ScrollViewReader { proxy in
                            ScrollView {
                                LazyVStack(alignment: .leading, spacing: 3) {
                                    if commandSections.isEmpty {
                                        VStack(spacing: 6) {
                                            Text("No commands match \"\(store.searchQuery)\"")
                                                .font(ShiftTypography.mono(12.5, weight: .semibold))
                                                .foregroundStyle(palette.primaryText)
                                            Text("Press ⏎ to run as a Glide voice/visual command or Esc to clear")
                                                .font(ShiftTypography.mono(11))
                                                .foregroundStyle(palette.mutedText)
                                        }
                                        .frame(maxWidth: .infinity)
                                        .padding(.vertical, 36)
                                    } else {
                                        ForEach(commandSections) { section in
                                            Text(section.heading)
                                                .font(ShiftTypography.mono(10.5, weight: .semibold))
                                                .tracking(0.8)
                                                .foregroundStyle(palette.mutedText)
                                                .padding(.horizontal, 10)
                                                .padding(.top, 8)
                                                .padding(.bottom, 3)
                                                .id("heading-\(section.id)")

                                            ForEach(section.items) { cmd in
                                                CommandRowView(
                                                    command: cmd,
                                                    palette: palette,
                                                    isSelected: store.selectedCommand?.id == cmd.id,
                                                    onSelect: { store.selectedCommandID = cmd.id },
                                                    onExecute: { store.execute(command: cmd) }
                                                )
                                                .id(cmd.id)
                                            }
                                        }
                                    }
                                }
                                .padding(.horizontal, 10)
                                .padding(.bottom, 12)
                            }
                            .scrollIndicators(.hidden)
                            .onChange(of: store.selectedCommandID) { _, newID in
                                // Instant keyboard scroll — scroll group heading into view when selecting first item in a group (cmdk pattern)
                                if let newID {
                                    if let headingID = headingIDIfFirstInSection(commandID: newID) {
                                        proxy.scrollTo(headingID, anchor: .top)
                                    } else {
                                        proxy.scrollTo(newID, anchor: .center)
                                    }
                                }
                            }
                        }
                        .frame(maxWidth: .infinity)

                        Rectangle().fill(palette.divider).frame(width: 1)

                        InspectorDetailView(store: store, command: store.selectedCommand)
                            .frame(width: 345)
                    }
                } else {
                    switch store.selectedTab {
                    case .play:
                        ZStack(alignment: .trailing) {
                            WorldsPanelView(store: store)
                                .frame(maxWidth: .infinity, maxHeight: .infinity)

                            // Soft dimming scrim when a floating side panel is open (keeps Play grid un-squished)
                            if store.selectedGameDetail != nil || store.showLiveOpsDrawer {
                                Color.black.opacity(palette.isDark ? 0.38 : 0.18)
                                    .ignoresSafeArea()
                                    .onTapGesture {
                                        withAnimation(ShiftMotion.drawer(reduceMotion: reduceMotion)) {
                                            store.selectedGameDetail = nil
                                            store.showLiveOpsDrawer = false
                                        }
                                    }
                                    .transition(.opacity)
                            }

                            if let detail = store.selectedGameDetail {
                                GameDetailDrawerView(store: store, target: detail) {
                                    withAnimation(ShiftMotion.drawer(reduceMotion: reduceMotion)) {
                                        store.selectedGameDetail = nil
                                    }
                                }
                                .frame(width: 404)
                                .padding(.vertical, 10)
                                .padding(.trailing, 10)
                                .transition(
                                    reduceMotion
                                        ? .opacity
                                        : .move(edge: .trailing).combined(with: .opacity)
                                )
                                .zIndex(2)
                            } else if store.showLiveOpsDrawer {
                                LiveOpsPanelView(store: store) {
                                    withAnimation(ShiftMotion.drawer(reduceMotion: reduceMotion)) {
                                        store.showLiveOpsDrawer = false
                                    }
                                }
                                .frame(width: 404)
                                .padding(.vertical, 10)
                                .padding(.trailing, 10)
                                .transition(
                                    reduceMotion
                                        ? .opacity
                                        : .move(edge: .trailing).combined(with: .opacity)
                                )
                                .zIndex(2)
                            }
                        }
                        .animation(ShiftMotion.drawer(reduceMotion: reduceMotion), value: store.showLiveOpsDrawer)
                        .animation(ShiftMotion.drawer(reduceMotion: reduceMotion), value: store.selectedGameDetail?.id)

                    case .squad:
                        SquadPanelView(store: store)

                    case .command:
                        EmptyView()

                    case .studio:
                        StudioPanelView(store: store)
                    }
                }
            }
            .frame(maxWidth: .infinity, maxHeight: .infinity)

            Rectangle().fill(palette.divider).frame(height: 1)

            // 4. Minimal Calm Footer (1 Smart Auto-HUD Toggle + Live Status + Key Hints)
            HStack(spacing: 10) {
                HStack(spacing: 6) {
                    Circle()
                        .fill(store.isLocalDaemonOnline ? palette.terminalGreen : palette.mutedText)
                        .frame(width: 7, height: 7)
                    Text(":\(String(store.daemonPort)) \(store.isLocalDaemonOnline ? "LIVE" : "OFF")")
                        .font(ShiftTypography.mono(11, weight: .bold))
                        .foregroundStyle(store.isLocalDaemonOnline ? palette.terminalGreen : palette.mutedText)
                    if let pad = store.connectedGamepads.first {
                        Text("· 🎮 \(pad)")
                            .font(ShiftTypography.mono(11, weight: .semibold))
                            .foregroundStyle(palette.terminalGreen)
                            .lineLimit(1)
                    }
                    Text("· \(store.partyMembersSummary)")
                        .font(ShiftTypography.mono(11.5, weight: .medium))
                        .foregroundStyle(palette.secondaryText)
                        .lineLimit(1)
                }

                Spacer()

                // Single Smart Auto-HUD Pill
                Button {
                    store.hudPins.autoMode.toggle()
                    store.onHUDSettingsChanged?()
                    store.postBanner(store.hudPins.autoMode ? "Smart Auto-HUD active" : "Manual HUD mode (configure in ⋯)")
                } label: {
                    Text(store.hudPins.autoMode ? "Auto HUD ●" : "Manual HUD")
                        .font(ShiftTypography.mono(11, weight: .semibold))
                        .foregroundStyle(store.hudPins.autoMode ? palette.terminalGreen : palette.secondaryText)
                        .padding(.horizontal, 9)
                        .padding(.vertical, 4)
                        .background(store.hudPins.autoMode ? palette.terminalGreenFill : palette.subtleFill, in: .rect(cornerRadius: 6))
                        .overlay {
                            RoundedRectangle(cornerRadius: 6)
                                .strokeBorder(store.hudPins.autoMode ? palette.terminalGreenBorder : palette.cardBorder, lineWidth: 1)
                        }
                }
                .buttonStyle(.plain)

                Rectangle().fill(palette.divider).frame(width: 1, height: 14)

                HStack(spacing: 7) {
                    keyHint("⌘1-4", label: "Spaces")
                    if store.selectedTab == .play && !isShowingSearchOverlay {
                        keyHint("Tab", label: "Live-Ops")
                    } else {
                        keyHint("↑↓", label: "Move")
                        Button {
                            store.showCommandActionPanel.toggle()
                        } label: {
                            keyHint("⌘K", label: "Actions")
                        }
                        .buttonStyle(.plain)
                    }
                    keyHint("⏎", label: "Run")
                    keyHint("Esc", label: isShowingSearchOverlay && !store.searchQuery.isEmpty ? "Back" : "HUD")
                }
            }
            .padding(.horizontal, 16)
            .padding(.vertical, 9.5)
            .background(palette.footerBackground)
        }
        .overlay(alignment: .bottomTrailing) {
            if store.showCommandActionPanel, isShowingSearchOverlay, let cmd = store.selectedCommand {
                CommandActionPanelPopover(store: store, command: cmd, palette: palette)
                    .padding(.trailing, 10)
                    .padding(.bottom, 50)
                    .transition(
                        reduceMotion
                            ? .opacity
                            : .scale(scale: 0.96, anchor: .bottomTrailing).combined(with: .opacity)
                    )
            }
        }
        .animation(ShiftMotion.segment(reduceMotion: reduceMotion), value: store.showCommandActionPanel)
        .background(palette.panelBackground)
        .clipShape(.rect(cornerRadius: 14))
        .overlay(alignment: .top) {
            LinearGradient(
                colors: [Color.white.opacity(palette.isDark ? 0.16 : 0.65), Color.clear],
                startPoint: .top,
                endPoint: .bottom
            )
            .frame(height: 1.5)
            .clipShape(.rect(cornerRadius: 14))
            .allowsHitTesting(false)
        }
        .overlay {
            RoundedRectangle(cornerRadius: 14)
                .strokeBorder(palette.panelBorder, lineWidth: 1)
        }
        .preferredColorScheme(store.appearance.colorScheme)
        .onAppear {
            searchFocused = true
            store.selectedCommandID = store.filteredCommands.first?.id
        }
        .onChange(of: store.searchQuery) { _, _ in
            store.selectedCommandID = store.filteredCommands.first?.id
        }
    }

    private func badgeCountFor(_ tab: OverlayTab) -> Int {
        switch tab {
        case .play:
            return store.pendingLiveOpsPatches.count
        case .squad:
            return store.relayEvents.filter { $0.status == .awaitingApproval }.count +
                   store.agents.filter { $0.status == .awaitingApproval }.count
        default:
            return 0
        }
    }

    private func keyHint(_ key: String, label: String) -> some View {
        HStack(spacing: 4) {
            Text(key)
                .font(ShiftTypography.mono(10.5, weight: .semibold))
                .foregroundStyle(palette.primaryText)
                .padding(.horizontal, 5)
                .padding(.vertical, 2)
                .background(palette.keycapFill, in: .rect(cornerRadius: 4))
                .overlay {
                    RoundedRectangle(cornerRadius: 4)
                        .strokeBorder(palette.keycapBorder, lineWidth: 0.75)
                }
            Text(label)
                .font(.system(size: 11))
                .foregroundStyle(palette.secondaryText)
        }
    }
}

/// Raycast-style searchable `⌘K` contextual Action Panel for the currently selected command.
private struct CommandActionPanelPopover: View {
    let store: ShiftStore
    let command: ShiftCommand
    let palette: ShiftPalette
    @State private var filterText = ""
    @FocusState private var filterFocused: Bool

    private struct PanelAction: Identifiable {
        let id: String
        let title: String
        let shortcut: String
        let isPrimary: Bool
        let run: () -> Void
    }

    private var actions: [PanelAction] {
        var list: [PanelAction] = [
            PanelAction(id: "run", title: "Run \"\(command.title)\"", shortcut: "⏎", isPrimary: true) {
                store.execute(command: command)
            },
            PanelAction(id: "copy", title: "Copy Command Title", shortcut: "⌘C", isPrimary: false) {
                NSPasteboard.general.clearContents()
                NSPasteboard.general.setString(command.title, forType: .string)
                store.showCommandActionPanel = false
                store.postBanner("Copied \"\(command.title)\"")
            },
            PanelAction(id: "hud_opacity", title: "Cycle In-Game HUD Opacity (\(Int(round(store.activeHUDOpacity * 100)))%)", shortcut: "HUD", isPrimary: false) {
                store.cycleActiveHUDOpacity()
                store.showCommandActionPanel = false
            },
            PanelAction(id: "voice", title: "Trigger Glide Voice PTT", shortcut: "PTT", isPrimary: false) {
                store.showCommandActionPanel = false
                store.toggleVoiceListening()
            }
        ]
        if (store.commandFrecency[command.id]?.count ?? 0) > 0 {
            list.append(PanelAction(id: "reset_rank", title: "Reset Frecency Ranking", shortcut: "CLR", isPrimary: false) {
                store.resetCommandFrecency(id: command.id)
                store.showCommandActionPanel = false
            })
        }
        let q = filterText.trimmingCharacters(in: .whitespacesAndNewlines).lowercased()
        guard !q.isEmpty else { return list }
        return list.filter { $0.title.lowercased().contains(q) }
    }

    var body: some View {
        VStack(alignment: .leading, spacing: 0) {
            HStack(spacing: 8) {
                Image(systemName: "magnifyingglass")
                    .font(.system(size: 11, weight: .semibold))
                    .foregroundStyle(palette.mutedText)
                TextField("Search for actions…", text: $filterText)
                    .textFieldStyle(.plain)
                    .font(ShiftTypography.mono(12))
                    .foregroundStyle(palette.primaryText)
                    .focused($filterFocused)
                    .onSubmit {
                        actions.first?.run()
                    }
                Text("Esc")
                    .font(ShiftTypography.mono(10, weight: .semibold))
                    .foregroundStyle(palette.mutedText)
            }
            .padding(.horizontal, 11)
            .padding(.vertical, 8)

            Rectangle().fill(palette.divider).frame(height: 1)

            VStack(alignment: .leading, spacing: 2) {
                ForEach(actions) { action in
                    Button(action: action.run) {
                        HStack(spacing: 8) {
                            Text(action.title)
                                .font(.system(size: 12.5, weight: action.isPrimary ? .semibold : .regular))
                                .foregroundStyle(action.isPrimary ? palette.terminalGreen : palette.primaryText)
                                .lineLimit(1)
                            Spacer()
                            Text(action.shortcut)
                                .font(ShiftTypography.mono(10, weight: .semibold))
                                .foregroundStyle(palette.mutedText)
                                .padding(.horizontal, 5)
                                .padding(.vertical, 2)
                                .background(palette.subtleFill, in: .rect(cornerRadius: 4))
                        }
                        .padding(.horizontal, 10)
                        .padding(.vertical, 6.5)
                        .background(action.isPrimary ? palette.terminalGreenFill : Color.clear, in: .rect(cornerRadius: 6))
                    }
                    .buttonStyle(.plain)
                }
            }
            .padding(6)
        }
        .frame(width: 325)
        .background {
            let base = palette.isDark
                ? Color(red: 0.045, green: 0.048, blue: 0.055)
                : Color(red: 0.965, green: 0.961, blue: 0.941)
            RoundedRectangle(cornerRadius: 11, style: .continuous)
                .fill(base)
                .overlay {
                    RoundedRectangle(cornerRadius: 11, style: .continuous)
                        .fill(palette.panelBackground)
                }
        }
        .overlay {
            RoundedRectangle(cornerRadius: 11, style: .continuous)
                .strokeBorder(palette.terminalGreenBorder, lineWidth: 1)
        }
        .shadow(color: .black.opacity(0.45), radius: 18, y: 8)
        .onAppear { filterFocused = true }
    }
}

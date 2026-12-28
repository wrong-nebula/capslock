import SwiftUI

struct WorldsPanelView: View {
    enum Filter: String, CaseIterable, Identifiable {
        case all = "All"
        case library = "Library"
        case favorites = "Favorites ★"
        case dailySeed = "Daily Seed"
        case playableWeb = "Playable Web"
        case steam = "Steam & Mac"
        case enginesVR = "Engines & VR"

        var id: String { rawValue }
    }

    let store: ShiftStore
    @State private var selectedFilter: Filter = .all
    @State private var selectedWebPlatform: WebGamePlatform? = nil
    @State private var heroIndex: Int = 0
    @State private var newURL = ""
    @State private var newTitle = ""
    @State private var showPinBar = false
    @Namespace private var filterNamespace
    @Environment(\.accessibilityReduceMotion) private var reduceMotion

    private var palette: ShiftPalette { store.palette }

    private var activeHeroPick: WorldRecommendation? {
        guard !store.recommendedWorlds.isEmpty else { return nil }
        let safeIdx = min(heroIndex, store.recommendedWorlds.count - 1)
        return store.recommendedWorlds[safeIdx]
    }

    private var gridColumns: [GridItem] {
        let count = store.compactGridMode ? 4 : 3
        return Array(repeating: GridItem(.flexible(), spacing: 14), count: count)
    }

    private var webPlatformsForChips: [WebGamePlatform] {
        [.cloud, .meshy, .itch, .clay, .spawn, .opengame, .astrocade, .remix, .rosebud, .spline, .spatial, .hfSpaces]
    }

    private var filteredWebEntries: [PlayableWebEntry] {
        let base: [PlayableWebEntry]
        switch selectedFilter {
        case .all, .playableWeb:
            if let plat = selectedWebPlatform {
                base = store.playableWebEntries.filter { $0.platform == plat }
            } else {
                base = store.playableWebEntries
            }
        case .favorites:
            let known = Set(store.playableWebEntries.map(\.id))
            base = (store.playableWebEntries + store.catalogGames.filter { !known.contains($0.id) })
                .filter { store.isFavorite($0.id) }
        case .dailySeed:
            base = store.playableWebEntries.filter(\.hasDailySeed)
        case .library, .steam, .enginesVR:
            base = []
        }
        return sortWebEntries(base)
    }

    private var filteredLocalExperiences: [ExperienceItem] {
        let localAndNative = store.experiences.filter { $0.surface != .spawn || $0.isLocalDiscovery }
        let base: [ExperienceItem]
        switch selectedFilter {
        case .all:
            base = localAndNative
        case .favorites:
            base = (localAndNative + store.steamLibraryItems).filter { store.isFavorite($0.id) }
        case .steam:
            base = localAndNative.filter { $0.surface == .steam }
        case .enginesVR:
            base = localAndNative.filter {
                $0.surface == .unreal || $0.surface == .unity || $0.surface == .godot || $0.surface == .vr
            }
        default:
            base = []
        }
        return sortLocalExperiences(base)
    }

    /// Steam games the player owns but has not installed. The list arrives most recently played first.
    private var uninstalledSteamGames: [ExperienceItem] {
        guard selectedFilter == .steam else { return [] }
        return store.librarySort == .alphabetical ? sortLocalExperiences(store.steamLibraryItems) : store.steamLibraryItems
    }

    var body: some View {
        VStack(alignment: .leading, spacing: 0) {
            // Top Launcher Bar — Decluttered 6 Primary Filters + Sort + Density + Pin + Refresh
            HStack(spacing: 8) {
                HStack(spacing: 3) {
                    ForEach(Filter.allCases) { f in
                        filterChip(f)
                    }
                }
                .padding(3)
                .background(palette.subtleFill, in: .rect(cornerRadius: 8))
                .overlay {
                    RoundedRectangle(cornerRadius: 8).strokeBorder(palette.cardBorder, lineWidth: 1)
                }

                Spacer(minLength: 6)

                // Sort Picker
                Menu {
                    ForEach(LibrarySortOrder.allCases) { order in
                        Button(order.rawValue) {
                            store.librarySort = order
                        }
                    }
                } label: {
                    HStack(spacing: 4) {
                        Image(systemName: "arrow.up.arrow.down")
                            .font(.system(size: 10, weight: .semibold))
                        Text(store.librarySort.rawValue)
                            .font(ShiftTypography.mono(10.5, weight: .semibold))
                    }
                    .foregroundStyle(palette.primaryText)
                    .padding(.horizontal, 8.5)
                    .padding(.vertical, 5.5)
                    .background(palette.elevatedControlFill, in: .rect(cornerRadius: 7))
                    .overlay {
                        RoundedRectangle(cornerRadius: 7).strokeBorder(palette.elevatedControlBorder, lineWidth: 1)
                    }
                }
                .menuStyle(.borderlessButton)
                .fixedSize()

                // 3-Col vs 4-Col Density Switcher
                Button {
                    withAnimation(.easeOut(duration: 0.16)) {
                        store.compactGridMode.toggle()
                    }
                } label: {
                    Image(systemName: store.compactGridMode ? "square.grid.3x3.fill" : "square.grid.2x2.fill")
                        .font(.system(size: 11.5, weight: .semibold))
                        .foregroundStyle(palette.primaryText)
                        .frame(width: 28, height: 26)
                        .background(palette.elevatedControlFill, in: .rect(cornerRadius: 7))
                        .overlay {
                            RoundedRectangle(cornerRadius: 7).strokeBorder(palette.elevatedControlBorder, lineWidth: 1)
                        }
                }
                .buttonStyle(.plain)
                .help(store.compactGridMode ? "Switch to Cinematic 3-Column Grid" : "Switch to Compact 4-Column Shelf")

                // Collapsible + Pin URL toggle (saves vertical space until needed)
                Button {
                    withAnimation(.easeOut(duration: 0.16)) {
                        showPinBar.toggle()
                    }
                } label: {
                    HStack(spacing: 4) {
                        Image(systemName: showPinBar ? "xmark" : "plus")
                            .font(.system(size: 10, weight: .bold))
                        Text("Pin")
                            .font(ShiftTypography.mono(10.5, weight: .semibold))
                    }
                    .foregroundStyle(showPinBar ? palette.terminalGreen : palette.primaryText)
                    .padding(.horizontal, 8.5)
                    .padding(.vertical, 5.5)
                    .background(showPinBar ? palette.terminalGreenFill : palette.elevatedControlFill, in: .rect(cornerRadius: 7))
                    .overlay {
                        RoundedRectangle(cornerRadius: 7)
                            .strokeBorder(showPinBar ? palette.terminalGreenBorder : palette.elevatedControlBorder, lineWidth: 1)
                    }
                }
                .buttonStyle(.plain)
                .help("Pin any playable web game URL")

                Button {
                    store.refreshSystemDiscovery(forceDiskScan: true)
                    store.refreshPlayableDiscoveryFeeds()
                    store.recomputeRecommendations()
                } label: {
                    Image(systemName: "arrow.clockwise")
                        .font(.system(size: 11, weight: .semibold))
                        .foregroundStyle(palette.secondaryText)
                        .frame(width: 26, height: 26)
                        .background(palette.elevatedControlFill, in: .rect(cornerRadius: 7))
                        .overlay {
                            RoundedRectangle(cornerRadius: 7).strokeBorder(palette.elevatedControlBorder, lineWidth: 1)
                        }
                }
                .buttonStyle(.plain)
                .help("Refresh Library & Feeds")
            }
            .padding(.horizontal, 18)
            .padding(.vertical, 10)
            .background(palette.footerBackground)

            Rectangle().fill(palette.divider).frame(height: 1)

            // Inline Collapsible + Pin Game Bar
            if showPinBar {
                HStack(spacing: 8) {
                    Text("+ PIN WORLD")
                        .font(ShiftTypography.mono(10.5, weight: .bold))
                        .foregroundStyle(palette.terminalGreen)

                    TextField("Paste meshy.land / clay.now / spawn.co / opengame.io / itch URL...", text: $newURL)
                        .textFieldStyle(.plain)
                        .font(ShiftTypography.mono(11.5))
                        .foregroundStyle(palette.primaryText)
                        .padding(.horizontal, 10)
                        .padding(.vertical, 6)
                        .background(palette.cardFill, in: .rect(cornerRadius: 7))
                        .overlay {
                            RoundedRectangle(cornerRadius: 7).strokeBorder(palette.cardBorder, lineWidth: 1)
                        }
                        .onSubmit(pinURL)

                    TextField("Title (optional)", text: $newTitle)
                        .textFieldStyle(.plain)
                        .font(ShiftTypography.mono(11.5))
                        .foregroundStyle(palette.primaryText)
                        .frame(width: 145)
                        .padding(.horizontal, 10)
                        .padding(.vertical, 6)
                        .background(palette.cardFill, in: .rect(cornerRadius: 7))
                        .overlay {
                            RoundedRectangle(cornerRadius: 7).strokeBorder(palette.cardBorder, lineWidth: 1)
                        }
                        .onSubmit(pinURL)

                    Button("Add ⏎", action: pinURL)
                        .buttonStyle(ShiftPrimaryButtonStyle(palette: palette, compact: true))
                        .disabled(newURL.trimmingCharacters(in: .whitespacesAndNewlines).isEmpty)
                }
                .padding(.horizontal, 18)
                .padding(.vertical, 8)
                .background(palette.inspectorBackground)

                Rectangle().fill(palette.divider).frame(height: 1)
            }

            // Main Editorial Game Launcher Canvas (with Big-Picture ScrollViewReader focus)
            ScrollViewReader { scrollProxy in
                ScrollView {
                    VStack(alignment: .leading, spacing: 24) {
                        if selectedFilter == .library {
                            GameLibraryView(store: store, columns: gridColumns)
                        }

                        // =====================================================
                        // 0. CONTINUE PLAYING & LIVE RUNNING GAMES SHELF
                        // =====================================================
                        if selectedFilter == .all && !store.continuePlayingTargets.isEmpty {
                            VStack(alignment: .leading, spacing: 10) {
                                HStack {
                                    HStack(spacing: 6) {
                                        Circle()
                                            .fill(store.runningGameIDs.isEmpty ? palette.mutedText : palette.terminalGreen)
                                            .frame(width: 7, height: 7)
                                        Text(store.runningGameIDs.isEmpty ? "CONTINUE PLAYING" : "NOW PLAYING & RECENT")
                                            .font(ShiftTypography.mono(10.5, weight: .bold))
                                            .tracking(0.9)
                                            .foregroundStyle(store.runningGameIDs.isEmpty ? palette.mutedText : palette.terminalGreen)
                                    }
                                    Spacer()
                                    Text("↑↓←→ Navigate · ⏎ Play · Space Details · F ★")
                                        .font(ShiftTypography.mono(10))
                                        .foregroundStyle(palette.mutedText)
                                }

                                ScrollView(.horizontal) {
                                    HStack(spacing: 12) {
                                        ForEach(store.continuePlayingTargets) { target in
                                            continuePlayingCard(target)
                                        }
                                    }
                                    .padding(.vertical, 2)
                                }
                                .scrollIndicators(.hidden)
                            }
                        }

                        // =====================================================
                        // 1. EDITORIAL CINEMATIC HERO SHOWCASE (FOR YOU)
                        // =====================================================
                        if selectedFilter == .all || selectedFilter == .dailySeed || selectedFilter == .playableWeb {
                            VStack(alignment: .leading, spacing: 11) {
                                HStack(spacing: 8) {
                                    Text("FOR YOU")
                                        .font(ShiftTypography.mono(10.5, weight: .bold))
                                        .tracking(1.0)
                                        .foregroundStyle(palette.terminalGreen)

                                    ScrollView(.horizontal) {
                                        HStack(spacing: 5) {
                                            ForEach(RecommendationMood.allCases) { mood in
                                                moodChip(mood)
                                            }
                                        }
                                    }
                                    .scrollIndicators(.hidden)

                                    Text("\(store.playableWebEntries.count + store.experiences.count) titles · \(store.favoriteCount) ★")
                                        .font(ShiftTypography.mono(10))
                                        .foregroundStyle(palette.mutedText)
                                        .monospacedDigit()
                                }

                                if let hero = activeHeroPick {
                                    PlayHeroBannerCard(
                                        store: store,
                                        hero: hero,
                                        heroIndex: $heroIndex
                                    )
                                }
                            }
                        }

                        // =====================================================
                        // 2. INSTALLED & LOCAL RAIL (STEAM · MACOS · UE5 · VR)
                        // =====================================================
                        if selectedFilter == .all && !filteredLocalExperiences.isEmpty {
                            VStack(alignment: .leading, spacing: 10) {
                                HStack {
                                    Text("LOCAL & INSTALLED · STEAM · MACOS · UE5 · VR")
                                        .font(ShiftTypography.mono(10.5, weight: .bold))
                                        .tracking(0.9)
                                        .foregroundStyle(palette.mutedText)
                                    Spacer()
                                    ForEach(store.topTasteAffinities.prefix(3), id: \.self) { tag in
                                        Text(tag)
                                            .font(ShiftTypography.mono(9.5, weight: .medium))
                                            .foregroundStyle(palette.terminalGreen)
                                            .padding(.horizontal, 6.5)
                                            .padding(.vertical, 2.5)
                                            .background(palette.terminalGreenFill, in: .rect(cornerRadius: 5))
                                    }
                                }

                                ScrollView(.horizontal) {
                                    HStack(spacing: 14) {
                                        ForEach(filteredLocalExperiences) { exp in
                                            PlayRailTileView(store: store, exp: exp)
                                        }
                                    }
                                    .padding(.vertical, 3)
                                    .padding(.trailing, 20)
                                }
                                .scrollIndicators(.hidden)
                                .mask {
                                    HStack(spacing: 0) {
                                        Color.black
                                        LinearGradient(
                                            colors: [.black, .clear],
                                            startPoint: .leading,
                                            endPoint: .trailing
                                        )
                                        .frame(width: 28)
                                    }
                                }
                            }
                        }

                        // =====================================================
                        // 3. PLAYABLE WEB — FULL-BLEED EDITORIAL COVER GRID
                        // =====================================================
                        if selectedFilter == .all || selectedFilter == .playableWeb || selectedFilter == .dailySeed || (selectedFilter == .favorites && !filteredWebEntries.isEmpty) {
                            VStack(alignment: .leading, spacing: 11) {
                                HStack(spacing: 8) {
                                    Text("PLAYABLE WEB")
                                        .font(ShiftTypography.mono(10.5, weight: .bold))
                                        .tracking(0.9)
                                        .foregroundStyle(palette.mutedText)

                                    if selectedFilter == .all || selectedFilter == .playableWeb {
                                        ScrollView(.horizontal) {
                                            HStack(spacing: 4.5) {
                                                platformSubChip(title: "All", platform: nil)
                                                ForEach(webPlatformsForChips) { plat in
                                                    platformSubChip(title: plat.displayName, platform: plat)
                                                }
                                            }
                                        }
                                        .scrollIndicators(.hidden)
                                    } else {
                                        Spacer()
                                    }

                                    Button(store.webAppModeEnabled ? "App Mode ●" : "Tab Mode") {
                                        store.setWebAppModeEnabled(!store.webAppModeEnabled)
                                    }
                                    .buttonStyle(.plain)
                                    .font(ShiftTypography.mono(10, weight: .semibold))
                                    .foregroundStyle(store.webAppModeEnabled ? palette.terminalGreen : palette.mutedText)
                                    .padding(.horizontal, 7.5)
                                    .padding(.vertical, 3.5)
                                    .background(store.webAppModeEnabled ? palette.terminalGreenFill : palette.subtleFill, in: .rect(cornerRadius: 5))
                                }

                                LazyVGrid(columns: gridColumns, spacing: 14) {
                                    ForEach(filteredWebEntries) { entry in
                                        PlayWebCoverTileView(store: store, entry: entry)
                                            .id(entry.id)
                                    }
                                }
                            }
                        }

                        // =====================================================
                        // 4. FILTERED LIBRARY GRID (FAVORITES / STEAM / ENGINES & VR)
                        // =====================================================
                        if selectedFilter != .all && selectedFilter != .library && !filteredLocalExperiences.isEmpty {
                            VStack(alignment: .leading, spacing: 11) {
                                Text("LIBRARY · \(selectedFilter.rawValue.uppercased())")
                                    .font(ShiftTypography.mono(10.5, weight: .bold))
                                    .tracking(0.9)
                                    .foregroundStyle(palette.mutedText)

                                LazyVGrid(columns: gridColumns, spacing: 14) {
                                    ForEach(filteredLocalExperiences) { exp in
                                        PlayLocalCoverTileView(store: store, exp: exp)
                                            .id(exp.id)
                                    }
                                }
                            }
                        }

                        if !uninstalledSteamGames.isEmpty {
                            VStack(alignment: .leading, spacing: 11) {
                                Text("IN YOUR STEAM LIBRARY · \(uninstalledSteamGames.count) NOT INSTALLED")
                                    .font(ShiftTypography.mono(10.5, weight: .bold))
                                    .tracking(0.9)
                                    .foregroundStyle(palette.mutedText)

                                LazyVGrid(columns: gridColumns, spacing: 14) {
                                    ForEach(uninstalledSteamGames) { exp in
                                        PlayLocalCoverTileView(store: store, exp: exp)
                                            .id(exp.id)
                                    }
                                }
                            }
                        }

                        if selectedFilter == .favorites && filteredWebEntries.isEmpty && filteredLocalExperiences.isEmpty {
                            VStack(spacing: 8) {
                                Image(systemName: "star")
                                    .font(.system(size: 26))
                                    .foregroundStyle(palette.mutedText)
                                Text("No Favorites Yet")
                                    .font(.system(size: 14.5, weight: .semibold))
                                    .foregroundStyle(palette.primaryText)
                                Text("Hover any cover card and hit ★ (or press F) to pin favorites here.")
                                    .font(.system(size: 12.5))
                                    .foregroundStyle(palette.secondaryText)
                            }
                            .frame(maxWidth: .infinity)
                            .padding(.vertical, 48)
                        }
                    }
                    .padding(.horizontal, 18)
                    .padding(.vertical, 16)
                }
                .scrollIndicators(.hidden)
                .onAppear {
                    store.isBrowsingLibrary = selectedFilter == .library
                    syncOrderedPlayIDs()
                }
                .onDisappear { store.isBrowsingLibrary = false }
                .onChange(of: selectedFilter) { _, filter in
                    store.isBrowsingLibrary = filter == .library
                    syncOrderedPlayIDs()
                }
                .onChange(of: store.catalogQuery) { _, _ in
                    syncOrderedPlayIDs()
                    store.focusedPlayItemID = store.catalogQuery.isEmpty ? nil : store.orderedPlayItemIDs.first
                    store.catalogSearchChanged()
                }
                .onChange(of: store.catalogTag) { _, _ in syncOrderedPlayIDs() }
                .onChange(of: store.catalogGames.count) { _, _ in syncOrderedPlayIDs() }
                .onChange(of: selectedWebPlatform) { _, _ in syncOrderedPlayIDs() }
                .onChange(of: store.librarySort) { _, _ in syncOrderedPlayIDs() }
                .onChange(of: store.playableWebEntries.count) { _, _ in syncOrderedPlayIDs() }
                .onChange(of: store.experiences.count) { _, _ in syncOrderedPlayIDs() }
                .onChange(of: store.steamLibraryItems.count) { _, _ in syncOrderedPlayIDs() }
                .onChange(of: store.focusedPlayItemID) { _, newID in
                    // Instant keyboard/gamepad grid scroll — zero lag on high-frequency D-pad / arrow nav
                    if let newID {
                        scrollProxy.scrollTo(newID, anchor: .center)
                    }
                }
            }
        }
    }

    // MARK: - Continue Playing & Running Card

    private func continuePlayingCard(_ target: GameDetailTarget) -> some View {
        let isRunning = store.isGameRunning(target.id)
        let st = store.stats(for: target.id)
        return HStack(spacing: 10) {
            WorldArtworkBannerView(
                style: target.artworkStyle,
                palette: palette,
                isHovered: false,
                artworkName: target.artworkName,
                localImagePath: target.localImagePath,
                remoteImageURL: target.remoteImageURL,
                pageURLForOG: target.pageURLForOG,
                customCoverURL: st.customCoverURL,
                appIconPath: target.localFilePath
            )
            .frame(width: 68, height: 50)
            .clipShape(.rect(cornerRadius: 8))
            .overlay {
                RoundedRectangle(cornerRadius: 8).strokeBorder(Color.white.opacity(0.10), lineWidth: 0.75)
            }

            VStack(alignment: .leading, spacing: 2.5) {
                HStack(spacing: 5) {
                    if isRunning {
                        Text("RUNNING ●")
                            .font(ShiftTypography.mono(9, weight: .bold))
                            .foregroundStyle(palette.terminalGreen)
                    } else if let played = st.lastPlayedLabel {
                        Text(played.uppercased())
                            .font(ShiftTypography.mono(9, weight: .semibold))
                            .foregroundStyle(palette.mutedText)
                    }
                    if st.playMinutes >= 1 {
                        Text("· \(st.playtimeLabel)")
                            .font(ShiftTypography.mono(9, weight: .semibold))
                            .foregroundStyle(palette.secondaryText)
                    }
                }
                Text(target.title)
                    .font(.system(size: 13, weight: .bold))
                    .foregroundStyle(palette.primaryText)
                    .lineLimit(1)
            }
            .frame(maxWidth: 145, alignment: .leading)

            Button(isRunning ? "Focus" : "▶") {
                store.focusOrLaunchGame(target)
            }
            .buttonStyle(ShiftPrimaryButtonStyle(palette: palette, compact: true))

            if isRunning {
                Button("×") {
                    store.quitRunningGame(target.id, title: target.title)
                }
                .buttonStyle(ShiftSecondaryButtonStyle(palette: palette, compact: true))
                .help("End session & save playtime")
            }
        }
        .padding(8)
        .background(isRunning ? palette.terminalGreenFill : palette.cardFill, in: .rect(cornerRadius: 11))
        .overlay {
            RoundedRectangle(cornerRadius: 11)
                .strokeBorder(isRunning ? palette.terminalGreenBorder : palette.cardBorder, lineWidth: 1)
        }
        .shadow(color: .black.opacity(0.14), radius: 6, y: 3)
        .onTapGesture {
            store.selectedGameDetail = target
            store.refreshCaptures(for: target)
        }
    }

    private func platformSubChip(title: String, platform: WebGamePlatform?) -> some View {
        let active = selectedWebPlatform == platform
        return Button(title) {
            selectedWebPlatform = platform
        }
        .buttonStyle(.plain)
        .font(ShiftTypography.mono(10, weight: active ? .bold : .medium))
        .padding(.horizontal, 8)
        .padding(.vertical, 3.5)
        .background(active ? palette.terminalGreenFill : palette.subtleFill, in: .rect(cornerRadius: 5))
        .overlay {
            RoundedRectangle(cornerRadius: 5)
                .strokeBorder(active ? palette.terminalGreenBorder : palette.cardBorder, lineWidth: 0.9)
        }
        .foregroundStyle(active ? palette.terminalGreen : palette.secondaryText)
    }

    // MARK: - Focus & Sorting Helpers

    private func syncOrderedPlayIDs() {
        if selectedFilter == .library {
            let ids = store.visibleCatalogGames.map(\.id)
            store.orderedPlayItemIDs = ids
            if let current = store.focusedPlayItemID, !ids.contains(current) {
                store.focusedPlayItemID = ids.first
            }
            return
        }
        var ids: [String] = []
        ids.append(contentsOf: filteredWebEntries.map(\.id))
        if selectedFilter != .all {
            ids.append(contentsOf: filteredLocalExperiences.map(\.id))
            ids.append(contentsOf: uninstalledSteamGames.map(\.id))
        }
        store.orderedPlayItemIDs = ids
        if let cur = store.focusedPlayItemID, !ids.contains(cur) {
            store.focusedPlayItemID = ids.first
        }
    }

    private func sortWebEntries(_ entries: [PlayableWebEntry]) -> [PlayableWebEntry] {
        switch store.librarySort {
        case .smart:
            return entries
        case .recent:
            return entries.sorted {
                (store.stats(for: $0.id).lastPlayedAt ?? .distantPast) > (store.stats(for: $1.id).lastPlayedAt ?? .distantPast)
            }
        case .favorites:
            return entries.sorted {
                (store.isFavorite($0.id) ? 1 : 0) > (store.isFavorite($1.id) ? 1 : 0)
            }
        case .quick:
            return entries.sorted { $0.sessionMinutes < $1.sessionMinutes }
        case .juice:
            return entries.sorted { $0.juiceScore > $1.juiceScore }
        case .alphabetical:
            return entries.sorted { $0.title.localizedCaseInsensitiveCompare($1.title) == .orderedAscending }
        }
    }

    private func sortLocalExperiences(_ items: [ExperienceItem]) -> [ExperienceItem] {
        switch store.librarySort {
        case .recent:
            return items.sorted {
                (store.stats(for: $0.id).lastPlayedAt ?? .distantPast) > (store.stats(for: $1.id).lastPlayedAt ?? .distantPast)
            }
        case .favorites:
            return items.sorted {
                (store.isFavorite($0.id) ? 1 : 0) > (store.isFavorite($1.id) ? 1 : 0)
            }
        case .alphabetical:
            return items.sorted { $0.title.localizedCaseInsensitiveCompare($1.title) == .orderedAscending }
        default:
            return items.sorted { lhs, rhs in
                let ls = store.stats(for: lhs.id)
                let rs = store.stats(for: rhs.id)
                if ls.isFavorite != rs.isFavorite { return ls.isFavorite }
                if let ld = ls.lastPlayedAt, let rd = rs.lastPlayedAt { return ld > rd }
                if ls.lastPlayedAt != nil { return true }
                if rs.lastPlayedAt != nil { return false }
                return lhs.isLocalDiscovery && !rhs.isLocalDiscovery
            }
        }
    }

    private func moodChip(_ mood: RecommendationMood) -> some View {
        let isActive = store.selectedMood == mood
        return Button {
            store.setRecommendationMood(mood)
            heroIndex = 0
        } label: {
            HStack(spacing: 4) {
                Image(systemName: mood.systemImage)
                    .font(.system(size: 9.5, weight: .semibold))
                Text(mood.label)
                    .font(ShiftTypography.mono(10.5, weight: isActive ? .bold : .medium))
            }
            .padding(.horizontal, 8)
            .padding(.vertical, 3.5)
            .background(isActive ? palette.terminalGreenFill : palette.subtleFill, in: .rect(cornerRadius: 6))
            .overlay {
                RoundedRectangle(cornerRadius: 6)
                    .strokeBorder(isActive ? palette.terminalGreenBorder : palette.cardBorder, lineWidth: 0.9)
            }
            .foregroundStyle(isActive ? palette.terminalGreen : palette.secondaryText)
        }
        .buttonStyle(.plain)
    }

    private func filterChip(_ f: Filter) -> some View {
        let isActive = selectedFilter == f
        return Button {
            withAnimation(ShiftMotion.segment(reduceMotion: reduceMotion)) {
                selectedFilter = f
                if f != .playableWeb && f != .all {
                    selectedWebPlatform = nil
                }
            }
        } label: {
            Text(f.rawValue)
                .font(ShiftTypography.mono(10.5, weight: isActive ? .bold : .medium))
                .padding(.horizontal, 9)
                .padding(.vertical, 4.5)
                .background {
                    if isActive {
                        RoundedRectangle(cornerRadius: 6)
                            .fill(palette.elevatedControlFill)
                            .overlay {
                                RoundedRectangle(cornerRadius: 6)
                                    .strokeBorder(palette.terminalGreenBorder, lineWidth: 1)
                            }
                            .matchedGeometryEffect(id: "play-filter-pill", in: filterNamespace)
                    }
                }
                .foregroundStyle(isActive ? palette.terminalGreen : palette.secondaryText)
        }
        .buttonStyle(.plain)
    }

    private func pinURL() {
        store.pinPlayableWebURL(title: newTitle, urlString: newURL, platformOverride: nil)
        newURL = ""
        newTitle = ""
        showPinBar = false
    }
}

// MARK: - Isolated Per-Card Subviews (Hovering one card never re-renders or re-sorts the Play grid)

@MainActor
private enum PlayTileChrome {
    static func runningBadge(palette: ShiftPalette) -> some View {
        HStack(spacing: 4) {
            Circle().fill(palette.terminalGreenInk).frame(width: 5.5, height: 5.5)
            Text("RUNNING")
                .font(ShiftTypography.mono(9, weight: .bold))
                .foregroundStyle(palette.terminalGreenInk)
        }
        .padding(.horizontal, 6.5)
        .padding(.vertical, 2.5)
        .background(palette.terminalGreen, in: .rect(cornerRadius: 5))
    }

    static func glassPill(_ text: String) -> some View {
        Text(text)
            .font(ShiftTypography.mono(10.5, weight: .semibold))
            .foregroundStyle(.white.opacity(0.92))
            .padding(.horizontal, 9)
            .padding(.vertical, 3.5)
            .background(.black.opacity(0.52), in: .rect(cornerRadius: 6))
            .overlay {
                RoundedRectangle(cornerRadius: 6).strokeBorder(.white.opacity(0.14), lineWidth: 0.75)
            }
            .lineLimit(1)
    }

    static func glassTag(_ text: String) -> some View {
        Text(text)
            .font(ShiftTypography.mono(9, weight: .bold))
            .foregroundStyle(.white.opacity(0.94))
            .padding(.horizontal, 6.5)
            .padding(.vertical, 2.5)
            .background(.black.opacity(0.58), in: .rect(cornerRadius: 5))
            .overlay {
                RoundedRectangle(cornerRadius: 5).strokeBorder(.white.opacity(0.14), lineWidth: 0.6)
            }
    }

    static func glassAccentTag(_ text: String, palette: ShiftPalette) -> some View {
        Text(text)
            .font(ShiftTypography.mono(9.5, weight: .bold))
            .foregroundStyle(palette.terminalGreen)
            .padding(.horizontal, 6.5)
            .padding(.vertical, 2.5)
            .background(.black.opacity(0.62), in: .rect(cornerRadius: 5))
            .overlay {
                RoundedRectangle(cornerRadius: 5).strokeBorder(palette.terminalGreenBorder, lineWidth: 0.7)
            }
    }

    static func quickStarButton(store: ShiftStore, palette: ShiftPalette, gameID: String, title: String, isFavorite: Bool) -> some View {
        Button {
            store.toggleFavorite(gameID, title: title)
        } label: {
            Image(systemName: isFavorite ? "star.fill" : "star")
                .font(.system(size: 10, weight: .bold))
                .foregroundStyle(isFavorite ? palette.terminalGreen : .white)
                .frame(width: 24, height: 22)
                .background(.black.opacity(0.62), in: .capsule)
                .overlay {
                    Capsule().strokeBorder(.white.opacity(0.18), lineWidth: 0.75)
                }
        }
        .buttonStyle(.plain)
        .help(isFavorite ? "Remove Favorite" : "Add to Favorites")
    }

    static func quickPlayPill(palette: ShiftPalette, installs: Bool = false, action: @escaping () -> Void) -> some View {
        Button(action: action) {
            HStack(spacing: 4) {
                Image(systemName: installs ? "arrow.down" : "play.fill").font(.system(size: 8.5, weight: .bold))
                Text(installs ? "INSTALL" : "PLAY").font(ShiftTypography.mono(9.5, weight: .bold))
            }
            .foregroundStyle(palette.terminalGreenInk)
            .padding(.horizontal, 8.5)
            .padding(.vertical, 4)
            .background(palette.terminalGreen, in: .capsule)
            .shadow(color: palette.terminalGreen.opacity(0.35), radius: 6, y: 2)
        }
        .buttonStyle(.plain)
    }
}

private struct PlayHeroBannerCard: View {
    let store: ShiftStore
    let hero: WorldRecommendation
    @Binding var heroIndex: Int
    @State private var isHovered = false

    private var palette: ShiftPalette { store.palette }

    var body: some View {
        let st = store.stats(for: hero.id)
        ZStack {
            WorldArtworkBannerView(
                style: hero.artworkStyle,
                palette: palette,
                isHovered: isHovered,
                artworkName: hero.artworkName,
                localImagePath: hero.localImagePath,
                remoteImageURL: hero.remoteImageURL,
                pageURLForOG: hero.pageURLForOG,
                customCoverURL: st.customCoverURL,
                appIconPath: hero.localExperience?.filePath
            )
            .frame(height: 248)

            LinearGradient(
                stops: [
                    .init(color: Color.black.opacity(0.88), location: 0.00),
                    .init(color: Color.black.opacity(0.62), location: 0.42),
                    .init(color: Color.black.opacity(0.18), location: 0.74),
                    .init(color: Color.black.opacity(0.06), location: 1.00)
                ],
                startPoint: .leading,
                endPoint: .trailing
            )

            VStack(alignment: .leading, spacing: 0) {
                HStack(spacing: 7) {
                    Text("\(hero.matchPercent)% MATCH")
                        .font(ShiftTypography.mono(10, weight: .bold))
                        .foregroundStyle(palette.terminalGreenInk)
                        .monospacedDigit()
                        .padding(.horizontal, 8)
                        .padding(.vertical, 3.5)
                        .background(palette.terminalGreen, in: .rect(cornerRadius: 5, style: .continuous))

                    PlayTileChrome.glassPill(hero.primaryReason)

                    Spacer()

                    let displayHost = hero.platformLabel == "127.0.0.1" ? "LOCAL" : hero.platformLabel
                    PlayTileChrome.glassPill("\(displayHost) · ~\(hero.sessionMinutes)m")
                }

                Spacer()

                HStack(alignment: .bottom, spacing: 16) {
                    VStack(alignment: .leading, spacing: 6) {
                        Text(hero.title)
                            .font(.system(size: 26, weight: .bold))
                            .tracking(-0.4)
                            .foregroundStyle(.white)
                            .lineLimit(1)
                            .shadow(color: .black.opacity(0.45), radius: 8, y: 2)

                        Text(hero.subtitle)
                            .font(.system(size: 13))
                            .foregroundStyle(.white.opacity(0.82))
                            .lineSpacing(2)
                            .lineLimit(2)
                            .frame(maxWidth: 440, alignment: .leading)

                        HStack(spacing: 8) {
                            Button {
                                store.launchRecommendation(hero)
                                store.recordGameLaunch(
                                    gameID: hero.id,
                                    title: hero.title,
                                    filePath: hero.localExperience?.filePath,
                                    isWeb: hero.playableEntry != nil
                                )
                            } label: {
                                HStack(spacing: 6) {
                                    Image(systemName: "play.fill").font(.system(size: 10.5, weight: .bold))
                                    Text("PLAY NOW").font(ShiftTypography.mono(12, weight: .bold))
                                }
                            }
                            .buttonStyle(ShiftPrimaryButtonStyle(palette: palette))

                            Button("Details") {
                                if let web = hero.playableEntry {
                                    store.openGameDetail(for: web)
                                } else if let exp = hero.localExperience {
                                    store.openGameDetail(for: exp)
                                }
                            }
                            .buttonStyle(ShiftSecondaryButtonStyle(palette: palette, compact: true))

                            Button {
                                store.toggleFavorite(hero.id, title: hero.title)
                            } label: {
                                Image(systemName: st.isFavorite ? "star.fill" : "star")
                                    .font(.system(size: 11.5, weight: .semibold))
                                    .foregroundStyle(st.isFavorite ? palette.terminalGreen : .white)
                                    .frame(width: 28, height: 28)
                                    .background(.black.opacity(0.50), in: .rect(cornerRadius: 7, style: .continuous))
                                    .overlay {
                                        RoundedRectangle(cornerRadius: 7, style: .continuous)
                                            .strokeBorder(.white.opacity(0.18), lineWidth: 0.75)
                                    }
                            }
                            .buttonStyle(ShiftMicroButtonStyle())
                            .help("Toggle Favorite")

                            Button("▲") { store.boostRecommendation(hero) }
                                .buttonStyle(ShiftSecondaryButtonStyle(palette: palette, compact: true))
                                .help("Boost similar worlds")

                            Button("×") {
                                store.dismissRecommendation(hero)
                                heroIndex = 0
                            }
                            .buttonStyle(ShiftSecondaryButtonStyle(palette: palette, compact: true))
                            .help("Skip & rotate next pick")
                        }
                        .padding(.top, 4)
                    }

                    Spacer()

                    HStack(spacing: 8) {
                        ForEach(Array(store.recommendedWorlds.enumerated()), id: \.element.id) { idx, pick in
                            let selected = idx == min(heroIndex, max(store.recommendedWorlds.count - 1, 0))
                            Button {
                                withAnimation(.easeOut(duration: 0.18)) { heroIndex = idx }
                            } label: {
                                ZStack(alignment: .bottomLeading) {
                                    WorldArtworkBannerView(
                                        style: pick.artworkStyle,
                                        palette: palette,
                                        isHovered: selected,
                                        artworkName: pick.artworkName,
                                        localImagePath: pick.localImagePath,
                                        remoteImageURL: pick.remoteImageURL,
                                        pageURLForOG: pick.pageURLForOG,
                                        customCoverURL: store.stats(for: pick.id).customCoverURL,
                                        appIconPath: pick.localExperience?.filePath
                                    )
                                    .frame(width: 96, height: 58)

                                    VStack(alignment: .leading, spacing: 3) {
                                        Text(pick.title)
                                            .font(.system(size: 9.5, weight: .bold))
                                            .foregroundStyle(.white)
                                            .lineLimit(1)
                                        if selected {
                                            Capsule()
                                                .fill(palette.terminalGreen)
                                                .frame(height: 2)
                                        }
                                    }
                                    .padding(.horizontal, 6)
                                    .padding(.bottom, 5)
                                }
                                .frame(width: 96, height: 58)
                                .clipShape(.rect(cornerRadius: 8, style: .continuous))
                                .overlay {
                                    RoundedRectangle(cornerRadius: 8, style: .continuous)
                                        .strokeBorder(
                                            selected ? palette.terminalGreen : .white.opacity(0.22),
                                            lineWidth: selected ? 1.6 : 0.75
                                        )
                                }
                                .shadow(color: .black.opacity(selected ? 0.45 : 0.2), radius: 8, y: 4)
                                .opacity(selected ? 1.0 : 0.74)
                            }
                            .buttonStyle(ShiftMicroButtonStyle())
                        }
                    }
                }
            }
            .padding(18)
        }
        .frame(height: 248)
        .clipShape(.rect(cornerRadius: 15, style: .continuous))
        .overlay {
            RoundedRectangle(cornerRadius: 15, style: .continuous)
                .strokeBorder(
                    isHovered ? palette.terminalGreen.opacity(0.85) : Color.white.opacity(0.11),
                    lineWidth: isHovered ? 1.4 : 1
                )
        }
        .shadow(color: .black.opacity(0.32), radius: 16, y: 8)
        .onHover { hovering in
            isHovered = hovering
        }
    }
}

private struct PlayRailTileView: View {
    let store: ShiftStore
    let exp: ExperienceItem
    @State private var isHovered = false
    @Environment(\.accessibilityReduceMotion) private var reduceMotion

    private var palette: ShiftPalette { store.palette }

    var body: some View {
        let isFocused = store.focusedPlayItemID == exp.id
        let isRunning = store.isGameRunning(exp.id)
        let st = store.stats(for: exp.id)
        let active = isHovered || isFocused

        ZStack {
            WorldArtworkBannerView(
                style: ShiftStore.artworkStyleFor(surface: exp.surface),
                palette: palette,
                isHovered: active,
                artworkName: exp.artworkName,
                localImagePath: exp.localImagePath,
                remoteImageURL: exp.remoteImageURL,
                customCoverURL: st.customCoverURL,
                appIconPath: exp.filePath
            )
            .frame(width: 232, height: 132)

            VStack(alignment: .leading) {
                HStack(spacing: 5) {
                    if isRunning {
                        PlayTileChrome.runningBadge(palette: palette)
                    } else {
                        PlayTileChrome.glassTag(exp.sourceLabel.uppercased())
                    }

                    Spacer()

                    if active {
                        HStack(spacing: 5) {
                            PlayTileChrome.quickStarButton(store: store, palette: palette, gameID: exp.id, title: exp.title, isFavorite: st.isFavorite)
                            PlayTileChrome.quickPlayPill(palette: palette) {
                                store.launchExperience(exp)
                                store.recordGameLaunch(gameID: exp.id, title: exp.title, filePath: exp.filePath, isWeb: false)
                            }
                        }
                        .transition(.opacity.combined(with: .scale(scale: 0.94)))
                    } else if st.playMinutes >= 1 {
                        PlayTileChrome.glassAccentTag(st.playtimeLabel, palette: palette)
                    } else if st.isFavorite {
                        Image(systemName: "star.fill")
                            .font(.system(size: 10.5))
                            .foregroundStyle(palette.terminalGreen)
                            .shadow(color: .black.opacity(0.6), radius: 3)
                    }
                }

                Spacer()

                VStack(alignment: .leading, spacing: 2) {
                    Text(exp.title)
                        .font(.system(size: 14, weight: .bold))
                        .foregroundStyle(.white)
                        .lineLimit(1)
                    HStack(spacing: 5) {
                        Text(st.collection ?? exp.badge)
                            .font(ShiftTypography.mono(10))
                            .foregroundStyle(.white.opacity(0.78))
                            .lineLimit(1)
                        if let played = st.lastPlayedLabel {
                            Text("· \(played)")
                                .font(ShiftTypography.mono(10, weight: .semibold))
                                .foregroundStyle(palette.terminalGreen)
                        }
                    }
                }
            }
            .padding(11)
        }
        .frame(width: 232, height: 132)
        .clipShape(.rect(cornerRadius: 12))
        .overlay {
            RoundedRectangle(cornerRadius: 12)
                .strokeBorder(
                    active ? palette.terminalGreen : Color.white.opacity(0.10),
                    lineWidth: isFocused ? 2.0 : (isHovered ? 1.4 : 0.9)
                )
        }
        .shadow(color: .black.opacity(active ? 0.36 : 0.18), radius: active ? 12 : 6, y: active ? 6 : 3)
        .offset(y: (isHovered && !reduceMotion) ? -1.5 : 0)
        .contentShape(.rect(cornerRadius: 12))
        .onTapGesture {
            store.focusedPlayItemID = exp.id
            withAnimation(ShiftMotion.drawer(reduceMotion: reduceMotion)) {
                store.openGameDetail(for: exp)
            }
        }
        .animation(ShiftMotion.hoverCurve(reduceMotion: reduceMotion), value: isHovered)
        .onHover { hovering in
            isHovered = hovering
        }
    }
}

struct PlayWebCoverTileView: View {
    let store: ShiftStore
    let entry: PlayableWebEntry
    @State private var isHovered = false
    @Environment(\.accessibilityReduceMotion) private var reduceMotion

    private var palette: ShiftPalette { store.palette }

    var body: some View {
        let isFocused = store.focusedPlayItemID == entry.id
        let isRunning = store.isGameRunning(entry.id)
        let st = store.stats(for: entry.id)
        let cardHeight: CGFloat = store.compactGridMode ? 138 : 172
        let active = isHovered || isFocused

        ZStack {
            WorldArtworkBannerView(
                style: ShiftStore.artworkStyleFor(platform: entry.platform),
                palette: palette,
                isHovered: active,
                artworkName: entry.artworkName,
                remoteImageURL: entry.thumbnailURL,
                pageURLForOG: entry.urlString,
                customCoverURL: st.customCoverURL
            )
            .frame(height: cardHeight)

            VStack(alignment: .leading) {
                HStack(spacing: 5) {
                    if isRunning {
                        PlayTileChrome.runningBadge(palette: palette)
                    } else {
                        PlayTileChrome.glassTag(entry.platform.displayName.uppercased())
                    }

                    if entry.hasDailySeed && entry.catalogSlug == nil && !store.compactGridMode {
                        Text("★ SEED")
                            .font(ShiftTypography.mono(9, weight: .bold))
                            .foregroundStyle(palette.terminalGreenInk)
                            .padding(.horizontal, 5.5)
                            .padding(.vertical, 2)
                            .background(palette.terminalGreen, in: .rect(cornerRadius: 4))
                    }

                    Spacer()

                    if active {
                        HStack(spacing: 5) {
                            PlayTileChrome.quickStarButton(store: store, palette: palette, gameID: entry.id, title: entry.title, isFavorite: st.isFavorite)
                            PlayTileChrome.quickPlayPill(palette: palette) {
                                store.launchPlayableWeb(entry)
                                store.recordGameLaunch(gameID: entry.id, title: entry.title, filePath: nil, isWeb: true)
                            }
                        }
                        .transition(.opacity.combined(with: .scale(scale: 0.94)))
                    } else {
                        HStack(spacing: 4) {
                            if st.isFavorite {
                                Image(systemName: "star.fill")
                                    .font(.system(size: 10))
                                    .foregroundStyle(palette.terminalGreen)
                            }
                            if st.playMinutes >= 1 {
                                PlayTileChrome.glassTag(st.playtimeLabel)
                            } else if entry.catalogSlug == nil {
                                PlayTileChrome.glassTag("~\(entry.sessionMinutes)m")
                            }
                        }
                    }
                }

                Spacer()

                VStack(alignment: .leading, spacing: 2.5) {
                    Text(entry.title)
                        .font(.system(size: store.compactGridMode ? 13 : 14.5, weight: .bold))
                        .foregroundStyle(.white)
                        .lineLimit(1)
                        .shadow(color: .black.opacity(0.45), radius: 4, y: 1)
                    if !store.compactGridMode {
                        HStack(spacing: 6) {
                            Text(st.collection ?? entry.genre)
                                .font(ShiftTypography.mono(10))
                                .foregroundStyle(.white.opacity(0.78))
                                .lineLimit(1)
                            Spacer()
                            if let played = st.lastPlayedLabel {
                                Text(played)
                                    .font(ShiftTypography.mono(10, weight: .semibold))
                                    .foregroundStyle(palette.terminalGreen)
                            }
                        }
                    }
                }
            }
            .padding(11)
        }
        .frame(height: cardHeight)
        .clipShape(.rect(cornerRadius: 13))
        .overlay {
            RoundedRectangle(cornerRadius: 13)
                .strokeBorder(
                    active ? palette.terminalGreen : Color.white.opacity(0.10),
                    lineWidth: isFocused ? 2.2 : (isHovered ? 1.4 : 0.9)
                )
        }
        .shadow(color: .black.opacity(active ? 0.36 : 0.18), radius: active ? 13 : 6, y: active ? 6 : 3)
        .offset(y: (isHovered && !reduceMotion) ? -1.5 : 0)
        .contentShape(.rect(cornerRadius: 13))
        .onTapGesture {
            store.focusedPlayItemID = entry.id
            withAnimation(ShiftMotion.drawer(reduceMotion: reduceMotion)) {
                store.openGameDetail(for: entry)
            }
        }
        .animation(ShiftMotion.hoverCurve(reduceMotion: reduceMotion), value: isHovered)
        .onHover { hovering in
            isHovered = hovering
        }
    }
}

private struct PlayLocalCoverTileView: View {
    let store: ShiftStore
    let exp: ExperienceItem
    @State private var isHovered = false
    @Environment(\.accessibilityReduceMotion) private var reduceMotion

    private var palette: ShiftPalette { store.palette }

    var body: some View {
        let isFocused = store.focusedPlayItemID == exp.id
        let isRunning = store.isGameRunning(exp.id)
        let st = store.stats(for: exp.id)
        let cardHeight: CGFloat = store.compactGridMode ? 138 : 168
        let active = isHovered || isFocused

        ZStack {
            WorldArtworkBannerView(
                style: ShiftStore.artworkStyleFor(surface: exp.surface),
                palette: palette,
                isHovered: active,
                artworkName: exp.artworkName,
                localImagePath: exp.localImagePath,
                remoteImageURL: exp.remoteImageURL,
                customCoverURL: st.customCoverURL,
                appIconPath: exp.filePath
            )
            .frame(height: cardHeight)

            VStack(alignment: .leading) {
                HStack(spacing: 5) {
                    if isRunning {
                        PlayTileChrome.runningBadge(palette: palette)
                    } else {
                        PlayTileChrome.glassTag(exp.sourceLabel.uppercased())
                    }

                    Spacer()

                    if active {
                        HStack(spacing: 5) {
                            PlayTileChrome.quickStarButton(store: store, palette: palette, gameID: exp.id, title: exp.title, isFavorite: st.isFavorite)
                            PlayTileChrome.quickPlayPill(palette: palette, installs: exp.needsInstall) {
                                store.launchExperience(exp)
                                store.recordGameLaunch(gameID: exp.id, title: exp.title, filePath: exp.filePath, isWeb: false)
                            }
                        }
                        .transition(.opacity.combined(with: .scale(scale: 0.94)))
                    } else if st.playMinutes >= 1 {
                        PlayTileChrome.glassAccentTag(st.playtimeLabel, palette: palette)
                    } else if st.isFavorite {
                        Image(systemName: "star.fill")
                            .font(.system(size: 10.5))
                            .foregroundStyle(palette.terminalGreen)
                    }
                }

                Spacer()

                VStack(alignment: .leading, spacing: 2.5) {
                    Text(exp.title)
                        .font(.system(size: 14, weight: .bold))
                        .foregroundStyle(.white)
                        .lineLimit(1)
                    Text(st.lastPlayedLabel ?? exp.badge)
                        .font(ShiftTypography.mono(10))
                        .foregroundStyle(.white.opacity(0.78))
                        .lineLimit(1)
                }
            }
            .padding(11)
        }
        .frame(height: cardHeight)
        .clipShape(.rect(cornerRadius: 13))
        .overlay {
            RoundedRectangle(cornerRadius: 13)
                .strokeBorder(
                    active ? palette.terminalGreen : Color.white.opacity(0.10),
                    lineWidth: isFocused ? 2.2 : (isHovered ? 1.4 : 0.9)
                )
        }
        .shadow(color: .black.opacity(active ? 0.36 : 0.18), radius: active ? 13 : 6, y: active ? 6 : 3)
        .offset(y: (isHovered && !reduceMotion) ? -1.5 : 0)
        .contentShape(.rect(cornerRadius: 13))
        .onTapGesture {
            store.focusedPlayItemID = exp.id
            withAnimation(ShiftMotion.drawer(reduceMotion: reduceMotion)) {
                store.openGameDetail(for: exp)
            }
        }
        .animation(ShiftMotion.hoverCurve(reduceMotion: reduceMotion), value: isHovered)
        .onHover { hovering in
            isHovered = hovering
        }
    }
}

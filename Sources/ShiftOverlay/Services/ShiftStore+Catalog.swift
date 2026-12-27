import Foundation

/// The in-app game library (Play → Library).
extension ShiftStore {
    private static let catalogRefreshInterval: TimeInterval = 15 * 60

    /// Called once at app start: shows the saved library without touching the network.
    /// New games arrive with the delayed discovery refresh.
    func setupCatalog() {
        // Off the main thread: decoding the whole catalog here would delay every launch.
        let service = catalogService
        Task {
            let cached = await Task.detached(priority: .userInitiated) { service.loadCached() }.value
            if catalogGames.isEmpty, !cached.isEmpty { showCatalog(cached) }
        }
    }

    var visibleCatalogGames: [PlayableWebEntry] {
        CapslockCatalogService.search(catalogGames, query: catalogQuery, tag: catalogTag)
    }

    /// Finds a web game wherever it lives: discovery feeds, pins, or the library.
    func webEntry(withID id: String) -> PlayableWebEntry? {
        playableWebEntries.first { $0.id == id } ?? catalogGames.first { $0.id == id }
    }

    func refreshCatalogIfStale() {
        guard Date().timeIntervalSince(catalogUpdatedAt) > Self.catalogRefreshInterval else { return }
        Task { await refreshCatalog() }
    }

    /// Loads the library. Callers that arrive while a load is running wait for that one.
    func refreshCatalog() async {
        if let running = catalogRefresh { return await running.value }
        let task = Task { await loadCatalog() }
        catalogRefresh = task
        await task.value
        catalogRefresh = nil
    }

    private func loadCatalog() async {
        isLoadingCatalog = true
        defer { isLoadingCatalog = false }
        guard let games = await catalogService.fetch() else {
            catalogLoadFailed = true
            return
        }
        catalogLoadFailed = false
        catalogUpdatedAt = Date()
        showCatalog(games)
    }

    private func showCatalog(_ games: [PlayableWebEntry]) {
        catalogGames = games
        catalogTags = CapslockCatalogService.topTags(games, limit: 9)
        if let tag = catalogTag, !catalogTags.contains(tag) { catalogTag = nil }
        rebuildContinuePlayingTargets()
    }

    func catalogSearchChanged() {
        usageStats.noteSearchTyped(catalogQuery, matches: directCatalogMatches)
    }

    /// Matches across the whole library, so a tag filter never looks like a missing game.
    private var directCatalogMatches: Int {
        CapslockCatalogService.search(catalogGames, query: catalogQuery, tag: nil).count
    }

    func recordCatalogPlay(_ entry: PlayableWebEntry, searchQuery: String) {
        guard let slug = entry.catalogSlug else { return }
        usageStats.notePlay(slug: slug, searchQuery: searchQuery, matches: directCatalogMatches)
    }

    func setShareUsageStats(_ enabled: Bool) {
        usageStats.setEnabled(enabled)
        shareUsageStats = enabled
        postBanner(enabled ? "Anonymous play counts on" : "Anonymous play counts off")
    }

    // MARK: - capslock://launch/<game> and capslock://pin/<game>

    /// Handles the "Open in CAPSLOCK" and "Pin to app" links on capslock.run.
    /// Only games in the library can be opened this way, never an arbitrary address.
    /// Returns `false` when the link is some other kind of capslock:// link.
    func handleGameLink(_ url: URL) -> Bool {
        guard let link = CapslockPortalURI.parse(url.absoluteString),
              link.action == "launch" || link.action == "pin" else { return false }
        let slug = link.target.lowercased()
        Task {
            if catalogGame(slug: slug) == nil { await refreshCatalog() }
            guard let game = catalogGame(slug: slug) else {
                postBanner("That game is not in the library")
                return
            }
            selectedTab = .play
            if link.action == "pin" {
                if !isFavorite(game.id) { toggleFavorite(game.id, title: game.title) }
                openGameDetail(for: game)
            } else {
                launchPlayableWeb(game)
                recordGameLaunch(gameID: game.id, title: game.title, isWeb: true)
            }
        }
        return true
    }

    private func catalogGame(slug: String) -> PlayableWebEntry? {
        catalogGames.first { $0.catalogSlug == slug }
    }
}

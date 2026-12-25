import Foundation

/// Foundry-inspired high-speed command search engine:
/// - Precomputes normalized strings + a 64-bit ASCII character bitmask once per catalog revision
/// - Rejects non-matching rows in a single bitwise AND (`probableMatch`) before any string scoring
/// - Tracks monotonic `generation` IDs so stale async search results never overwrite fresh keystrokes
/// - Caches the default "home snapshot" (pending `[!]` approvals + frecency top) for zero-blank-frame opens
struct IndexedShiftCommand: Sendable {
    let command: ShiftCommand
    let normalizedTitle: String
    let normalizedSubtitle: String
    let normalizedSurface: String
    let normalizedCategory: String
    let normalizedBadge: String
    let charMask: UInt64

    init(command: ShiftCommand) {
        self.command = command
        let t = command.title.lowercased()
        let s = command.subtitle.lowercased()
        let sf = command.surface.displayName.lowercased()
        let c = command.category.rawValue.lowercased()
        let b = command.badge.lowercased()
        self.normalizedTitle = t
        self.normalizedSubtitle = s
        self.normalizedSurface = sf
        self.normalizedCategory = c
        self.normalizedBadge = b
        self.charMask = Self.mask(for: t)
            | Self.mask(for: s)
            | Self.mask(for: sf)
            | Self.mask(for: c)
            | Self.mask(for: b)
    }

    @inline(__always)
    func probableMatch(queryMask: UInt64) -> Bool {
        (charMask & queryMask) == queryMask
    }

    /// Maps ASCII alphanumerics + common command tokens (`@`, `/`, `:`, `-`, `_`, `!`) into 64 bits.
    /// Non-ASCII bytes are ignored in the mask so Unicode queries safely fall through to full scoring.
    static func mask(for lowercased: String) -> UInt64 {
        var bits: UInt64 = 0
        for byte in lowercased.utf8 {
            if byte >= 97 && byte <= 122 { // 'a'...'z' -> bits 0...25
                bits |= (1 &<< UInt64(byte - 97))
            } else if byte >= 48 && byte <= 57 { // '0'...'9' -> bits 26...35
                bits |= (1 &<< UInt64(26 + (byte - 48)))
            } else {
                switch byte {
                case 64: bits |= (1 &<< 36) // '@'
                case 47: bits |= (1 &<< 37) // '/'
                case 58: bits |= (1 &<< 38) // ':'
                case 45: bits |= (1 &<< 39) // '-'
                case 95: bits |= (1 &<< 40) // '_'
                case 33: bits |= (1 &<< 41) // '!'
                default: break
                }
            }
        }
        return bits
    }
}

@MainActor
final class CommandSearchCoordinator {
    private var indexedRevisionKey: Int = 0
    private var indexedEntries: [IndexedShiftCommand] = []
    private var cachedHomeSnapshot: [ShiftCommand] = []
    private var cachedHomeSnapshotKey: Int = 0

    private(set) var currentGeneration: UInt64 = 0
    private var pendingAsyncTask: Task<Void, Never>?
    private(set) var lastSearchDurationMs: Double = 0
    private(set) var lastBitmaskRejectedCount: Int = 0

    func rebuildIndexIfNeeded(revisionKey: Int, commands: [ShiftCommand]) {
        guard revisionKey != indexedRevisionKey || indexedEntries.count != commands.count else { return }
        indexedEntries = commands.map(IndexedShiftCommand.init)
        indexedRevisionKey = revisionKey
        cachedHomeSnapshotKey = 0 // invalidate home snapshot when catalog changes
    }

    /// Returns a zero-allocation cached home snapshot for instant first-frame painting on hotkey press.
    func homeSnapshot(
        revisionKey: Int,
        commands: [ShiftCommand],
        topProvider: () -> [ShiftCommand]
    ) -> [ShiftCommand] {
        rebuildIndexIfNeeded(revisionKey: revisionKey, commands: commands)
        if cachedHomeSnapshotKey == revisionKey && !cachedHomeSnapshot.isEmpty {
            return cachedHomeSnapshot
        }
        let top = topProvider()
        let topIDs = Set(top.map(\.id))
        let rest = commands.filter { !topIDs.contains($0.id) }
        let snapshot = top + rest
        cachedHomeSnapshot = snapshot
        cachedHomeSnapshotKey = revisionKey
        return snapshot
    }

    func invalidateHomeSnapshot() {
        cachedHomeSnapshotKey = 0
    }

    /// Generation-stamped async search hook for slower secondary providers (filesystem / MCP / remote feeds).
    /// Automatically cancels the previous query and drops stale arrivals if a newer keystroke occurred.
    func scheduleSecondarySearch(
        query: String,
        provider: @escaping @Sendable (String) async -> [ShiftCommand],
        onFreshResults: @escaping @MainActor ([ShiftCommand]) -> Void
    ) {
        currentGeneration &+= 1
        let gen = currentGeneration
        pendingAsyncTask?.cancel()
        pendingAsyncTask = Task(priority: .utility) { [weak self] in
            let results = await provider(query)
            guard !Task.isCancelled else { return }
            await MainActor.run {
                guard let self, self.currentGeneration == gen else { return }
                onFreshResults(results)
            }
        }
    }

    /// Fast synchronous search over the pre-indexed command catalog using bitmask pre-filtering.
    func search(
        query: String,
        revisionKey: Int,
        commands: [ShiftCommand],
        effectiveSurface: SurfaceKind,
        frecencyScore: (String, TimeInterval) -> Double
    ) -> [ShiftCommand] {
        let t0 = CFAbsoluteTimeGetCurrent()
        rebuildIndexIfNeeded(revisionKey: revisionKey, commands: commands)

        let trimmed = query.trimmingCharacters(in: .whitespacesAndNewlines).lowercased()
        guard !trimmed.isEmpty else {
            lastBitmaskRejectedCount = 0
            lastSearchDurationMs = (CFAbsoluteTimeGetCurrent() - t0) * 1000.0
            return commands
        }

        let queryMask = IndexedShiftCommand.mask(for: trimmed)
        let now = Date().timeIntervalSince1970
        var rejected = 0
        var scored: [(cmd: ShiftCommand, score: Double)] = []
        scored.reserveCapacity(min(32, indexedEntries.count))

        for entry in indexedEntries {
            // Fast 1-instruction bitmask rejection (Foundry probableMatch pattern)
            if queryMask != 0 && !entry.probableMatch(queryMask: queryMask) {
                rejected += 1
                continue
            }

            let matchScore: Double
            if entry.normalizedTitle == trimmed {
                matchScore = 100
            } else if entry.normalizedTitle.hasPrefix(trimmed) {
                matchScore = 75
            } else if entry.normalizedTitle.contains(trimmed) {
                matchScore = 50
            } else if entry.normalizedBadge.contains(trimmed) || entry.normalizedSurface.contains(trimmed) {
                matchScore = 30
            } else if entry.normalizedSubtitle.contains(trimmed) || entry.normalizedCategory.contains(trimmed) {
                matchScore = 20
            } else {
                continue
            }

            var total = matchScore
            if entry.command.surface == effectiveSurface { total += 6 }
            if entry.command.badge.contains("[!]") { total += 12 }
            total += min(18, frecencyScore(entry.command.id, now) * 3.0)
            scored.append((entry.command, total))
        }

        scored.sort { lhs, rhs in
            if lhs.score != rhs.score { return lhs.score > rhs.score }
            return lhs.cmd.title < rhs.cmd.title
        }

        lastBitmaskRejectedCount = rejected
        lastSearchDurationMs = (CFAbsoluteTimeGetCurrent() - t0) * 1000.0
        return scored.map(\.cmd)
    }
}

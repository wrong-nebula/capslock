import Foundation

/// 6-Signal Hybrid World Recommendation Engine + Local Taste Learning + MMR Diversity.
/// Signals:
///   1. Social & Ghost Gravity (incoming challenges, friends live, active party overlap)
///   2. Mood & Session-Length Fit (Auto / Quick 5m / Squad Co-op / Build / High-Skill / Chill VR)
///   3. Learned Local Taste Vector (~/.config/shift/taste_profile.json, mode 0600)
///   4. Active OS Context & Hardware (frontmost surface, connected Gamepad, time of day)
///   5. Anti-Slop Juice & Craft Quality Floor (juiceScore + SDK integration depth)
///   6. MMR Platform Diversity & Freshness Cooldown
struct WorldRecommendationEngine: Sendable {
    struct Context: Sendable {
        let mood: RecommendationMood
        let activeSurface: SurfaceKind
        let hasGamepadConnected: Bool
        let friends: [FriendPresence]
        let challenges: [GhostChallenge]
        let taste: TasteProfile
        let hourOfDay: Int
    }

    var profileFileURL: URL {
        CapslockPaths.file("taste_profile.json")
    }

    func loadTasteProfile() -> TasteProfile {
        guard let data = try? Data(contentsOf: profileFileURL),
              let profile = try? JSONDecoder().decode(TasteProfile.self, from: data) else {
            return .initial
        }
        return profile
    }

    func saveTasteProfile(_ profile: TasteProfile) {
        let fm = FileManager.default
        let dir = profileFileURL.deletingLastPathComponent()
        try? fm.createDirectory(at: dir, withIntermediateDirectories: true)

        let encoder = JSONEncoder()
        encoder.outputFormatting = [.prettyPrinted, .sortedKeys]
        guard let data = try? encoder.encode(profile) else { return }
        try? data.write(to: profileFileURL, options: [.atomic])
        try? fm.setAttributes([.posixPermissions: 0o600], ofItemAtPath: profileFileURL.path)
    }

    func recordFeedback(
        itemID: String,
        platformKey: String,
        tags: [String],
        kind: String, // "launch", "boost", "dismiss"
        into profile: inout TasteProfile
    ) {
        switch kind {
        case "launch":
            profile.launchCounts[itemID, default: 0] += 1
            profile.recentLaunchIDs.removeAll { $0 == itemID }
            profile.recentLaunchIDs.insert(itemID, at: 0)
            if profile.recentLaunchIDs.count > 12 {
                profile.recentLaunchIDs.removeLast()
            }
            profile.dismissedIDs.remove(itemID)
            adjustWeights(&profile, platformKey: platformKey, tags: tags, delta: 0.08)

        case "boost":
            profile.boostedIDs.insert(itemID)
            profile.dismissedIDs.remove(itemID)
            adjustWeights(&profile, platformKey: platformKey, tags: tags, delta: 0.14)

        case "dismiss":
            profile.dismissedIDs.insert(itemID)
            profile.boostedIDs.remove(itemID)
            adjustWeights(&profile, platformKey: platformKey, tags: tags, delta: -0.10)

        default:
            break
        }
        saveTasteProfile(profile)
    }

    func topAffinitiesSummary(_ profile: TasteProfile) -> [String] {
        profile.tagWeights
            .sorted { $0.value > $1.value }
            .prefix(4)
            .map { "\($0.key) \(Int($0.value * 100))%" }
    }

    func rank(
        webEntries: [PlayableWebEntry],
        localExperiences: [ExperienceItem],
        context: Context,
        limit: Int = 4
    ) -> [WorldRecommendation] {
        struct ScoredCandidate {
            let rec: WorldRecommendation
            let rawScore: Double
            let platformGroup: String
        }

        var scored: [ScoredCandidate] = []

        // 1. Score Playable Web entries
        for entry in webEntries {
            guard !context.taste.dismissedIDs.contains(entry.id) else { continue }
            let (score, reason, breakdown) = scoreWebEntry(entry, ctx: context)
            let matchPct = min(99, max(54, Int(score.rounded())))
            let rec = WorldRecommendation(
                id: entry.id,
                title: entry.title,
                subtitle: entry.subtitle,
                platformLabel: entry.platform.domain.uppercased(),
                sdkLabel: entry.platform.sdkAdapterLabel,
                artworkStyle: artworkStyle(for: entry.platform),
                matchPercent: matchPct,
                primaryReason: reason,
                signalBreakdown: breakdown,
                sessionMinutes: entry.sessionMinutes,
                juiceScore: entry.juiceScore,
                hasDailySeed: entry.hasDailySeed,
                tags: entry.tags,
                artworkName: entry.artworkName,
                localImagePath: nil,
                remoteImageURL: entry.thumbnailURL,
                pageURLForOG: entry.urlString,
                playableEntry: entry,
                localExperience: nil
            )
            scored.append(ScoredCandidate(rec: rec, rawScore: score, platformGroup: entry.platform.rawValue))
        }

        // 2. Score Native / Local Steam, UE5 & VR experiences
        let nativeItems = localExperiences.filter { $0.surface != .spawn || $0.isLocalDiscovery }
        for exp in nativeItems {
            guard !context.taste.dismissedIDs.contains(exp.id) else { continue }
            let (score, reason, breakdown, tags, minutes, juice) = scoreLocalExperience(exp, ctx: context)
            let matchPct = min(99, max(54, Int(score.rounded())))
            let rec = WorldRecommendation(
                id: exp.id,
                title: exp.title,
                subtitle: exp.subtitle,
                platformLabel: exp.surface.shortName.uppercased(),
                sdkLabel: exp.isLocalDiscovery ? "Local Native" : exp.surface.displayName,
                artworkStyle: artworkStyle(for: exp.surface),
                matchPercent: matchPct,
                primaryReason: reason,
                signalBreakdown: breakdown,
                sessionMinutes: minutes,
                juiceScore: juice,
                hasDailySeed: false,
                tags: tags,
                artworkName: exp.artworkName,
                localImagePath: exp.localImagePath,
                remoteImageURL: exp.remoteImageURL,
                pageURLForOG: nil,
                playableEntry: nil,
                localExperience: exp
            )
            scored.append(ScoredCandidate(rec: rec, rawScore: score, platformGroup: exp.surface.rawValue))
        }

        // 3. MMR-style Greedy Diversity Re-Ranking (prevents duplicate platform clutter in top picks)
        var remaining = scored.sorted { $0.rawScore > $1.rawScore }
        var selected: [WorldRecommendation] = []
        var usedPlatformCounts: [String: Int] = [:]

        while selected.count < limit && !remaining.isEmpty {
            var bestIdx = 0
            var bestAdjusted = -Double.infinity

            for (idx, cand) in remaining.enumerated() {
                let repeatPenalty = Double(usedPlatformCounts[cand.platformGroup, default: 0]) * 11.0
                let adjusted = cand.rawScore - repeatPenalty
                if adjusted > bestAdjusted {
                    bestAdjusted = adjusted
                    bestIdx = idx
                }
            }

            let winner = remaining.remove(at: bestIdx)
            usedPlatformCounts[winner.platformGroup, default: 0] += 1
            selected.append(winner.rec)
        }

        return selected
    }

    private func scoreWebEntry(_ entry: PlayableWebEntry, ctx: Context) -> (Double, String, String) {
        var reasons: [(Double, String)] = []

        // 1. Social & Ghost Challenge Gravity (0–30)
        var socialScore = 0.0
        if entry.tags.contains("friend-build") {
            socialScore += 24
            reasons.append((24, "Built by your GitHub/X mutual · instant playable"))
        }
        if let challenge = ctx.challenges.first(where: { $0.status == "incoming" }),
           (entry.id == "disc-\(challenge.gameId)" || (challenge.gameId == "neon-dash-demo" && entry.platform == .local)) {
            socialScore += 34
            let scoreFmt: String = {
                let f = NumberFormatter()
                f.locale = Locale(identifier: "en_US")
                f.numberStyle = .decimal
                f.usesGroupingSeparator = true
                f.groupingSeparator = ","
                f.groupingSize = 3
                return f.string(from: NSNumber(value: challenge.targetScore)) ?? "\(challenge.targetScore)"
            }()
            reasons.append((34, "Unbeaten ghost vs \(challenge.fromName) (\(scoreFmt) pts)"))
        }
        let matchingFriends = ctx.friends.filter {
            ($0.surface == .spawn && (entry.platform == .spawn || entry.platform == .clay))
        }
        if !matchingFriends.isEmpty {
            let names = matchingFriends.map { $0.name.split(separator: " ").first.map(String.init) ?? $0.name }.joined(separator: ", ")
            socialScore += 14
            reasons.append((14, "\(names) live in playable worlds"))
        }
        if entry.hasDailySeed {
            socialScore += 6
            reasons.append((6, "Active Daily Seed #\(ShiftStore.todayDailySeed())"))
        }
        socialScore = min(36, socialScore)

        // 2. Mood & Session-Length Fit (0–22)
        let moodScore = computeMoodFit(
            mood: ctx.mood,
            tags: entry.tags,
            sessionMinutes: entry.sessionMinutes,
            isMultiplayer: entry.isMultiplayer,
            isCreative: entry.isCreative,
            isVR: false,
            hour: ctx.hourOfDay
        )
        if moodScore >= 16 && ctx.mood != .auto {
            reasons.append((moodScore, "Strong fit for \(ctx.mood.label) (\(entry.sessionMinutes)m)"))
        }

        // 3. Personal Taste Vector (0–25)
        let tagAvg = entry.tags.isEmpty
            ? 0.5
            : entry.tags.map { ctx.taste.tagWeights[$0] ?? 0.5 }.reduce(0, +) / Double(entry.tags.count)
        let platWeight = ctx.taste.platformWeights[entry.platform.rawValue] ?? 0.5
        var tasteScore = ((tagAvg * 0.65) + (platWeight * 0.35)) * 22.0
        if ctx.taste.boostedIDs.contains(entry.id) {
            tasteScore += 10
            reasons.append((18, "Boosted in your taste profile"))
        }
        tasteScore = min(25, tasteScore)

        // 4. OS Context & Hardware Synergy (0–12)
        var contextScore = 4.0
        if ctx.hasGamepadConnected && entry.tags.contains("arcade") {
            contextScore += 8
            reasons.append((12, "Controller connected · instant arcade fit"))
        } else if (ctx.activeSurface == .unreal || ctx.activeSurface == .blender) && entry.isCreative {
            contextScore += 7
            reasons.append((11, "Matches your active \(ctx.activeSurface.shortName) creative flow"))
        }

        // 5. Anti-Slop Juice Quality (0–15)
        let juicePts = (Double(entry.juiceScore) / 100.0) * 15.0

        // 6. Freshness cooldown
        var freshness = 4.0
        if let recentIdx = ctx.taste.recentLaunchIDs.firstIndex(of: entry.id) {
            freshness -= Double(max(0, 5 - recentIdx)) * 1.4
        }

        let total = socialScore + moodScore + tasteScore + contextScore + juicePts + freshness
        let topReason = reasons.max(by: { $0.0 < $1.0 })?.1 ?? "High craft (\(entry.juiceScore) juice) · \(entry.genre)"
        let breakdown = "Social \(Int(socialScore)) · Mood \(Int(moodScore)) · Taste \(Int(tasteScore)) · Juice \(entry.juiceScore)"
        return (total, topReason, breakdown)
    }

    private func scoreLocalExperience(_ exp: ExperienceItem, ctx: Context) -> (Double, String, String, [String], Int, Int) {
        let tags: [String]
        let minutes: Int
        let isMultiplayer: Bool
        let isCreative: Bool
        let juice: Int

        switch exp.surface {
        case .steam:
            tags = ["multiplayer", "high-skill", "arcade"]
            minutes = 25
            isMultiplayer = true
            isCreative = false
            juice = 95
        case .unreal:
            tags = ["creative", "webgpu", "physics"]
            minutes = 35
            isMultiplayer = true
            isCreative = true
            juice = 92
        case .vr:
            tags = ["spatial", "chill", "multiplayer"]
            minutes = 20
            isMultiplayer = true
            isCreative = false
            juice = 90
        default:
            tags = ["arcade"]
            minutes = 10
            isMultiplayer = false
            isCreative = false
            juice = 85
        }

        var reasons: [(Double, String)] = []
        var socialScore = 0.0
        let exactGameFriends = ctx.friends.filter { friend in
            let titleLower = exp.title.lowercased()
            return friend.activity.lowercased().contains(titleLower) ||
                (friend.playableTitle?.lowercased().contains(titleLower) ?? false)
        }
        if !exactGameFriends.isEmpty {
            let names = exactGameFriends.map { $0.name.split(separator: " ").first.map(String.init) ?? $0.name }.joined(separator: ", ")
            socialScore += 28
            reasons.append((28, "\(names) playing \(exp.title) right now"))
        } else {
            let friendsHere = ctx.friends.filter { $0.surface == exp.surface }
            if !friendsHere.isEmpty {
                let names = friendsHere.map { $0.name.split(separator: " ").first.map(String.init) ?? $0.name }.joined(separator: ", ")
                socialScore += friendsHere.contains(where: \.inParty) ? 24 : 15
                reasons.append((socialScore, "\(names) active in \(exp.surface.shortName) right now"))
            }
        }

        let moodScore = computeMoodFit(
            mood: ctx.mood,
            tags: tags,
            sessionMinutes: minutes,
            isMultiplayer: isMultiplayer,
            isCreative: isCreative,
            isVR: exp.surface == .vr,
            hour: ctx.hourOfDay
        )
        if moodScore >= 16 && ctx.mood != .auto {
            reasons.append((moodScore, "Top \(ctx.mood.label) match"))
        }

        let tagAvg = tags.map { ctx.taste.tagWeights[$0] ?? 0.5 }.reduce(0, +) / Double(tags.count)
        let platWeight = ctx.taste.platformWeights[exp.surface.rawValue] ?? 0.5
        var tasteScore = ((tagAvg * 0.6) + (platWeight * 0.4)) * 22.0
        if ctx.taste.boostedIDs.contains(exp.id) {
            tasteScore += 10
            reasons.append((18, "Boosted in your taste profile"))
        }
        tasteScore = min(25, tasteScore)

        var contextScore = exp.isLocalDiscovery ? 7.0 : 4.0
        if ctx.hasGamepadConnected && exp.surface == .steam {
            contextScore += 6
            reasons.append((13, "Gamepad connected · ready to drop in"))
        }
        if exp.surface == ctx.activeSurface {
            contextScore += 5
        }

        let juicePts = (Double(juice) / 100.0) * 15.0
        let total = socialScore + moodScore + tasteScore + contextScore + juicePts
        let topReason = reasons.max(by: { $0.0 < $1.0 })?.1 ?? "\(exp.surface.displayName) · \(minutes)m session"
        let breakdown = "Social \(Int(socialScore)) · Mood \(Int(moodScore)) · Taste \(Int(tasteScore)) · Juice \(juice)"
        return (total, topReason, breakdown, tags, minutes, juice)
    }

    private func computeMoodFit(
        mood: RecommendationMood,
        tags: [String],
        sessionMinutes: Int,
        isMultiplayer: Bool,
        isCreative: Bool,
        isVR: Bool,
        hour: Int
    ) -> Double {
        switch mood {
        case .auto:
            // Evening gently favors quick runs & multiplayer; daytime favors creative & short breaks
            if hour >= 20 || hour < 3 {
                return (sessionMinutes <= 8 || isMultiplayer) ? 16 : 11
            }
            return (isCreative || sessionMinutes <= 6) ? 15 : 12
        case .quickFiveMin:
            return sessionMinutes <= 5 ? 22 : (sessionMinutes <= 10 ? 13 : 4)
        case .squadCoop:
            return isMultiplayer ? 22 : 5
        case .creativeBuild:
            return isCreative ? 22 : (tags.contains("webgpu") ? 14 : 4)
        case .highSkill:
            return (tags.contains("high-skill") || tags.contains("daily-seed")) ? 22 : 7
        case .chillSpatial:
            return (isVR || tags.contains("chill") || tags.contains("spatial")) ? 22 : 5
        }
    }

    private func adjustWeights(_ profile: inout TasteProfile, platformKey: String, tags: [String], delta: Double) {
        let currentPlat = profile.platformWeights[platformKey] ?? 0.55
        profile.platformWeights[platformKey] = min(1.0, max(0.05, currentPlat + delta))
        for tag in tags {
            let cur = profile.tagWeights[tag] ?? 0.55
            profile.tagWeights[tag] = min(1.0, max(0.05, cur + delta))
        }
    }

    private func artworkStyle(for platform: WebGamePlatform) -> WorldArtworkBannerView.Style {
        switch platform {
        case .local, .web: .neonDash
        case .clay: .clay
        case .spawn: .spawn
        case .opengame: .opengame
        case .astrocade: .astrocade
        case .remix: .remix
        case .meshy: .meshy
        case .itch: .itch
        case .rosebud: .rosebud
        case .spline: .spline
        case .spatial: .spatial
        case .hfSpaces: .hfSpaces
        case .cloud: .cloud
        }
    }

    private func artworkStyle(for surface: SurfaceKind) -> WorldArtworkBannerView.Style {
        switch surface {
        case .unreal: .unreal
        case .steam: .steam
        case .vr: .vr
        case .spawn: .spawn
        default: .neonDash
        }
    }
}

import Foundation

extension ShiftStore {
    func setupRecommendations() {
        tasteProfile = recommendationEngine.loadTasteProfile()
        recomputeRecommendations()
    }

    var topTasteAffinities: [String] {
        recommendationEngine.topAffinitiesSummary(tasteProfile)
    }

    func setRecommendationMood(_ mood: RecommendationMood) {
        selectedMood = mood
        recomputeRecommendations()
        postBanner("For You mood → \(mood.label) · Top pick: \(recommendedWorlds.first?.title ?? "None")")
    }

    func recomputeRecommendations() {
        let hour = Calendar.current.component(.hour, from: Date())
        let ctx = WorldRecommendationEngine.Context(
            mood: selectedMood,
            activeSurface: effectiveSurface,
            hasGamepadConnected: !connectedGamepads.isEmpty,
            friends: friends,
            challenges: ghostChallenges,
            taste: tasteProfile,
            hourOfDay: hour
        )
        recommendedWorlds = recommendationEngine.rank(
            webEntries: playableWebEntries,
            localExperiences: experiences,
            context: ctx,
            limit: 3
        )
    }

    func launchRecommendation(_ rec: WorldRecommendation) {
        let platKey = rec.playableEntry?.platform.rawValue ?? rec.localExperience?.surface.rawValue ?? "local"
        recommendationEngine.recordFeedback(
            itemID: rec.id,
            platformKey: platKey,
            tags: rec.tags,
            kind: "launch",
            into: &tasteProfile
        )
        if let web = rec.playableEntry {
            launchPlayableWeb(web)
        } else if let exp = rec.localExperience {
            launchExperience(exp)
        }
        recomputeRecommendations()
    }

    func boostRecommendation(_ rec: WorldRecommendation) {
        let platKey = rec.playableEntry?.platform.rawValue ?? rec.localExperience?.surface.rawValue ?? "local"
        recommendationEngine.recordFeedback(
            itemID: rec.id,
            platformKey: platKey,
            tags: rec.tags,
            kind: "boost",
            into: &tasteProfile
        )
        recomputeRecommendations()
        logTimeline(kind: .liveOps, title: "Taste Boosted: \(rec.title)", detail: "Tags: \(rec.tags.joined(separator: ", "))")
        postBanner("Boosted \(rec.title) · taste profile updated")
    }

    func dismissRecommendation(_ rec: WorldRecommendation) {
        let platKey = rec.playableEntry?.platform.rawValue ?? rec.localExperience?.surface.rawValue ?? "local"
        recommendationEngine.recordFeedback(
            itemID: rec.id,
            platformKey: platKey,
            tags: rec.tags,
            kind: "dismiss",
            into: &tasteProfile
        )
        recomputeRecommendations()
        postBanner("Skipped \(rec.title) · rotated next best pick")
    }

    func resetTasteProfile() {
        tasteProfile = .initial
        recommendationEngine.saveTasteProfile(tasteProfile)
        recomputeRecommendations()
        postBanner("Taste profile reset to balanced defaults")
    }
}

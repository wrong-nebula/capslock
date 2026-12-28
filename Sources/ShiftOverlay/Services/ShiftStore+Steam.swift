import AppKit
import Foundation

/// Sign in with Steam, and the full Steam library.
extension ShiftStore {
    static let steamSignedInSource = "Signed in"
    static let steamPassAccount = "steam_session"
    private static let steamKeyAccount = "steam_web_api_key"
    private static let steamLibraryMaxAge: TimeInterval = 12 * 60 * 60

    private var steamLibraryFile: URL { CapslockPaths.file("steam-library.json") }

    var isSteamSignedIn: Bool {
        socialProfile(for: .steam)?.authSource == Self.steamSignedInSource
    }

    /// Whether there is anything of the player's for Disconnect to remove.
    var canDisconnectSteam: Bool {
        guard let source = socialProfile(for: .steam)?.authSource else { return false }
        return source != "loginusers.vdf" || steamLibrary != nil
    }

    // MARK: - Sign in and out

    func signInWithSteam() {
        let pending = steamAccountService.beginSignIn()
        pendingSteamSignIn = pending
        if NSWorkspace.shared.open(pending.url) {
            postBanner("Finish signing in to Steam in your browser")
        } else {
            postBanner("Could not open your browser")
        }
    }

    /// Handles `capslock://steam?code=…`. Returns false when it is some other link.
    func handleSteamSignInLink(_ url: URL) -> Bool {
        guard url.host?.lowercased() == "steam" else { return false }
        // Only finish a sign-in that was started here, so nobody can sign this app in to their account.
        guard let code = SteamAccountService.signInCode(from: url), let pending = pendingSteamSignIn, pending.isFresh else {
            postBanner("That Steam sign-in has expired. Try again from Connect accounts.")
            return true
        }
        pendingSteamSignIn = nil
        isSyncingSocial = true
        Task {
            defer { isSyncingSocial = false }
            do {
                let session = try await steamAccountService.finishSignIn(code: code, verifier: pending.verifier)
                guard socialKeychain.save(secret: session.token, account: Self.steamPassAccount) else {
                    postBanner("Could not save your Steam sign-in to the Keychain")
                    return
                }
                socialAccounts[SocialProvider.steam.rawValue] = SocialAccountProfile(
                    provider: .steam,
                    handle: session.name,
                    displayName: session.name,
                    avatarURL: session.avatarUrl,
                    externalID: session.steamId,
                    authSource: Self.steamSignedInSource,
                    connectedAt: Date()
                )
                persistSocialGraph()
                mergeDiscoveredCandidatesFromSocial(await loadSteamFriends())
                persistSocialGraph()
                await refreshSteamLibrary(announce: true)
            } catch {
                postBanner(Self.steamMessage(for: error))
            }
        }
        return true
    }

    func forgetSteam() {
        _ = socialKeychain.delete(account: Self.steamPassAccount)
        _ = socialKeychain.delete(account: Self.steamKeyAccount)
        try? FileManager.default.removeItem(at: steamLibraryFile)
        pendingSteamSignIn = nil
        steamLibrary = nil
        rebuildSteamLibraryItems()
    }

    // MARK: - Library

    func loadSavedSteamLibrary() {
        guard let data = try? Data(contentsOf: steamLibraryFile),
              let saved = try? JSONDecoder().decode(SteamLibrarySnapshot.self, from: data),
              saved.steamID == socialProfile(for: .steam)?.externalID else { return }
        steamLibrary = saved
        rebuildSteamLibraryItems()
    }

    func refreshSteamLibraryIfOld() {
        guard isSteamSignedIn || steamLibrary != nil else { return }
        if let fetched = steamLibrary?.fetchedAt, Date().timeIntervalSince(fetched) < Self.steamLibraryMaxAge { return }
        Task { await refreshSteamLibrary(announce: false) }
    }

    func refreshSteamLibrary(announce: Bool) async {
        guard !isLoadingSteamLibrary, let steamID = socialProfile(for: .steam)?.externalID else { return }
        isLoadingSteamLibrary = true
        defer { isLoadingSteamLibrary = false }
        do {
            let library: SteamAccountService.Library
            if isSteamSignedIn {
                guard let pass = socialKeychain.load(account: Self.steamPassAccount) else { throw SteamAccountError.signedOut }
                library = try await steamAccountService.library(token: pass)
            } else if let key = socialKeychain.load(account: Self.steamKeyAccount) {
                library = try await steamAccountService.library(steamID: steamID, apiKey: key)
            } else {
                return
            }
            // The player may have disconnected while this was loading.
            guard socialProfile(for: .steam)?.externalID == steamID else { return }
            let snapshot = SteamLibrarySnapshot(steamID: steamID, fetchedAt: Date(), visible: library.visible, games: library.games)
            steamLibrary = snapshot
            rebuildSteamLibraryItems()
            try? FileManager.default.createDirectory(at: steamLibraryFile.deletingLastPathComponent(), withIntermediateDirectories: true)
            try? JSONEncoder().encode(snapshot).write(to: steamLibraryFile, options: .atomic)
            if announce {
                postBanner(library.visible
                    ? "Steam connected · \(library.games.count) games"
                    : "Steam connected, but your Steam settings hide your games")
            }
        } catch {
            if error as? SteamAccountError == .signedOut { endSteamSignIn() }
            if announce || error as? SteamAccountError == .signedOut { postBanner(Self.steamMessage(for: error)) }
        }
    }

    func rebuildSteamLibraryItems() {
        let installed = Set(experiences.filter(\.isLocalDiscovery).map(\.id))
        // The sample Steam games are only for people who have nothing of their own to show yet.
        if steamLibrary?.games.isEmpty == false || installed.contains(where: { $0.hasPrefix("steam-") }) {
            experiences.removeAll { $0.id.hasPrefix("sample-steam-") }
        }
        steamLibraryItems = SteamAccountService.notInstalled(steamLibrary?.games ?? [], installedIDs: installed)
    }

    /// Finds a game on this Mac first, then in the Steam library.
    func localExperience(withID id: String) -> ExperienceItem? {
        experiences.first { $0.id == id } ?? steamLibraryItems.first { $0.id == id }
    }

    // MARK: - Friends

    /// Uses the Steam sign-in when there is one, otherwise the player's own key.
    func loadSteamFriends() async -> [DiscoveredFriendCandidate] {
        if isSteamSignedIn {
            guard let pass = socialKeychain.load(account: Self.steamPassAccount),
                  let friends = try? await steamAccountService.friends(token: pass) else { return [] }
            return SteamSocialService.candidates(from: friends, limit: 60)
        }
        guard let steamID = socialProfile(for: .steam)?.externalID,
              let key = socialKeychain.load(account: Self.steamKeyAccount) else { return [] }
        return await steamSocialService.fetchFriends(steamID64: steamID, apiKey: key)
    }

    private func endSteamSignIn() {
        _ = socialKeychain.delete(account: Self.steamPassAccount)
        socialAccounts[SocialProvider.steam.rawValue]?.authSource = "Signed out"
        persistSocialGraph()
    }

    private static func steamMessage(for error: Error) -> String {
        switch error as? SteamAccountError {
        case .signedOut: "Your Steam sign-in has ended. Sign in again from Connect accounts."
        case .notReady: "Steam sign-in is not ready yet"
        default: "Could not reach Steam. Try again in a minute."
        }
    }
}

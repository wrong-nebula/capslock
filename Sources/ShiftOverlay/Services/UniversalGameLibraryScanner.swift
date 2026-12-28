import AppKit
import Foundation

/// Universal macOS game, emulator, modpack, cloud & engine scanner:
/// Discovers locally installed games & projects across:
/// - Native macOS / Apple Arcade / App Store games (/Applications & ~/Applications via LSApplicationCategoryType)
/// - Epic Games Launcher and Battle.net installs
/// - Heroic Games Launcher (Epic Games + GOG + Amazon libraries via legendary_library.json / gog_library.json)
/// - CrossOver & Whisky Windows bottles (Apple Silicon GPTK)
/// - Minecraft Modrinth & Prism Launcher instances
/// - RetroArch (.lpl JSON playlists) & OpenEmu ROM libraries
/// - Moonlight local PC game-streaming hosts
/// - Godot & Unity local project workspaces
struct UniversalGameLibraryScanner: Sendable {
    func discoverAll() -> [ExperienceItem] {
        var found: [ExperienceItem] = []
        found.append(contentsOf: EpicLibraryScanner().discoverInstalledGames())
        found.append(contentsOf: BattleNetLibraryScanner().discoverInstalledGames())
        // The same app can also turn up in Applications; the store entry wins.
        let storeApps = Set(found.compactMap(\.filePath))
        found.append(contentsOf: discoverNativeMacGames().filter { !storeApps.contains($0.filePath ?? "") })
        found.append(contentsOf: discoverHeroicGames())
        found.append(contentsOf: discoverWindowsBottles())
        found.append(contentsOf: discoverMinecraftInstances())
        found.append(contentsOf: discoverEmulatorLibraries())
        found.append(contentsOf: discoverMoonlightHosts())
        found.append(contentsOf: discoverGodotAndUnityProjects())

        var seen: Set<String> = []
        return found.filter { seen.insert($0.id).inserted }
            .sorted { $0.title.localizedCaseInsensitiveCompare($1.title) == .orderedAscending }
    }

    // MARK: - 1. Native macOS / App Store / Known Launchers

    private func discoverNativeMacGames() -> [ExperienceItem] {
        let fm = FileManager.default
        let roots = [
            URL(fileURLWithPath: "/Applications"),
            fm.homeDirectoryForCurrentUser.appendingPathComponent("Applications")
        ]

        let knownGameLaunchers: Set<String> = [
            "minecraft", "roblox", "robloxplayer", "battle.net", "riot client",
            "epic games launcher", "heroic", "whisky", "crossover", "openemu",
            "retroarch", "ryujinx", "dolphin", "pcsx2", "geforce now", "moonlight",
            "parsec", "prismlauncher", "modrinth app"
        ]

        var items: [ExperienceItem] = []
        for root in roots {
            guard let urls = try? fm.contentsOfDirectory(
                at: root,
                includingPropertiesForKeys: nil,
                options: [.skipsHiddenFiles]
            ) else { continue }

            for appURL in urls where appURL.pathExtension == "app" {
                let name = appURL.deletingPathExtension().lastPathComponent
                let plistURL = appURL.appendingPathComponent("Contents/Info.plist")
                let plist = NSDictionary(contentsOf: plistURL) as? [String: Any]
                let category = (plist?["LSApplicationCategoryType"] as? String) ?? ""

                let isGameCategory = category.lowercased().contains("games")
                let isKnownGamingApp = knownGameLaunchers.contains(name.lowercased())
                guard isGameCategory || isKnownGamingApp else { continue }

                let badge = isGameCategory ? "macOS Game" : "Launcher / Rig"
                items.append(
                    ExperienceItem(
                        id: "macapp-\(name.lowercased().replacingOccurrences(of: " ", with: "-"))",
                        title: name,
                        subtitle: "Native macOS · \(appURL.path)",
                        surface: .steam,
                        badge: badge,
                        launchURL: appURL,
                        filePath: appURL.path,
                        isLocalDiscovery: true,
                        friendCount: 0,
                        artworkName: "steam_helldivers"
                    )
                )
            }
        }
        return items
    }

    // MARK: - 2. Heroic Games Launcher (Epic + GOG)

    private func discoverHeroicGames() -> [ExperienceItem] {
        let home = FileManager.default.homeDirectoryForCurrentUser
        let heroicStoreCache = home.appendingPathComponent("Library/Application Support/heroic/store_cache")
        var items: [ExperienceItem] = []

        // Legendary (Epic Games) installed.json or library cache
        let epicFiles = [
            heroicStoreCache.appendingPathComponent("legendary_library.json"),
            home.appendingPathComponent("Library/Application Support/heroic/legendaryConfig/legendary/installed.json")
        ]
        for file in epicFiles {
            guard let data = try? Data(contentsOf: file),
                  let json = try? JSONSerialization.jsonObject(with: data) else { continue }

            if let root = json as? [String: Any], let library = root["library"] as? [[String: Any]] {
                for entry in library.prefix(40) {
                    let isInstalled = (entry["is_installed"] as? Bool) ?? false
                    guard isInstalled,
                          let title = entry["title"] as? String,
                          let appName = entry["app_name"] as? String else { continue }
                    let art = (entry["art_cover"] as? String) ?? (entry["art_square"] as? String)
                    items.append(
                        ExperienceItem(
                            id: "heroic-epic-\(appName.lowercased())",
                            title: title,
                            subtitle: "Epic Games via Heroic · Installed locally",
                            surface: .steam,
                            badge: "Epic · Heroic",
                            launchURL: URL(string: "heroic://launch/legendary/\(appName)"),
                            filePath: entry["install_path"] as? String,
                            isLocalDiscovery: true,
                            friendCount: 0,
                            artworkName: "steam_helldivers",
                            remoteImageURL: art
                        )
                    )
                }
            } else if let installedMap = json as? [String: [String: Any]] {
                for (appName, entry) in installedMap.prefix(40) {
                    let title = (entry["title"] as? String) ?? appName
                    items.append(
                        ExperienceItem(
                            id: "heroic-epic-\(appName.lowercased())",
                            title: title,
                            subtitle: "Epic Games via Heroic · Installed locally",
                            surface: .steam,
                            badge: "Epic · Heroic",
                            launchURL: URL(string: "heroic://launch/legendary/\(appName)"),
                            filePath: entry["install_path"] as? String,
                            isLocalDiscovery: true,
                            friendCount: 0,
                            artworkName: "steam_helldivers"
                        )
                    )
                }
            }
        }

        // GOG via Heroic
        let gogFile = heroicStoreCache.appendingPathComponent("gog_library.json")
        if let data = try? Data(contentsOf: gogFile),
           let root = try? JSONSerialization.jsonObject(with: data) as? [String: Any],
           let games = root["games"] as? [[String: Any]] {
            for entry in games.prefix(40) {
                let isInstalled = (entry["is_installed"] as? Bool) ?? false
                guard isInstalled,
                      let title = entry["title"] as? String,
                      let appName = entry["app_name"] as? String else { continue }
                let art = (entry["art_cover"] as? String) ?? (entry["art_square"] as? String)
                items.append(
                    ExperienceItem(
                        id: "heroic-gog-\(appName.lowercased())",
                        title: title,
                        subtitle: "GOG via Heroic · DRM-Free local install",
                        surface: .steam,
                        badge: "GOG · Heroic",
                        launchURL: URL(string: "heroic://launch/gog/\(appName)"),
                        filePath: entry["install_path"] as? String,
                        isLocalDiscovery: true,
                        friendCount: 0,
                        artworkName: "steam_helldivers",
                        remoteImageURL: art
                    )
                )
            }
        }

        return items
    }

    // MARK: - 3. CrossOver & Whisky Windows Bottles

    private func discoverWindowsBottles() -> [ExperienceItem] {
        let fm = FileManager.default
        let home = fm.homeDirectoryForCurrentUser
        let bottleRoots: [(label: String, url: URL)] = [
            ("CrossOver", home.appendingPathComponent("Library/Application Support/CrossOver/Bottles")),
            ("Whisky", home.appendingPathComponent("Library/Containers/com.isaacmarovitz.Whisky/Bottles"))
        ]

        var items: [ExperienceItem] = []
        for source in bottleRoots {
            guard let bottles = try? fm.contentsOfDirectory(
                at: source.url,
                includingPropertiesForKeys: [.isDirectoryKey],
                options: [.skipsHiddenFiles]
            ) else { continue }

            for bottle in bottles {
                let name = bottle.lastPathComponent
                items.append(
                    ExperienceItem(
                        id: "bottle-\(source.label.lowercased())-\(name.lowercased())",
                        title: "\(name) (\(source.label))",
                        subtitle: "\(source.label) Windows Bottle · Apple Silicon GPTK",
                        surface: .steam,
                        badge: source.label,
                        launchURL: bottle,
                        filePath: bottle.path,
                        isLocalDiscovery: true,
                        friendCount: 0,
                        artworkName: "steam_helldivers"
                    )
                )
            }
        }
        return items
    }

    // MARK: - 4. Minecraft Instances (Modrinth & Prism Launcher)

    private func discoverMinecraftInstances() -> [ExperienceItem] {
        let fm = FileManager.default
        let home = fm.homeDirectoryForCurrentUser
        var items: [ExperienceItem] = []

        let modrinthProfiles = home.appendingPathComponent("Library/Application Support/ModrinthApp/profiles")
        if let dirs = try? fm.contentsOfDirectory(
            at: modrinthProfiles,
            includingPropertiesForKeys: [.isDirectoryKey],
            options: [.skipsHiddenFiles]
        ) {
            for dir in dirs.prefix(20) {
                let name = dir.lastPathComponent
                items.append(
                    ExperienceItem(
                        id: "mc-modrinth-\(name.lowercased())",
                        title: "Minecraft · \(name)",
                        subtitle: "Modrinth Modpack Instance · \(dir.path)",
                        surface: .steam,
                        badge: "Modrinth",
                        launchURL: URL(fileURLWithPath: "/Applications/Modrinth App.app"),
                        filePath: dir.path,
                        isLocalDiscovery: true,
                        friendCount: 0,
                        artworkName: "steam_helldivers"
                    )
                )
            }
        }

        let prismInstances = home.appendingPathComponent("Library/Application Support/PrismLauncher/instances")
        if let dirs = try? fm.contentsOfDirectory(
            at: prismInstances,
            includingPropertiesForKeys: [.isDirectoryKey],
            options: [.skipsHiddenFiles]
        ) {
            for dir in dirs.prefix(20) {
                let cfg = dir.appendingPathComponent("instance.cfg")
                guard fm.fileExists(atPath: cfg.path) else { continue }
                let rawCfg = (try? String(contentsOf: cfg, encoding: .utf8)) ?? ""
                let name = rawCfg
                    .split(separator: "\n")
                    .first(where: { $0.hasPrefix("name=") })
                    .map { String($0.dropFirst(5)) } ?? dir.lastPathComponent

                items.append(
                    ExperienceItem(
                        id: "mc-prism-\(dir.lastPathComponent.lowercased())",
                        title: "Minecraft · \(name)",
                        subtitle: "Prism Launcher Instance · \(dir.path)",
                        surface: .steam,
                        badge: "Prism MC",
                        launchURL: URL(fileURLWithPath: "/Applications/PrismLauncher.app"),
                        filePath: dir.path,
                        isLocalDiscovery: true,
                        friendCount: 0,
                        artworkName: "steam_helldivers"
                    )
                )
            }
        }

        return items
    }

    // MARK: - 5. Retro Emulators (RetroArch .lpl & OpenEmu ROMs)

    private func discoverEmulatorLibraries() -> [ExperienceItem] {
        let fm = FileManager.default
        let home = fm.homeDirectoryForCurrentUser
        var items: [ExperienceItem] = []

        // RetroArch JSON playlists
        let retroDir = home.appendingPathComponent("Library/Application Support/RetroArch/playlists")
        if let playlists = try? fm.contentsOfDirectory(at: retroDir, includingPropertiesForKeys: nil, options: [.skipsHiddenFiles]) {
            for file in playlists where file.pathExtension.lowercased() == "lpl" {
                guard let data = try? Data(contentsOf: file),
                      let root = try? JSONSerialization.jsonObject(with: data) as? [String: Any],
                      let entries = root["items"] as? [[String: Any]] else { continue }

                let systemName = file.deletingPathExtension().lastPathComponent
                for entry in entries.prefix(12) {
                    guard let label = entry["label"] as? String,
                          let path = entry["path"] as? String else { continue }
                    items.append(
                        ExperienceItem(
                            id: "retro-\(label.lowercased().replacingOccurrences(of: " ", with: "-"))",
                            title: label,
                            subtitle: "RetroArch · \(systemName)",
                            surface: .steam,
                            badge: systemName,
                            launchURL: URL(fileURLWithPath: "/Applications/RetroArch.app"),
                            filePath: path,
                            isLocalDiscovery: true,
                            friendCount: 0,
                            artworkName: "steam_helldivers"
                        )
                    )
                }
            }
        }

        // OpenEmu ROMs
        let openEmuRoms = home.appendingPathComponent("Library/Application Support/OpenEmu/Game Library/roms")
        if let systems = try? fm.contentsOfDirectory(at: openEmuRoms, includingPropertiesForKeys: [.isDirectoryKey], options: [.skipsHiddenFiles]) {
            for sysDir in systems {
                guard let roms = try? fm.contentsOfDirectory(at: sysDir, includingPropertiesForKeys: nil, options: [.skipsHiddenFiles]) else { continue }
                let console = sysDir.lastPathComponent
                for rom in roms.prefix(10) {
                    let title = rom.deletingPathExtension().lastPathComponent
                    items.append(
                        ExperienceItem(
                            id: "openemu-\(console.lowercased())-\(title.lowercased())",
                            title: title,
                            subtitle: "OpenEmu · \(console)",
                            surface: .steam,
                            badge: console,
                            launchURL: rom,
                            filePath: rom.path,
                            isLocalDiscovery: true,
                            friendCount: 0,
                            artworkName: "steam_helldivers"
                        )
                    )
                }
            }
        }

        return items
    }

    // MARK: - 6. Moonlight Local PC Streaming Hosts

    private func discoverMoonlightHosts() -> [ExperienceItem] {
        let plistURL = FileManager.default.homeDirectoryForCurrentUser
            .appendingPathComponent("Library/Preferences/com.moonlight-stream.Moonlight.plist")
        guard let dict = NSDictionary(contentsOf: plistURL) as? [String: Any] else { return [] }

        var items: [ExperienceItem] = []
        if let hosts = dict["hosts"] as? [[String: Any]] {
            for host in hosts.prefix(6) {
                let name = (host["hostname"] as? String) ?? (host["localaddress"] as? String) ?? "Gaming PC"
                items.append(
                    ExperienceItem(
                        id: "moonlight-\(name.lowercased().replacingOccurrences(of: " ", with: "-"))",
                        title: "Stream: \(name)",
                        subtitle: "Moonlight / Sunshine · Local PC Game Stream",
                        surface: .steam,
                        badge: "Moonlight PC",
                        launchURL: URL(fileURLWithPath: "/Applications/Moonlight.app"),
                        filePath: "/Applications/Moonlight.app",
                        isLocalDiscovery: true,
                        friendCount: 0,
                        artworkName: "steam_helldivers"
                    )
                )
            }
        }
        return items
    }

    // MARK: - 7. Godot & Unity Local Projects

    private func discoverGodotAndUnityProjects() -> [ExperienceItem] {
        let fm = FileManager.default
        let home = fm.homeDirectoryForCurrentUser
        let roots = [
            home.appendingPathComponent("Documents/Unity Projects"),
            home.appendingPathComponent("Documents/Godot"),
            home.appendingPathComponent("Projects")
        ]

        var items: [ExperienceItem] = []
        for root in roots {
            guard let dirs = try? fm.contentsOfDirectory(
                at: root,
                includingPropertiesForKeys: [.isDirectoryKey],
                options: [.skipsHiddenFiles]
            ) else { continue }

            for dir in dirs {
                let godotFile = dir.appendingPathComponent("project.godot")
                let unityMarker = dir.appendingPathComponent("ProjectSettings/ProjectVersion.txt")
                if fm.fileExists(atPath: godotFile.path) {
                    let title = dir.lastPathComponent
                    items.append(
                        ExperienceItem(
                            id: "godot-\(title.lowercased())",
                            title: title,
                            subtitle: "Godot Project · \(dir.path)",
                            surface: .godot,
                            badge: "Godot",
                            launchURL: godotFile,
                            filePath: dir.path,
                            isLocalDiscovery: true,
                            friendCount: 0,
                            artworkName: "ue5_neonalley"
                        )
                    )
                } else if fm.fileExists(atPath: unityMarker.path) {
                    let title = dir.lastPathComponent
                    items.append(
                        ExperienceItem(
                            id: "unity-\(title.lowercased())",
                            title: title,
                            subtitle: "Unity Project · \(dir.path)",
                            surface: .unity,
                            badge: "Unity",
                            launchURL: dir,
                            filePath: dir.path,
                            isLocalDiscovery: true,
                            friendCount: 0,
                            artworkName: "ue5_neonalley"
                        )
                    )
                }
            }
        }
        return items
    }
}

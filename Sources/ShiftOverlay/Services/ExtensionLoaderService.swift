import Foundation

/// Drop-in Raycast-style user extension loader scanning ~/.config/capslock/extensions/*/shift-ext.json
struct ExtensionLoaderService: Sendable {
    var extensionsDirectory: URL {
        CapslockPaths.directory("extensions")
    }

    func loadOrSeedExtensions() -> [UserExtensionManifest] {
        let fm = FileManager.default
        try? fm.createDirectory(at: extensionsDirectory, withIntermediateDirectories: true)

        let loaded = scanDisk()
        if !loaded.isEmpty {
            return loaded
        }

        // Seed a clean starter extension so users immediately have a working template on disk
        let starterDir = extensionsDirectory.appendingPathComponent("starter-world-tools", isDirectory: true)
        try? fm.createDirectory(at: starterDir, withIntermediateDirectories: true)
        let starter = UserExtensionManifest(
            id: "starter-world-tools",
            name: "World & Mod Quickpack",
            category: "Drop-In Extension",
            surface: "spawn",
            version: "1.0.0",
            commands: [
                UserExtensionCommand(
                    id: "ext-spawn-home",
                    title: "Open Spawn Worlds Hub",
                    subtitle: "Launches spawn.co in your browser",
                    voicePhrase: "open spawn hub",
                    actionType: "uri",
                    target: "https://spawn.co"
                ),
                UserExtensionCommand(
                    id: "ext-vr-ping",
                    title: "Send VRChat Squad Ready Ping (OSC)",
                    subtitle: "Sends /chatbox/input over UDP 127.0.0.1:9000",
                    voicePhrase: "ping vr squad",
                    actionType: "osc",
                    target: "[SHIFT] Squad ready — dropping in!"
                ),
                UserExtensionCommand(
                    id: "ext-modrinth",
                    title: "Open Modrinth Modpacks",
                    subtitle: "Quick jump to Modrinth multiplayer modpacks",
                    voicePhrase: "open modrinth",
                    actionType: "uri",
                    target: "https://modrinth.com"
                )
            ]
        )

        let encoder = JSONEncoder()
        encoder.outputFormatting = [.prettyPrinted, .sortedKeys]
        if let data = try? encoder.encode(starter) {
            try? data.write(to: starterDir.appendingPathComponent("shift-ext.json"), options: [.atomic])
        }
        return [starter]
    }

    private func scanDisk() -> [UserExtensionManifest] {
        let fm = FileManager.default
        guard let folders = try? fm.contentsOfDirectory(
            at: extensionsDirectory,
            includingPropertiesForKeys: [.isDirectoryKey],
            options: [.skipsHiddenFiles]
        ) else {
            return []
        }

        var manifests: [UserExtensionManifest] = []
        for folder in folders {
            let manifestURL = folder.appendingPathComponent("shift-ext.json")
            guard let data = try? Data(contentsOf: manifestURL),
                  let manifest = try? JSONDecoder().decode(UserExtensionManifest.self, from: data) else {
                continue
            }
            manifests.append(manifest)
        }
        return manifests.sorted { $0.name.localizedCaseInsensitiveCompare($1.name) == .orderedAscending }
    }
}

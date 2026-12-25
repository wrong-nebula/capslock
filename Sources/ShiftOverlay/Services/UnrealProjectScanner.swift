import AppKit
import Foundation

struct UnrealProjectScanner: Sendable {
    let remoteControlBaseURL = URL(string: "http://127.0.0.1:30010")!

    func discoverProjects() -> [ExperienceItem] {
        let home = FileManager.default.homeDirectoryForCurrentUser
        let searchRoots = [
            home.appendingPathComponent("Documents/Unreal Projects"),
            home.appendingPathComponent("Unreal Projects")
        ]

        var found: [ExperienceItem] = []
        let fm = FileManager.default

        for root in searchRoots {
            guard let subdirs = try? fm.contentsOfDirectory(
                at: root,
                includingPropertiesForKeys: [.isDirectoryKey],
                options: [.skipsHiddenFiles]
            ) else {
                continue
            }

            for dir in subdirs {
                guard let children = try? fm.contentsOfDirectory(
                    at: dir,
                    includingPropertiesForKeys: nil,
                    options: [.skipsHiddenFiles]
                ) else {
                    continue
                }
                for child in children where child.pathExtension == "uproject" {
                    let projectName = child.deletingPathExtension().lastPathComponent
                    found.append(
                        ExperienceItem(
                            id: "ue-\(projectName.lowercased())",
                            title: projectName,
                            subtitle: "Unreal Engine Project · \(dir.lastPathComponent)",
                            surface: .unreal,
                            badge: ".uproject",
                            launchURL: child,
                            filePath: child.path,
                            isLocalDiscovery: true,
                            friendCount: 0
                        )
                    )
                }
            }
        }

        return found.sorted { $0.title.localizedCaseInsensitiveCompare($1.title) == .orderedAscending }
    }

    func probeRemoteControlAPI() async -> Bool {
        var request = URLRequest(url: remoteControlBaseURL.appendingPathComponent("remote/info"))
        request.timeoutInterval = 0.6
        do {
            let (_, response) = try await URLSession.shared.data(for: request)
            if let http = response as? HTTPURLResponse {
                return (200...299).contains(http.statusCode)
            }
            return false
        } catch {
            return false
        }
    }

    func sendRemoteControlConsoleCommand(_ command: String) async -> Bool {
        var request = URLRequest(url: remoteControlBaseURL.appendingPathComponent("remote/object/call"))
        request.httpMethod = "PUT"
        request.timeoutInterval = 1.2
        request.setValue("application/json", forHTTPHeaderField: "Content-Type")

        let payload: [String: Any] = [
            "objectPath": "/Script/Engine.Default__KismetSystemLibrary",
            "functionName": "ExecuteConsoleCommand",
            "parameters": [
                "Command": command
            ]
        ]

        guard let body = try? JSONSerialization.data(withJSONObject: payload) else {
            return false
        }
        request.httpBody = body

        do {
            let (_, response) = try await URLSession.shared.data(for: request)
            if let http = response as? HTTPURLResponse {
                return (200...299).contains(http.statusCode)
            }
            return false
        } catch {
            return false
        }
    }

    @MainActor
    func openProject(at path: String) -> Bool {
        NSWorkspace.shared.open(URL(fileURLWithPath: path))
    }
}

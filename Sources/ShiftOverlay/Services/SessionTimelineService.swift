import Foundation

/// Local-only session memory ring buffer stored at ~/.config/capslock/timeline.jsonl (mode 0600).
/// Never leaves your Mac; powers instant local session digests ("summarize session").
struct SessionTimelineService: Sendable {
    var timelineFileURL: URL {
        CapslockPaths.file("timeline.jsonl")
    }

    func loadRecent(limit: Int = 80) -> [TimelineEvent] {
        guard let content = try? String(contentsOf: timelineFileURL, encoding: .utf8) else {
            return []
        }
        let lines = content.split(separator: "\n", omittingEmptySubsequences: true)
        var events: [TimelineEvent] = []
        for line in lines.suffix(limit) {
            if let data = line.data(using: .utf8),
               let ev = try? JSONDecoder().decode(TimelineEvent.self, from: data) {
                events.append(ev)
            }
        }
        return events.reversed()
    }

    func append(_ event: TimelineEvent) {
        let fm = FileManager.default
        let dir = timelineFileURL.deletingLastPathComponent()
        try? fm.createDirectory(at: dir, withIntermediateDirectories: true)

        guard let data = try? JSONEncoder().encode(event),
              var line = String(data: data, encoding: .utf8) else {
            return
        }
        line.append("\n")
        let lineData = Data(line.utf8)

        if !fm.fileExists(atPath: timelineFileURL.path) {
            fm.createFile(
                atPath: timelineFileURL.path,
                contents: lineData,
                attributes: [.posixPermissions: 0o600]
            )
        } else if let handle = try? FileHandle(forWritingTo: timelineFileURL) {
            defer { try? handle.close() }
            _ = try? handle.seekToEnd()
            try? handle.write(contentsOf: lineData)
            compactIfOversized()
        }
    }

    /// Ring-buffer compaction: keeps timeline.jsonl bounded to the newest 400 events (~60 KB)
    /// once it exceeds 256 KB so boot reads stay sub-millisecond permanently.
    func compactIfOversized(maxBytes: Int = 262_144, keepLines: Int = 400) {
        let fm = FileManager.default
        guard let attrs = try? fm.attributesOfItem(atPath: timelineFileURL.path),
              let size = attrs[.size] as? Int,
              size > maxBytes,
              let content = try? String(contentsOf: timelineFileURL, encoding: .utf8) else {
            return
        }
        let trimmed = content
            .split(separator: "\n", omittingEmptySubsequences: true)
            .suffix(keepLines)
            .joined(separator: "\n") + "\n"
        try? Data(trimmed.utf8).write(to: timelineFileURL, options: [.atomic])
        try? fm.setAttributes([.posixPermissions: 0o600], ofItemAtPath: timelineFileURL.path)
    }

    func buildDigest(events: [TimelineEvent]) -> String {
        guard let latest = events.first else { return "Nothing has happened yet." }
        func count(_ kind: TimelineKind, _ one: String, _ many: String) -> String? {
            let total = events.filter { $0.kind == kind }.count
            return total == 0 ? nil : "\(total) \(total == 1 ? one : many)"
        }
        let parts = [
            count(.voice, "voice command", "voice commands"),
            count(.workflow, "Shift", "Shifts"),
            count(.skydive, "screen action", "screen actions"),
            count(.mesh, "agent message", "agent messages"),
            count(.liveOps, "game tweak", "game tweaks"),
            count(.daemon, "message from other apps", "messages from other apps"),
            count(.system, "app event", "app events")
        ].compactMap { $0 }
        return "\(parts.joined(separator: ", ")). Latest: \(latest.title)"
    }
}

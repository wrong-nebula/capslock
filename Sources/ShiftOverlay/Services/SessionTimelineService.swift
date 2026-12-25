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
        guard !events.isEmpty else { return "No session events logged yet." }
        let meshCount = events.filter { $0.kind == .mesh }.count
        let voiceCount = events.filter { $0.kind == .voice }.count
        let wfCount = events.filter { $0.kind == .workflow }.count
        let skydiveCount = events.filter { $0.kind == .skydive }.count
        let daemonCount = events.filter { $0.kind == .daemon }.count
        let latest = events.first?.title ?? ""
        return "Session digest (\(events.count) events): \(voiceCount) voice · \(meshCount) mesh · \(wfCount) shifts · \(skydiveCount) skydive · \(daemonCount) daemon. Latest: \(latest)"
    }
}

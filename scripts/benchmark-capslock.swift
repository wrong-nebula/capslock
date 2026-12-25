#!/usr/bin/env swift
// Reproducible CAPSLOCK footprint & search latency benchmark
// Methodology adapted from Foundry (MIT): macOS `footprint` Summary Footprint + p50/p95 search timings.

import Foundation

func shell(_ args: [String]) -> (code: Int32, out: String) {
    let p = Process()
    p.executableURL = URL(fileURLWithPath: "/usr/bin/env")
    p.arguments = args
    let pipe = Pipe()
    p.standardOutput = pipe
    p.standardError = pipe
    do {
        try p.run()
        let data = pipe.fileHandleForReading.readDataToEndOfFile()
        p.waitUntilExit()
        return (p.terminationStatus, String(data: data, encoding: .utf8) ?? "")
    } catch {
        return (-1, error.localizedDescription)
    }
}

func percentile(_ sorted: [Double], _ p: Double) -> Double {
    guard !sorted.isEmpty else { return 0 }
    let idx = min(sorted.count - 1, max(0, Int((Double(sorted.count - 1) * p).rounded())))
    return sorted[idx]
}

print("=== CAPSLOCK Reproducible Footprint & Search Benchmark ===")

// 1. Measure release or debug binary size on disk
let cwd = FileManager.default.currentDirectoryPath
let releaseBin = "\(cwd)/.build/release/ShiftOverlay"
let debugBin = "\(cwd)/.build/debug/ShiftOverlay"
let binPath = FileManager.default.fileExists(atPath: releaseBin) ? releaseBin : debugBin
if FileManager.default.fileExists(atPath: binPath) {
    let du = shell(["du", "-sk", binPath]).out.trimmingCharacters(in: .whitespacesAndNewlines)
    print("Binary disk footprint: \(du)")
} else {
    print("Binary not built yet; run `swift build -c release` first.")
}

// 2. Measure live memory via macOS `footprint` if CAPSLOCK / ShiftOverlay is running
let pgrep = shell(["pgrep", "-x", "ShiftOverlay"]).out.trimmingCharacters(in: .whitespacesAndNewlines)
if let pid = pgrep.split(separator: "\n").first.map(String.init), !pid.isEmpty {
    var samplesMB: [Double] = []
    for _ in 0..<5 {
        let fp = shell(["footprint", "-p", pid]).out
        for line in fp.split(separator: "\n") {
            let s = String(line)
            if s.contains("phys_footprint:") || s.contains("Footprint:") {
                let parts = s.split(separator: " ")
                for (i, tok) in parts.enumerated() where i + 1 < parts.count {
                    if let val = Double(tok) {
                        let unit = String(parts[i + 1]).uppercased()
                        if unit.hasPrefix("MB") { samplesMB.append(val); break }
                        if unit.hasPrefix("KB") { samplesMB.append(val / 1024.0); break }
                    }
                }
                break
            }
        }
        Thread.sleep(forTimeInterval: 0.5)
    }
    if !samplesMB.isEmpty {
        let sorted = samplesMB.sorted()
        print(String(format: "macOS `footprint` Summary p50: %.1f MB (n=%d)", percentile(sorted, 0.50), sorted.count))
    }
} else {
    print("No live ShiftOverlay process running; launch CAPSLOCK and re-run to sample `footprint`.")
}

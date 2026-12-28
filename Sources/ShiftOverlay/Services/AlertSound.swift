import AudioToolbox
import Foundation

/// Short sounds that must not end up in a clip. macOS plays these in its own sound process,
/// while `NSSound` plays inside CAPSLOCK, where a recording can pick it up.
@MainActor
enum AlertSound: String {
    case saved = "Glass"
    case failed = "Basso"

    private static var loaded: [AlertSound: SystemSoundID] = [:]

    var fileURL: URL { URL(fileURLWithPath: "/System/Library/Sounds/\(rawValue).aiff") }

    func play() {
        guard let id = soundID() else { return }
        AudioServicesPlaySystemSound(id)
    }

    func soundID() -> SystemSoundID? {
        if let id = Self.loaded[self] { return id }
        var id: SystemSoundID = 0
        guard AudioServicesCreateSystemSoundID(fileURL as CFURL, &id) == kAudioServicesNoError else { return nil }
        // Play even when "Play user interface sound effects" is off: this is the only sign that a clip was saved.
        var isUISound: UInt32 = 0
        AudioServicesSetProperty(
            kAudioServicesPropertyIsUISound, UInt32(MemoryLayout<SystemSoundID>.size), &id,
            UInt32(MemoryLayout<UInt32>.size), &isUISound
        )
        Self.loaded[self] = id
        return id
    }
}

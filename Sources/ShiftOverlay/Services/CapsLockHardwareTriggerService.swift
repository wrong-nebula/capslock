import AppKit
import ApplicationServices
import Foundation

/// Nonisolated box for CGEventTap C-callback storage so Swift 6 never runs @MainActor executor
/// assertions inside the CoreGraphics C callback.
private final class CapsLockTapContext: @unchecked Sendable {
    var eventTap: CFMachPort?
    let onTransition: @Sendable (Bool) -> Void

    init(onTransition: @escaping @Sendable (Bool) -> Void) {
        self.onTransition = onTransition
    }
}

/// Opt-in Physical Caps Lock (`⇪`) Hardware Trigger via `CGEventTap` (requires macOS Accessibility).
/// - Tap `⇪` (< 280ms): toggles CAPSLOCK overlay instantly (suppresses ALL CAPS flip)
/// - Hold `⇪` (>= 280ms): Push-to-Talk Voice Control (release stops listening & executes!)
/// - Shift + `⇪`: passes through untouched so you can still toggle real ALL CAPS whenever needed.
@MainActor
final class CapsLockHardwareTriggerService {
    var onTapToggleOverlay: (@MainActor () -> Void)?
    var onHoldVoiceStart: (@MainActor () -> Void)?
    var onHoldVoiceEnd: (@MainActor () -> Void)?

    private(set) var isActive: Bool = false

    private var tapContext: CapsLockTapContext?
    private var runLoopSource: CFRunLoopSource?
    private var isKeyDown: Bool = false
    private var keyDownTimestamp: TimeInterval = 0
    private var holdFired: Bool = false
    private var holdTask: Task<Void, Never>?

    var hasAccessibilityPermission: Bool {
        AXIsProcessTrusted()
    }

    @discardableResult
    func start(promptForPermission: Bool = false) -> Bool {
        stop()
        if promptForPermission {
            let options = ["AXTrustedCheckOptionPrompt": true] as CFDictionary
            _ = AXIsProcessTrustedWithOptions(options)
        }
        guard AXIsProcessTrusted() else {
            isActive = false
            return false
        }

        let ctx = CapsLockTapContext { [weak self] isEngaged in
            Task { @MainActor [weak self] in
                self?.handleCapsLockTransition(isEngaged: isEngaged)
            }
        }

        guard let tap = Self.createTapNonisolated(context: ctx) else {
            isActive = false
            return false
        }

        ctx.eventTap = tap
        let source = CFMachPortCreateRunLoopSource(kCFAllocatorDefault, tap, 0)
        CFRunLoopAddSource(CFRunLoopGetMain(), source, .commonModes)
        CGEvent.tapEnable(tap: tap, enable: true)

        tapContext = ctx
        runLoopSource = source
        isActive = true
        return true
    }

    func stop() {
        holdTask?.cancel()
        holdTask = nil
        if let tap = tapContext?.eventTap {
            CGEvent.tapEnable(tap: tap, enable: false)
        }
        if let source = runLoopSource {
            CFRunLoopRemoveSource(CFRunLoopGetMain(), source, .commonModes)
        }
        tapContext?.eventTap = nil
        tapContext = nil
        runLoopSource = nil
        isKeyDown = false
        holdFired = false
        isActive = false
    }

    private nonisolated static func createTapNonisolated(context: CapsLockTapContext) -> CFMachPort? {
        let mask: CGEventMask = (1 << CGEventType.flagsChanged.rawValue)
        let userInfo = Unmanaged.passUnretained(context).toOpaque()
        return CGEvent.tapCreate(
            tap: .cgSessionEventTap,
            place: .headInsertEventTap,
            options: .defaultTap,
            eventsOfInterest: mask,
            callback: { _, type, event, refcon in
                guard let refcon else { return Unmanaged.passUnretained(event) }
                let ctx = Unmanaged<CapsLockTapContext>.fromOpaque(refcon).takeUnretainedValue()
                if type == .tapDisabledByTimeout || type == .tapDisabledByUserInput {
                    if let tap = ctx.eventTap {
                        CGEvent.tapEnable(tap: tap, enable: true)
                    }
                    return Unmanaged.passUnretained(event)
                }

                let keyCode = event.getIntegerValueField(.keyboardEventKeycode)
                guard keyCode == 57 else {
                    return Unmanaged.passUnretained(event)
                }

                // Shift + Caps Lock passes through for real ALL CAPS
                if event.flags.contains(.maskShift) {
                    return Unmanaged.passUnretained(event)
                }

                let capsDown = event.flags.contains(.maskAlphaShift)
                ctx.onTransition(capsDown)
                return nil
            },
            userInfo: userInfo
        )
    }

    private func handleCapsLockTransition(isEngaged: Bool) {
        let now = ProcessInfo.processInfo.systemUptime
        if isEngaged && !isKeyDown {
            isKeyDown = true
            holdFired = false
            keyDownTimestamp = now
            holdTask?.cancel()
            holdTask = Task { [weak self] in
                try? await Task.sleep(for: .milliseconds(280))
                guard !Task.isCancelled, let self, self.isKeyDown else { return }
                self.holdFired = true
                self.onHoldVoiceStart?()
            }
        } else if !isEngaged && isKeyDown {
            isKeyDown = false
            holdTask?.cancel()
            holdTask = nil
            if holdFired {
                holdFired = false
                onHoldVoiceEnd?()
            } else if now - keyDownTimestamp < 0.28 {
                onTapToggleOverlay?()
            }
        }
    }
}

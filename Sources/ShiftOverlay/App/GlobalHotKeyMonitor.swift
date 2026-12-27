import Carbon
import Foundation

@MainActor
final class GlobalHotKeyMonitor {
    private var overlayHotKeyRef: EventHotKeyRef?
    private var voiceHotKeyRef: EventHotKeyRef?
    private var clipHotKeyRef: EventHotKeyRef?
    private var eventHandlerRef: EventHandlerRef?
    private var overlayHandler: (@MainActor () -> Void)?
    private var voiceHandler: (@MainActor () -> Void)?
    private var clipHandler: (@MainActor () -> Void)?

    private(set) var registeredShortcut: HotKeyShortcut?
    private(set) var registeredVoiceShortcut: HotKeyShortcut?

    private static var activeInstance: GlobalHotKeyMonitor?

    /// Attempts to register `preferred`; if already claimed by macOS or another app,
    /// steps through `HotKeyShortcut.fallbackChain` and returns whichever succeeded.
    @discardableResult
    func registerFirstAvailable(
        preferred: HotKeyShortcut?,
        onTrigger: @escaping @MainActor () -> Void
    ) -> HotKeyShortcut? {
        var candidates: [HotKeyShortcut] = []
        if let preferred {
            candidates.append(preferred)
        }
        for fallback in HotKeyShortcut.fallbackChain where !candidates.contains(fallback) {
            candidates.append(fallback)
        }

        for candidate in candidates {
            if register(candidate, onTrigger: onTrigger) {
                return candidate
            }
        }
        return nil
    }

    @discardableResult
    func register(_ shortcut: HotKeyShortcut, onTrigger: @escaping @MainActor () -> Void) -> Bool {
        let previousShortcut = registeredShortcut
        let previousHandler = overlayHandler

        if let overlayHotKeyRef {
            UnregisterEventHotKey(overlayHotKeyRef)
            self.overlayHotKeyRef = nil
        }
        ensureEventHandlerInstalled()
        overlayHandler = onTrigger
        GlobalHotKeyMonitor.activeInstance = self

        let hotKeyID = EventHotKeyID(signature: OSType(0x53484654), id: 1) // "SHFT" #1 = Overlay
        var ref: EventHotKeyRef?
        let status = RegisterEventHotKey(
            shortcut.keyCode,
            shortcut.carbonModifiers,
            hotKeyID,
            GetApplicationEventTarget(),
            OptionBits(kEventHotKeyExclusive),
            &ref
        )

        if status == noErr, let ref {
            overlayHotKeyRef = ref
            registeredShortcut = shortcut
            return true
        }

        if let previousShortcut, let previousHandler {
            overlayHandler = previousHandler
            var restoreRef: EventHotKeyRef?
            let restoreStatus = RegisterEventHotKey(
                previousShortcut.keyCode,
                previousShortcut.carbonModifiers,
                hotKeyID,
                GetApplicationEventTarget(),
                0,
                &restoreRef
            )
            if restoreStatus == noErr, let restoreRef {
                overlayHotKeyRef = restoreRef
                registeredShortcut = previousShortcut
            }
        }
        return false
    }

    /// Registers a dedicated global Push-to-Talk Voice shortcut (tries ⌃⌥V, then ⌥⇧V, then ⌘⇧V)
    @discardableResult
    func registerVoicePTT(onTrigger: @escaping @MainActor () -> Void) -> HotKeyShortcut? {
        if let voiceHotKeyRef {
            UnregisterEventHotKey(voiceHotKeyRef)
            self.voiceHotKeyRef = nil
        }
        ensureEventHandlerInstalled()
        voiceHandler = onTrigger
        GlobalHotKeyMonitor.activeInstance = self

        let voiceCandidates: [HotKeyShortcut] = [
            HotKeyShortcut(keyCode: UInt32(kVK_ANSI_V), carbonModifiers: UInt32(controlKey | optionKey)),
            HotKeyShortcut(keyCode: UInt32(kVK_ANSI_V), carbonModifiers: UInt32(optionKey | shiftKey)),
            HotKeyShortcut(keyCode: UInt32(kVK_ANSI_V), carbonModifiers: UInt32(controlKey | shiftKey))
        ]

        let voiceID = EventHotKeyID(signature: OSType(0x53484654), id: 2) // "SHFT" #2 = Voice PTT
        for candidate in voiceCandidates where candidate != registeredShortcut {
            var ref: EventHotKeyRef?
            let status = RegisterEventHotKey(
                candidate.keyCode,
                candidate.carbonModifiers,
                voiceID,
                GetApplicationEventTarget(),
                OptionBits(kEventHotKeyExclusive),
                &ref
            )
            if status == noErr, let ref {
                voiceHotKeyRef = ref
                registeredVoiceShortcut = candidate
                return candidate
            }
        }
        return nil
    }

    /// Registers the global Save Clip shortcut (tries ⌃⌥C, then ⌥⇧C, then ⌃⇧C).
    @discardableResult
    func registerSaveClip(onTrigger: @escaping @MainActor () -> Void) -> HotKeyShortcut? {
        unregisterSaveClip()
        ensureEventHandlerInstalled()
        clipHandler = onTrigger
        GlobalHotKeyMonitor.activeInstance = self

        let clipID = EventHotKeyID(signature: OSType(0x53484654), id: 3) // "SHFT" #3 = Save Clip
        for modifiers in [controlKey | optionKey, optionKey | shiftKey, controlKey | shiftKey] {
            let candidate = HotKeyShortcut(keyCode: UInt32(kVK_ANSI_C), carbonModifiers: UInt32(modifiers))
            guard candidate != registeredShortcut else { continue }
            var ref: EventHotKeyRef?
            let status = RegisterEventHotKey(
                candidate.keyCode,
                candidate.carbonModifiers,
                clipID,
                GetApplicationEventTarget(),
                OptionBits(kEventHotKeyExclusive),
                &ref
            )
            if status == noErr, let ref {
                clipHotKeyRef = ref
                return candidate
            }
        }
        return nil
    }

    func unregisterSaveClip() {
        if let clipHotKeyRef {
            UnregisterEventHotKey(clipHotKeyRef)
            self.clipHotKeyRef = nil
        }
        clipHandler = nil
    }

    func unregister() {
        unregisterSaveClip()
        if let overlayHotKeyRef {
            UnregisterEventHotKey(overlayHotKeyRef)
            self.overlayHotKeyRef = nil
        }
        if let voiceHotKeyRef {
            UnregisterEventHotKey(voiceHotKeyRef)
            self.voiceHotKeyRef = nil
        }
        if let eventHandlerRef {
            RemoveEventHandler(eventHandlerRef)
            self.eventHandlerRef = nil
        }
        overlayHandler = nil
        voiceHandler = nil
        registeredShortcut = nil
        registeredVoiceShortcut = nil
    }

    private func ensureEventHandlerInstalled() {
        guard eventHandlerRef == nil else { return }
        var eventType = EventTypeSpec(
            eventClass: OSType(kEventClassKeyboard),
            eventKind: UInt32(kEventHotKeyPressed)
        )
        let callback: EventHandlerUPP = { _, event, _ in
            var hotKeyID = EventHotKeyID()
            GetEventParameter(
                event,
                EventParamName(kEventParamDirectObject),
                EventParamType(typeEventHotKeyID),
                nil,
                MemoryLayout<EventHotKeyID>.size,
                nil,
                &hotKeyID
            )
            let id = hotKeyID.id
            Task { @MainActor in
                switch id {
                case 2: GlobalHotKeyMonitor.activeInstance?.voiceHandler?()
                case 3: GlobalHotKeyMonitor.activeInstance?.clipHandler?()
                default: GlobalHotKeyMonitor.activeInstance?.overlayHandler?()
                }
            }
            return noErr
        }
        InstallEventHandler(
            GetApplicationEventTarget(),
            callback,
            1,
            &eventType,
            nil,
            &eventHandlerRef
        )
    }
}

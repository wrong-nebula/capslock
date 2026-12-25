import AppKit
import ApplicationServices
import Foundation

/// Native macOS Accessibility (AXUIElement) Skydive engine:
/// - Scans the frontmost app's live clickable controls (#1, #2, #3...)
/// - Performs real background AXPress by number or label (T1, 0 LLM tokens)
/// - Tiles / resizes windows via AXPosition & AXSize (T2, 0 LLM tokens)
/// - Falls back to zero-permission Practice targets when Accessibility isn't granted yet.
@MainActor
final class SkydiveEngineService {
    enum WindowTilePreset: String, Sendable {
        case left
        case right
        case maximize
        case center
    }

    private var liveElementsByNumber: [Int: AXUIElement] = [:]
    private(set) var lastScannedAppName: String = "Desktop"
    private let safetyGate = SafetyGate()

    var isAccessibilityTrusted: Bool {
        AXIsProcessTrusted()
    }

    func requestAccessibilityPrompt() {
        let key = "AXTrustedCheckOptionPrompt" as CFString
        let options = [key: kCFBooleanTrue!] as CFDictionary
        _ = AXIsProcessTrustedWithOptions(options)
    }

    func openAccessibilitySettings() {
        if let url = URL(string: "x-apple.systempreferences:com.apple.preference.security?Privacy_Accessibility") {
            NSWorkspace.shared.open(url)
        }
    }

    func scanActiveWindowTargets(maxTargets: Int = 24) -> [SkydiveTarget] {
        liveElementsByNumber.removeAll()

        guard isAccessibilityTrusted else {
            lastScannedAppName = "Practice Sandbox (Grant Accessibility for live AX)"
            return buildPracticeTargets()
        }

        // Prefer the frontmost non-SHIFT app so scanning while Overlay is open targets the app underneath
        let myPID = ProcessInfo.processInfo.processIdentifier
        let candidateApp = NSWorkspace.shared.runningApplications.first { app in
            app.isActive && app.processIdentifier != myPID
        } ?? NSWorkspace.shared.runningApplications.first { app in
            app.activationPolicy == .regular && app.processIdentifier != myPID && !app.isHidden
        }

        guard let targetApp = candidateApp else {
            lastScannedAppName = "Practice Sandbox"
            return buildPracticeTargets()
        }

        lastScannedAppName = targetApp.localizedName ?? "Active Window"
        let appElement = AXUIElementCreateApplication(targetApp.processIdentifier)

        var windowRef: CFTypeRef?
        let focusResult = AXUIElementCopyAttributeValue(appElement, kAXFocusedWindowAttribute as CFString, &windowRef)
        let rootElement: AXUIElement
        if focusResult == .success, let ref = windowRef, CFGetTypeID(ref) == AXUIElementGetTypeID() {
            rootElement = unsafeDowncast(ref, to: AXUIElement.self)
        } else {
            rootElement = appElement
        }

        var targets: [SkydiveTarget] = []
        var queue: [(AXUIElement, Int)] = [(rootElement, 0)]
        var visited = 0

        let clickableRoles: Set<String> = [
            "AXButton", "AXCheckBox", "AXRadioButton", "AXMenuButton",
            "AXPopUpButton", "AXLink", "AXTab", "AXTextField", "AXSearchField"
        ]

        while !queue.isEmpty && targets.count < maxTargets && visited < 420 {
            let (element, depth) = queue.removeFirst()
            visited += 1
            if depth > 7 { continue }

            let role = copyStringAttribute(element, kAXRoleAttribute as CFString) ?? ""
            if role == "AXSecureTextField" {
                continue // SafetyGate never exposes password fields
            }

            if clickableRoles.contains(role),
               let frame = copyFrame(element),
               frame.width >= 14, frame.height >= 14,
               frame.origin.x >= -10, frame.origin.y >= 0 {
                let rawTitle =
                    copyStringAttribute(element, kAXTitleAttribute as CFString) ??
                    copyStringAttribute(element, kAXDescriptionAttribute as CFString) ??
                    copyStringAttribute(element, kAXHelpAttribute as CFString) ??
                    role.replacingOccurrences(of: "AX", with: "")
                let cleanTitle = rawTitle.trimmingCharacters(in: .whitespacesAndNewlines)
                let number = targets.count + 1
                liveElementsByNumber[number] = element
                targets.append(
                    SkydiveTarget(
                        id: number,
                        number: number,
                        title: cleanTitle.isEmpty ? role.replacingOccurrences(of: "AX", with: "") : cleanTitle,
                        role: role,
                        frame: frame,
                        isSimulated: false
                    )
                )
            }

            if let children = copyChildren(element) {
                for child in children.prefix(36) {
                    queue.append((child, depth + 1))
                }
            }
        }

        if targets.isEmpty {
            return buildPracticeTargets()
        }
        return targets
    }

    func pressTarget(number: Int, targets: [SkydiveTarget]) -> (ok: Bool, message: String) {
        guard let target = targets.first(where: { $0.number == number }) else {
            return (false, "No Skydive target #\(number) visible")
        }

        if case .blocked(let reason) = safetyGate.evaluate(utterance: target.title, targetRole: target.role) {
            return (false, reason)
        }

        if target.isSimulated {
            return (true, "Practice AXPress #\(number) (\(target.title)) · 0 tokens")
        }

        guard let element = liveElementsByNumber[number] else {
            return (false, "Target #\(number) went stale — rescan screen numbers")
        }

        let result = AXUIElementPerformAction(element, kAXPressAction as CFString)
        if result == .success {
            return (true, "AXPress #\(number) (\(target.title)) in \(lastScannedAppName)")
        }
        return (false, "AXPress #\(number) returned status \(result.rawValue)")
    }

    func pressTarget(matchingLabel query: String, targets: [SkydiveTarget]) -> (ok: Bool, message: String)? {
        let lower = query.lowercased()
        guard let match = targets.first(where: { $0.title.lowercased().contains(lower) }) else {
            return nil
        }
        return pressTarget(number: match.number, targets: targets)
    }

    func tileFrontmostWindow(_ preset: WindowTilePreset) -> (ok: Bool, message: String) {
        guard isAccessibilityTrusted else {
            return (false, "Window tiling needs Accessibility permission — click Grant AX in Voice tab")
        }
        guard let screen = NSScreen.main ?? NSScreen.screens.first else {
            return (false, "No display available")
        }

        let myPID = ProcessInfo.processInfo.processIdentifier
        guard let targetApp = NSWorkspace.shared.runningApplications.first(where: {
            $0.activationPolicy == .regular && $0.processIdentifier != myPID && !$0.isHidden
        }) else {
            return (false, "No target window found")
        }

        let appElement = AXUIElementCreateApplication(targetApp.processIdentifier)
        var windowRef: CFTypeRef?
        guard AXUIElementCopyAttributeValue(appElement, kAXFocusedWindowAttribute as CFString, &windowRef) == .success,
              let ref = windowRef,
              CFGetTypeID(ref) == AXUIElementGetTypeID() else {
            return (false, "Could not inspect focused window of \(targetApp.localizedName ?? "App")")
        }

        let window = unsafeDowncast(ref, to: AXUIElement.self)
        let full = screen.frame
        let visible = screen.visibleFrame
        let menuBarOffset = full.maxY - visible.maxY

        let targetRect: CGRect
        switch preset {
        case .left:
            targetRect = CGRect(x: visible.minX, y: menuBarOffset, width: visible.width / 2, height: visible.height)
        case .right:
            targetRect = CGRect(x: visible.minX + visible.width / 2, y: menuBarOffset, width: visible.width / 2, height: visible.height)
        case .maximize:
            targetRect = CGRect(x: visible.minX, y: menuBarOffset, width: visible.width, height: visible.height)
        case .center:
            let w = visible.width * 0.72
            let h = visible.height * 0.78
            targetRect = CGRect(x: visible.midX - w / 2, y: menuBarOffset + (visible.height - h) / 2, width: w, height: h)
        }

        var origin = targetRect.origin
        var size = targetRect.size
        if let posValue = AXValueCreate(.cgPoint, &origin) {
            AXUIElementSetAttributeValue(window, kAXPositionAttribute as CFString, posValue)
        }
        if let sizeValue = AXValueCreate(.cgSize, &size) {
            AXUIElementSetAttributeValue(window, kAXSizeAttribute as CFString, sizeValue)
        }

        return (true, "Tiled \(targetApp.localizedName ?? "window") → \(preset.rawValue)")
    }

    private func buildPracticeTargets() -> [SkydiveTarget] {
        guard let frame = (NSScreen.main ?? NSScreen.screens.first)?.visibleFrame else { return [] }
        let topY: CGFloat = 96
        return [
            SkydiveTarget(id: 1, number: 1, title: "Play / Launch", role: "AXButton", frame: CGRect(x: frame.minX + 120, y: topY, width: 120, height: 34), isSimulated: true),
            SkydiveTarget(id: 2, number: 2, title: "Join Squad Voice", role: "AXButton", frame: CGRect(x: frame.minX + 300, y: topY, width: 140, height: 34), isSimulated: true),
            SkydiveTarget(id: 3, number: 3, title: "UE5 Lumen Pass", role: "AXButton", frame: CGRect(x: frame.minX + 120, y: topY + 90, width: 140, height: 34), isSimulated: true),
            SkydiveTarget(id: 4, number: 4, title: "Spawn Portal Link", role: "AXButton", frame: CGRect(x: frame.minX + 300, y: topY + 90, width: 150, height: 34), isSimulated: true),
            SkydiveTarget(id: 5, number: 5, title: "Save 30s OBS Clip", role: "AXButton", frame: CGRect(x: frame.minX + 120, y: topY + 180, width: 150, height: 34), isSimulated: true),
            SkydiveTarget(id: 6, number: 6, title: "Approve Mesh Relay", role: "AXButton", frame: CGRect(x: frame.minX + 300, y: topY + 180, width: 160, height: 34), isSimulated: true)
        ]
    }

    private func copyStringAttribute(_ element: AXUIElement, _ attribute: CFString) -> String? {
        var value: CFTypeRef?
        guard AXUIElementCopyAttributeValue(element, attribute, &value) == .success else { return nil }
        return value as? String
    }

    private func copyChildren(_ element: AXUIElement) -> [AXUIElement]? {
        var value: CFTypeRef?
        guard AXUIElementCopyAttributeValue(element, kAXChildrenAttribute as CFString, &value) == .success,
              let array = value as? [AXUIElement] else {
            return nil
        }
        return array
    }

    private func copyFrame(_ element: AXUIElement) -> CGRect? {
        var posRef: CFTypeRef?
        var sizeRef: CFTypeRef?
        guard AXUIElementCopyAttributeValue(element, kAXPositionAttribute as CFString, &posRef) == .success,
              AXUIElementCopyAttributeValue(element, kAXSizeAttribute as CFString, &sizeRef) == .success,
              let posRef, let sizeRef,
              CFGetTypeID(posRef) == AXValueGetTypeID(),
              CFGetTypeID(sizeRef) == AXValueGetTypeID() else {
            return nil
        }
        var point = CGPoint.zero
        var size = CGSize.zero
        let posVal = unsafeDowncast(posRef, to: AXValue.self)
        let sizeVal = unsafeDowncast(sizeRef, to: AXValue.self)
        guard AXValueGetValue(posVal, .cgPoint, &point),
              AXValueGetValue(sizeVal, .cgSize, &size) else {
            return nil
        }
        return CGRect(origin: point, size: size)
    }
}

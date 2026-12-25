import AppKit
import SwiftUI

@MainActor
final class SkydiveHintsPanelController {
    private var panel: NSPanel?
    private let store: ShiftStore

    init(store: ShiftStore) {
        self.store = store
    }

    func syncVisibility() {
        if store.showSkydiveHints && !store.skydiveTargets.isEmpty {
            show()
        } else {
            hide()
        }
    }

    private func show() {
        guard let screen = NSScreen.main ?? NSScreen.screens.first else { return }
        let frame = screen.frame

        if panel == nil {
            let p = NSPanel(
                contentRect: frame,
                styleMask: [.borderless, .nonactivatingPanel],
                backing: .buffered,
                defer: false
            )
            p.isFloatingPanel = true
            p.level = .screenSaver
            p.backgroundColor = .clear
            p.isOpaque = false
            p.hasShadow = false
            p.ignoresMouseEvents = true
            p.sharingType = .none // Never captured by ScreenCaptureKit / OBS / streams
            p.collectionBehavior = [.canJoinAllSpaces, .fullScreenAuxiliary, .ignoresCycle]
            panel = p
        }

        guard let panel else { return }
        panel.setFrame(frame, display: true)
        panel.appearance = NSAppearance(named: store.appearance.isDark ? .darkAqua : .aqua)
        panel.contentView = NSHostingView(
            rootView: SkydiveHintsOverlayView(store: store, screenSize: frame.size)
        )
        panel.orderFrontRegardless()
    }

    private func hide() {
        panel?.orderOut(nil)
    }
}

import AppKit
import SwiftUI

@MainActor
final class PinnedHUDPanelController {
    private var panel: NSPanel?
    private let store: ShiftStore

    init(store: ShiftStore) {
        self.store = store
    }

    func syncAppearance() {
        panel?.appearance = NSAppearance(named: store.appearance.isDark ? .darkAqua : .aqua)
    }

    func syncVisibility() {
        let hasAnyPin = store.hudPins.autoMode || store.hudPins.showParty || store.hudPins.showAgentProgress || store.hudPins.showSurfaceTelemetry || store.hudPins.showLiveGhost
        let shouldShow = hasAnyPin && !store.isOverlayVisible

        if shouldShow {
            let panel = ensurePanel()
            syncAppearance()
            positionTopRight(panel)
            panel.orderFrontRegardless()
        } else {
            panel?.orderOut(nil)
        }
    }

    private func ensurePanel() -> NSPanel {
        if let panel { return panel }

        let size = NSSize(width: 292, height: 260)
        let panel = NSPanel(
            contentRect: NSRect(origin: .zero, size: size),
            styleMask: [.borderless, .nonactivatingPanel],
            backing: .buffered,
            defer: false
        )

        panel.isFloatingPanel = true
        panel.level = .statusBar
        panel.backgroundColor = .clear
        panel.isOpaque = false
        panel.hasShadow = false
        panel.isMovableByWindowBackground = true
        panel.sharingType = .none
        panel.collectionBehavior = [.canJoinAllSpaces, .fullScreenAuxiliary, .ignoresCycle]

        let hostingView = NSHostingView(rootView: PinnedHUDView(store: store))
        hostingView.frame = NSRect(origin: .zero, size: size)
        panel.contentView = hostingView

        self.panel = panel
        return panel
    }

    private func positionTopRight(_ panel: NSPanel) {
        guard let visibleFrame = (NSScreen.main ?? NSScreen.screens.first)?.visibleFrame else { return }
        let width: CGFloat = 292
        let height: CGFloat = 260
        let originX = visibleFrame.maxX - width - 16
        let originY = visibleFrame.maxY - height - 12
        panel.setFrame(NSRect(x: originX, y: originY, width: width, height: height), display: true)
    }
}

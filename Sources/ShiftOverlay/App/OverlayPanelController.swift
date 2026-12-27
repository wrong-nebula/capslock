import AppKit
import SwiftUI

@MainActor
final class OverlayPanelController: NSObject, NSWindowDelegate {
    private var panel: OverlayPanel?
    private let store: ShiftStore
    private var localKeyMonitor: Any?
    private var lastEscapeTimestamp: TimeInterval = 0
    private var idleTrimTask: Task<Void, Never>?
    /// Foundry mapped-panel optimization: keep the WindowServer surface mapped at alpha=0 while active
    /// so repeated Caps Lock presses open 3.4-3.8x faster, then unmap after 60s idle to keep RAM lean.
    private var isPanelMappedWarm: Bool = false

    init(store: ShiftStore) {
        self.store = store
        super.init()
    }

    func toggle() {
        if store.isOverlayVisible {
            hide()
        } else {
            show()
        }
    }

    func syncAppearance() {
        panel?.appearance = NSAppearance(named: store.appearance.isDark ? .darkAqua : .aqua)
    }

    func show() {
        store.usageStats.noteOpened()
        idleTrimTask?.cancel()
        idleTrimTask = nil
        let panel = ensurePanel()
        syncAppearance()
        positionCenteredOnActiveScreen(panel)

        // Instant zero-latency open (emil-design-eng: 100+/day hotkey toggles never animate;
        // Foundry cached-home-snapshot: paint immediately before running background discovery refresh)
        store.isOverlayVisible = true
        panel.ignoresMouseEvents = false
        NSApp.activate(ignoringOtherApps: true)
        panel.alphaValue = 1
        panel.makeKeyAndOrderFront(nil)
        isPanelMappedWarm = true

        // Defer non-blocking refreshes after the first frame paints so hotkey open stays sub-16ms
        Task { @MainActor [weak self] in
            guard let self, self.store.isOverlayVisible else { return }
            self.store.refreshSystemDiscovery(forceDiskScan: false)
            self.store.refreshNowPlayingMusic()
        }
    }

    func hide() {
        guard let panel else { return }
        // Instant zero-latency dismiss; keep panel surface mapped warm at alpha=0 for 60s
        store.isOverlayVisible = false
        if store.selectedGameDetail == nil && !store.selectedGameCaptures.isEmpty {
            store.selectedGameCaptures.removeAll()
        }
        panel.alphaValue = 0
        panel.ignoresMouseEvents = true
        panel.orderBack(nil)
        store.onHUDSettingsChanged?()

        // After 60s hidden: unmap WindowServer backing store & evict decoded artwork bitmaps to minimize idle RAM
        idleTrimTask?.cancel()
        idleTrimTask = Task { [weak self] in
            try? await Task.sleep(for: .seconds(60))
            guard !Task.isCancelled, let self, !self.store.isOverlayVisible else { return }
            self.panel?.orderOut(nil)
            self.isPanelMappedWarm = false
            WorldImageLoader.shared.trimMemoryForIdle()
        }
    }

    func windowDidResignKey(_ notification: Notification) {
        if store.isOverlayVisible {
            hide()
        }
    }

    private func ensurePanel() -> OverlayPanel {
        if let panel { return panel }

        let size = NSSize(width: 1080, height: 688)
        let panel = OverlayPanel(
            contentRect: NSRect(origin: .zero, size: size),
            styleMask: [.borderless, .nonactivatingPanel, .fullSizeContentView],
            backing: .buffered,
            defer: false
        )

        panel.isFloatingPanel = true
        panel.level = .statusBar
        panel.backgroundColor = .clear
        panel.isOpaque = false
        panel.hasShadow = true
        panel.hidesOnDeactivate = false
        panel.isMovableByWindowBackground = true
        panel.sharingType = .none // Excluded from ScreenCaptureKit / OBS captures (Glide-style privacy)
        panel.collectionBehavior = [.canJoinAllSpaces, .fullScreenAuxiliary, .transient]
        panel.delegate = self

        let rootView = OverlayRootView(store: store)
        let hostingView = NSHostingView(rootView: rootView)
        hostingView.frame = NSRect(origin: .zero, size: size)
        panel.contentView = hostingView

        localKeyMonitor = NSEvent.addLocalMonitorForEvents(matching: .keyDown) { [weak self] event in
            guard let self, self.store.isOverlayVisible, !self.store.isRecordingShortcut else { return event }

            // ⌘K toggles contextual Action Panel for the selected command
            if event.modifierFlags.contains(.command),
               event.charactersIgnoringModifiers?.lowercased() == "k" {
                if self.store.selectedTab == .command || !self.store.searchQuery.isEmpty {
                    self.store.showCommandActionPanel.toggle()
                    return nil
                }
            }

            // ⌘1–⌘9 instant tab jump
            if event.modifierFlags.contains(.command),
               let chars = event.charactersIgnoringModifiers,
               let digit = Int(chars),
               digit >= 1, digit <= OverlayTab.allCases.count {
                self.store.showCommandActionPanel = false
                self.store.selectedTab = OverlayTab.allCases[digit - 1]
                return nil
            }

            // Ctrl+N / Ctrl+P vim/emacs list navigation in Command/Search mode (WAI-ARIA / cmdk convention)
            if event.modifierFlags.contains(.control),
               !event.modifierFlags.contains(.command),
               (self.store.selectedTab == .command || !self.store.searchQuery.isEmpty),
               !self.store.showCommandActionPanel {
                let ch = event.charactersIgnoringModifiers?.lowercased()
                if ch == "n" {
                    self.store.selectNextCommand()
                    return nil
                } else if ch == "p" {
                    self.store.selectPreviousCommand()
                    return nil
                }
            }

            let isEditingText = (panel.firstResponder is NSTextView)
            let isPlayBigPicture = (self.store.selectedTab == .play && self.store.searchQuery.isEmpty && !isEditingText)
            let isCommandList = (self.store.selectedTab == .command || !self.store.searchQuery.isEmpty) && !self.store.showCommandActionPanel

            switch event.keyCode {
            case 53: // Escape: close Action Panel → clear search → close detail drawer → hide; double-Esc = Emergency Stop
                let now = ProcessInfo.processInfo.systemUptime
                if now - self.lastEscapeTimestamp < 0.42 {
                    self.store.emergencyStop()
                    self.store.showCommandActionPanel = false
                    self.store.searchQuery = ""
                    self.store.selectedGameDetail = nil
                    self.hide()
                } else if self.store.showCommandActionPanel {
                    self.store.showCommandActionPanel = false
                } else if !self.store.searchQuery.isEmpty {
                    self.store.searchQuery = ""
                } else if self.store.selectedGameDetail != nil {
                    self.store.selectedGameDetail = nil
                } else if self.store.selectedTab == .play, self.store.isBrowsingLibrary, !self.store.catalogQuery.isEmpty {
                    self.store.catalogQuery = ""
                } else {
                    self.hide()
                }
                self.lastEscapeTimestamp = now
                return nil
            case 48: // Tab: quick-toggle Live-Ops drawer while on Play
                if isPlayBigPicture {
                    self.store.showLiveOpsDrawer.toggle()
                    return nil
                }
            case 115: // Home: jump to first command
                if isCommandList {
                    self.store.selectFirstCommand()
                    return nil
                }
            case 119: // End: jump to last command
                if isCommandList {
                    self.store.selectLastCommand()
                    return nil
                }
            case 123: // Left Arrow
                if isPlayBigPicture {
                    self.store.movePlayFocus(dx: -1, dy: 0)
                    return nil
                }
            case 124: // Right Arrow
                if isPlayBigPicture {
                    self.store.movePlayFocus(dx: 1, dy: 0)
                    return nil
                }
            case 125: // Down Arrow
                if isPlayBigPicture {
                    self.store.movePlayFocus(dx: 0, dy: 1)
                    return nil
                } else if isCommandList {
                    self.store.selectNextCommand()
                    return nil
                }
            case 126: // Up Arrow
                if isPlayBigPicture {
                    self.store.movePlayFocus(dx: 0, dy: -1)
                    return nil
                } else if isCommandList {
                    self.store.selectPreviousCommand()
                    return nil
                }
            case 36: // Return: launch focused game in Play Big-Picture mode
                if isPlayBigPicture {
                    self.store.confirmFocusedPlayItem()
                    return nil
                }
            case 49: // Space: open Game Detail Drawer for focused tile
                if isPlayBigPicture {
                    self.store.openDetailForFocusedPlayItem()
                    return nil
                }
            case 3: // 'F' key: toggle Favorite on focused tile
                if isPlayBigPicture && event.modifierFlags.intersection(.deviceIndependentFlagsMask).isEmpty {
                    self.store.toggleFavoriteOnFocusedPlayItem()
                    return nil
                }
            default:
                break
            }
            return event
        }

        self.panel = panel
        return panel
    }

    private func positionCenteredOnActiveScreen(_ panel: NSPanel) {
        let mouseLocation = NSEvent.mouseLocation
        let screen = NSScreen.screens.first { $0.frame.contains(mouseLocation) } ?? NSScreen.main ?? NSScreen.screens.first
        guard let visibleFrame = screen?.visibleFrame else { return }

        let width = min(1080, visibleFrame.width - 48)
        let height = min(688, visibleFrame.height - 64)
        let originX = visibleFrame.midX - width / 2
        let originY = visibleFrame.midY - height / 2 + 28
        panel.setFrame(NSRect(x: originX, y: originY, width: width, height: height), display: true)
    }
}

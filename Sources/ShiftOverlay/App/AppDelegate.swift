import AppKit
import SwiftUI

@MainActor
final class AppDelegate: NSObject, NSApplicationDelegate {
    let store = ShiftStore()
    private let hotKeyMonitor = GlobalHotKeyMonitor()
    private var overlayController: OverlayPanelController?
    private var hudController: PinnedHUDPanelController?
    private var skydiveHintsController: SkydiveHintsPanelController?

    func applicationDidFinishLaunching(_ notification: Notification) {
        NSApp.setActivationPolicy(.accessory)
        store.setupCatalog()

        let overlay = OverlayPanelController(store: store)
        let hud = PinnedHUDPanelController(store: store)
        let hints = SkydiveHintsPanelController(store: store)
        overlayController = overlay
        hudController = hud
        skydiveHintsController = hints

        store.onToggleOverlay = { [weak self] in
            self?.overlayController?.toggle()
            self?.hudController?.syncVisibility()
        }
        store.onDismissOverlay = { [weak self] in
            self?.overlayController?.hide()
            self?.hudController?.syncVisibility()
        }
        store.onHUDSettingsChanged = { [weak self] in
            self?.hudController?.syncVisibility()
        }
        store.onAppearanceChanged = { [weak self] in
            self?.overlayController?.syncAppearance()
            self?.hudController?.syncAppearance()
            self?.skydiveHintsController?.syncVisibility()
        }
        store.onSkydiveHintsChanged = { [weak self] in
            self?.skydiveHintsController?.syncVisibility()
        }
        store.onUpdateHotKey = { [weak self] shortcut in
            guard let self else { return false }
            return self.hotKeyMonitor.register(shortcut) { [weak self] in
                self?.store.onToggleOverlay?()
            }
        }

        // Try saved custom shortcut first, otherwise step through conflict-safe fallback defaults
        let saved = store.loadSavedShortcut()
        if let registered = hotKeyMonitor.registerFirstAvailable(preferred: saved, onTrigger: { [weak self] in
            self?.store.onToggleOverlay?()
        }) {
            store.activeShortcut = registered
            if let saved, saved != registered {
                store.postBanner("\(saved.displayString) was taken · switched to \(registered.displayString)")
            }
        }

        // Register dedicated global Voice Push-to-Talk shortcut (⌃⌥V / ⌥⇧V fallback)
        store.activeVoiceShortcut = hotKeyMonitor.registerVoicePTT { [weak self] in
            self?.store.toggleVoiceListening()
        }

        // The Save Clip shortcut only exists while clips are switched on
        store.onClipsEnabledChanged = { [weak self] enabled in
            guard let self else { return nil }
            guard enabled else {
                self.hotKeyMonitor.unregisterSaveClip()
                return nil
            }
            return self.hotKeyMonitor.registerSaveClip { [weak self] in self?.store.saveClip() }
        }
        store.restoreClipSetting()

        overlay.show()
        hud.syncVisibility()
    }

    func application(_ application: NSApplication, open urls: [URL]) {
        for url in urls {
            let scheme = url.scheme?.lowercased()
            if scheme == "capslock" || scheme == "shift" {
                if url.host?.lowercased() == "room" {
                    _ = store.joinPartyRoomInviteLink(url.absoluteString)
                } else {
                    store.handleIncomingShiftURL(url)
                }
                overlayController?.show()
            }
        }
    }

    func applicationWillTerminate(_ notification: Notification) {
        hotKeyMonitor.unregister()
        store.clipRecorder.disable()
        store.capsLockTrigger.stop()
        store.stopBackgroundServices()
        store.partyVoiceService.teardown()
        store.partyRelayService.disconnect()
        store.playtimeTracker.stop()
        store.localDaemon.stop()
        store.gamepadService.stop()
    }
}

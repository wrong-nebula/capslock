import Foundation
import GameController

/// Native macOS GameController.framework integration (DualSense, Xbox, Switch Pro, MFi).
/// Lets you summon SHIFT, navigate commands/tabs, execute actions, and trigger Voice PTT
/// without touching your keyboard mid-game or in VR.
@MainActor
final class GamepadControllerService {
    var onToggleOverlay: (@MainActor () -> Void)?
    var onDismissOverlay: (@MainActor () -> Void)?
    var onMoveUp: (@MainActor () -> Void)?
    var onMoveDown: (@MainActor () -> Void)?
    var onMoveLeft: (@MainActor () -> Void)?
    var onMoveRight: (@MainActor () -> Void)?
    var onPreviousTab: (@MainActor () -> Void)?
    var onNextTab: (@MainActor () -> Void)?
    var onExecute: (@MainActor () -> Void)?
    var onFavorite: (@MainActor () -> Void)?
    var onToggleVoice: (@MainActor () -> Void)?
    var onConnectedControllersChanged: (@MainActor ([String]) -> Void)?

    private var observers: [NSObjectProtocol] = []

    func start() {
        stop()
        GCController.shouldMonitorBackgroundEvents = true

        let center = NotificationCenter.default
        let connectObs = center.addObserver(forName: .GCControllerDidConnect, object: nil, queue: .main) { [weak self] _ in
            Task { @MainActor in
                self?.wireAllControllers()
                self?.publishConnectedNames()
            }
        }
        let disconnectObs = center.addObserver(forName: .GCControllerDidDisconnect, object: nil, queue: .main) { [weak self] _ in
            Task { @MainActor in
                self?.publishConnectedNames()
            }
        }
        observers = [connectObs, disconnectObs]

        wireAllControllers()
        publishConnectedNames()
    }

    private func wireAllControllers() {
        for controller in GCController.controllers() {
            wire(controller)
        }
    }

    func stop() {
        for obs in observers {
            NotificationCenter.default.removeObserver(obs)
        }
        observers.removeAll()
    }

    private func wire(_ controller: GCController) {
        controller.handlerQueue = .main
        guard let gp = controller.extendedGamepad else { return }

        Self.bindPressed(gp.buttonHome) { [weak self] in Task { @MainActor in self?.onToggleOverlay?() } }
        Self.bindPressed(gp.buttonOptions) { [weak self] in Task { @MainActor in self?.onToggleOverlay?() } }
        Self.bindPressed(gp.dpad.up) { [weak self] in Task { @MainActor in self?.onMoveUp?() } }
        Self.bindPressed(gp.dpad.down) { [weak self] in Task { @MainActor in self?.onMoveDown?() } }
        Self.bindPressed(gp.dpad.left) { [weak self] in Task { @MainActor in self?.onMoveLeft?() } }
        Self.bindPressed(gp.dpad.right) { [weak self] in Task { @MainActor in self?.onMoveRight?() } }
        Self.bindPressed(gp.leftShoulder) { [weak self] in Task { @MainActor in self?.onPreviousTab?() } }
        Self.bindPressed(gp.rightShoulder) { [weak self] in Task { @MainActor in self?.onNextTab?() } }
        Self.bindPressed(gp.buttonA) { [weak self] in Task { @MainActor in self?.onExecute?() } }
        Self.bindPressed(gp.buttonB) { [weak self] in Task { @MainActor in self?.onDismissOverlay?() } }
        Self.bindPressed(gp.buttonX) { [weak self] in Task { @MainActor in self?.onFavorite?() } }
        Self.bindPressed(gp.buttonY) { [weak self] in Task { @MainActor in self?.onToggleVoice?() } }
    }

    private nonisolated static func bindPressed(_ button: GCControllerButtonInput?, action: @escaping @Sendable () -> Void) {
        button?.pressedChangedHandler = { _, _, pressed in
            guard pressed else { return }
            action()
        }
    }

    private func publishConnectedNames() {
        let names = GCController.controllers().map { $0.vendorName ?? "Controller" }
        onConnectedControllersChanged?(names)
    }
}

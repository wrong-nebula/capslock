import SwiftUI

struct MenuBarLabelView: View {
    let store: ShiftStore

    private var isLockedIn: Bool {
        store.isOverlayVisible
            || store.activeWorkingAgentCount > 0
            || store.activeLiveSession.isConnectedLive
            || !store.runningGameIDs.isEmpty
    }

    var body: some View {
        HStack(spacing: 4) {
            Image(systemName: isLockedIn ? "capslock.fill" : "capslock")
                .symbolRenderingMode(.hierarchical)
            if store.pendingApprovalCount > 0 {
                Text("\(store.activeWorkingAgentCount) · \(store.pendingApprovalCount)!")
                    .monospacedDigit()
            } else if store.activeWorkingAgentCount > 0 {
                Text("\(store.activeWorkingAgentCount)")
                    .monospacedDigit()
            }
        }
        .accessibilityLabel("CAPSLOCK Overlay, \(store.effectiveSurface.displayName), \(store.activeWorkingAgentCount) active agents")
    }
}

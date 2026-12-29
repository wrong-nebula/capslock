import SwiftUI

/// Consolidated Power & System space hosting Voice & Skydive, Publish, Shifts (Workflows),
/// Extensions & local bridge, and Session Timeline behind a clean 5-pill sub-bar.
struct StudioPanelView: View {
    @Bindable var store: ShiftStore

    private var palette: ShiftPalette { store.palette }

    var body: some View {
        VStack(spacing: 0) {
            // Compact 5-Pill Sub-Navigation
            HStack(spacing: 6) {
                ForEach(StudioSubTab.allCases) { sub in
                    let isSelected = store.selectedStudioSubTab == sub
                    Button {
                        store.selectedStudioSubTab = sub
                    } label: {
                        HStack(spacing: 6) {
                            Image(systemName: sub.systemImage)
                                .font(.system(size: 11, weight: .semibold))
                                .foregroundStyle(isSelected ? palette.terminalGreen : palette.mutedText)
                            Text(sub.title)
                                .font(.system(size: 12.5, weight: isSelected ? .semibold : .medium))
                                .foregroundStyle(isSelected ? palette.primaryText : palette.secondaryText)
                        }
                        .padding(.horizontal, 11)
                        .frame(height: 28)
                        .background(isSelected ? palette.terminalGreenFill : palette.subtleFill, in: .rect(cornerRadius: 7, style: .continuous))
                        .overlay {
                            RoundedRectangle(cornerRadius: 7, style: .continuous)
                                .strokeBorder(isSelected ? palette.terminalGreenBorder : palette.cardBorder, lineWidth: 1)
                        }
                    }
                    .buttonStyle(ShiftMicroButtonStyle())
                }

                Spacer()

                // Compact live readiness pills
                HStack(spacing: 8) {
                    statusDot(label: ":\(store.daemonPort)", active: store.isLocalDaemonOnline)
                    statusDot(label: "AX", active: store.isAccessibilityTrusted)
                    statusDot(label: "OCR", active: store.hasScreenRecordingPermission)
                }
            }
            .padding(.horizontal, 18)
            .padding(.vertical, 9)
            .background(palette.footerBackground)

            Rectangle().fill(palette.divider).frame(height: 1)

            // Active Studio Module
            Group {
                switch store.selectedStudioSubTab {
                case .voiceSkydive:
                    VoiceSkydivePanelView(store: store)
                case .publish:
                    PublishPanelView(store: store, model: store.publish)
                case .workflows:
                    WorkflowsPanelView(store: store)
                case .extensions:
                    IntegrationsCatalogView(store: store)
                case .timeline:
                    TimelinePanelView(store: store)
                }
            }
            .frame(maxWidth: .infinity, maxHeight: .infinity)
        }
    }

    private func statusDot(label: String, active: Bool) -> some View {
        HStack(spacing: 4) {
            Circle()
                .fill(active ? palette.terminalGreen : palette.mutedText)
                .frame(width: 6, height: 6)
            Text(label)
                .font(ShiftTypography.mono(10.5, weight: .semibold))
                .foregroundStyle(active ? palette.primaryText : palette.mutedText)
        }
    }
}

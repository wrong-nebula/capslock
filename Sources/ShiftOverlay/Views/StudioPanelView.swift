import SwiftUI

/// Studio: talk to your Mac, run Shifts, manage connections, and look back at what happened.
struct StudioPanelView: View {
    @Bindable var store: ShiftStore

    private var palette: ShiftPalette { store.palette }

    var body: some View {
        VStack(spacing: 0) {
            HStack(spacing: 4) {
                ForEach(StudioSubTab.allCases) { tab in
                    let isSelected = store.selectedStudioSubTab == tab
                    Button {
                        store.selectedStudioSubTab = tab
                    } label: {
                        // The hidden bold copy reserves the wider width, so tabs never shift when selected.
                        Text(tab.title)
                            .font(.system(size: 13, weight: .semibold))
                            .hidden()
                            .accessibilityHidden(true)
                            .overlay {
                                Text(tab.title)
                                    .font(.system(size: 13, weight: isSelected ? .semibold : .medium))
                                    .foregroundStyle(isSelected ? palette.primaryText : palette.secondaryText)
                                    .fixedSize()
                            }
                            .padding(.horizontal, 12)
                            .frame(height: 28)
                            .background(
                                isSelected ? palette.elevatedControlFill : .clear,
                                in: .rect(cornerRadius: 7, style: .continuous)
                            )
                    }
                    .buttonStyle(ShiftMicroButtonStyle())
                    .accessibilityAddTraits(isSelected ? .isSelected : [])
                }
            }
            .frame(maxWidth: .infinity)
            .padding(.top, 12)

            Group {
                switch store.selectedStudioSubTab {
                case .voiceSkydive: VoiceSkydivePanelView(store: store)
                case .workflows: WorkflowsPanelView(store: store)
                case .extensions: IntegrationsCatalogView(store: store)
                case .timeline: TimelinePanelView(store: store)
                }
            }
            .frame(maxWidth: .infinity, maxHeight: .infinity)
        }
    }
}

import SwiftUI

struct TimelinePanelView: View {
    let store: ShiftStore
    @State private var filterText = ""
    @State private var digestBanner: String?

    private var palette: ShiftPalette { store.palette }

    private var filteredEvents: [TimelineEvent] {
        let q = filterText.trimmingCharacters(in: .whitespacesAndNewlines).lowercased()
        guard !q.isEmpty else { return store.timelineEvents }
        return store.timelineEvents.filter {
            $0.title.lowercased().contains(q) ||
            $0.detail.lowercased().contains(q) ||
            $0.kind.tag.lowercased().contains(q) ||
            $0.surface.lowercased().contains(q)
        }
    }

    var body: some View {
        VStack(spacing: 0) {
            HStack(spacing: 10) {
                TextField("Filter local timeline (voice, mesh, shift, daemon, skydive)...", text: $filterText)
                    .textFieldStyle(.plain)
                    .font(.system(size: 13, design: .monospaced))
                    .foregroundStyle(palette.primaryText)
                    .padding(.horizontal, 10)
                    .padding(.vertical, 6)
                    .background(palette.cardFill, in: .rect(cornerRadius: 7))
                    .overlay {
                        RoundedRectangle(cornerRadius: 7).strokeBorder(palette.cardBorder, lineWidth: 1)
                    }

                Button("Summarize Session") {
                    digestBanner = store.summarizeSession()
                }
                .buttonStyle(ShiftPrimaryButtonStyle(palette: palette, compact: true))

                Button("Open JSONL") {
                    store.openConfigFolder("")
                }
                .buttonStyle(ShiftSecondaryButtonStyle(palette: palette, compact: true))
            }
            .padding(.horizontal, 16)
            .padding(.vertical, 10)
            .background(palette.footerBackground)

            if let digestBanner {
                HStack(spacing: 8) {
                    Text("[DIGEST]")
                        .font(.system(size: 11.5, weight: .bold, design: .monospaced))
                        .foregroundStyle(palette.terminalGreen)
                    Text(digestBanner)
                        .font(.system(size: 12.5, design: .monospaced))
                        .foregroundStyle(palette.primaryText)
                    Spacer()
                }
                .padding(.horizontal, 16)
                .padding(.vertical, 8)
                .background(palette.terminalGreenFill)
            }

            Rectangle().fill(palette.divider).frame(height: 1)

            ScrollView {
                LazyVStack(alignment: .leading, spacing: 8) {
                    ForEach(filteredEvents) { ev in
                        HStack(alignment: .top, spacing: 12) {
                            Text(ev.timeLabel)
                                .font(.system(size: 11.5, design: .monospaced))
                                .foregroundStyle(palette.mutedText)
                                .frame(width: 64, alignment: .leading)

                            Text(ev.kind.tag)
                                .font(.system(size: 10.5, weight: .bold, design: .monospaced))
                                .foregroundStyle(ev.kind == .daemon || ev.kind == .mesh ? palette.terminalGreen : palette.secondaryText)
                                .frame(width: 72)
                                .padding(.vertical, 2.5)
                                .background(
                                    ev.kind == .daemon || ev.kind == .mesh ? palette.terminalGreenFill : palette.monoBadgeFill,
                                    in: .rect(cornerRadius: 4)
                                )

                            VStack(alignment: .leading, spacing: 2) {
                                Text(ev.title)
                                    .font(.system(size: 13.5, weight: .semibold))
                                    .foregroundStyle(palette.primaryText)
                                Text(ev.detail)
                                    .font(.system(size: 12.5))
                                    .foregroundStyle(palette.secondaryText)
                                    .lineLimit(2)
                            }

                            Spacer()

                            Text(ev.surface)
                                .font(.system(size: 11, design: .monospaced))
                                .foregroundStyle(palette.mutedText)
                        }
                        .padding(11)
                        .background(palette.cardFill, in: .rect(cornerRadius: 9))
                        .overlay {
                            RoundedRectangle(cornerRadius: 9).strokeBorder(palette.cardBorder, lineWidth: 1)
                        }
                    }
                }
                .padding(16)
            }
            .scrollIndicators(.hidden)
        }
    }
}

import SwiftUI

struct TimelinePanelView: View {
    let store: ShiftStore
    @State private var filterText = ""
    @State private var summary: String?

    private var palette: ShiftPalette { store.palette }

    private var filteredEvents: [TimelineEvent] {
        let query = filterText.trimmingCharacters(in: .whitespacesAndNewlines).lowercased()
        guard !query.isEmpty else { return store.timelineEvents }
        return store.timelineEvents.filter {
            $0.title.lowercased().contains(query)
                || $0.detail.lowercased().contains(query)
                || $0.kind.tag.lowercased().contains(query)
                || $0.kind.plainName.lowercased().contains(query)
                || $0.surface.lowercased().contains(query)
        }
    }

    var body: some View {
        StudioPage {
            StudioSection(
                title: "What CAPSLOCK did",
                note: "This stays on your Mac.",
                palette: palette
            ) {
                StudioQuietButton(title: "Open folder", palette: palette) { store.openConfigFolder("") }
            } content: {
                VStack(alignment: .leading, spacing: 14) {
                    if !store.timelineEvents.isEmpty {
                        HStack(spacing: 8) {
                            StudioTextField(placeholder: "Search history", text: $filterText, palette: palette)
                            Button("Summarize") { summary = store.summarizeSession() }
                                .buttonStyle(ShiftSecondaryButtonStyle(palette: palette))
                        }
                    }
                    if let summary {
                        Text(summary)
                            .font(.system(size: 13))
                            .foregroundStyle(palette.primaryText)
                            .textSelection(.enabled)
                            .fixedSize(horizontal: false, vertical: true)
                    }
                    if filteredEvents.isEmpty {
                        Text(store.timelineEvents.isEmpty
                            ? "Nothing yet. Commands you give and Shifts you run show up here."
                            : "Nothing matches \"\(filterText)\".")
                            .font(.system(size: 13))
                            .foregroundStyle(palette.secondaryText)
                    } else {
                        eventList
                    }
                }
            }
        }
    }

    private var eventList: some View {
        LazyVStack(alignment: .leading, spacing: 0) {
            ForEach(filteredEvents) { event in
                HStack(alignment: .firstTextBaseline, spacing: 14) {
                    Text(event.timeLabel)
                        .font(.system(size: 12).monospacedDigit())
                        .foregroundStyle(palette.secondaryText)
                        .frame(width: 58, alignment: .leading)
                    VStack(alignment: .leading, spacing: 2) {
                        Text(event.title)
                            .font(.system(size: 13, weight: .medium))
                            .foregroundStyle(palette.primaryText)
                            .lineLimit(1)
                        if !event.detail.isEmpty {
                            Text(event.detail)
                                .font(.system(size: 12))
                                .foregroundStyle(palette.secondaryText)
                                .lineLimit(2)
                        }
                    }
                    Spacer(minLength: 12)
                    Text(event.kind.plainName)
                        .font(.system(size: 12))
                        .foregroundStyle(palette.secondaryText)
                }
                .padding(.vertical, 10)
                .help(event.surface)
                .overlay(alignment: .bottom) {
                    Rectangle().fill(palette.divider).frame(height: 1)
                }
            }
        }
    }
}

private extension TimelineKind {
    var plainName: String {
        switch self {
        case .voice: "Voice"
        case .mesh: "Agents"
        case .workflow: "Shift"
        case .skydive: "Screen"
        case .liveOps: "Live tuning"
        case .daemon: "Bridge"
        case .system: "App"
        }
    }
}

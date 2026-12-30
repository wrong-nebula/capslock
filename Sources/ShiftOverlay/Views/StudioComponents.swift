import SwiftUI

/// One centered column shared by every Studio tab, so the eye always starts in the same place.
struct StudioPage<Content: View>: View {
    /// Turns true when the section at the bottom opens, so the page can bring it into view.
    var isBottomOpen = false
    @ViewBuilder let content: Content
    @Environment(\.accessibilityReduceMotion) private var reduceMotion

    var body: some View {
        ScrollViewReader { proxy in
            ScrollView {
                VStack(alignment: .leading, spacing: 26) { content }
                    .frame(maxWidth: 720, alignment: .leading)
                    .padding(.horizontal, 24)
                    .padding(.vertical, 24)
                    .frame(maxWidth: .infinity)
                    .id("page")
            }
            .onChange(of: isBottomOpen) { _, isOpen in
                guard isOpen else { return }
                // Wait one turn so the opened rows are part of the page before scrolling to them.
                Task { @MainActor in
                    withAnimation(reduceMotion ? nil : ShiftMotion.drawerSpring) {
                        proxy.scrollTo("page", anchor: .bottom)
                    }
                }
            }
        }
    }
}

/// A plain heading, an optional one-line note, and the rows that belong to it.
struct StudioSection<Accessory: View, Content: View>: View {
    let title: String
    var note: String?
    let palette: ShiftPalette
    @ViewBuilder let accessory: Accessory
    @ViewBuilder let content: Content

    var body: some View {
        VStack(alignment: .leading, spacing: 10) {
            HStack(alignment: .firstTextBaseline, spacing: 8) {
                VStack(alignment: .leading, spacing: 3) {
                    Text(title)
                        .font(.system(size: 14, weight: .semibold))
                        .foregroundStyle(palette.primaryText)
                        .accessibilityAddTraits(.isHeader)
                    if let note {
                        Text(note)
                            .font(.system(size: 12.5))
                            .foregroundStyle(palette.secondaryText)
                            .fixedSize(horizontal: false, vertical: true)
                    }
                }
                Spacer(minLength: 12)
                accessory
            }
            content
        }
    }
}

extension StudioSection where Accessory == EmptyView {
    init(title: String, note: String? = nil, palette: ShiftPalette, @ViewBuilder content: () -> Content) {
        self.init(title: title, note: note, palette: palette, accessory: { EmptyView() }, content: content)
    }
}

/// The only container in Studio: a single surface with hairlines between its rows.
struct StudioRows<Content: View>: View {
    let palette: ShiftPalette
    @ViewBuilder let content: Content

    var body: some View {
        VStack(alignment: .leading, spacing: 0) {
            Group(subviews: content) { rows in
                ForEach(rows) { row in
                    if row.id != rows.first?.id {
                        Rectangle().fill(palette.divider).frame(height: 1).padding(.leading, 14)
                    }
                    row
                }
            }
        }
        .background(palette.cardFill, in: .rect(cornerRadius: 10, style: .continuous))
    }
}

/// Title, optional explanation, and one control on the right.
struct StudioRow<Trailing: View>: View {
    let title: String
    var detail: String?
    let palette: ShiftPalette
    @ViewBuilder let trailing: Trailing

    var body: some View {
        HStack(spacing: 12) {
            VStack(alignment: .leading, spacing: 2) {
                Text(title)
                    .font(.system(size: 13, weight: .medium))
                    .foregroundStyle(palette.primaryText)
                    .lineLimit(1)
                if let detail, !detail.isEmpty {
                    Text(detail)
                        .font(.system(size: 12))
                        .foregroundStyle(palette.secondaryText)
                        .lineLimit(2)
                        .help(detail)
                }
            }
            Spacer(minLength: 12)
            trailing
        }
        .padding(.horizontal, 14)
        .padding(.vertical, 10)
        .frame(minHeight: 44)
    }
}

/// Keeps rarely needed controls one click away instead of on screen all the time.
struct StudioDisclosure<Content: View>: View {
    let title: String
    let palette: ShiftPalette
    @Binding var isExpanded: Bool
    @ViewBuilder let content: Content
    @Environment(\.accessibilityReduceMotion) private var reduceMotion

    var body: some View {
        VStack(alignment: .leading, spacing: 10) {
            Button {
                isExpanded.toggle()
            } label: {
                HStack(spacing: 7) {
                    Image(systemName: "chevron.right")
                        .font(.system(size: 10, weight: .bold))
                        .rotationEffect(.degrees(isExpanded ? 90 : 0))
                        .animation(reduceMotion ? nil : ShiftMotion.hover, value: isExpanded)
                    Text(title)
                        .font(.system(size: 13, weight: .medium))
                }
                .foregroundStyle(palette.secondaryText)
                .frame(minHeight: 24)
            }
            .buttonStyle(ShiftMicroButtonStyle())
            .accessibilityValue(isExpanded ? "Expanded" : "Collapsed")

            if isExpanded { content }
        }
    }
}

/// A borderless text button for actions that should not compete with the main one.
struct StudioQuietButton: View {
    let title: String
    let palette: ShiftPalette
    let action: () -> Void
    @State private var isHovered = false

    var body: some View {
        Button(action: action) {
            Text(title)
                .font(.system(size: 12.5, weight: .medium))
                .foregroundStyle(isHovered ? palette.primaryText : palette.secondaryText)
                .frame(minHeight: 24)
        }
        .buttonStyle(ShiftMicroButtonStyle())
        .onHover { isHovered = $0 }
    }
}

struct StudioTextField: View {
    let placeholder: String
    @Binding var text: String
    let palette: ShiftPalette
    var height: CGFloat = 32
    @FocusState private var isFocused: Bool

    var body: some View {
        TextField(placeholder, text: $text, prompt: Text(placeholder).foregroundStyle(palette.secondaryText))
            .textFieldStyle(.plain)
            .font(.system(size: 13))
            .foregroundStyle(palette.primaryText)
            .focused($isFocused)
            .padding(.horizontal, 11)
            .frame(height: height)
            .background(palette.cardFill, in: .rect(cornerRadius: 8, style: .continuous))
            .overlay {
                RoundedRectangle(cornerRadius: 8, style: .continuous)
                    .strokeBorder(isFocused ? palette.terminalGreenBorder : palette.elevatedControlBorder, lineWidth: 1)
            }
    }
}

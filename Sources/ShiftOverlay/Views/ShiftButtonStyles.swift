import SwiftUI

/// Pure-SwiftUI hover-aware, tactile monochrome + theme-accent button styles.
/// Immune to AppKit NSButton light/dark mismatches inside MenuBarExtra and floating NSPanels.
struct ShiftPrimaryButtonStyle: ButtonStyle {
    let palette: ShiftPalette
    var compact: Bool = false

    func makeBody(configuration: Configuration) -> some View {
        ShiftPrimaryButtonBody(
            configuration: configuration,
            palette: palette,
            compact: compact
        )
    }
}

private struct ShiftPrimaryButtonBody: View {
    let configuration: ButtonStyle.Configuration
    let palette: ShiftPalette
    let compact: Bool
    @State private var isHovered = false

    var body: some View {
        configuration.label
            .font(.system(size: compact ? 12 : 12.5, weight: .semibold))
            .foregroundStyle(palette.terminalGreenInk)
            .padding(.horizontal, compact ? 10 : 13)
            .padding(.vertical, compact ? 5.5 : 7)
            .background(
                palette.terminalGreen.opacity(
                    configuration.isPressed ? 0.78 : (isHovered ? 0.92 : 1.0)
                ),
                in: .rect(cornerRadius: 7)
            )
            .overlay {
                RoundedRectangle(cornerRadius: 7)
                    .strokeBorder(Color.white.opacity(isHovered ? 0.28 : 0.14), lineWidth: 0.75)
            }
            .scaleEffect(configuration.isPressed ? 0.97 : 1.0)
            .animation(.easeOut(duration: 0.11), value: configuration.isPressed)
            .animation(.easeOut(duration: 0.12), value: isHovered)
            .onHover { isHovered = $0 }
    }
}

struct ShiftSecondaryButtonStyle: ButtonStyle {
    let palette: ShiftPalette
    var compact: Bool = false

    func makeBody(configuration: Configuration) -> some View {
        ShiftSecondaryButtonBody(
            configuration: configuration,
            palette: palette,
            compact: compact
        )
    }
}

private struct ShiftSecondaryButtonBody: View {
    let configuration: ButtonStyle.Configuration
    let palette: ShiftPalette
    let compact: Bool
    @State private var isHovered = false

    var body: some View {
        configuration.label
            .font(.system(size: compact ? 12 : 12.5, weight: .medium))
            .foregroundStyle(palette.primaryText)
            .padding(.horizontal, compact ? 9.5 : 11.5)
            .padding(.vertical, compact ? 5.5 : 7)
            .background(
                palette.elevatedControlFill.opacity(
                    configuration.isPressed ? 0.68 : (isHovered ? 1.15 : 0.92)
                ),
                in: .rect(cornerRadius: 7)
            )
            .overlay {
                RoundedRectangle(cornerRadius: 7)
                    .strokeBorder(
                        isHovered ? palette.terminalGreenBorder : palette.elevatedControlBorder,
                        lineWidth: 1
                    )
            }
            .scaleEffect(configuration.isPressed ? 0.97 : 1.0)
            .animation(.easeOut(duration: 0.11), value: configuration.isPressed)
            .animation(.easeOut(duration: 0.12), value: isHovered)
            .onHover { isHovered = $0 }
    }
}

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
    @Environment(\.accessibilityReduceMotion) private var reduceMotion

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
                in: .rect(cornerRadius: 7, style: .continuous)
            )
            .overlay {
                RoundedRectangle(cornerRadius: 7, style: .continuous)
                    .strokeBorder(Color.white.opacity(isHovered ? 0.30 : 0.14), lineWidth: 0.75)
            }
            .scaleEffect((configuration.isPressed && !reduceMotion) ? 0.97 : 1.0)
            .animation(ShiftMotion.press, value: configuration.isPressed)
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
    @Environment(\.accessibilityReduceMotion) private var reduceMotion

    var body: some View {
        configuration.label
            .font(.system(size: compact ? 12 : 12.5, weight: .medium))
            .foregroundStyle(palette.primaryText)
            .padding(.horizontal, compact ? 9.5 : 11.5)
            .padding(.vertical, compact ? 5.5 : 7)
            .background(
                palette.elevatedControlFill.opacity(configuration.isPressed ? 0.68 : 0.96),
                in: .rect(cornerRadius: 7, style: .continuous)
            )
            .overlay {
                RoundedRectangle(cornerRadius: 7, style: .continuous)
                    .fill(
                        (palette.isDark ? Color.white : Color.black)
                            .opacity(isHovered ? 0.055 : 0.0)
                    )
                    .allowsHitTesting(false)
            }
            .overlay {
                RoundedRectangle(cornerRadius: 7, style: .continuous)
                    .strokeBorder(
                        isHovered ? palette.terminalGreenBorder : palette.elevatedControlBorder,
                        lineWidth: 1
                    )
            }
            .scaleEffect((configuration.isPressed && !reduceMotion) ? 0.97 : 1.0)
            .animation(ShiftMotion.press, value: configuration.isPressed)
            .animation(.easeOut(duration: 0.12), value: isHovered)
            .onHover { isHovered = $0 }
    }
}

/// Crisp custom phosphor progress bar for floating HUD & Menubar cards.
/// Avoids macOS unfocused-window greying of native `ProgressView`.
struct ShiftProgressBar: View {
    let value: Double
    let palette: ShiftPalette
    var height: CGFloat = 4
    @Environment(\.accessibilityReduceMotion) private var reduceMotion

    private var clamped: Double { min(max(value, 0), 1) }

    var body: some View {
        GeometryReader { geo in
            ZStack(alignment: .leading) {
                Capsule()
                    .fill(palette.isDark ? Color.white.opacity(0.11) : Color.black.opacity(0.10))
                Capsule()
                    .fill(palette.terminalGreen)
                    .frame(width: max(height, geo.size.width * clamped))
                    .shadow(color: palette.terminalGreen.opacity(0.35), radius: 3)
                    .animation(reduceMotion ? nil : .easeOut(duration: 0.22), value: clamped)
            }
        }
        .frame(height: height)
    }
}

/// Lightweight pointer-down feedback (`scale 0.96`, `110ms easeOut`, `reduceMotion`-safe)
/// for compact HUD, popover, and toolbar buttons so no interactive button feels dead.
struct ShiftMicroButtonStyle: ButtonStyle {
    @Environment(\.accessibilityReduceMotion) private var reduceMotion

    func makeBody(configuration: Configuration) -> some View {
        configuration.label
            .scaleEffect((configuration.isPressed && !reduceMotion) ? 0.96 : 1.0)
            .opacity(configuration.isPressed ? 0.82 : 1.0)
            .contentShape(.rect)
            .animation(ShiftMotion.press, value: configuration.isPressed)
    }
}

import SwiftUI

struct CommandRowView: View {
    let command: ShiftCommand
    let palette: ShiftPalette
    let isSelected: Bool
    let onSelect: () -> Void
    let onExecute: () -> Void

    @State private var isHovered = false

    var body: some View {
        Button(action: handleTap) {
            HStack(spacing: 11) {
                // Crisp left accent indicator bar for active selection
                RoundedRectangle(cornerRadius: 2)
                    .fill(isSelected ? palette.terminalGreen : Color.clear)
                    .frame(width: 3, height: 22)

                Image(systemName: command.surface.systemImage)
                    .font(.system(size: 13.5, weight: .semibold))
                    .foregroundStyle(isSelected ? palette.terminalGreen : palette.secondaryText)
                    .frame(width: 32, height: 32)
                    .background(
                        isSelected ? palette.terminalGreenFill : palette.monoBadgeFill,
                        in: .rect(cornerRadius: 7)
                    )
                    .overlay {
                        RoundedRectangle(cornerRadius: 7)
                            .strokeBorder(isSelected ? palette.terminalGreenBorder : palette.monoBadgeBorder, lineWidth: 0.75)
                    }

                VStack(alignment: .leading, spacing: 2.5) {
                    Text(command.title)
                        .font(.system(size: 13.5, weight: .semibold))
                        .foregroundStyle(palette.primaryText)
                        .lineLimit(1)
                    Text(command.subtitle)
                        .font(.system(size: 12))
                        .foregroundStyle(palette.secondaryText)
                        .lineLimit(1)
                }

                Spacer(minLength: 10)

                Text(command.badge)
                    .font(ShiftTypography.mono(11, weight: .semibold))
                    .padding(.horizontal, 7.5)
                    .padding(.vertical, 3)
                    .background(
                        isSelected ? palette.terminalGreenFill : palette.monoBadgeFill,
                        in: .rect(cornerRadius: 5)
                    )
                    .overlay {
                        RoundedRectangle(cornerRadius: 5)
                            .strokeBorder(isSelected ? palette.terminalGreenBorder : palette.monoBadgeBorder, lineWidth: 0.75)
                    }
                    .foregroundStyle(isSelected ? palette.terminalGreen : palette.secondaryText)

                if let shortcut = command.shortcutHint {
                    Text(shortcut)
                        .font(ShiftTypography.mono(11, weight: .semibold))
                        .padding(.horizontal, 6)
                        .padding(.vertical, 3)
                        .background(palette.keycapFill, in: .rect(cornerRadius: 5))
                        .overlay {
                            RoundedRectangle(cornerRadius: 5)
                                .strokeBorder(palette.keycapBorder, lineWidth: 0.75)
                        }
                        .foregroundStyle(palette.primaryText)
                }
            }
            .padding(.leading, 6)
            .padding(.trailing, 11)
            .padding(.vertical, 8)
            .background(
                isSelected
                    ? palette.selectedRowFill
                    : (isHovered ? palette.subtleFill : Color.clear),
                in: .rect(cornerRadius: 9)
            )
            .overlay {
                if isSelected {
                    RoundedRectangle(cornerRadius: 9)
                        .strokeBorder(palette.selectedRowBorder, lineWidth: 1)
                }
            }
            .contentShape(.rect(cornerRadius: 9))
            // Instant keyboard selection (zero animation on 100+/day arrow nav); gentle hover only
            .animation(.easeOut(duration: 0.1), value: isHovered)
        }
        .buttonStyle(.plain)
        .onHover { isHovered = $0 }
    }

    private func handleTap() {
        if isSelected {
            onExecute()
        } else {
            onSelect()
        }
    }
}

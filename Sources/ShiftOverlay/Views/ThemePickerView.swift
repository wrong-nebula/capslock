import SwiftUI

struct ThemePickerView: View {
    let store: ShiftStore
    let onClose: () -> Void
    @State private var hoveredTheme: OverlayAppearance?

    private var palette: ShiftPalette { store.palette }

    var body: some View {
        VStack(alignment: .leading, spacing: 12) {
            HStack {
                VStack(alignment: .leading, spacing: 2) {
                    Text("CAPSLOCK THEMES")
                        .font(ShiftTypography.mono(11.5, weight: .bold))
                        .tracking(0.8)
                        .foregroundStyle(palette.terminalGreen)
                    Text(ShiftTypography.isOpenMonoInstalled ? "OpenMono font active · 7 palettes" : "OpenMono, IDE & Game Platform palettes")
                        .font(.system(size: 12))
                        .foregroundStyle(palette.secondaryText)
                }
                Spacer()
                Button("Done", action: onClose)
                    .buttonStyle(ShiftSecondaryButtonStyle(palette: palette, compact: true))
            }

            VStack(spacing: 6) {
                ForEach(OverlayAppearance.allCases) { theme in
                    let preview = ShiftPalette(appearance: theme)
                    let isSelected = store.appearance == theme
                    let isHovered = hoveredTheme == theme

                    Button {
                        store.setAppearance(theme)
                    } label: {
                        HStack(spacing: 11) {
                            ZStack(alignment: .bottomTrailing) {
                                RoundedRectangle(cornerRadius: 7)
                                    .fill(preview.panelBackground)
                                    .frame(width: 36, height: 26)
                                    .overlay {
                                        RoundedRectangle(cornerRadius: 7)
                                            .strokeBorder(preview.panelBorder, lineWidth: 1)
                                    }
                                Circle()
                                    .fill(preview.terminalGreen)
                                    .frame(width: 11, height: 11)
                                    .overlay {
                                        Circle().strokeBorder(preview.panelBackground, lineWidth: 1.5)
                                    }
                                    .offset(x: 2, y: 2)
                            }

                            VStack(alignment: .leading, spacing: 2) {
                                Text(theme.label)
                                    .font(.system(size: 13.5, weight: .semibold))
                                    .foregroundStyle(palette.primaryText)
                                Text(theme.inspiration)
                                    .font(ShiftTypography.mono(11))
                                    .foregroundStyle(palette.secondaryText)
                            }

                            Spacer()

                            if isSelected {
                                Text("ACTIVE ●")
                                    .font(ShiftTypography.mono(10.5, weight: .bold))
                                    .foregroundStyle(palette.terminalGreen)
                            }
                        }
                        .padding(.horizontal, 10)
                        .padding(.vertical, 8)
                        .background(
                            isSelected
                                ? palette.terminalGreenFill
                                : (isHovered ? palette.elevatedControlFill : palette.cardFill),
                            in: .rect(cornerRadius: 9)
                        )
                        .overlay {
                            RoundedRectangle(cornerRadius: 9)
                                .strokeBorder(
                                    isSelected ? palette.terminalGreenBorder : (isHovered ? palette.elevatedControlBorder : palette.cardBorder),
                                    lineWidth: 1
                                )
                        }
                        .animation(.easeOut(duration: 0.1), value: isHovered)
                    }
                    .buttonStyle(.plain)
                    .onHover { hovering in
                        hoveredTheme = hovering ? theme : (hoveredTheme == theme ? nil : hoveredTheme)
                    }
                }
            }
        }
        .padding(14)
        .frame(width: 350)
        .background(palette.panelBackground)
        .preferredColorScheme(store.appearance.colorScheme)
    }
}

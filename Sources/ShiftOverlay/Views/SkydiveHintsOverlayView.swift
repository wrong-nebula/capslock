import SwiftUI

struct SkydiveHintsOverlayView: View {
    let store: ShiftStore
    let screenSize: CGSize

    private var palette: ShiftPalette { store.palette }

    var body: some View {
        ZStack(alignment: .topLeading) {
            ForEach(store.skydiveTargets) { target in
                let clampedX = min(max(target.frame.minX, 14), max(screenSize.width - 140, 14))
                let clampedY = min(max(target.frame.minY, 34), max(screenSize.height - 40, 34))

                HStack(spacing: 5) {
                    Text("#\(target.number)")
                        .font(.system(size: 12, weight: .bold, design: .monospaced))
                        .foregroundStyle(palette.terminalGreenInk)
                        .padding(.horizontal, 6)
                        .padding(.vertical, 2)
                        .background(palette.terminalGreen, in: .rect(cornerRadius: 4))

                    Text(target.title)
                        .font(.system(size: 11.5, weight: .semibold, design: .monospaced))
                        .foregroundStyle(palette.primaryText)
                        .lineLimit(1)
                        .frame(maxWidth: 145, alignment: .leading)
                }
                .padding(.horizontal, 6)
                .padding(.vertical, 4)
                .background(palette.panelBackground, in: .rect(cornerRadius: 7))
                .overlay {
                    RoundedRectangle(cornerRadius: 7)
                        .strokeBorder(palette.terminalGreenBorder, lineWidth: 1)
                }
                .position(x: clampedX + 68, y: clampedY + 14)
            }
        }
        .frame(width: screenSize.width, height: screenSize.height, alignment: .topLeading)
        .allowsHitTesting(false)
    }
}

import SwiftUI

/// Cohesive motion & tactile interaction tokens following `aiforui.dev/skills`
/// (`emil-design-eng` + `apple-design`):
/// - Zero animation on 100+/day keyboard actions (hotkey toggle, arrow/D-pad list & grid nav)
/// - Critically damped interruptible springs (damping 1.0, response 0.24–0.30) for physical panels
/// - Instant pointer-down press feedback (scale 0.97–0.985, 110ms easeOut)
/// - Full `accessibilityReduceMotion` degradation to gentle cross-fades.
enum ShiftMotion {
    static let drawerSpring = Animation.spring(response: 0.30, dampingFraction: 1.0)
    static let segmentSpring = Animation.spring(response: 0.24, dampingFraction: 1.0)
    static let press = Animation.easeOut(duration: 0.11)
    static let hover = Animation.easeOut(duration: 0.16)
    static let reducedFade = Animation.easeOut(duration: 0.16)

    static func drawer(reduceMotion: Bool) -> Animation {
        reduceMotion ? reducedFade : drawerSpring
    }

    static func segment(reduceMotion: Bool) -> Animation {
        reduceMotion ? reducedFade : segmentSpring
    }

    static func hoverCurve(reduceMotion: Bool) -> Animation {
        reduceMotion ? reducedFade : hover
    }

    /// Apple Fluid Interfaces rubber-band resistance for dragging past a sheet boundary.
    static func rubberBand(_ overshoot: CGFloat, dimension: CGFloat = 320, constant: CGFloat = 0.55) -> CGFloat {
        guard overshoot.isFinite, dimension.isFinite, constant.isFinite, dimension > 0, constant > 0 else {
            return 0
        }
        let denom = dimension + constant * abs(overshoot)
        guard denom > 0 else { return 0 }
        return (overshoot * dimension * constant) / denom
    }
}

/// Replaces dead `.onTapGesture` on cards so every cover tile & quick action responds
/// immediately on pointer-down (`scale 0.985`) with zero click latency.
struct ShiftCardButtonStyle: ButtonStyle {
    var pressScale: CGFloat = 0.985
    @Environment(\.accessibilityReduceMotion) private var reduceMotion

    func makeBody(configuration: Configuration) -> some View {
        configuration.label
            .scaleEffect((configuration.isPressed && !reduceMotion) ? pressScale : 1.0)
            .opacity(configuration.isPressed ? 0.92 : 1.0)
            .animation(ShiftMotion.press, value: configuration.isPressed)
    }
}

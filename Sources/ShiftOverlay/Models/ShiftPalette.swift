import SwiftUI

/// Calibrated multi-theme palette inspired by OpenMono, IDEs, and game platforms.
/// Every theme guarantees crisp WCAG-AA+ contrast across Overlay, Menubar, HUD, and Skydive Hints.
struct ShiftPalette: Sendable {
    let appearance: OverlayAppearance

    var isDark: Bool { appearance.isDark }

    // MARK: - Signature Theme Accent (used for primary actions, live indicators, selections)
    var terminalGreen: Color {
        switch appearance {
        case .terminalMono:
            Color(red: 0.18, green: 0.90, blue: 0.48) // #2EE67A Phosphor Green
        case .openMonoAmber:
            Color(red: 0.96, green: 0.66, blue: 0.15) // #F5A826 OpenMono CRT Amber
        case .steamDeck:
            Color(red: 0.10, green: 0.62, blue: 1.00) // #1A9FFF Valve Telemetry Blue
        case .unrealSlate:
            Color(red: 0.24, green: 0.62, blue: 1.00) // #3D9EFF UE5 Blueprint Cobalt
        case .spawnNeon:
            Color(red: 0.72, green: 0.50, blue: 1.00) // #B880FF Spawn Electric Violet
        case .tokyoNight:
            Color(red: 0.49, green: 0.81, blue: 1.00) // #7DCFFF Tokyo Night Cyan
        case .openMonoPaper:
            Color(red: 0.05, green: 0.48, blue: 0.24) // #0D7A3D Deep Archival Green
        }
    }

    var terminalGreenInk: Color {
        switch appearance {
        case .terminalMono:
            Color(red: 0.02, green: 0.09, blue: 0.05)
        case .openMonoAmber:
            Color(red: 0.08, green: 0.05, blue: 0.01)
        case .steamDeck, .unrealSlate:
            Color(red: 0.03, green: 0.07, blue: 0.12)
        case .spawnNeon:
            Color(red: 0.08, green: 0.04, blue: 0.14)
        case .tokyoNight:
            Color(red: 0.06, green: 0.08, blue: 0.14)
        case .openMonoPaper:
            Color.white
        }
    }

    var terminalGreenFill: Color {
        terminalGreen.opacity(isDark ? 0.15 : 0.11)
    }

    var terminalGreenBorder: Color {
        terminalGreen.opacity(isDark ? 0.48 : 0.38)
    }

    // MARK: - Window, Panel & Card Surfaces
    var panelBackground: Color {
        switch appearance {
        case .terminalMono:
            Color(red: 0.055, green: 0.058, blue: 0.065).opacity(0.97) // #0E0F11
        case .openMonoAmber:
            Color(red: 0.039, green: 0.039, blue: 0.039).opacity(0.98) // #0A0A0A matte black
        case .steamDeck:
            Color(red: 0.055, green: 0.078, blue: 0.106).opacity(0.97) // #0E141B SteamOS slate
        case .unrealSlate:
            Color(red: 0.082, green: 0.082, blue: 0.086).opacity(0.98) // #151516 UE5 Slate
        case .spawnNeon:
            Color(red: 0.047, green: 0.039, blue: 0.078).opacity(0.97) // #0C0A14 Midnight ink
        case .tokyoNight:
            Color(red: 0.086, green: 0.090, blue: 0.125).opacity(0.97) // #161720 Tokyo Night
        case .openMonoPaper:
            Color(red: 0.965, green: 0.961, blue: 0.941).opacity(0.99) // #F6F5F0 Warm archival paper
        }
    }

    var panelBorder: Color {
        switch appearance {
        case .openMonoAmber:
            Color(red: 0.96, green: 0.66, blue: 0.15).opacity(0.24)
        case .steamDeck:
            Color(red: 0.42, green: 0.68, blue: 0.95).opacity(0.22)
        case .spawnNeon:
            Color(red: 0.72, green: 0.50, blue: 1.00).opacity(0.24)
        case .tokyoNight:
            Color(red: 0.49, green: 0.81, blue: 1.00).opacity(0.22)
        case .openMonoPaper:
            Color.black.opacity(0.14)
        default:
            Color.white.opacity(0.14)
        }
    }

    var inspectorBackground: Color {
        switch appearance {
        case .terminalMono:
            Color(red: 0.038, green: 0.041, blue: 0.047)
        case .openMonoAmber:
            Color(red: 0.025, green: 0.025, blue: 0.025) // #060606
        case .steamDeck:
            Color(red: 0.039, green: 0.055, blue: 0.078) // #0A0E14
        case .unrealSlate:
            Color(red: 0.063, green: 0.063, blue: 0.067) // #101011
        case .spawnNeon:
            Color(red: 0.035, green: 0.027, blue: 0.059) // #09070F
        case .tokyoNight:
            Color(red: 0.067, green: 0.071, blue: 0.102) // #11121A
        case .openMonoPaper:
            Color(red: 0.933, green: 0.929, blue: 0.906) // #EEEDE7
        }
    }

    var cardFill: Color {
        switch appearance {
        case .terminalMono:
            Color(red: 0.094, green: 0.098, blue: 0.108) // #18191B
        case .openMonoAmber:
            Color(red: 0.078, green: 0.076, blue: 0.072) // #141312 warm carbon
        case .steamDeck:
            Color(red: 0.094, green: 0.129, blue: 0.173) // #18212C
        case .unrealSlate:
            Color(red: 0.122, green: 0.122, blue: 0.129) // #1F1F21
        case .spawnNeon:
            Color(red: 0.086, green: 0.071, blue: 0.137) // #161223
        case .tokyoNight:
            Color(red: 0.122, green: 0.129, blue: 0.184) // #1F212F
        case .openMonoPaper:
            Color.white
        }
    }

    var cardBorder: Color {
        switch appearance {
        case .openMonoAmber:
            Color(red: 0.92, green: 0.88, blue: 0.80).opacity(0.11)
        case .steamDeck:
            Color(red: 0.60, green: 0.78, blue: 0.96).opacity(0.13)
        case .unrealSlate:
            Color.white.opacity(0.11)
        case .spawnNeon:
            Color(red: 0.78, green: 0.65, blue: 1.00).opacity(0.14)
        case .tokyoNight:
            Color(red: 0.65, green: 0.75, blue: 0.96).opacity(0.13)
        case .openMonoPaper:
            Color(red: 0.25, green: 0.24, blue: 0.20).opacity(0.13)
        default:
            Color.white.opacity(0.10)
        }
    }

    var elevatedControlFill: Color {
        switch appearance {
        case .terminalMono:
            Color(red: 0.145, green: 0.152, blue: 0.165)
        case .openMonoAmber:
            Color(red: 0.125, green: 0.120, blue: 0.112)
        case .steamDeck:
            Color(red: 0.137, green: 0.184, blue: 0.243)
        case .unrealSlate:
            Color(red: 0.169, green: 0.169, blue: 0.176)
        case .spawnNeon:
            Color(red: 0.133, green: 0.110, blue: 0.204)
        case .tokyoNight:
            Color(red: 0.165, green: 0.176, blue: 0.247)
        case .openMonoPaper:
            Color(red: 0.902, green: 0.896, blue: 0.875)
        }
    }

    var elevatedControlBorder: Color {
        isDark ? cardBorder.opacity(1.5) : Color.black.opacity(0.16)
    }

    var subtleFill: Color {
        isDark ? Color.white.opacity(0.06) : Color.black.opacity(0.05)
    }

    var footerBackground: Color {
        inspectorBackground
    }

    var divider: Color {
        cardBorder
    }

    // MARK: - Text Hierarchy
    var primaryText: Color {
        switch appearance {
        case .openMonoAmber:
            Color(red: 0.93, green: 0.91, blue: 0.87) // #EDE8DE warm bone
        case .steamDeck:
            Color(red: 0.93, green: 0.96, blue: 0.99) // #EDF5FC
        case .tokyoNight:
            Color(red: 0.82, green: 0.86, blue: 0.97) // #D1DBF7
        case .openMonoPaper:
            Color(red: 0.08, green: 0.08, blue: 0.07) // #141412
        default:
            Color(red: 0.95, green: 0.96, blue: 0.97)
        }
    }

    var secondaryText: Color {
        switch appearance {
        case .openMonoAmber:
            Color(red: 0.65, green: 0.62, blue: 0.56)
        case .steamDeck:
            Color(red: 0.64, green: 0.73, blue: 0.82)
        case .tokyoNight:
            Color(red: 0.58, green: 0.64, blue: 0.80)
        case .openMonoPaper:
            Color(red: 0.31, green: 0.30, blue: 0.27)
        default:
            Color(red: 0.67, green: 0.70, blue: 0.74)
        }
    }

    var mutedText: Color {
        switch appearance {
        case .openMonoAmber:
            Color(red: 0.46, green: 0.44, blue: 0.40)
        case .steamDeck:
            Color(red: 0.45, green: 0.55, blue: 0.65)
        case .tokyoNight:
            Color(red: 0.43, green: 0.48, blue: 0.64)
        case .openMonoPaper:
            Color(red: 0.46, green: 0.45, blue: 0.41)
        default:
            Color(red: 0.47, green: 0.50, blue: 0.55)
        }
    }

    // MARK: - Selection, Keycaps & Monochrome Badges
    var selectedRowFill: Color {
        terminalGreen.opacity(isDark ? 0.15 : 0.11)
    }

    var selectedRowBorder: Color {
        terminalGreen.opacity(isDark ? 0.55 : 0.44)
    }

    var keycapFill: Color {
        isDark ? Color.white.opacity(0.09) : Color.black.opacity(0.06)
    }

    var keycapBorder: Color {
        isDark ? Color.white.opacity(0.16) : Color.black.opacity(0.14)
    }

    var monoBadgeFill: Color {
        isDark ? Color.white.opacity(0.08) : Color.black.opacity(0.06)
    }

    var monoBadgeBorder: Color {
        isDark ? Color.white.opacity(0.12) : Color.black.opacity(0.11)
    }

    var avatarFill: Color {
        isDark ? elevatedControlFill : Color(red: 0.14, green: 0.14, blue: 0.13)
    }

    var avatarText: Color {
        Color(red: 0.95, green: 0.96, blue: 0.97)
    }

    var mutedRed: Color {
        isDark ? Color(red: 0.96, green: 0.44, blue: 0.44) : Color(red: 0.76, green: 0.16, blue: 0.18)
    }

    func isHighlightedStatus(_ status: AgentStatus) -> Bool {
        status == .working || status == .awaitingApproval || status == .inWorld
    }
}

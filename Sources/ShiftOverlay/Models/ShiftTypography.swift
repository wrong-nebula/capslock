import AppKit
import SwiftUI

/// Typography helper that automatically adopts OpenMono / OpenMono Nerd if installed on macOS,
/// falling back cleanly to SF Mono with tabular digits.
enum ShiftTypography {
    private static let openMonoRegularName: String? = {
        let candidates = ["OpenMono-Regular", "OpenMonoNerd-Regular", "OpenMono"]
        return candidates.first { NSFont(name: $0, size: 12) != nil }
    }()

    private static let openMonoBoldName: String? = {
        let candidates = ["OpenMono-Bold", "OpenMono-SemiBold", "OpenMonoNerd-Bold", "OpenMono-Regular"]
        return candidates.first { NSFont(name: $0, size: 12) != nil }
    }()

    static var isOpenMonoInstalled: Bool {
        openMonoRegularName != nil
    }

    static func mono(_ size: CGFloat, weight: Font.Weight = .regular) -> Font {
        if weight == .bold || weight == .semibold {
            if let bold = openMonoBoldName {
                return .custom(bold, size: size)
            }
        } else if let regular = openMonoRegularName {
            return .custom(regular, size: size)
        }
        return .system(size: size, weight: weight, design: .monospaced)
    }
}

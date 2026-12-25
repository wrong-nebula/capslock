// swift-tools-version: 6.0
import PackageDescription

let package = Package(
    name: "ShiftOverlay",
    platforms: [
        .macOS(.v15)
    ],
    products: [
        .executable(name: "ShiftOverlay", targets: ["ShiftOverlay"])
    ],
    targets: [
        .executableTarget(
            name: "ShiftOverlay",
            path: "Sources/ShiftOverlay",
            linkerSettings: [
                .linkedFramework("Accelerate"),
                .linkedFramework("AppKit"),
                .linkedFramework("ApplicationServices"),
                .linkedFramework("AVFoundation"),
                .linkedFramework("Carbon"),
                .linkedFramework("CoreAudio"),
                .linkedFramework("GameController"),
                .linkedFramework("Network"),
                .linkedFramework("ScreenCaptureKit"),
                .linkedFramework("Security"),
                .linkedFramework("ServiceManagement"),
                .linkedFramework("Speech"),
                .linkedFramework("SwiftUI"),
                .linkedFramework("Vision"),
                .linkedFramework("WebKit")
            ]
        ),
        .testTarget(
            name: "ShiftOverlayTests",
            dependencies: ["ShiftOverlay"],
            path: "Tests/ShiftOverlayTests"
        )
    ]
)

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
    dependencies: [
        .package(url: "https://github.com/wrong-nebula/glide.git", branch: "main")
    ],
    targets: [
        .executableTarget(
            name: "ShiftOverlay",
            dependencies: [
                .product(name: "GlideCore", package: "glide")
            ],
            path: "Sources/ShiftOverlay",
            linkerSettings: [
                .linkedFramework("Accelerate"),
                .linkedFramework("AppKit"),
                .linkedFramework("ApplicationServices"),
                .linkedFramework("AudioToolbox"),
                .linkedFramework("AVFoundation"),
                .linkedFramework("Carbon"),
                .linkedFramework("CoreAudio"),
                .linkedFramework("CoreML"),
                .linkedFramework("GameController"),
                .linkedFramework("IOKit"),
                .linkedFramework("Network"),
                .linkedFramework("ScreenCaptureKit"),
                .linkedFramework("Security"),
                .linkedFramework("ServiceManagement"),
                .linkedFramework("Speech"),
                .linkedFramework("SwiftUI"),
                .linkedFramework("VideoToolbox"),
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

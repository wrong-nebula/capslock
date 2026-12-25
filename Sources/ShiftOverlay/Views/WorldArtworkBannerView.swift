import AppKit
import SwiftUI

/// Renders real game screenshots & official cover art in priority order:
/// 1. Custom cover art override (local file or remote URL)
/// 2. Local file path (Steam librarycache or live canvas capture)
/// 3. Remote official artwork URL (Steam CDN header.jpg / library_hero.jpg / og:image)
/// 4. Bundled high-res artwork (Shift.app/Contents/Resources/Artwork/)
/// 5. Auto-discovered OpenGraph (`og:image`) from the game's live webpage URL
/// 6. Real macOS `.app` high-res bundle icon composited over platform motif
/// 7. Distinct, editorial per-platform procedural key art while loading or offline.
struct WorldArtworkBannerView: View {
    enum Style: Sendable {
        case neonDash
        case clay
        case spawn
        case opengame
        case astrocade
        case remix
        case meshy
        case itch
        case rosebud
        case spline
        case spatial
        case hfSpaces
        case cloud
        case unreal
        case steam
        case vr
    }

    let style: Style
    let palette: ShiftPalette
    var isHovered: Bool = false
    var artworkName: String? = nil
    var localImagePath: String? = nil
    var remoteImageURL: String? = nil
    var pageURLForOG: String? = nil
    var customCoverURL: String? = nil
    var appIconPath: String? = nil

    @State private var loadedImage: NSImage?
    @Environment(\.accessibilityReduceMotion) private var reduceMotion

    var body: some View {
        ZStack {
            if let img = resolvedImage {
                GeometryReader { geo in
                    Image(nsImage: img)
                        .resizable()
                        .aspectRatio(contentMode: .fill)
                        .frame(width: geo.size.width, height: geo.size.height)
                        .scaleEffect((isHovered && !reduceMotion) ? 1.04 : 1.0)
                        .animation(ShiftMotion.hoverCurve(reduceMotion: reduceMotion), value: isHovered)
                        .clipped()
                }
                .transition(.opacity)
            } else if let appIcon = WorldImageLoader.shared.appIconImage(forAppPath: appIconPath) {
                ZStack {
                    proceduralFallback
                    Circle()
                        .fill(
                            RadialGradient(
                                colors: [palette.terminalGreen.opacity(0.18), .clear],
                                center: .center,
                                startRadius: 6,
                                endRadius: 56
                            )
                        )
                        .frame(width: 112, height: 112)
                    Image(nsImage: appIcon)
                        .resizable()
                        .aspectRatio(contentMode: .fit)
                        .frame(width: 64, height: 64)
                        .shadow(color: .black.opacity(0.52), radius: 14, y: 6)
                        .scaleEffect((isHovered && !reduceMotion) ? 1.06 : 1.0)
                        .animation(ShiftMotion.hoverCurve(reduceMotion: reduceMotion), value: isHovered)
                }
            } else {
                proceduralFallback
            }

            // Smooth 5-stop exponential-curve cinematic scrim for effortless typography legibility
            LinearGradient(
                stops: [
                    .init(color: Color.black.opacity(0.24), location: 0.00),
                    .init(color: Color.black.opacity(0.02), location: 0.26),
                    .init(color: Color.black.opacity(0.08), location: 0.50),
                    .init(color: Color.black.opacity(0.46), location: 0.76),
                    .init(color: Color.black.opacity(0.86), location: 1.00)
                ],
                startPoint: .top,
                endPoint: .bottom
            )
            .allowsHitTesting(false)

            // Subtle hardware-glass specular rim highlight along top edge
            LinearGradient(
                colors: [
                    Color.white.opacity(isHovered ? 0.14 : 0.07),
                    Color.clear
                ],
                startPoint: .top,
                endPoint: UnitPoint(x: 0.5, y: 0.22)
            )
            .allowsHitTesting(false)
        }
        .clipped()
        .task(id: "\(customCoverURL ?? "")|\(localImagePath ?? "")|\(remoteImageURL ?? "")|\(pageURLForOG ?? "")") {
            await loadRealArtwork()
        }
    }

    private var resolvedImage: NSImage? {
        if let loadedImage { return loadedImage }
        if let customCoverURL, !customCoverURL.isEmpty {
            if customCoverURL.hasPrefix("/") || customCoverURL.hasPrefix("file://") {
                let path = customCoverURL.replacingOccurrences(of: "file://", with: "")
                if let mem = WorldImageLoader.shared.memoryCachedImage(forKey: "file:\(path)") { return mem }
            } else if let mem = WorldImageLoader.shared.cachedRemoteImage(for: customCoverURL) {
                return mem
            }
        }
        if let localImagePath, let mem = WorldImageLoader.shared.memoryCachedImage(forKey: "file:\(localImagePath)") {
            return mem
        }
        if let remote = WorldImageLoader.shared.cachedRemoteImage(for: remoteImageURL) { return remote }
        if let artworkName, let mem = WorldImageLoader.shared.memoryCachedImage(forKey: "bundle:\(artworkName)") {
            return mem
        }
        return nil
    }

    @MainActor
    private func loadRealArtwork() async {
        if let customCoverURL, !customCoverURL.isEmpty {
            if customCoverURL.hasPrefix("/") || customCoverURL.hasPrefix("file://") {
                let path = customCoverURL.replacingOccurrences(of: "file://", with: "")
                WorldImageLoader.shared.loadLocalImageAsync(atPath: path) { img in
                    self.loadedImage = img
                }
                return
            } else {
                WorldImageLoader.shared.fetchRemoteImageIfNeeded(urlString: customCoverURL) { img in
                    withAnimation(.easeOut(duration: 0.18)) { self.loadedImage = img }
                }
                return
            }
        }
        if let localImagePath, !localImagePath.isEmpty {
            WorldImageLoader.shared.loadLocalImageAsync(atPath: localImagePath) { img in
                self.loadedImage = img
            }
            return
        }
        // Show bundled artwork immediately if available so cards never flash blank while offline or fetching remote CDN covers.
        if let artworkName, !artworkName.isEmpty {
            WorldImageLoader.shared.loadBundledImageAsync(named: artworkName) { img in
                if self.loadedImage == nil {
                    self.loadedImage = img
                }
            }
        }
        if let remoteImageURL, !remoteImageURL.isEmpty {
            WorldImageLoader.shared.fetchRemoteImageIfNeeded(urlString: remoteImageURL) { img in
                withAnimation(.easeOut(duration: 0.18)) { self.loadedImage = img }
            }
            return
        }
        if let pageURLForOG, pageURLForOG.hasPrefix("http") {
            if let ogURL = await WorldImageLoader.shared.discoverOpenGraphImageURL(for: pageURLForOG) {
                WorldImageLoader.shared.fetchRemoteImageIfNeeded(urlString: ogURL) { img in
                    withAnimation(.easeOut(duration: 0.18)) { self.loadedImage = img }
                }
            }
        }
    }

    // MARK: - Editorial Per-Platform Procedural Key Art

    private var proceduralFallback: some View {
        ZStack {
            LinearGradient(
                colors: backdropColors,
                startPoint: .topLeading,
                endPoint: .bottomTrailing
            )

            // Ambient radial studio key-light
            RadialGradient(
                colors: [
                    keyLightColor.opacity(isHovered ? 0.34 : 0.24),
                    Color.clear
                ],
                center: UnitPoint(x: 0.72, y: 0.26),
                startRadius: 8,
                endRadius: 160
            )

            Canvas { context, size in
                let w = size.width
                let h = size.height
                let accent = keyLightColor

                switch style {
                case .meshy, .spline:
                    drawMeshyPolyhedron(context: &context, w: w, h: h, accent: accent)
                case .clay, .rosebud:
                    drawClayContourWaves(context: &context, w: w, h: h, accent: accent)
                case .spawn:
                    drawSpawnNeonSkyline(context: &context, w: w, h: h, accent: accent)
                case .opengame, .itch:
                    drawOpenGameDriftChevrons(context: &context, w: w, h: h, accent: accent)
                case .astrocade, .hfSpaces:
                    drawAstrocadeOrbits(context: &context, w: w, h: h, accent: accent)
                case .remix:
                    drawRemixPrismBracket(context: &context, w: w, h: h, accent: accent)
                case .neonDash:
                    drawPerspectiveGrid(context: &context, w: w, h: h, accent: accent, horizonRatio: 0.56)
                case .vr, .spatial:
                    drawVRFrustum(context: &context, w: w, h: h, accent: accent)
                case .unreal, .steam, .cloud:
                    drawArchitecturalMatrix(context: &context, w: w, h: h, accent: accent)
                }
            }
            .scaleEffect((isHovered && !reduceMotion) ? 1.04 : 1.0)
            .animation(ShiftMotion.hoverCurve(reduceMotion: reduceMotion), value: isHovered)
        }
        .drawingGroup()
    }

    private var keyLightColor: Color {
        switch style {
        case .meshy: Color(red: 0.24, green: 0.90, blue: 0.74)
        case .itch: Color(red: 0.98, green: 0.36, blue: 0.36)
        case .rosebud: Color(red: 0.98, green: 0.45, blue: 0.72)
        case .spline: Color(red: 0.54, green: 0.58, blue: 1.00)
        case .spatial: Color(red: 0.24, green: 0.84, blue: 0.96)
        case .hfSpaces: Color(red: 1.00, green: 0.80, blue: 0.24)
        case .cloud: Color(red: 0.30, green: 0.88, blue: 0.44)
        case .spawn: Color(red: 0.66, green: 0.45, blue: 1.00)
        case .clay: Color(red: 0.95, green: 0.64, blue: 0.28)
        case .opengame: Color(red: 0.22, green: 0.78, blue: 1.00)
        case .astrocade: Color(red: 0.98, green: 0.36, blue: 0.64)
        case .remix: Color(red: 0.52, green: 0.88, blue: 0.36)
        case .vr: Color(red: 0.26, green: 0.86, blue: 0.94)
        case .unreal: Color(red: 0.36, green: 0.64, blue: 1.00)
        case .steam: Color(red: 0.32, green: 0.72, blue: 0.98)
        case .neonDash: palette.terminalGreen
        }
    }

    private var backdropColors: [Color] {
        switch style {
        case .neonDash: return [Color(red: 0.04, green: 0.07, blue: 0.06), Color(red: 0.07, green: 0.14, blue: 0.10)]
        case .meshy: return [Color(red: 0.04, green: 0.08, blue: 0.09), Color(red: 0.07, green: 0.16, blue: 0.15)]
        case .itch: return [Color(red: 0.10, green: 0.05, blue: 0.06), Color(red: 0.18, green: 0.07, blue: 0.09)]
        case .rosebud: return [Color(red: 0.10, green: 0.05, blue: 0.09), Color(red: 0.18, green: 0.08, blue: 0.14)]
        case .spline: return [Color(red: 0.06, green: 0.06, blue: 0.13), Color(red: 0.11, green: 0.12, blue: 0.24)]
        case .spatial: return [Color(red: 0.04, green: 0.08, blue: 0.12), Color(red: 0.08, green: 0.16, blue: 0.22)]
        case .hfSpaces: return [Color(red: 0.10, green: 0.08, blue: 0.04), Color(red: 0.18, green: 0.14, blue: 0.06)]
        case .cloud: return [Color(red: 0.04, green: 0.09, blue: 0.06), Color(red: 0.07, green: 0.18, blue: 0.11)]
        case .clay: return [Color(red: 0.09, green: 0.07, blue: 0.06), Color(red: 0.16, green: 0.12, blue: 0.09)]
        case .spawn: return [Color(red: 0.07, green: 0.05, blue: 0.12), Color(red: 0.13, green: 0.08, blue: 0.22)]
        case .opengame: return [Color(red: 0.05, green: 0.07, blue: 0.11), Color(red: 0.08, green: 0.13, blue: 0.20)]
        case .astrocade: return [Color(red: 0.09, green: 0.05, blue: 0.10), Color(red: 0.16, green: 0.08, blue: 0.15)]
        case .remix: return [Color(red: 0.06, green: 0.08, blue: 0.06), Color(red: 0.11, green: 0.16, blue: 0.10)]
        case .unreal: return [Color(red: 0.06, green: 0.08, blue: 0.13), Color(red: 0.11, green: 0.15, blue: 0.24)]
        case .steam: return [Color(red: 0.05, green: 0.08, blue: 0.13), Color(red: 0.09, green: 0.16, blue: 0.24)]
        case .vr: return [Color(red: 0.04, green: 0.08, blue: 0.11), Color(red: 0.08, green: 0.16, blue: 0.20)]
        }
    }

    private func drawMeshyPolyhedron(context: inout GraphicsContext, w: CGFloat, h: CGFloat, accent: Color) {
        drawPerspectiveGrid(context: &context, w: w, h: h, accent: accent, horizonRatio: 0.68)
        let cx = w * 0.64
        let cy = h * 0.44
        let r = min(w, h) * 0.30
        var hex = Path()
        var pts: [CGPoint] = []
        for i in 0..<6 {
            let angle = CGFloat(i) * (.pi / 3) - .pi / 6
            let pt = CGPoint(x: cx + cos(angle) * r, y: cy + sin(angle) * r)
            pts.append(pt)
            if i == 0 { hex.move(to: pt) } else { hex.addLine(to: pt) }
        }
        hex.closeSubpath()
        context.fill(hex, with: .color(accent.opacity(0.08)))
        context.stroke(hex, with: .color(accent.opacity(0.55)), lineWidth: 1.3)
        for i in 0..<6 {
            var spoke = Path()
            spoke.move(to: CGPoint(x: cx, y: cy))
            spoke.addLine(to: pts[i])
            context.stroke(spoke, with: .color(accent.opacity(i % 2 == 0 ? 0.40 : 0.18)), lineWidth: 1)
        }
    }

    private func drawClayContourWaves(context: inout GraphicsContext, w: CGFloat, h: CGFloat, accent: Color) {
        for layer in 0..<6 {
            let baseY = h * (0.28 + CGFloat(layer) * 0.11)
            let amp = 12.0 + CGFloat(layer) * 2.5
            var path = Path()
            path.move(to: CGPoint(x: -10, y: baseY))
            for step in 0...24 {
                let t = CGFloat(step) / 24.0
                let x = t * (w + 20) - 10
                let y = baseY + sin(t * .pi * 2.4 + CGFloat(layer) * 0.7) * amp
                path.addLine(to: CGPoint(x: x, y: y))
            }
            context.stroke(path, with: .color(accent.opacity(0.14 + Double(layer) * 0.055)), lineWidth: 1.3)
        }
    }

    private func drawSpawnNeonSkyline(context: inout GraphicsContext, w: CGFloat, h: CGFloat, accent: Color) {
        drawPerspectiveGrid(context: &context, w: w, h: h, accent: accent, horizonRatio: 0.62)
        let bars: [(x: CGFloat, width: CGFloat, height: CGFloat)] = [
            (0.14, 0.09, 0.34), (0.26, 0.11, 0.48), (0.41, 0.08, 0.28),
            (0.54, 0.13, 0.56), (0.71, 0.10, 0.42), (0.84, 0.08, 0.30)
        ]
        for bar in bars {
            let rect = CGRect(x: w * bar.x, y: h * (0.62 - bar.height), width: w * bar.width, height: h * bar.height)
            context.fill(Path(rect), with: .color(Color.black.opacity(0.32)))
            context.stroke(Path(rect), with: .color(accent.opacity(0.30)), lineWidth: 1)
        }
    }

    private func drawOpenGameDriftChevrons(context: inout GraphicsContext, w: CGFloat, h: CGFloat, accent: Color) {
        for i in 0..<6 {
            let offset = CGFloat(i) * (w * 0.14) - w * 0.05
            var p = Path()
            p.move(to: CGPoint(x: offset, y: h * 0.12))
            p.addLine(to: CGPoint(x: offset + w * 0.12, y: h * 0.48))
            p.addLine(to: CGPoint(x: offset - w * 0.04, y: h * 0.88))
            context.stroke(p, with: .color(accent.opacity(0.14 + Double(i) * 0.06)), lineWidth: 2.2)
        }
    }

    private func drawAstrocadeOrbits(context: inout GraphicsContext, w: CGFloat, h: CGFloat, accent: Color) {
        let cx = w * 0.66
        let cy = h * 0.42
        for (idx, r) in [24.0, 48.0, 76.0, 108.0].enumerated() {
            let rect = CGRect(x: cx - r, y: cy - r * 0.58, width: r * 2, height: r * 1.16)
            context.stroke(Path(ellipseIn: rect), with: .color(accent.opacity(0.42 - Double(idx) * 0.08)), lineWidth: 1.2)
        }
        let stars: [(CGFloat, CGFloat, CGFloat)] = [(0.18, 0.24, 2.2), (0.32, 0.40, 1.6), (0.48, 0.20, 2.6), (0.82, 0.28, 2.0), (0.24, 0.62, 1.8)]
        for (sx, sy, sr) in stars {
            context.fill(Path(ellipseIn: CGRect(x: w * sx, y: h * sy, width: sr * 2, height: sr * 2)), with: .color(accent.opacity(0.55)))
        }
    }

    private func drawRemixPrismBracket(context: inout GraphicsContext, w: CGFloat, h: CGFloat, accent: Color) {
        let cx = w * 0.64
        let cy = h * 0.45
        for (idx, r) in [20.0, 38.0, 58.0].enumerated() {
            var diamond = Path()
            diamond.move(to: CGPoint(x: cx, y: cy - r))
            diamond.addLine(to: CGPoint(x: cx + r * 1.15, y: cy))
            diamond.addLine(to: CGPoint(x: cx, y: cy + r))
            diamond.addLine(to: CGPoint(x: cx - r * 1.15, y: cy))
            diamond.closeSubpath()
            context.stroke(diamond, with: .color(accent.opacity(0.50 - Double(idx) * 0.12)), lineWidth: 1.4)
        }
    }

    private func drawVRFrustum(context: inout GraphicsContext, w: CGFloat, h: CGFloat, accent: Color) {
        let outer = CGRect(x: w * 0.14, y: h * 0.16, width: w * 0.72, height: h * 0.56)
        let inner = CGRect(x: w * 0.34, y: h * 0.30, width: w * 0.32, height: h * 0.26)
        context.stroke(Path(roundedRect: outer, cornerRadius: 10), with: .color(accent.opacity(0.24)), lineWidth: 1.1)
        context.stroke(Path(roundedRect: inner, cornerRadius: 6), with: .color(accent.opacity(0.45)), lineWidth: 1.3)
        let pairs: [(CGPoint, CGPoint)] = [
            (CGPoint(x: outer.minX, y: outer.minY), CGPoint(x: inner.minX, y: inner.minY)),
            (CGPoint(x: outer.maxX, y: outer.minY), CGPoint(x: inner.maxX, y: inner.minY)),
            (CGPoint(x: outer.minX, y: outer.maxY), CGPoint(x: inner.minX, y: inner.maxY)),
            (CGPoint(x: outer.maxX, y: outer.maxY), CGPoint(x: inner.maxX, y: inner.maxY))
        ]
        for (a, b) in pairs {
            var line = Path()
            line.move(to: a)
            line.addLine(to: b)
            context.stroke(line, with: .color(accent.opacity(0.22)), lineWidth: 1)
        }
    }

    private func drawArchitecturalMatrix(context: inout GraphicsContext, w: CGFloat, h: CGFloat, accent: Color) {
        let spacing: CGFloat = 18
        var x: CGFloat = 10
        while x < w {
            var y: CGFloat = 10
            while y < h {
                let rect = CGRect(x: x, y: y, width: 1.8, height: 1.8)
                context.fill(Path(ellipseIn: rect), with: .color(accent.opacity(0.18)))
                y += spacing
            }
            x += spacing
        }
        var beam = Path()
        beam.move(to: CGPoint(x: w * 0.52, y: 0))
        beam.addLine(to: CGPoint(x: w * 0.88, y: 0))
        beam.addLine(to: CGPoint(x: w * 0.62, y: h))
        beam.addLine(to: CGPoint(x: w * 0.28, y: h))
        beam.closeSubpath()
        context.fill(beam, with: .color(accent.opacity(0.08)))
    }

    private func drawPerspectiveGrid(context: inout GraphicsContext, w: CGFloat, h: CGFloat, accent: Color, horizonRatio: CGFloat) {
        let horizon = h * horizonRatio
        let vanishX = w * 0.5
        for i in -8...8 {
            var p = Path()
            p.move(to: CGPoint(x: vanishX + CGFloat(i) * 18, y: horizon))
            p.addLine(to: CGPoint(x: vanishX + CGFloat(i) * 90, y: h + 10))
            context.stroke(p, with: .color(accent.opacity(0.16)), lineWidth: 1)
        }
        for j in 1...5 {
            let t = pow(CGFloat(j) / 5.0, 1.7)
            let y = horizon + t * (h - horizon)
            var p = Path()
            p.move(to: CGPoint(x: 0, y: y))
            p.addLine(to: CGPoint(x: w, y: y))
            context.stroke(p, with: .color(accent.opacity(0.16)), lineWidth: 1)
        }
    }
}

import AppKit
import CoreGraphics
import Foundation

/// Continuous-curvature G2-like macOS squircle path (Apple macOS 15+ icon geometry).
func makeSquirclePath(in rect: CGRect, cornerRatio: CGFloat = 0.2237) -> CGPath {
    let path = CGMutablePath()
    let minX = rect.minX
    let maxX = rect.maxX
    let minY = rect.minY
    let maxY = rect.maxY
    let w = rect.width
    let h = rect.height
    let r = min(w, h) * cornerRatio
    let k = min(r * 1.48, min(w, h) * 0.49)
    let c = r * 0.44

    path.move(to: CGPoint(x: minX + k, y: maxY))
    path.addLine(to: CGPoint(x: maxX - k, y: maxY))
    path.addCurve(
        to: CGPoint(x: maxX, y: maxY - k),
        control1: CGPoint(x: maxX - c, y: maxY),
        control2: CGPoint(x: maxX, y: maxY - c)
    )
    path.addLine(to: CGPoint(x: maxX, y: minY + k))
    path.addCurve(
        to: CGPoint(x: maxX - k, y: minY),
        control1: CGPoint(x: maxX, y: minY + c),
        control2: CGPoint(x: maxX - c, y: minY)
    )
    path.addLine(to: CGPoint(x: minX + k, y: minY))
    path.addCurve(
        to: CGPoint(x: minX, y: minY + k),
        control1: CGPoint(x: minX + c, y: minY),
        control2: CGPoint(x: minX, y: minY + c)
    )
    path.addLine(to: CGPoint(x: minX, y: maxY - k))
    path.addCurve(
        to: CGPoint(x: minX + k, y: maxY),
        control1: CGPoint(x: minX, y: maxY - c),
        control2: CGPoint(x: minX + c, y: maxY)
    )
    path.closeSubpath()
    return path
}

/// Builds a clean polygon with controlled circular corner fillets (crisper than blobby round stroke joins).
func makeFilletedPolygon(points: [CGPoint], radii: [CGFloat]) -> CGPath {
    let path = CGMutablePath()
    let n = points.count
    guard n >= 3 else { return path }

    for i in 0..<n {
        let prev = points[(i - 1 + n) % n]
        let curr = points[i]
        let next = points[(i + 1) % n]

        let v1 = CGPoint(x: prev.x - curr.x, y: prev.y - curr.y)
        let v2 = CGPoint(x: next.x - curr.x, y: next.y - curr.y)
        let len1 = hypot(v1.x, v1.y)
        let len2 = hypot(v2.x, v2.y)
        let maxR = min(len1, len2) * 0.42
        let rad = min(radii[i % radii.count], maxR)

        let pStart = CGPoint(x: curr.x + (v1.x / len1) * rad, y: curr.y + (v1.y / len1) * rad)
        let pEnd = CGPoint(x: curr.x + (v2.x / len2) * rad, y: curr.y + (v2.y / len2) * rad)

        if i == 0 {
            path.move(to: pStart)
        } else {
            path.addLine(to: pStart)
        }
        path.addQuadCurve(to: pEnd, control: curr)
    }
    path.closeSubpath()
    return path
}

/// Builds a crisp double-shot backlit `⇪` arrow silhouette (outer contour minus inner counter)
/// with optically compensated diagonal thickness and controlled micro-filleted corners.
func makePrecisionArrowPath(
    cx: CGFloat,
    cy: CGFloat,
    glyphW: CGFloat,
    thickness t: CGFloat
) -> CGPath {
    let halfHead = glyphW * 0.50
    let halfStem = glyphW * 0.225
    let topY = cy + glyphW * 0.46
    let shoulderY = cy + glyphW * 0.005
    let stemBottomY = cy - glyphW * 0.215

    // Outer contour (clockwise)
    let outerPts: [CGPoint] = [
        CGPoint(x: cx, y: topY),
        CGPoint(x: cx + halfHead, y: shoulderY),
        CGPoint(x: cx + halfStem, y: shoulderY),
        CGPoint(x: cx + halfStem, y: stemBottomY),
        CGPoint(x: cx - halfStem, y: stemBottomY),
        CGPoint(x: cx - halfStem, y: shoulderY),
        CGPoint(x: cx - halfHead, y: shoulderY),
    ]
    let outerFillet = t * 0.42
    let innerNotchFillet = t * 0.22
    let outerRadii = [outerFillet, outerFillet, innerNotchFillet, outerFillet * 0.85, outerFillet * 0.85, innerNotchFillet, outerFillet]
    let outerPath = makeFilletedPolygon(points: outerPts, radii: outerRadii)

    // Compute exact parallel-inset inner counter for uniform optical stroke weight `t`
    // Diagonal slope vector from apex to right shoulder:
    let dx = halfHead
    let dy = topY - shoulderY
    let diagLen = hypot(dx, dy)
    // Vertical shift of diagonal edge to achieve perpendicular thickness `t`:
    let diagShiftY = t * (diagLen / dx)
    let innerTopY = topY - diagShiftY
    let innerShoulderY = shoulderY + t
    // Right inner tip x lies on the inset diagonal at y = innerShoulderY:
    let innerHalfHead = max(halfStem - t + 1.0, (innerTopY - innerShoulderY) * (dx / dy))
    let innerHalfStem = max(1.0, halfStem - t)
    let innerStemBottomY = stemBottomY + t

    let innerPts: [CGPoint] = [
        CGPoint(x: cx, y: innerTopY),
        CGPoint(x: cx - innerHalfHead, y: innerShoulderY),
        CGPoint(x: cx - innerHalfStem, y: innerShoulderY),
        CGPoint(x: cx - innerHalfStem, y: innerStemBottomY),
        CGPoint(x: cx + innerHalfStem, y: innerStemBottomY),
        CGPoint(x: cx + innerHalfStem, y: innerShoulderY),
        CGPoint(x: cx + innerHalfHead, y: innerShoulderY),
    ]
    let innerR = t * 0.16
    let innerPath = makeFilletedPolygon(points: innerPts, radii: Array(repeating: innerR, count: 7))

    let combined = CGMutablePath()
    combined.addPath(outerPath)
    combined.addPath(innerPath)
    return combined
}

func srgb(_ r: CGFloat, _ g: CGFloat, _ b: CGFloat, _ a: CGFloat = 1.0) -> CGColor {
    CGColor(colorSpace: CGColorSpace(name: CGColorSpace.sRGB)!, components: [r, g, b, a])!
}

/// Deterministic bead-blasted anodized micro-grain tile (zero scanlines, organic tactile finish).
func makeBeadBlastedNoiseImage(size: Int) -> CGImage? {
    let w = min(size, 256)
    let h = w
    var pixels = [UInt8](repeating: 0, count: w * h * 4)
    var seed: UInt64 = 0x5EED_CAFE_1234_ABCD
    for i in 0..<(w * h) {
        seed ^= seed >> 12
        seed ^= seed << 25
        seed ^= seed >> 27
        let r = seed &* 0x2545_F491_4F6C_DD1D
        let v = UInt8((r >> 56) & 0xFF)
        let idx = i * 4
        pixels[idx] = v
        pixels[idx + 1] = v
        pixels[idx + 2] = v
        pixels[idx + 3] = 255
    }
    let cs = CGColorSpace(name: CGColorSpace.sRGB)!
    guard let provider = CGDataProvider(data: Data(pixels) as CFData) else { return nil }
    return CGImage(
        width: w,
        height: h,
        bitsPerComponent: 8,
        bitsPerPixel: 32,
        bytesPerRow: w * 4,
        space: cs,
        bitmapInfo: CGBitmapInfo(rawValue: CGImageAlphaInfo.premultipliedLast.rawValue),
        provider: provider,
        decode: nil,
        shouldInterpolate: true,
        intent: .defaultIntent
    )
}

func drawDirectionalRim(
    ctx: CGContext,
    path: CGPath,
    rect: CGRect,
    lineWidth: CGFloat,
    stops: [(CGFloat, CGColor)],
    colorSpace: CGColorSpace
) {
    ctx.saveGState()
    ctx.addPath(path)
    ctx.setLineWidth(lineWidth)
    ctx.replacePathWithStrokedPath()
    ctx.clip()
    let colors = stops.map(\.1) as CFArray
    let locs = stops.map(\.0)
    if let grad = CGGradient(colorsSpace: colorSpace, colors: colors, locations: locs) {
        ctx.drawLinearGradient(
            grad,
            start: CGPoint(x: rect.midX, y: rect.maxY),
            end: CGPoint(x: rect.midX, y: rect.minY),
            options: []
        )
    }
    ctx.restoreGState()
}

/// Renders the flagship CAPSLOCK hardware keycap icon at `renderSize` pixels, using optical
/// tuning for `targetLogicalSize` (enabling 4x supersampling on 16/32/64px icons!).
/// Uses the clean V2 two-layer silhouette where the raised top face unmistakably sits
/// IN FRONT OF the darker tapered 3D keycap sides.
func renderMasterBitmap(renderSize: Int, targetLogicalSize: Int) -> NSBitmapImageRep? {
    guard let rep = NSBitmapImageRep(
        bitmapDataPlanes: nil,
        pixelsWide: renderSize,
        pixelsHigh: renderSize,
        bitsPerSample: 8,
        samplesPerPixel: 4,
        hasAlpha: true,
        isPlanar: false,
        colorSpaceName: .calibratedRGB,
        bytesPerRow: 0,
        bitsPerPixel: 0
    ) else { return nil }
    rep.size = NSSize(width: renderSize, height: renderSize)

    guard let gCtx = NSGraphicsContext(bitmapImageRep: rep) else { return nil }
    NSGraphicsContext.saveGraphicsState()
    NSGraphicsContext.current = gCtx

    let ctx = gCtx.cgContext
    ctx.setAllowsAntialiasing(true)
    ctx.setShouldAntialias(true)
    ctx.interpolationQuality = .high

    let s = CGFloat(renderSize)
    let isTiny = targetLogicalSize <= 32
    let isMicro = targetLogicalSize <= 16
    let cs = CGColorSpace(name: CGColorSpace.sRGB)!

    // =========================================================================
    // LAYER 1: V2 Outer Keycap Skirt (Receding Darker 3D Base Behind Top Face)
    // =========================================================================
    let margin = s * 0.097
    let outerRect = CGRect(x: margin, y: margin, width: s - margin * 2, height: s - margin * 2)
    let outerPath = makeSquirclePath(in: outerRect, cornerRatio: 0.224)

    // Two-stage grounded Dock drop shadow (tight contact + soft ambient elevation)
    ctx.saveGState()
    ctx.setShadow(offset: CGSize(width: 0, height: -s * 0.024), blur: s * 0.048, color: srgb(0, 0, 0, 0.42))
    ctx.addPath(outerPath)
    ctx.setFillColor(srgb(0.03, 0.034, 0.042, 1.0))
    ctx.fillPath()
    ctx.restoreGState()

    ctx.saveGState()
    ctx.setShadow(offset: CGSize(width: 0, height: -s * 0.007), blur: s * 0.014, color: srgb(0, 0, 0, 0.50))
    ctx.addPath(outerPath)
    ctx.setFillColor(srgb(0.05, 0.055, 0.065, 1.0))
    ctx.fillPath()
    ctx.restoreGState()

    // Outer receding keycap skirt shading (strictly darker than the raised top face so the top pops forward!)
    ctx.saveGState()
    ctx.addPath(outerPath)
    ctx.clip()

    // Primary vertical 3D slope gradient: soft overhead catchlight at top → dark receding sides → deep grounded front chin
    let skirtColors = [
        srgb(0.185, 0.200, 0.235, 1.0), // subtle top sloped edge catching overhead light
        srgb(0.100, 0.110, 0.132, 1.0), // upper-mid angled walls
        srgb(0.052, 0.057, 0.068, 1.0), // lower receding skirt
        srgb(0.034, 0.037, 0.044, 1.0), // deep shadowed front chin
        srgb(0.030, 0.033, 0.040, 1.0)  // grounded dark bottom edge (zero bright bottom lip)
    ] as CFArray
    if let skirtGrad = CGGradient(colorsSpace: cs, colors: skirtColors, locations: [0.0, 0.16, 0.62, 0.90, 1.0]) {
        ctx.drawLinearGradient(
            skirtGrad,
            start: CGPoint(x: outerRect.midX, y: outerRect.maxY),
            end: CGPoint(x: outerRect.midX, y: outerRect.minY),
            options: []
        )
    }

    // Gentle horizontal 3D side-wall curvature sheen (subtle recessed depth, zero bright edge glare)
    let sideSheen = [
        srgb(0.24, 0.27, 0.32, 0.11),
        srgb(0.12, 0.14, 0.18, 0.04),
        srgb(0.0, 0.0, 0.0, 0.0),
        srgb(0.0, 0.0, 0.0, 0.0),
        srgb(0.10, 0.12, 0.16, 0.035),
        srgb(0.20, 0.23, 0.28, 0.09)
    ] as CFArray
    if let sideGrad = CGGradient(colorsSpace: cs, colors: sideSheen, locations: [0.0, 0.10, 0.22, 0.78, 0.90, 1.0]) {
        ctx.drawLinearGradient(
            sideGrad,
            start: CGPoint(x: outerRect.minX, y: outerRect.midY),
            end: CGPoint(x: outerRect.maxX, y: outerRect.midY),
            options: []
        )
    }

    // Darken the lower front chin overhang all the way to the base edge
    let chinDepth = [
        srgb(0.0, 0.0, 0.0, 0.0),
        srgb(0.0, 0.0, 0.0, 0.34),
        srgb(0.0, 0.0, 0.0, 0.44),
        srgb(0.0, 0.0, 0.0, 0.46)
    ] as CFArray
    if let chinGrad = CGGradient(colorsSpace: cs, colors: chinDepth, locations: [0.0, 0.68, 0.92, 1.0]) {
        ctx.drawLinearGradient(
            chinGrad,
            start: CGPoint(x: outerRect.midX, y: outerRect.midY),
            end: CGPoint(x: outerRect.midX, y: outerRect.minY),
            options: []
        )
    }

    ctx.restoreGState()

    // =========================================================================
    // LAYER 2: Elevated Raised Top Face (Protrudes Unmistakably IN FRONT OF Skirt)
    // =========================================================================
    let faceInsetX = outerRect.width * (isTiny ? 0.098 : 0.108)
    let faceInsetTop = outerRect.height * (isTiny ? 0.072 : 0.078)
    let faceInsetBottom = outerRect.height * (isTiny ? 0.128 : 0.142)
    let faceRect = CGRect(
        x: outerRect.minX + faceInsetX,
        y: outerRect.minY + faceInsetBottom,
        width: outerRect.width - faceInsetX * 2,
        height: outerRect.height - faceInsetTop - faceInsetBottom
    )
    let facePath = makeSquirclePath(in: faceRect, cornerRatio: 0.19)

    // Strong grounded 3D elevation shadow cast DOWNWARD from the raised top face onto the receding skirt!
    // This Z-separation shadow + brighter top plateau immediately locks the top face IN FRONT of the sides.
    ctx.saveGState()
    ctx.setShadow(
        offset: CGSize(width: 0, height: -s * 0.022),
        blur: s * 0.032,
        color: srgb(0, 0, 0, 0.72)
    )
    ctx.addPath(facePath)
    ctx.setFillColor(srgb(0.14, 0.155, 0.18, 1.0))
    ctx.fillPath()
    ctx.restoreGState()

    // Tight crisp ambient contact shadow directly beneath the raised top face shoulder
    ctx.saveGState()
    ctx.setShadow(
        offset: CGSize(width: 0, height: -s * 0.006),
        blur: s * 0.010,
        color: srgb(0, 0, 0, 0.68)
    )
    ctx.addPath(facePath)
    ctx.setFillColor(srgb(0.14, 0.155, 0.18, 1.0))
    ctx.fillPath()
    ctx.restoreGState()

    // Clip all raised top-face materials, LED, and legend inside `facePath`
    ctx.saveGState()
    ctx.addPath(facePath)
    ctx.clip()

    // Satin anodized Space Black raised top face — distinctly BRIGHTER & closer to light than the receding skirt!
    let faceColors = [
        srgb(0.185, 0.200, 0.228, 1.0), // bright satin upper top plateau catching overhead key light
        srgb(0.132, 0.144, 0.166, 1.0), // rich obsidian anodized center
        srgb(0.112, 0.122, 0.142, 1.0), // gently deeper lower-mid
        srgb(0.136, 0.148, 0.172, 1.0)  // soft satin edge sheen at bottom shoulder
    ] as CFArray
    if let faceGrad = CGGradient(colorsSpace: cs, colors: faceColors, locations: [0.0, 0.28, 0.76, 1.0]) {
        ctx.drawLinearGradient(
            faceGrad,
            start: CGPoint(x: faceRect.midX, y: faceRect.maxY),
            end: CGPoint(x: faceRect.midX, y: faceRect.minY),
            options: []
        )
    }

    // Subtle smooth satin radial sheen across the center-top of the raised plateau (no dark crater edge!)
    let sheenColors = [
        srgb(0.55, 0.62, 0.72, 0.09),
        srgb(0.35, 0.40, 0.48, 0.03),
        srgb(0.0, 0.0, 0.0, 0.0)
    ] as CFArray
    if let sheenGrad = CGGradient(colorsSpace: cs, colors: sheenColors, locations: [0.0, 0.55, 1.0]) {
        let sheenCenter = CGPoint(x: faceRect.midX, y: faceRect.midY + faceRect.height * 0.14)
        ctx.drawRadialGradient(
            sheenGrad,
            startCenter: sheenCenter,
            startRadius: 0,
            endCenter: sheenCenter,
            endRadius: faceRect.width * 0.68,
            options: []
        )
    }

    // Ultra-subtle tactile bead-blasted anodized micro-grain (hero sizes only)
    if !isTiny, let noiseImg = makeBeadBlastedNoiseImage(size: renderSize) {
        ctx.saveGState()
        ctx.setAlpha(0.022)
        ctx.setBlendMode(.overlay)
        ctx.draw(noiseImg, in: faceRect)
        ctx.restoreGState()
    }

    // =========================================================================
    // LAYER 4: Recessed Laser-Drilled Phosphor-Emerald Caps Lock LED
    // =========================================================================
    let ledDiameter = faceRect.width * (isMicro ? 0.135 : isTiny ? 0.112 : 0.068)
    let ledInset = faceRect.width * (isTiny ? 0.158 : 0.142)
    let ledCenter = CGPoint(x: faceRect.minX + ledInset, y: faceRect.maxY - ledInset)

    // Wide volumetric emerald light falloff washing across the top-left satin plateau
    let wideSpill = [
        srgb(0.10, 0.96, 0.52, 0.34),
        srgb(0.07, 0.86, 0.45, 0.11),
        srgb(0.05, 0.72, 0.38, 0.028),
        srgb(0.04, 0.60, 0.32, 0.0)
    ] as CFArray
    if let spillGrad = CGGradient(colorsSpace: cs, colors: wideSpill, locations: [0.0, 0.32, 0.68, 1.0]) {
        ctx.drawRadialGradient(
            spillGrad,
            startCenter: ledCenter,
            startRadius: ledDiameter * 0.2,
            endCenter: ledCenter,
            endRadius: faceRect.width * 0.44,
            options: []
        )
    }

    // Subtle machined pinhole recess with bottom-right internal bevel catchlight
    if !isTiny {
        let wellD = ledDiameter * 1.18
        let wellRect = CGRect(x: ledCenter.x - wellD / 2, y: ledCenter.y - wellD / 2, width: wellD, height: wellD)
        ctx.setFillColor(srgb(0.015, 0.045, 0.028, 0.65))
        ctx.fillEllipse(in: wellRect)
        // Hairline catchlight on the bottom-right rim of the drilled aperture
        let rimRect = wellRect.insetBy(dx: -s * 0.0012, dy: -s * 0.0012)
        drawDirectionalRim(
            ctx: ctx,
            path: CGPath(ellipseIn: rimRect, transform: nil),
            rect: rimRect,
            lineWidth: max(0.8, s * 0.0022),
            stops: [
                (0.0, srgb(0, 0, 0, 0.55)),
                (0.55, srgb(0.25, 0.95, 0.58, 0.15)),
                (1.0, srgb(0.60, 1.0, 0.80, 0.42))
            ],
            colorSpace: cs
        )
    }

    // Jewel-like frosted emerald LED emitter lens
    let ledRect = CGRect(x: ledCenter.x - ledDiameter / 2, y: ledCenter.y - ledDiameter / 2, width: ledDiameter, height: ledDiameter)
    ctx.saveGState()
    ctx.addEllipse(in: ledRect)
    ctx.clip()
    let lensStops = [
        srgb(0.95, 1.0, 0.97, 1.0),  // incandescent off-center hot-spot
        srgb(0.32, 0.99, 0.62, 1.0), // bright phosphor emitter body
        srgb(0.07, 0.78, 0.42, 1.0)  // deeper optical edge
    ] as CFArray
    if let lensGrad = CGGradient(colorsSpace: cs, colors: lensStops, locations: [0.0, 0.46, 1.0]) {
        let hot = CGPoint(x: ledCenter.x - ledDiameter * 0.09, y: ledCenter.y + ledDiameter * 0.09)
        ctx.drawRadialGradient(
            lensGrad,
            startCenter: hot,
            startRadius: 0,
            endCenter: ledCenter,
            endRadius: ledDiameter * 0.56,
            options: [.drawsAfterEndLocation]
        )
    }
    ctx.restoreGState()

    // Additive optical halation feathered smoothly over the drilled aperture
    let bloomStops = [
        srgb(0.58, 1.0, 0.78, 0.48),
        srgb(0.16, 0.95, 0.52, 0.22),
        srgb(0.10, 0.85, 0.45, 0.0)
    ] as CFArray
    if let bloomGrad = CGGradient(colorsSpace: cs, colors: bloomStops, locations: [0.0, 0.45, 1.0]) {
        ctx.drawRadialGradient(
            bloomGrad,
            startCenter: ledCenter,
            startRadius: ledDiameter * 0.14,
            endCenter: ledCenter,
            endRadius: ledDiameter * 2.25,
            options: []
        )
    }

    // =========================================================================
    // LAYER 5: Precision Double-Shot Shine-Through `⇪` Caps Lock Legend
    // =========================================================================
    let glyphScale: CGFloat = isMicro ? 0.56 : isTiny ? 0.53 : 0.49
    let glyphW = faceRect.width * glyphScale
    let thickness = faceRect.width * (isMicro ? 0.072 : isTiny ? 0.062 : 0.046)

    let cx = faceRect.midX
    let cy = faceRect.midY + faceRect.height * 0.012
    let arrowPath = makePrecisionArrowPath(cx: cx, cy: cy, glyphW: glyphW, thickness: thickness)

    // Laser-etched dark recessed edge around the translucent legend (hero sizes)
    if !isTiny {
        ctx.saveGState()
        ctx.setShadow(offset: CGSize(width: 0, height: -s * 0.003), blur: s * 0.005, color: srgb(0, 0, 0, 0.65))
        ctx.addPath(arrowPath)
        ctx.setFillColor(srgb(0.05, 0.06, 0.07, 1.0))
        ctx.fillPath(using: .evenOdd)
        ctx.restoreGState()
    }

    // Soft cool-white backlight halo bleeding through the keycap diffuser
    ctx.saveGState()
    ctx.setShadow(offset: .zero, blur: s * (isTiny ? 0.016 : 0.026), color: srgb(0.84, 0.94, 1.0, 0.24))
    ctx.addPath(arrowPath)
    ctx.setFillColor(srgb(0.95, 0.97, 0.99, 1.0))
    ctx.fillPath(using: .evenOdd)
    ctx.restoreGState()

    // Gradient-lit shine-through white legend + subtle emerald bounce near the bottom stem
    ctx.saveGState()
    ctx.addPath(arrowPath)
    ctx.clip(using: .evenOdd)
    let arrowTop = cy + glyphW * 0.47
    let arrowBot = cy - glyphW * 0.22
    let legendGradColors = [
        srgb(1.0, 1.0, 1.0, 1.0),
        srgb(0.945, 0.962, 0.985, 1.0),
        srgb(0.855, 0.895, 0.925, 1.0),
        srgb(0.82, 0.93, 0.88, 1.0) // whisper of emerald bounce from lock bar below
    ] as CFArray
    if let lGrad = CGGradient(colorsSpace: cs, colors: legendGradColors, locations: [0.0, 0.45, 0.86, 1.0]) {
        ctx.drawLinearGradient(
            lGrad,
            start: CGPoint(x: cx, y: arrowTop),
            end: CGPoint(x: cx, y: arrowBot),
            options: []
        )
    }
    ctx.restoreGState()

    // =========================================================================
    // LAYER 6: Backlit Phosphor-Emerald Lock Bar (generous open gap from stem)
    // =========================================================================
    let stemBottomY = cy - glyphW * 0.215
    let gap = max(thickness * 1.15, glyphW * 0.145)
    let barHeight = thickness * 0.96
    let barWidth = glyphW * 0.45
    let barRect = CGRect(
        x: cx - barWidth / 2.0,
        y: stemBottomY - gap - barHeight,
        width: barWidth,
        height: barHeight
    )
    let barPath = CGPath(roundedRect: barRect, cornerWidth: barHeight / 2, cornerHeight: barHeight / 2, transform: nil)

    // Wide subtle green reflection on the matte dish right around the Lock bar
    let barSpill = [
        srgb(0.14, 0.95, 0.52, 0.22),
        srgb(0.10, 0.85, 0.45, 0.06),
        srgb(0.08, 0.72, 0.38, 0.0)
    ] as CFArray
    if let bsGrad = CGGradient(colorsSpace: cs, colors: barSpill, locations: [0.0, 0.48, 1.0]) {
        let bc = CGPoint(x: barRect.midX, y: barRect.midY)
        ctx.drawRadialGradient(
            bsGrad,
            startCenter: bc,
            startRadius: barHeight * 0.3,
            endCenter: bc,
            endRadius: barWidth * 0.85,
            options: []
        )
    }

    // Crisp luminous phosphor lock pill
    ctx.saveGState()
    ctx.setShadow(offset: .zero, blur: s * (isTiny ? 0.022 : 0.030), color: srgb(0.14, 0.96, 0.52, 0.62))
    ctx.addPath(barPath)
    ctx.setFillColor(srgb(0.18, 0.94, 0.52, 1.0))
    ctx.fillPath()
    ctx.restoreGState()

    ctx.saveGState()
    ctx.addPath(barPath)
    ctx.clip()
    let barStops = [
        srgb(0.64, 1.0, 0.82, 1.0), // bright backlit upper highlight
        srgb(0.18, 0.94, 0.52, 1.0),
        srgb(0.07, 0.74, 0.39, 1.0)
    ] as CFArray
    if let bGrad = CGGradient(colorsSpace: cs, colors: barStops, locations: [0.0, 0.48, 1.0]) {
        ctx.drawLinearGradient(
            bGrad,
            start: CGPoint(x: barRect.midX, y: barRect.maxY),
            end: CGPoint(x: barRect.midX, y: barRect.minY),
            options: []
        )
    }
    ctx.restoreGState()

    ctx.restoreGState() // end facePath clip

    // =========================================================================
    // LAYER 7: Crisp Raised Top-Face Specular Catchlight + Outer Rim Bevel
    // =========================================================================
    // Bright top rim on `facePath` + dark lower cast shadow = unmistakable convex raised top face!
    drawDirectionalRim(
        ctx: ctx,
        path: facePath,
        rect: faceRect,
        lineWidth: max(0.95, s * 0.0052),
        stops: [
            (0.0, srgb(0.94, 0.99, 1.0, 0.36)),
            (0.35, srgb(1, 1, 1, 0.14)),
            (0.82, srgb(1, 1, 1, 0.03)),
            (1.0, srgb(1, 1, 1, 0.08))
        ],
        colorSpace: cs
    )

    drawDirectionalRim(
        ctx: ctx,
        path: outerPath,
        rect: outerRect,
        lineWidth: max(0.85, s * 0.0044),
        stops: [
            (0.0, srgb(1, 1, 1, 0.13)),
            (0.36, srgb(1, 1, 1, 0.04)),
            (0.76, srgb(1, 1, 1, 0.015)),
            (1.0, srgb(1, 1, 1, 0.015))
        ],
        colorSpace: cs
    )

    NSGraphicsContext.restoreGraphicsState()
    return rep
}

/// Renders an icon at exact `size x size` pixels, 4x-supersampling small icons (`<= 64px`)
/// for razor-sharp Retina/non-Retina downsampling.
func renderIconBitmap(size: Int) -> NSBitmapImageRep? {
    if size >= 128 {
        return renderMasterBitmap(renderSize: size, targetLogicalSize: size)
    }
    let scale = 4
    guard let hiRes = renderMasterBitmap(renderSize: size * scale, targetLogicalSize: size),
          let cgHi = hiRes.cgImage else {
        return renderMasterBitmap(renderSize: size, targetLogicalSize: size)
    }
    guard let rep = NSBitmapImageRep(
        bitmapDataPlanes: nil,
        pixelsWide: size,
        pixelsHigh: size,
        bitsPerSample: 8,
        samplesPerPixel: 4,
        hasAlpha: true,
        isPlanar: false,
        colorSpaceName: .calibratedRGB,
        bytesPerRow: 0,
        bitsPerPixel: 0
    ) else { return nil }
    rep.size = NSSize(width: size, height: size)
    guard let gCtx = NSGraphicsContext(bitmapImageRep: rep) else { return nil }
    NSGraphicsContext.saveGraphicsState()
    NSGraphicsContext.current = gCtx
    let ctx = gCtx.cgContext
    ctx.interpolationQuality = .high
    ctx.draw(cgHi, in: CGRect(x: 0, y: 0, width: CGFloat(size), height: CGFloat(size)))
    NSGraphicsContext.restoreGraphicsState()
    return rep
}

func renderIconPNG(size: Int) -> Data? {
    renderIconBitmap(size: size)?.representation(using: .png, properties: [:])
}

func buildWindowsICO(sizes: [Int]) -> Data {
    var frames: [(Int, Data)] = []
    for px in sizes {
        if let png = renderIconPNG(size: px) {
            frames.append((px, png))
        }
    }
    var ico = Data()
    var reserved: UInt16 = 0
    var type: UInt16 = 1
    var count = UInt16(frames.count).littleEndian
    withUnsafeBytes(of: &reserved) { ico.append(contentsOf: $0) }
    withUnsafeBytes(of: &type) { ico.append(contentsOf: $0) }
    withUnsafeBytes(of: &count) { ico.append(contentsOf: $0) }

    var offset = UInt32(6 + frames.count * 16)
    for (px, png) in frames {
        let dim: UInt8 = px >= 256 ? 0 : UInt8(px)
        ico.append(dim)
        ico.append(dim)
        ico.append(0)
        ico.append(0)
        var planes: UInt16 = 1
        var bpp: UInt16 = 32
        var bytesInRes = UInt32(png.count).littleEndian
        var imageOffset = offset.littleEndian
        withUnsafeBytes(of: &planes) { ico.append(contentsOf: $0) }
        withUnsafeBytes(of: &bpp) { ico.append(contentsOf: $0) }
        withUnsafeBytes(of: &bytesInRes) { ico.append(contentsOf: $0) }
        withUnsafeBytes(of: &imageOffset) { ico.append(contentsOf: $0) }
        offset += UInt32(png.count)
    }
    for (_, png) in frames {
        ico.append(png)
    }
    return ico
}

func renderInspectionSheet() -> Data? {
    let W = 1200
    let H = 640
    guard let rep = NSBitmapImageRep(
        bitmapDataPlanes: nil,
        pixelsWide: W,
        pixelsHigh: H,
        bitsPerSample: 8,
        samplesPerPixel: 4,
        hasAlpha: true,
        isPlanar: false,
        colorSpaceName: .calibratedRGB,
        bytesPerRow: 0,
        bitsPerPixel: 0
    ) else { return nil }
    rep.size = NSSize(width: W, height: H)
    guard let g = NSGraphicsContext(bitmapImageRep: rep) else { return nil }
    NSGraphicsContext.saveGraphicsState()
    NSGraphicsContext.current = g
    let ctx = g.cgContext

    ctx.setFillColor(srgb(0.94, 0.95, 0.965, 1.0))
    ctx.fill(CGRect(x: 0, y: 0, width: CGFloat(W / 2), height: CGFloat(H)))
    ctx.setFillColor(srgb(0.065, 0.072, 0.085, 1.0))
    ctx.fill(CGRect(x: CGFloat(W / 2), y: 0, width: CGFloat(W / 2), height: CGFloat(H)))

    let hero = renderIconBitmap(size: 512)?.cgImage
    let sizes = [128, 64, 32, 16]
    let smallImgs: [(Int, CGImage)] = sizes.compactMap { sz in
        renderIconBitmap(size: sz)?.cgImage.map { (sz, $0) }
    }

    for half in 0..<2 {
        let baseX = CGFloat(half * (W / 2))
        if let hImg = hero {
            ctx.draw(hImg, in: CGRect(x: baseX + 120, y: 220, width: 360, height: 360))
        }
        var x = baseX + 90
        for (sz, img) in smallImgs {
            let drawSize = CGFloat(sz)
            ctx.draw(img, in: CGRect(x: x, y: 135 - drawSize / 2, width: drawSize, height: drawSize))
            x += drawSize + 56
        }
    }

    NSGraphicsContext.restoreGraphicsState()
    return rep.representation(using: .png, properties: [:])
}

let scalableSVG = """
<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 1024 1024" fill="none">
  <defs>
    <linearGradient id="skirtVert" x1="512" y1="99" x2="512" y2="925" gradientUnits="userSpaceOnUse">
      <stop offset="0" stop-color="#2F333C"/>
      <stop offset="0.16" stop-color="#191C21"/>
      <stop offset="0.62" stop-color="#0D0E11"/>
      <stop offset="0.90" stop-color="#08090B"/>
      <stop offset="1" stop-color="#07080A"/>
    </linearGradient>
    <linearGradient id="skirtSides" x1="99" y1="512" x2="925" y2="512" gradientUnits="userSpaceOnUse">
      <stop offset="0" stop-color="#3D4452" stop-opacity="0.11"/>
      <stop offset="0.12" stop-color="#1E222B" stop-opacity="0.04"/>
      <stop offset="0.24" stop-color="#000000" stop-opacity="0"/>
      <stop offset="0.76" stop-color="#000000" stop-opacity="0"/>
      <stop offset="0.88" stop-color="#1A1E26" stop-opacity="0.035"/>
      <stop offset="1" stop-color="#333947" stop-opacity="0.09"/>
    </linearGradient>
    <linearGradient id="face" x1="512" y1="163" x2="512" y2="807" gradientUnits="userSpaceOnUse">
      <stop offset="0" stop-color="#2F333A"/>
      <stop offset="0.28" stop-color="#22252A"/>
      <stop offset="0.76" stop-color="#1C1F24"/>
      <stop offset="1" stop-color="#23262C"/>
    </linearGradient>
    <linearGradient id="rim" x1="512" y1="99" x2="512" y2="925" gradientUnits="userSpaceOnUse">
      <stop offset="0" stop-color="#FFFFFF" stop-opacity="0.13"/>
      <stop offset="0.40" stop-color="#FFFFFF" stop-opacity="0.04"/>
      <stop offset="1" stop-color="#FFFFFF" stop-opacity="0.015"/>
    </linearGradient>
    <linearGradient id="faceRim" x1="512" y1="163" x2="512" y2="807" gradientUnits="userSpaceOnUse">
      <stop offset="0" stop-color="#F0FCFF" stop-opacity="0.36"/>
      <stop offset="0.35" stop-color="#FFFFFF" stop-opacity="0.14"/>
      <stop offset="0.85" stop-color="#FFFFFF" stop-opacity="0.03"/>
      <stop offset="1" stop-color="#FFFFFF" stop-opacity="0.08"/>
    </linearGradient>
    <radialGradient id="ledSpill" cx="280" cy="255" r="285" gradientUnits="userSpaceOnUse">
      <stop offset="0" stop-color="#1CF585" stop-opacity="0.34"/>
      <stop offset="0.42" stop-color="#12DB72" stop-opacity="0.11"/>
      <stop offset="1" stop-color="#0EB860" stop-opacity="0"/>
    </radialGradient>
    <radialGradient id="ledLens" cx="276" cy="251" r="24" gradientUnits="userSpaceOnUse">
      <stop offset="0" stop-color="#F2FFF8"/>
      <stop offset="0.48" stop-color="#52FC9E"/>
      <stop offset="1" stop-color="#12C76B"/>
    </radialGradient>
    <linearGradient id="legend" x1="512" y1="336" x2="512" y2="570" gradientUnits="userSpaceOnUse">
      <stop offset="0" stop-color="#FFFFFF"/>
      <stop offset="0.6" stop-color="#EEF3F9"/>
      <stop offset="1" stop-color="#D1EDE0"/>
    </linearGradient>
    <linearGradient id="lockBar" x1="512" y1="628" x2="512" y2="662" gradientUnits="userSpaceOnUse">
      <stop offset="0" stop-color="#A3FFD1"/>
      <stop offset="0.5" stop-color="#2EF085"/>
      <stop offset="1" stop-color="#12BD64"/>
    </linearGradient>
    <filter id="dropShadow" x="30" y="55" width="964" height="964" filterUnits="userSpaceOnUse">
      <feDropShadow dx="0" dy="24" stdDeviation="24" flood-color="#000000" flood-opacity="0.42"/>
    </filter>
    <filter id="faceShadow" x="120" y="120" width="784" height="784" filterUnits="userSpaceOnUse">
      <feDropShadow dx="0" dy="22" stdDeviation="16" flood-color="#000000" flood-opacity="0.72"/>
    </filter>
    <filter id="barGlow" x="350" y="585" width="324" height="120" filterUnits="userSpaceOnUse">
      <feDropShadow dx="0" dy="0" stdDeviation="16" flood-color="#24F586" flood-opacity="0.60"/>
    </filter>
  </defs>
  <g filter="url(#dropShadow)">
    <rect x="99" y="99" width="826" height="826" rx="186" fill="url(#skirtVert)"/>
    <rect x="99" y="99" width="826" height="826" rx="186" fill="url(#skirtSides)"/>
    <rect x="102" y="102" width="820" height="820" rx="183" stroke="url(#rim)" stroke-width="6"/>
  </g>
  <g filter="url(#faceShadow)">
    <rect x="188" y="163" width="648" height="644" rx="124" fill="url(#face)"/>
  </g>
  <rect x="188" y="163" width="648" height="644" rx="124" fill="url(#ledSpill)"/>
  <rect x="188" y="163" width="648" height="644" rx="124" stroke="url(#faceRim)" stroke-width="5"/>
  <circle cx="280" cy="255" r="25" fill="#040B07" fill-opacity="0.60"/>
  <circle cx="280" cy="255" r="21" fill="url(#ledLens)"/>
  <path fill-rule="evenodd" d="M512 332L672 486H586V562H438V486H352L512 332ZM512 378L428 458H471V528H553V458H596L512 378Z" fill="url(#legend)"/>
  <rect x="438" y="638" width="148" height="34" rx="17" fill="url(#lockBar)" filter="url(#barGlow)"/>
</svg>
"""

let root = URL(fileURLWithPath: CommandLine.arguments.count > 1 ? CommandLine.arguments[1] : ".")
let resDir = root.appendingPathComponent("Resources")
let iconsetDir = resDir.appendingPathComponent("AppIcon.iconset")
try FileManager.default.createDirectory(at: iconsetDir, withIntermediateDirectories: true)

let iconsetSpecs: [(String, Int)] = [
    ("icon_16x16.png", 16),
    ("icon_16x16@2x.png", 32),
    ("icon_32x32.png", 32),
    ("icon_32x32@2x.png", 64),
    ("icon_128x128.png", 128),
    ("icon_128x128@2x.png", 256),
    ("icon_256x256.png", 256),
    ("icon_256x256@2x.png", 512),
    ("icon_512x512.png", 512),
    ("icon_512x512@2x.png", 1024),
]
for (name, px) in iconsetSpecs {
    if let png = renderIconPNG(size: px) {
        try png.write(to: iconsetDir.appendingPathComponent(name), options: [.atomic])
    }
}

let icnsChunks: [(String, Int)] = [
    ("icp4", 16),
    ("icp5", 32),
    ("icp6", 64),
    ("ic07", 128),
    ("ic08", 256),
    ("ic09", 512),
    ("ic10", 1024),
    ("ic11", 32),
    ("ic12", 64),
    ("ic13", 256),
    ("ic14", 512),
]
var body = Data()
for (ostype, px) in icnsChunks {
    guard let png = renderIconPNG(size: px) else { continue }
    let chunkSize = UInt32(8 + png.count).bigEndian
    body.append(contentsOf: ostype.utf8.prefix(4))
    withUnsafeBytes(of: chunkSize) { body.append(contentsOf: $0) }
    body.append(png)
}
var icns = Data()
icns.append(contentsOf: "icns".utf8)
let totalSize = UInt32(8 + body.count).bigEndian
withUnsafeBytes(of: totalSize) { icns.append(contentsOf: $0) }
icns.append(body)
try icns.write(to: resDir.appendingPathComponent("AppIcon.icns"), options: [.atomic])

let icoData = buildWindowsICO(sizes: [16, 32, 48, 64, 128, 256])
try icoData.write(to: resDir.appendingPathComponent("AppIcon.ico"), options: [.atomic])

try Data(scalableSVG.utf8).write(to: resDir.appendingPathComponent("capslock-icon.svg"), options: [.atomic])

if let idx = CommandLine.arguments.firstIndex(of: "--sheet"), idx + 1 < CommandLine.arguments.count {
    let sheetURL = URL(fileURLWithPath: CommandLine.arguments[idx + 1])
    try? FileManager.default.createDirectory(at: sheetURL.deletingLastPathComponent(), withIntermediateDirectories: true)
    if let sheet = renderInspectionSheet() {
        try sheet.write(to: sheetURL, options: [.atomic])
        print("Wrote inspection sheet: \(sheetURL.path)")
    }
}

print("Generated 3D-sculpted AppIcon.icns (\(icns.count)B), AppIcon.ico (\(icoData.count)B), capslock-icon.svg, and 10 iconset PNGs")

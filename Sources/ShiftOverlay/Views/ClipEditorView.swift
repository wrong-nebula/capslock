import AVFoundation
import AppKit
import SwiftUI

/// Trims a clip and frames it upright, inside the game panel's Media tab.
struct ClipEditorView: View {
    let store: ShiftStore
    let item: CapturedMediaItem
    let gameID: String
    let onClose: () -> Void

    @State private var model: ClipEditorModel
    @State private var isExporting = false

    private var palette: ShiftPalette { store.palette }

    init(store: ShiftStore, item: CapturedMediaItem, gameID: String, onClose: @escaping () -> Void) {
        self.store = store
        self.item = item
        self.gameID = gameID
        self.onClose = onClose
        _model = State(initialValue: ClipEditorModel(url: URL(fileURLWithPath: item.filePath)))
    }

    var body: some View {
        VStack(alignment: .leading, spacing: 12) {
            HStack {
                Button {
                    onClose()
                } label: {
                    Label("All captures", systemImage: "chevron.left")
                }
                .buttonStyle(ShiftSecondaryButtonStyle(palette: palette, compact: true))
                Spacer()
                Button("Show in Finder") { store.revealInFinder(path: item.filePath) }
                    .buttonStyle(ShiftSecondaryButtonStyle(palette: palette, compact: true))
            }

            if model.failed {
                Text("This video could not be opened.")
                    .font(.system(size: 12))
                    .foregroundStyle(palette.secondaryText)
                    .frame(maxWidth: .infinity, minHeight: 120)
            } else {
                preview
                ClipTrimBar(model: model, palette: palette)
                if !model.isUpright { framingControls }
                if model.hasVoice { voiceSwitch }
                Button {
                    export()
                } label: {
                    Text(isExporting ? "Saving…" : "Save \(Self.seconds(model.length)) clip")
                        .frame(maxWidth: .infinity)
                }
                .buttonStyle(ShiftPrimaryButtonStyle(palette: palette))
                .disabled(isExporting || model.duration == 0)
                Text(model.hasVoice && !model.includeVoice
                    ? "Saves a new file without the voices. The original still has them."
                    : "Saves a new file. The original stays as it is.")
                    .font(.system(size: 10.5))
                    .foregroundStyle(palette.mutedText)
            }
        }
        .task { await model.load() }
        .task(id: model.shape) { await model.applyFraming() }
        .onDisappear { model.close() }
    }

    private var preview: some View {
        Button {
            model.togglePlay()
        } label: {
            ClipPlayerView(player: model.player)
                .frame(maxWidth: .infinity)
                .frame(height: 200)
                .background(.black)
                .clipShape(.rect(cornerRadius: 9))
                .overlay {
                    Image(systemName: "play.fill")
                        .font(.system(size: 17, weight: .bold))
                        .foregroundStyle(.white)
                        .frame(width: 46, height: 46)
                        .background(.black.opacity(0.55), in: .circle)
                        .opacity(model.isPlaying ? 0 : 1)
                }
        }
        .buttonStyle(.plain)
        .accessibilityLabel(model.isPlaying ? "Pause clip" : "Play clip")
    }

    private var framingControls: some View {
        VStack(alignment: .leading, spacing: 8) {
            Picker("Shape", selection: $model.framing) {
                ForEach(ClipEditorModel.Framing.allCases) { Text($0.rawValue).tag($0) }
            }
            .pickerStyle(.segmented)
            .labelsHidden()

            if model.framing == .crop {
                HStack(spacing: 8) {
                    Text("Left")
                    Slider(value: $model.position, in: 0...1) { Text("Crop position") }
                        .labelsHidden()
                        .controlSize(.small)
                        .tint(palette.terminalGreen)
                    Text("Right")
                }
                .font(.system(size: 10.5))
                .foregroundStyle(palette.secondaryText)
            }
        }
    }

    private var voiceSwitch: some View {
        Toggle(isOn: $model.includeVoice) {
            VStack(alignment: .leading, spacing: 1.5) {
                Text("Party voice")
                    .font(.system(size: 12, weight: .semibold))
                    .foregroundStyle(palette.primaryText)
                Text(model.includeVoice ? "You and your friends can be heard" : "Only the game can be heard")
                    .font(.system(size: 10.5))
                    .foregroundStyle(palette.secondaryText)
            }
            .frame(maxWidth: .infinity, alignment: .leading)
        }
        .toggleStyle(.switch)
        .controlSize(.small)
        .tint(palette.terminalGreen)
    }

    private func export() {
        isExporting = true
        model.pause()
        let (start, end, shape, voice) = (model.start, model.end, model.shape, model.includeVoice)
        Task {
            let saved = await store.exportClip(item, for: gameID, from: start, to: end, shape: shape, includeVoice: voice)
            isExporting = false
            if saved { onClose() }
        }
    }

    static func seconds(_ value: Double) -> String {
        value.formatted(.number.precision(.fractionLength(1))) + " s"
    }
}

/// Thumbnails with a handle at each end.
private struct ClipTrimBar: View {
    let model: ClipEditorModel
    let palette: ShiftPalette

    private let handle: CGFloat = 12
    private let height: CGFloat = 44

    var body: some View {
        GeometryReader { geo in
            let track = max(1, geo.size.width - handle * 2)
            let scale = model.duration > 0 ? track / model.duration : 0
            let left = model.start * scale
            let right = model.end * scale

            ZStack(alignment: .leading) {
                HStack(spacing: 0) {
                    ForEach(model.frames.indices, id: \.self) { index in
                        Image(nsImage: model.frames[index])
                            .resizable()
                            .aspectRatio(contentMode: .fill)
                            .frame(width: track / 8, height: height)
                            .clipped()
                    }
                }
                .frame(width: track, height: height, alignment: .leading)
                .background(palette.cardFill)
                .offset(x: handle)

                Color.black.opacity(0.6)
                    .frame(width: left, height: height)
                    .offset(x: handle)
                Color.black.opacity(0.6)
                    .frame(width: max(0, track - right), height: height)
                    .offset(x: handle + right)

                Rectangle()
                    .strokeBorder(palette.terminalGreen, lineWidth: 2)
                    .frame(width: max(0, right - left) + handle * 2, height: height)
                    .offset(x: left)
                    .allowsHitTesting(false)

                grip("Clip start", value: model.start, x: left, scale: scale, set: model.setStart)
                grip("Clip end", value: model.end, x: handle + right, scale: scale, set: model.setEnd)
            }
        }
        .frame(height: height)
        .clipShape(.rect(cornerRadius: 7))
    }

    private func grip(
        _ label: String, value: Double, x: CGFloat, scale: Double, set: @escaping @MainActor (Double) -> Void
    ) -> some View {
        Rectangle()
            .fill(palette.terminalGreen)
            .frame(width: handle, height: height)
            .overlay {
                Capsule().fill(palette.terminalGreenInk).frame(width: 2, height: 16)
            }
            .overlay {
                GripDragArea(value: value) { startValue, moved in
                    guard scale > 0 else { return }
                    set(startValue + moved / scale)
                }
            }
            .offset(x: x)
            .accessibilityElement()
            .accessibilityLabel(label)
            .accessibilityValue(ClipEditorView.seconds(value))
            .accessibilityAdjustableAction { direction in
                set(value + (direction == .increment ? 0.5 : -0.5))
            }
    }
}

/// The panel moves when its background is dragged, which wins over a SwiftUI drag.
/// A native view that takes the mouse itself keeps the window still.
private struct GripDragArea: NSViewRepresentable {
    let value: Double
    let onDrag: @MainActor (_ startValue: Double, _ moved: CGFloat) -> Void

    final class DragView: NSView {
        var value: Double = 0
        var onDrag: (@MainActor (Double, CGFloat) -> Void)?
        private var pressed: (x: CGFloat, value: Double)?

        override var mouseDownCanMoveWindow: Bool { false }
        override func acceptsFirstMouse(for event: NSEvent?) -> Bool { true }
        override func resetCursorRects() { addCursorRect(bounds, cursor: .resizeLeftRight) }
        override func mouseDown(with event: NSEvent) { pressed = (event.locationInWindow.x, value) }
        override func mouseDragged(with event: NSEvent) {
            guard let pressed else { return }
            onDrag?(pressed.value, event.locationInWindow.x - pressed.x)
        }
        override func mouseUp(with event: NSEvent) { pressed = nil }
    }

    func makeNSView(context: Context) -> DragView {
        let view = DragView()
        update(view)
        return view
    }

    func updateNSView(_ view: DragView, context: Context) { update(view) }

    private func update(_ view: DragView) {
        view.value = value
        view.onDrag = onDrag
    }
}

private struct ClipPlayerView: NSViewRepresentable {
    let player: AVPlayer

    final class PlayerView: NSView {
        let playerLayer = AVPlayerLayer()

        override init(frame: NSRect) {
            super.init(frame: frame)
            wantsLayer = true
            playerLayer.videoGravity = .resizeAspect
            layer?.addSublayer(playerLayer)
        }

        required init?(coder: NSCoder) { nil }

        override func layout() {
            super.layout()
            CATransaction.begin()
            CATransaction.setDisableActions(true)
            playerLayer.frame = bounds
            CATransaction.commit()
        }

        // The SwiftUI button around it handles the clicks.
        override func hitTest(_ point: NSPoint) -> NSView? { nil }
    }

    func makeNSView(context: Context) -> PlayerView {
        let view = PlayerView()
        view.playerLayer.player = player
        return view
    }

    func updateNSView(_ view: PlayerView, context: Context) {}
}

/// First picture of a video, for the gallery.
struct VideoThumbnailView: View {
    let path: String
    let palette: ShiftPalette
    @State private var image: NSImage?

    var body: some View {
        ZStack {
            palette.cardFill
            if let image {
                Image(nsImage: image).resizable().aspectRatio(contentMode: .fill)
            } else {
                Image(systemName: "film.fill")
                    .font(.system(size: 20))
                    .foregroundStyle(palette.terminalGreen)
            }
        }
        .task(id: path) {
            let generator = AVAssetImageGenerator(asset: AVURLAsset(url: URL(fileURLWithPath: path)))
            generator.appliesPreferredTrackTransform = true
            generator.maximumSize = CGSize(width: 400, height: 400)
            guard let result = try? await generator.image(at: CMTime(seconds: 0.5, preferredTimescale: 600)) else { return }
            image = NSImage(cgImage: result.image, size: .zero)
        }
    }
}

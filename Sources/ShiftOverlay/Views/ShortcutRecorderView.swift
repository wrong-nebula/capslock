import AppKit
import SwiftUI

struct ShortcutRecorderView: View {
    let store: ShiftStore
    let onClose: () -> Void

    @State private var isRecording = false
    @State private var feedbackMessage: String?
    @State private var feedbackIsError = false
    @State private var monitor: Any?

    private var palette: ShiftPalette { store.palette }

    var body: some View {
        VStack(alignment: .leading, spacing: 14) {
            HStack {
                VStack(alignment: .leading, spacing: 2) {
                    Text("OVERLAY SHORTCUT")
                        .font(.system(size: 11.5, weight: .semibold, design: .monospaced))
                        .tracking(0.8)
                        .foregroundStyle(palette.terminalGreen)
                    Text("Invoke CAPSLOCK over any game, engine, or space")
                        .font(.system(size: 12.5))
                        .foregroundStyle(palette.secondaryText)
                }
                Spacer()
                Button("Done", action: finishAndClose)
                    .buttonStyle(ShiftSecondaryButtonStyle(palette: palette, compact: true))
            }

            // Live Key Recorder Box
            Button(action: toggleRecording) {
                HStack(spacing: 10) {
                    Circle()
                        .fill(isRecording ? palette.terminalGreen : palette.mutedText)
                        .frame(width: 8, height: 8)
                    Text(isRecording ? "Press your shortcut now (with ⌃ / ⌥ / ⇧ / ⌘)..." : "Current: \(store.activeShortcut.displayString)")
                        .font(.system(size: 13.5, weight: .semibold, design: .monospaced))
                        .foregroundStyle(isRecording ? palette.terminalGreen : palette.primaryText)
                    Spacer()
                    Text(isRecording ? "LISTENING" : "RECORD")
                        .font(.system(size: 11, weight: .bold, design: .monospaced))
                        .foregroundStyle(isRecording ? palette.terminalGreenInk : palette.secondaryText)
                        .padding(.horizontal, 8)
                        .padding(.vertical, 3)
                        .background(
                            isRecording ? palette.terminalGreen : palette.monoBadgeFill,
                            in: .rect(cornerRadius: 5)
                        )
                }
                .padding(12)
                .background(isRecording ? palette.terminalGreenFill : palette.cardFill, in: .rect(cornerRadius: 10))
                .overlay {
                    RoundedRectangle(cornerRadius: 10)
                        .strokeBorder(isRecording ? palette.terminalGreenBorder : palette.cardBorder, lineWidth: 1)
                }
            }
            .buttonStyle(.plain)

            if let feedbackMessage {
                Text(feedbackMessage)
                    .font(.system(size: 12, design: .monospaced))
                    .foregroundStyle(feedbackIsError ? palette.mutedRed : palette.terminalGreen)
            }

            // Quick Safe Presets
            VStack(alignment: .leading, spacing: 6) {
                Text("PRESETS")
                    .font(.system(size: 11, weight: .semibold, design: .monospaced))
                    .tracking(0.8)
                    .foregroundStyle(palette.mutedText)

                HStack(spacing: 6) {
                    ForEach(HotKeyShortcut.presets, id: \.label) { preset in
                        let isActive = store.activeShortcut == preset.shortcut
                        Button {
                            applyShortcut(preset.shortcut)
                        } label: {
                            Text(preset.label)
                                .font(.system(size: 12, weight: .semibold, design: .monospaced))
                                .foregroundStyle(isActive ? palette.terminalGreenInk : palette.primaryText)
                                .padding(.horizontal, 9)
                                .padding(.vertical, 5)
                                .background(
                                    isActive ? palette.terminalGreen : palette.elevatedControlFill,
                                    in: .rect(cornerRadius: 6)
                                )
                                .overlay {
                                    RoundedRectangle(cornerRadius: 6)
                                        .strokeBorder(isActive ? palette.terminalGreen : palette.elevatedControlBorder, lineWidth: 1)
                                }
                        }
                        .buttonStyle(.plain)
                    }
                }
            }
        }
        .padding(16)
        .frame(width: 440)
        .background(palette.panelBackground)
        .preferredColorScheme(store.appearance.colorScheme)
        .onDisappear(perform: stopRecording)
    }

    private func toggleRecording() {
        if isRecording {
            stopRecording()
        } else {
            startRecording()
        }
    }

    private func startRecording() {
        stopRecording()
        isRecording = true
        store.isRecordingShortcut = true
        feedbackMessage = nil
        monitor = NSEvent.addLocalMonitorForEvents(matching: .keyDown) { event in
            if event.keyCode == 53 { // Escape cancels recording
                stopRecording()
                return nil
            }
            if let captured = HotKeyShortcut.from(event: event) {
                stopRecording()
                applyShortcut(captured)
                return nil
            }
            return nil
        }
    }

    private func stopRecording() {
        isRecording = false
        store.isRecordingShortcut = false
        if let monitor {
            NSEvent.removeMonitor(monitor)
            self.monitor = nil
        }
    }

    private func applyShortcut(_ shortcut: HotKeyShortcut) {
        let accepted = store.updateHotKey(shortcut)
        if accepted {
            feedbackIsError = false
            feedbackMessage = "Bound global overlay shortcut → \(shortcut.displayString)"
        } else {
            feedbackIsError = true
            feedbackMessage = "\(shortcut.displayString) is already claimed by another app — pick another."
        }
    }

    private func finishAndClose() {
        stopRecording()
        onClose()
    }
}

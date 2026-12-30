import SwiftUI

struct VoiceSkydivePanelView: View {
    let store: ShiftStore
    @State private var typedCommand = ""
    @State private var showsSettings = false

    private var palette: ShiftPalette { store.palette }

    private var trimmedCommand: String {
        typedCommand.trimmingCharacters(in: .whitespacesAndNewlines)
    }

    /// The store seeds two sample rows at launch. Only show commands the person actually gave.
    private var recentCommands: [VoiceCommandTrace] {
        Array(store.voiceTraces.lazy.filter { !$0.id.hasPrefix("seed-") }.prefix(4))
    }

    var body: some View {
        StudioPage(isBottomOpen: showsSettings) {
            notices
            commandBar
            if store.showSkydiveHints { numberedTargets }
            examples
            if !recentCommands.isEmpty { recent }
            StudioDisclosure(title: "Voice settings", palette: palette, isExpanded: $showsSettings) {
                settings
            }
        }
    }

    // MARK: - Things that need an answer

    private var needsNotice: Bool {
        store.pendingSafetyUtterance != nil || store.pendingGlideDSLCommand != nil
            || store.activeWatcherSummary != nil || !store.isAccessibilityTrusted
    }

    @ViewBuilder private var notices: some View {
        if needsNotice {
            StudioRows(palette: palette) {
                if let pending = store.pendingSafetyUtterance {
                    approvalRow(
                        "Run \"\(pending.utterance)\"?", reason: pending.reason,
                        deny: store.denyPendingSafetyAction, allow: store.allowPendingSafetyActionOnce
                    )
                }
                if let pending = store.pendingGlideDSLCommand {
                    approvalRow(
                        "Run \"\(pending.dsl)\"?", reason: pending.reason,
                        deny: store.denyPendingGlideAction, allow: store.approvePendingGlideActionOnce
                    )
                }
                if let watcher = store.activeWatcherSummary {
                    StudioRow(title: watcher, palette: palette) {
                        Button("Stop watching", action: store.cancelActiveScreenWatchers)
                            .buttonStyle(ShiftSecondaryButtonStyle(palette: palette, compact: true))
                    }
                }
                if !store.isAccessibilityTrusted {
                    StudioRow(
                        title: "Let CAPSLOCK click for you",
                        detail: "Clicking and moving windows needs Accessibility access.",
                        palette: palette
                    ) {
                        Button("Open settings", action: store.requestAccessibilityPermission)
                            .buttonStyle(ShiftSecondaryButtonStyle(palette: palette, compact: true))
                    }
                }
            }
        }
    }

    private func approvalRow(
        _ title: String, reason: String, deny: @escaping () -> Void, allow: @escaping () -> Void
    ) -> some View {
        StudioRow(title: title, detail: reason, palette: palette) {
            HStack(spacing: 8) {
                Button("Deny", action: deny)
                    .buttonStyle(ShiftSecondaryButtonStyle(palette: palette, compact: true))
                Button("Allow once", action: allow)
                    .buttonStyle(ShiftPrimaryButtonStyle(palette: palette, compact: true))
            }
        }
    }

    // MARK: - The one main action

    private var commandBar: some View {
        VStack(alignment: .leading, spacing: 10) {
            HStack(spacing: 8) {
                Button(action: store.toggleVoiceListening) {
                    HStack(spacing: 7) {
                        Image(systemName: store.isVoiceListening ? "stop.fill" : "mic.fill")
                        Text(store.isVoiceListening ? "Done" : "Talk")
                    }
                    .frame(minWidth: 58, minHeight: 24)
                }
                .buttonStyle(ShiftPrimaryButtonStyle(palette: palette))

                if store.isVoiceListening {
                    listeningField
                } else {
                    StudioTextField(placeholder: "Or type a command", text: $typedCommand, palette: palette, height: 38)
                        .onSubmit(runTypedCommand)
                    if !trimmedCommand.isEmpty {
                        Button("Run", action: runTypedCommand)
                            .buttonStyle(ShiftSecondaryButtonStyle(palette: palette))
                    }
                }
            }

            HStack {
                Text(talkHint)
                    .font(.system(size: 12.5))
                    .foregroundStyle(palette.secondaryText)
                Spacer()
                StudioQuietButton(title: "Stop everything", palette: palette, action: store.emergencyStop)
                    .help("Stops listening, watching and anything waiting to run. You can also press Esc twice.")
            }
        }
    }

    /// The shortcut is `nil` when macOS refused it, usually because another app owns it.
    private var talkHint: String {
        if store.isVoiceListening { return "Click Done when you finish speaking." }
        guard let shortcut = store.activeVoiceShortcut else { return "Click Talk, then say a command." }
        return "Press \(shortcut.displayString) to talk from any app."
    }

    private var listeningField: some View {
        HStack(spacing: 10) {
            HStack(spacing: 3) {
                ForEach(0..<8, id: \.self) { index in
                    Capsule()
                        .fill(palette.terminalGreen)
                        .frame(width: 3, height: waveformHeight(index))
                }
            }
            .frame(height: 22)
            .animation(.easeOut(duration: 0.08), value: store.voiceAudioLevel)
            .accessibilityHidden(true)

            Text(store.liveTranscript.isEmpty ? "Listening…" : store.liveTranscript)
                .font(.system(size: 13, weight: .medium))
                .foregroundStyle(palette.primaryText)
                .lineLimit(1)
                .truncationMode(.head)
            Spacer(minLength: 0)
        }
        .padding(.horizontal, 11)
        .frame(height: 38)
        .background(palette.terminalGreenFill, in: .rect(cornerRadius: 8, style: .continuous))
    }

    private func waveformHeight(_ index: Int) -> CGFloat {
        let level = Double(store.voiceAudioLevel)
        return CGFloat(5 + abs(sin(Double(index) * 0.9 + level * 9)) * 16 * max(0.18, level))
    }

    // MARK: - Numbers on screen (only while they are showing)

    private var showsSampleTargets: Bool {
        store.skydiveTargets.first?.isSimulated ?? false
    }

    private var numberedTargets: some View {
        StudioSection(
            title: showsSampleTargets ? "Practice numbers" : "Numbers are showing in \(store.skydiveTargetAppName)",
            note: showsSampleTargets
                ? "These are samples. Give Accessibility access to click things in your real apps."
                : "Say \"click\" and a number, or pick one here.",
            palette: palette
        ) {
            Button("Hide numbers", action: store.toggleSkydiveHints)
                .buttonStyle(ShiftSecondaryButtonStyle(palette: palette, compact: true))
        } content: {
            LazyVGrid(columns: [GridItem(.flexible(), spacing: 6), GridItem(.flexible(), spacing: 6)], spacing: 6) {
                ForEach(store.skydiveTargets.prefix(12)) { target in
                    Button {
                        store.processVoiceUtterance("click \(target.number)")
                    } label: {
                        HStack(spacing: 10) {
                            Text("\(target.number)")
                                .font(.system(size: 12, weight: .bold).monospacedDigit())
                                .foregroundStyle(palette.terminalGreenInk)
                                .frame(minWidth: 22, minHeight: 20)
                                .background(palette.terminalGreen, in: .rect(cornerRadius: 5))
                            Text(target.title)
                                .font(.system(size: 13))
                                .foregroundStyle(palette.primaryText)
                                .lineLimit(1)
                            Spacer(minLength: 0)
                        }
                        .padding(.horizontal, 10)
                        .frame(height: 34)
                        .background(palette.cardFill, in: .rect(cornerRadius: 8, style: .continuous))
                    }
                    .buttonStyle(ShiftCardButtonStyle())
                }
            }
        }
    }

    // MARK: - What you can say

    private var examples: some View {
        StudioSection(title: "Things you can say", palette: palette) {
            StudioRows(palette: palette) {
                example("show numbers", "Puts a number on everything you can click. Then say \"click 2\".")
                StudioRow(title: "\"tile left\"", detail: "Moves the window you were using.", palette: palette) {
                    HStack(spacing: 4) {
                        windowButton("Left half", icon: "rectangle.lefthalf.filled", command: "tile left")
                        windowButton("Right half", icon: "rectangle.righthalf.filled", command: "tile right")
                        windowButton("Maximize", icon: "rectangle.fill", command: "maximize")
                        windowButton("Center", icon: "rectangle.center.inset.filled", command: "center")
                    }
                }
                example("tell me when UE5 finishes baking", "Watches your screen and lets you know.")
                example("undo all of that", "Reverses the last thing CAPSLOCK did.")
            }
        }
    }

    private func example(_ phrase: String, _ meaning: String) -> some View {
        StudioRow(title: "\"\(phrase)\"", detail: meaning, palette: palette) {
            Button("Try it") { store.processVoiceUtterance(phrase) }
                .buttonStyle(ShiftSecondaryButtonStyle(palette: palette, compact: true))
                .accessibilityLabel("Try \(phrase)")
        }
    }

    private func windowButton(_ name: String, icon: String, command: String) -> some View {
        Button {
            store.processVoiceUtterance(command)
        } label: {
            Image(systemName: icon).frame(width: 18, height: 15)
        }
        .buttonStyle(ShiftSecondaryButtonStyle(palette: palette, compact: true))
        .help(name)
        .accessibilityLabel(name)
    }

    // MARK: - Recent

    private var recent: some View {
        StudioSection(title: "Recent", palette: palette) {
            StudioQuietButton(title: "Undo last", palette: palette, action: store.triggerMultiStepRewind)
        } content: {
            StudioRows(palette: palette) {
                ForEach(recentCommands) { trace in
                    StudioRow(title: trace.utterance, detail: trace.outcome, palette: palette) {
                        Text(trace.timestampLabel)
                            .font(.system(size: 12).monospacedDigit())
                            .foregroundStyle(palette.secondaryText)
                    }
                }
            }
        }
    }

    // MARK: - Settings (collapsed by default)

    private var settings: some View {
        VStack(alignment: .leading, spacing: 12) {
            StudioRows(palette: palette) {
                ForEach(GlideVoiceUpgrade.allCases) { upgrade in
                    StudioRow(title: upgrade.plainTitle, detail: upgrade.plainDetail, palette: palette) {
                        Toggle(upgrade.plainTitle, isOn: Binding(
                            get: { isEnabled(upgrade) },
                            set: { _ in store.toggleGlideVoiceUpgrade(upgrade) }
                        ))
                        .labelsHidden()
                        .toggleStyle(.switch)
                        .controlSize(.small)
                        .tint(palette.terminalGreen)
                    }
                }
                StudioRow(
                    title: "High-accuracy speech",
                    detail: "Loads the on-device speech model now, so your first command is faster.",
                    palette: palette
                ) {
                    if store.glideVoiceUpgrades.parakeetReady {
                        Text("Ready").font(.system(size: 12.5)).foregroundStyle(palette.secondaryText)
                    } else {
                        Button("Load", action: store.warmParakeetUltraSTT)
                            .buttonStyle(ShiftSecondaryButtonStyle(palette: palette, compact: true))
                    }
                }
                StudioRow(
                    title: "Read text in games",
                    detail: "Finds things to click when an app has no normal buttons. Password managers are skipped.",
                    palette: palette
                ) {
                    if store.hasScreenRecordingPermission {
                        Button("Scan now") { store.runTier3VisionOCRScan(forceRefresh: true) }
                            .buttonStyle(ShiftSecondaryButtonStyle(palette: palette, compact: true))
                    } else {
                        Button("Allow screen access", action: store.requestScreenRecordingPermission)
                            .buttonStyle(ShiftSecondaryButtonStyle(palette: palette, compact: true))
                    }
                }
            }
            Text(technicalSummary)
                .font(.system(size: 12))
                .foregroundStyle(palette.secondaryText)
                .textSelection(.enabled)
        }
    }

    private var technicalSummary: String {
        var parts = ["Speech: \(store.sttEngineLabel)", store.glideStatusSummary, "Screen scan: \(store.lastVisionDiffSummary)"]
        if let last = recentCommands.first {
            parts.append(String(format: "Last command: %@, %.1f ms, %@", last.tier.title, last.latencyMs, last.tier.tokenCost))
        }
        return parts.joined(separator: "\n")
    }

    private func isEnabled(_ upgrade: GlideVoiceUpgrade) -> Bool {
        switch upgrade {
        case .neuralAEC: store.glideVoiceUpgrades.neuralAECEnabled
        case .sileroVAD: store.glideVoiceUpgrades.sileroVADEnabled
        case .smartTurn: store.glideVoiceUpgrades.smartTurnEnabled
        case .voiceID: store.glideVoiceUpgrades.voiceIDEnabled
        }
    }

    private func runTypedCommand() {
        guard !trimmedCommand.isEmpty else { return }
        store.processVoiceUtterance(trimmedCommand)
        typedCommand = ""
    }
}

private extension GlideVoiceUpgrade {
    var plainTitle: String {
        switch self {
        case .neuralAEC: "Ignore game sound"
        case .sileroVAD: "Detect speech better"
        case .smartTurn: "Wait until I finish"
        case .voiceID: "Only listen to me"
        }
    }

    var plainDetail: String {
        switch self {
        case .neuralAEC: "Filters out loud audio from your speakers. About 19 MB."
        case .sileroVAD: "Tells your voice apart from background noise. About 2 MB."
        case .smartTurn: "Notices when you have finished your sentence. About 16 MB."
        case .voiceID: "Ignores other people's voices. About 8 MB."
        }
    }
}

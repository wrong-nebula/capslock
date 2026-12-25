import SwiftUI

struct VoiceSkydivePanelView: View {
    let store: ShiftStore
    @State private var manualUtterance = ""

    private var palette: ShiftPalette { store.palette }

    var body: some View {
        VStack(spacing: 0) {
            // Top Voice PTT & Live Transcript Header
            HStack(spacing: 12) {
                Button(action: store.toggleVoiceListening) {
                    HStack(spacing: 8) {
                        Image(systemName: store.isVoiceListening ? "stop.fill" : "mic.fill")
                            .font(.system(size: 13, weight: .bold))
                        Text(store.isVoiceListening ? "Listening... (Click to Commit)" : "Push-to-Talk")
                            .font(.system(size: 13, weight: .semibold))
                    }
                }
                .buttonStyle(ShiftPrimaryButtonStyle(palette: palette))

                // Live Audio Level Waveform
                HStack(spacing: 3) {
                    ForEach(0..<10, id: \.self) { idx in
                        let barHeight = waveformHeight(index: idx)
                        RoundedRectangle(cornerRadius: 2)
                            .fill(store.isVoiceListening ? palette.terminalGreen : palette.mutedText.opacity(0.4))
                            .frame(width: 3, height: barHeight)
                    }
                }
                .frame(height: 22)
                .animation(.easeOut(duration: 0.08), value: store.voiceAudioLevel)

                VStack(alignment: .leading, spacing: 2) {
                    Text(store.liveTranscript.isEmpty ? "Say \"show numbers\", \"click 2\", \"tile left\", \"ask savi ...\", or \"relay grok to claude ...\"" : "\"\(store.liveTranscript)\"")
                        .font(.system(size: 12.5, weight: store.liveTranscript.isEmpty ? .regular : .semibold, design: .monospaced))
                        .foregroundStyle(store.liveTranscript.isEmpty ? palette.secondaryText : palette.terminalGreen)
                        .lineLimit(1)
                    Text("STT: \(store.sttEngineLabel) · PTT: \(store.activeVoiceShortcut?.displayString ?? "Click") · \(store.connectedGamepads.isEmpty ? "Gamepad Ready" : "🎮 \(store.connectedGamepads[0])")")
                        .font(.system(size: 11, design: .monospaced))
                        .foregroundStyle(palette.mutedText)
                }

                Spacer()

                Button("Stop (Esc×2)", action: store.emergencyStop)
                    .buttonStyle(ShiftSecondaryButtonStyle(palette: palette, compact: true))
            }
            .padding(.horizontal, 18)
            .padding(.vertical, 12)
            .background(palette.footerBackground)

            Rectangle().fill(palette.divider).frame(height: 1)

            // SafetyGate Pending Approval Banner (if triggered)
            if let pending = store.pendingSafetyUtterance {
                HStack(spacing: 10) {
                    Text("[SAFETY GATE]")
                        .font(.system(size: 11.5, weight: .bold, design: .monospaced))
                        .foregroundStyle(palette.terminalGreen)
                    Text("\"\(pending.utterance)\" — \(pending.reason)")
                        .font(.system(size: 12.5))
                        .foregroundStyle(palette.primaryText)
                        .lineLimit(1)
                    Spacer()
                    Button("Deny", action: store.denyPendingSafetyAction)
                        .buttonStyle(ShiftSecondaryButtonStyle(palette: palette, compact: true))
                    Button("Allow Once", action: store.allowPendingSafetyActionOnce)
                        .buttonStyle(ShiftPrimaryButtonStyle(palette: palette, compact: true))
                }
                .padding(.horizontal, 16)
                .padding(.vertical, 9)
                .background(palette.terminalGreenFill)
                Rectangle().fill(palette.terminalGreenBorder).frame(height: 1)
            }

            // Glide SafetyGate Pending Approval Banner (for T4–T5 visual actions)
            if let pendingGlide = store.pendingGlideDSLCommand {
                HStack(spacing: 10) {
                    Text("[GLIDE GATE]")
                        .font(.system(size: 11.5, weight: .bold, design: .monospaced))
                        .foregroundStyle(palette.terminalGreen)
                    Text("\(pendingGlide.dsl) — \(pendingGlide.reason)")
                        .font(.system(size: 12.5))
                        .foregroundStyle(palette.primaryText)
                        .lineLimit(1)
                    Spacer()
                    Button("Deny", action: store.denyPendingGlideAction)
                        .buttonStyle(ShiftSecondaryButtonStyle(palette: palette, compact: true))
                    Button("Allow Once", action: store.approvePendingGlideActionOnce)
                        .buttonStyle(ShiftPrimaryButtonStyle(palette: palette, compact: true))
                }
                .padding(.horizontal, 16)
                .padding(.vertical, 9)
                .background(palette.terminalGreenFill)
                Rectangle().fill(palette.terminalGreenBorder).frame(height: 1)
            }

            // Active Zero-Token Screen Watcher Banner
            if let watcher = store.activeWatcherSummary {
                HStack(spacing: 10) {
                    Circle()
                        .fill(palette.terminalGreen)
                        .frame(width: 7, height: 7)
                    Text(watcher)
                        .font(.system(size: 12, weight: .semibold, design: .monospaced))
                        .foregroundStyle(palette.primaryText)
                        .lineLimit(1)
                    Spacer()
                    Text("$0 LOCAL POLL")
                        .font(.system(size: 10, weight: .bold, design: .monospaced))
                        .foregroundStyle(palette.terminalGreen)
                    Button("Stop Watching", action: store.cancelActiveScreenWatchers)
                        .buttonStyle(ShiftSecondaryButtonStyle(palette: palette, compact: true))
                }
                .padding(.horizontal, 16)
                .padding(.vertical, 8)
                .background(palette.cardFill)
                Rectangle().fill(palette.divider).frame(height: 1)
            }

            // Main Split: Left = Skydive Controls & Screen Targets | Right = 6-Tier Ladder & Voice Trace
            HStack(spacing: 0) {
                // LEFT: Skydive Screen Numbers + Window Tiling + Permissions Doctor
                ScrollView {
                    VStack(alignment: .leading, spacing: 14) {
                        // GlideCore Engine, Coexistence & Opt-In Voice Upgrades (FluidAudio ANE) — surfaced above the fold
                        VStack(alignment: .leading, spacing: 9) {
                            HStack {
                                Text("GLIDECORE VOICE & COEXISTENCE")
                                    .font(.system(size: 11, weight: .semibold, design: .monospaced))
                                    .tracking(0.8)
                                    .foregroundStyle(palette.mutedText)
                                Spacer()
                                Text(store.glideCoexistenceMode.badgeLabel)
                                    .font(.system(size: 10, weight: .bold, design: .monospaced))
                                    .foregroundStyle(palette.terminalGreen)
                            }

                            Text(store.glideStatusSummary)
                                .font(.system(size: 11.5, design: .monospaced))
                                .foregroundStyle(palette.secondaryText)
                                .lineLimit(1)

                            HStack(spacing: 6) {
                                Button(store.glideVoiceUpgrades.parakeetReady ? "Parakeet Ultra ●" : "Warm Parakeet ANE") {
                                    store.warmParakeetUltraSTT()
                                }
                                .buttonStyle(ShiftPrimaryButtonStyle(palette: palette, compact: true))

                                Button("Undo Last Task") {
                                    store.triggerMultiStepRewind()
                                }
                                .buttonStyle(ShiftSecondaryButtonStyle(palette: palette, compact: true))
                            }

                            HStack(spacing: 6) {
                                ForEach(GlideVoiceUpgrade.allCases) { upg in
                                    let isOn = isGlideUpgradeEnabled(upg)
                                    Button {
                                        store.toggleGlideVoiceUpgrade(upg)
                                    } label: {
                                        HStack(spacing: 4) {
                                            Circle()
                                                .fill(isOn ? palette.terminalGreen : palette.mutedText.opacity(0.4))
                                                .frame(width: 5.5, height: 5.5)
                                            Text(upg.label)
                                                .font(.system(size: 10.5, weight: .semibold, design: .monospaced))
                                        }
                                        .foregroundStyle(isOn ? palette.primaryText : palette.secondaryText)
                                        .padding(.horizontal, 7.5)
                                        .padding(.vertical, 4.5)
                                        .background(isOn ? palette.terminalGreenFill : palette.elevatedControlFill, in: .rect(cornerRadius: 6))
                                        .overlay {
                                            RoundedRectangle(cornerRadius: 6)
                                                .strokeBorder(isOn ? palette.terminalGreenBorder : palette.elevatedControlBorder, lineWidth: 0.75)
                                        }
                                    }
                                    .buttonStyle(ShiftMicroButtonStyle())
                                    .help(upg.detail)
                                }
                            }
                        }
                        .padding(13)
                        .background(palette.cardFill, in: .rect(cornerRadius: 11))
                        .overlay {
                            RoundedRectangle(cornerRadius: 11).strokeBorder(palette.cardBorder, lineWidth: 1)
                        }

                        // Screen Numbers & Tiling Controls
                        VStack(alignment: .leading, spacing: 10) {
                            HStack {
                                Text("SKYDIVE OS CONTROL")
                                    .font(.system(size: 11, weight: .semibold, design: .monospaced))
                                    .tracking(0.8)
                                    .foregroundStyle(palette.mutedText)
                                Spacer()
                                Text(store.isAccessibilityTrusted ? "AX LIVE ●" : "PRACTICE MODE")
                                    .font(.system(size: 10.5, weight: .bold, design: .monospaced))
                                    .foregroundStyle(store.isAccessibilityTrusted ? palette.terminalGreen : palette.secondaryText)
                            }

                            HStack(spacing: 7) {
                                Button(store.showSkydiveHints ? "Hide Numbers ●" : "T1 AX Numbers") {
                                    store.toggleSkydiveHints()
                                }
                                .buttonStyle(ShiftPrimaryButtonStyle(palette: palette, compact: true))
                                .lineLimit(1)

                                Button("T3 Vision OCR") {
                                    store.runTier3VisionOCRScan(forceRefresh: true)
                                }
                                .buttonStyle(ShiftSecondaryButtonStyle(palette: palette, compact: true))
                                .lineLimit(1)

                                if !store.isAccessibilityTrusted {
                                    Button("Grant AX") {
                                        store.requestAccessibilityPermission()
                                    }
                                    .buttonStyle(ShiftSecondaryButtonStyle(palette: palette, compact: true))
                                    .lineLimit(1)
                                }

                                if !store.hasScreenRecordingPermission {
                                    Button("Grant Screen") {
                                        store.requestScreenRecordingPermission()
                                    }
                                    .buttonStyle(ShiftSecondaryButtonStyle(palette: palette, compact: true))
                                    .lineLimit(1)
                                }
                            }

                            Text("T3 Tile-Diff: \(store.lastVisionDiffSummary) · Password managers & CAPSLOCK excluded")
                                .font(.system(size: 11, design: .monospaced))
                                .foregroundStyle(palette.mutedText)

                            HStack(spacing: 6) {
                                tileButton("Tile Left", command: "tile left")
                                tileButton("Tile Right", command: "tile right")
                                tileButton("Maximize", command: "maximize")
                                tileButton("Center", command: "center")
                            }
                        }
                        .padding(13)
                        .background(palette.cardFill, in: .rect(cornerRadius: 11))
                        .overlay {
                            RoundedRectangle(cornerRadius: 11).strokeBorder(palette.cardBorder, lineWidth: 1)
                        }

                        // Discovered Numbered Screen Targets
                        VStack(alignment: .leading, spacing: 8) {
                            HStack {
                                Text("NUMBERED TARGETS · \(store.skydiveTargetAppName.uppercased())")
                                    .font(.system(size: 11, weight: .semibold, design: .monospaced))
                                    .tracking(0.8)
                                    .foregroundStyle(palette.mutedText)
                                    .lineLimit(1)
                                Spacer()
                                Text("\(store.skydiveTargets.count) found")
                                    .font(.system(size: 11, design: .monospaced))
                                    .foregroundStyle(palette.secondaryText)
                            }

                            LazyVGrid(
                                columns: [GridItem(.flexible(), spacing: 8), GridItem(.flexible(), spacing: 8)],
                                spacing: 8
                            ) {
                                ForEach(store.skydiveTargets.prefix(12)) { target in
                                    Button {
                                        store.processVoiceUtterance("click \(target.number)")
                                    } label: {
                                        HStack(spacing: 8) {
                                            Text("#\(target.number)")
                                                .font(.system(size: 11.5, weight: .bold, design: .monospaced))
                                                .foregroundStyle(palette.terminalGreenInk)
                                                .padding(.horizontal, 6)
                                                .padding(.vertical, 2)
                                                .background(palette.terminalGreen, in: .rect(cornerRadius: 4))

                                            VStack(alignment: .leading, spacing: 1) {
                                                Text(target.title)
                                                    .font(.system(size: 12.5, weight: .semibold))
                                                    .foregroundStyle(palette.primaryText)
                                                    .lineLimit(1)
                                                Text(target.role.replacingOccurrences(of: "AX", with: ""))
                                                    .font(.system(size: 10.5, design: .monospaced))
                                                    .foregroundStyle(palette.mutedText)
                                            }
                                            Spacer(minLength: 0)
                                        }
                                        .padding(9)
                                        .background(palette.cardFill, in: .rect(cornerRadius: 8))
                                        .overlay {
                                            RoundedRectangle(cornerRadius: 8).strokeBorder(palette.cardBorder, lineWidth: 1)
                                        }
                                    }
                                    .buttonStyle(.plain)
                                }
                            }
                        }

                        // Quick Voice Grammar Chips
                        VStack(alignment: .leading, spacing: 8) {
                            Text("INSTANT VOICE GRAMMAR (T0–T5 · WATCHERS · REWIND)")
                                .font(.system(size: 11, weight: .semibold, design: .monospaced))
                                .tracking(0.8)
                                .foregroundStyle(palette.mutedText)

                            FlowLikeChips(
                                items: [
                                    "show numbers",
                                    "click 1",
                                    "tell me when UE5 finishes baking",
                                    "click Join when lobby opens",
                                    "undo all of that",
                                    "stop watching",
                                    "relay grok to claude",
                                    "again"
                                ],
                                palette: palette
                            ) { phrase in
                                store.processVoiceUtterance(phrase)
                            }
                        }
                    }
                    .padding(14)
                }
                .scrollIndicators(.hidden)
                .frame(width: 470)

                Rectangle().fill(palette.divider).frame(width: 1)

                // RIGHT: 6-Tier Escalation Ladder + Execution Trace + Direct Voice Input
                VStack(spacing: 0) {
                    ScrollView {
                        VStack(alignment: .leading, spacing: 14) {
                            VStack(alignment: .leading, spacing: 6) {
                                Text("6-TIER LOCAL-FIRST LADDER")
                                    .font(.system(size: 11, weight: .semibold, design: .monospaced))
                                    .tracking(0.8)
                                    .foregroundStyle(palette.mutedText)

                                ForEach(ExecutionTier.allCases) { tier in
                                    let isLast = store.lastExecutedTier == tier
                                    HStack(spacing: 8) {
                                        Text(tier.rawValue)
                                            .font(.system(size: 11, weight: .bold, design: .monospaced))
                                            .foregroundStyle(isLast ? palette.terminalGreenInk : palette.secondaryText)
                                            .frame(width: 28, height: 20)
                                            .background(isLast ? palette.terminalGreen : palette.monoBadgeFill, in: .rect(cornerRadius: 4))
                                        Text(tier.title)
                                            .font(.system(size: 12.5, weight: isLast ? .semibold : .regular))
                                            .foregroundStyle(isLast ? palette.primaryText : palette.secondaryText)
                                        Spacer()
                                        Text(tier.tokenCost)
                                            .font(.system(size: 11, design: .monospaced))
                                            .foregroundStyle(isLast ? palette.terminalGreen : palette.mutedText)
                                    }
                                    .padding(.horizontal, 9)
                                    .padding(.vertical, 6)
                                    .background(isLast ? palette.terminalGreenFill : palette.cardFill, in: .rect(cornerRadius: 7))
                                    .overlay {
                                        RoundedRectangle(cornerRadius: 7)
                                            .strokeBorder(isLast ? palette.terminalGreenBorder : palette.cardBorder, lineWidth: 1)
                                    }
                                }
                            }

                            VStack(alignment: .leading, spacing: 8) {
                                Text("VOICE & SKYDIVE TRACE")
                                    .font(.system(size: 11, weight: .semibold, design: .monospaced))
                                    .tracking(0.8)
                                    .foregroundStyle(palette.mutedText)

                                ForEach(store.voiceTraces.prefix(8)) { trace in
                                    VStack(alignment: .leading, spacing: 4) {
                                        HStack {
                                            Text(trace.tier.rawValue)
                                                .font(.system(size: 10.5, weight: .bold, design: .monospaced))
                                                .foregroundStyle(palette.terminalGreen)
                                            Text("\"\(trace.utterance)\"")
                                                .font(.system(size: 12.5, weight: .semibold, design: .monospaced))
                                                .foregroundStyle(palette.primaryText)
                                                .lineLimit(1)
                                            Spacer()
                                            Text(String(format: "%.1f ms", trace.latencyMs))
                                                .font(.system(size: 11, design: .monospaced))
                                                .foregroundStyle(palette.mutedText)
                                                .monospacedDigit()
                                        }
                                        Text(trace.outcome)
                                            .font(.system(size: 12))
                                            .foregroundStyle(palette.secondaryText)
                                            .lineLimit(2)
                                    }
                                    .padding(10)
                                    .background(palette.cardFill, in: .rect(cornerRadius: 8))
                                    .overlay {
                                        RoundedRectangle(cornerRadius: 8).strokeBorder(palette.cardBorder, lineWidth: 1)
                                    }
                                }
                            }
                        }
                        .padding(14)
                    }
                    .scrollIndicators(.hidden)

                    Rectangle().fill(palette.divider).frame(height: 1)

                    // Type-or-Speak Voice Command Bar
                    HStack(alignment: .center, spacing: 8) {
                        TextField("Type a voice command (click 2, tile left, undo)...", text: $manualUtterance)
                            .textFieldStyle(.plain)
                            .font(.system(size: 12.5, design: .monospaced))
                            .foregroundStyle(palette.primaryText)
                            .padding(.horizontal, 10)
                            .frame(height: 32)
                            .background(palette.cardFill, in: .rect(cornerRadius: 8, style: .continuous))
                            .overlay {
                                RoundedRectangle(cornerRadius: 8, style: .continuous)
                                    .strokeBorder(palette.cardBorder, lineWidth: 1)
                            }
                            .onSubmit(runTypedUtterance)

                        Button("Run ⏎", action: runTypedUtterance)
                            .buttonStyle(ShiftPrimaryButtonStyle(palette: palette, compact: true))
                            .frame(height: 32)
                            .disabled(manualUtterance.trimmingCharacters(in: .whitespacesAndNewlines).isEmpty)
                    }
                    .padding(12)
                    .background(palette.footerBackground)
                }
                .frame(maxWidth: .infinity, maxHeight: .infinity)
                .background(palette.inspectorBackground)
            }
        }
    }

    private func waveformHeight(index: Int) -> CGFloat {
        guard store.isVoiceListening else { return 5 }
        let phase = sin(Double(index) * 0.9 + Double(store.voiceAudioLevel) * 9.0)
        let amp = max(0.18, Double(store.voiceAudioLevel))
        return CGFloat(5.0 + (abs(phase) * 16.0 * amp))
    }

    private func tileButton(_ title: String, command: String) -> some View {
        Button(title) {
            store.processVoiceUtterance(command)
        }
        .buttonStyle(ShiftSecondaryButtonStyle(palette: palette, compact: true))
    }

    private func isGlideUpgradeEnabled(_ upgrade: GlideVoiceUpgrade) -> Bool {
        switch upgrade {
        case .neuralAEC: store.glideVoiceUpgrades.neuralAECEnabled
        case .sileroVAD: store.glideVoiceUpgrades.sileroVADEnabled
        case .smartTurn: store.glideVoiceUpgrades.smartTurnEnabled
        case .voiceID: store.glideVoiceUpgrades.voiceIDEnabled
        }
    }

    private func runTypedUtterance() {
        let text = manualUtterance.trimmingCharacters(in: .whitespacesAndNewlines)
        guard !text.isEmpty else { return }
        store.processVoiceUtterance(text)
        manualUtterance = ""
    }
}

private struct FlowLikeChips: View {
    let items: [String]
    let palette: ShiftPalette
    let onTap: (String) -> Void

    var body: some View {
        LazyVGrid(
            columns: [GridItem(.adaptive(minimum: 120), spacing: 6)],
            alignment: .leading,
            spacing: 6
        ) {
            ForEach(items, id: \.self) { item in
                Button {
                    onTap(item)
                } label: {
                    Text("\"\(item)\"")
                        .font(.system(size: 11.5, weight: .medium, design: .monospaced))
                        .foregroundStyle(palette.primaryText)
                        .lineLimit(1)
                        .frame(maxWidth: .infinity, alignment: .leading)
                        .padding(.horizontal, 8)
                        .padding(.vertical, 5)
                        .background(palette.elevatedControlFill, in: .rect(cornerRadius: 6))
                        .overlay {
                            RoundedRectangle(cornerRadius: 6).strokeBorder(palette.elevatedControlBorder, lineWidth: 0.75)
                        }
                }
                .buttonStyle(.plain)
            }
        }
    }
}

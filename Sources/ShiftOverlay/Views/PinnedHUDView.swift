import SwiftUI

struct PinnedHUDView: View {
    let store: ShiftStore

    private var palette: ShiftPalette { store.palette }

    private var showGhostChip: Bool {
        if store.hudPins.autoMode {
            return store.activeLiveSession.isConnectedLive || store.activeLiveSession.runState == "playing"
        }
        return store.hudPins.showLiveGhost
    }

    private var showPartyChip: Bool {
        if store.hudPins.autoMode {
            return !store.isMicMuted && store.friends.contains(where: \.inParty)
        }
        return store.hudPins.showParty
    }

    private var showAgentChip: Bool {
        if store.hudPins.autoMode {
            return store.activeWorkingAgentCount > 0
        }
        return store.hudPins.showAgentProgress
    }

    private var showSurfaceChip: Bool {
        store.hudPins.autoMode || store.hudPins.showSurfaceTelemetry
    }

    var body: some View {
        VStack(alignment: .trailing, spacing: 8) {
            // Live Incoming Party Game Ping / Invite Toast (1-click Join)
            if let ping = store.activeIncomingPing {
                HStack(spacing: 8) {
                    Circle()
                        .fill(palette.terminalGreen)
                        .frame(width: 7, height: 7)
                    VStack(alignment: .leading, spacing: 1.5) {
                        Text("\(ping.senderName) pinged Squad")
                            .font(ShiftTypography.mono(10.5, weight: .bold))
                            .foregroundStyle(palette.terminalGreen)
                        Text(ping.message)
                            .font(.system(size: 11.5, weight: .medium))
                            .foregroundStyle(palette.primaryText)
                            .lineLimit(1)
                    }
                    Spacer(minLength: 4)
                    Button("Join") {
                        store.acceptIncomingPing(ping)
                    }
                    .buttonStyle(ShiftPrimaryButtonStyle(palette: palette, compact: true))
                    Button("×") {
                        store.dismissIncomingPing()
                    }
                    .buttonStyle(.plain)
                    .font(ShiftTypography.mono(11, weight: .bold))
                    .foregroundStyle(palette.mutedText)
                }
                .padding(.horizontal, 12)
                .padding(.vertical, 8)
                .frame(width: 268)
                .background(palette.panelBackground, in: .rect(cornerRadius: 10))
                .overlay {
                    RoundedRectangle(cornerRadius: 10)
                        .strokeBorder(palette.terminalGreenBorder, lineWidth: 1.2)
                }
            }

            // Live Ghost Delta & Daily Seed Chip (Auto-appears while playing)
            if showGhostChip {
                let s = store.activeLiveSession
                VStack(alignment: .leading, spacing: 4) {
                    HStack(spacing: 6) {
                        Circle()
                            .fill(palette.terminalGreen)
                            .frame(width: 7, height: 7)
                        Text(s.title)
                            .font(.system(size: 12, weight: .semibold))
                            .foregroundStyle(palette.primaryText)
                            .lineLimit(1)
                        Spacer()
                        Text(store.formattedGhostDelta)
                            .font(ShiftTypography.mono(12, weight: .bold))
                            .foregroundStyle(s.deltaMs <= 0 ? palette.terminalGreen : palette.mutedRed)
                            .monospacedDigit()
                    }
                    HStack(spacing: 6) {
                        Text("vs \(s.rivalName)")
                            .font(ShiftTypography.mono(11))
                            .foregroundStyle(palette.secondaryText)
                        Text("·")
                            .foregroundStyle(palette.mutedText)
                        Text("Rank #\(s.dailyRank)")
                            .font(ShiftTypography.mono(11, weight: .semibold))
                            .foregroundStyle(palette.primaryText)
                        Spacer()
                        Text("\(s.score) pts")
                            .font(ShiftTypography.mono(11, weight: .semibold))
                            .foregroundStyle(palette.terminalGreen)
                            .monospacedDigit()
                    }
                    if s.checkpoint != nil || s.speedKmh != nil {
                        HStack(spacing: 8) {
                            if let cp = s.checkpoint, !cp.isEmpty {
                                Text("CP \(cp)")
                                    .font(ShiftTypography.mono(10.5, weight: .semibold))
                                    .foregroundStyle(palette.primaryText)
                            }
                            Spacer()
                            if let spd = s.speedKmh, spd > 0 {
                                Text("\(Int(spd.rounded())) km/h")
                                    .font(ShiftTypography.mono(10.5, weight: .bold))
                                    .foregroundStyle(palette.terminalGreen)
                                    .monospacedDigit()
                            }
                        }
                        .padding(.top, 2)
                    }
                }
                .padding(.horizontal, 12)
                .padding(.vertical, 8)
                .frame(width: 268)
                .background(palette.panelBackground, in: .rect(cornerRadius: 10))
                .overlay {
                    RoundedRectangle(cornerRadius: 10)
                        .strokeBorder(palette.terminalGreenBorder, lineWidth: 1)
                }
            }

            if showPartyChip {
                HStack(spacing: 8) {
                    Image(systemName: store.isMicMuted ? "mic.slash.fill" : "waveform")
                        .font(.system(size: 12, weight: .semibold))
                        .foregroundStyle(store.isMicMuted ? palette.mutedRed : palette.terminalGreen)
                    Text(store.partyMembersSummary)
                        .font(ShiftTypography.mono(11.5, weight: .semibold))
                        .foregroundStyle(palette.primaryText)
                        .lineLimit(1)
                    Button(store.isMicMuted ? "Unmute" : "Mute", action: store.toggleMic)
                        .buttonStyle(.plain)
                        .font(ShiftTypography.mono(11, weight: .semibold))
                        .foregroundStyle(palette.terminalGreen)
                }
                .padding(.horizontal, 12)
                .padding(.vertical, 7.5)
                .background(palette.panelBackground, in: .rect(cornerRadius: 10))
                .overlay {
                    RoundedRectangle(cornerRadius: 10)
                        .strokeBorder(palette.panelBorder, lineWidth: 1)
                }
            }

            if showAgentChip, let lead = store.leadWorkingAgent {
                VStack(alignment: .leading, spacing: 5) {
                    HStack {
                        Circle()
                            .fill(palette.terminalGreen)
                            .frame(width: 7, height: 7)
                        Text(lead.handle)
                            .font(ShiftTypography.mono(12, weight: .semibold))
                            .foregroundStyle(palette.primaryText)
                        Spacer()
                        Text(lead.status == .working ? "\(Int(lead.progress * 100))%" : lead.status.label.uppercased())
                            .font(ShiftTypography.mono(11, weight: .semibold))
                            .foregroundStyle(palette.terminalGreen)
                    }
                    if lead.status == .working {
                        ProgressView(value: lead.progress)
                            .tint(palette.terminalGreen)
                    }
                    Text(lead.currentTask)
                        .font(.system(size: 11.5))
                        .foregroundStyle(palette.secondaryText)
                        .lineLimit(1)
                }
                .padding(.horizontal, 12)
                .padding(.vertical, 8.5)
                .frame(width: 268)
                .background(palette.panelBackground, in: .rect(cornerRadius: 10))
                .overlay {
                    RoundedRectangle(cornerRadius: 10)
                        .strokeBorder(palette.panelBorder, lineWidth: 1)
                }
            }

            if let track = store.nowPlayingTrack, track.isPlaying {
                HStack(spacing: 7) {
                    Image(systemName: "music.note")
                        .font(.system(size: 11, weight: .bold))
                        .foregroundStyle(palette.terminalGreen)
                    Text(track.compactLabel)
                        .font(ShiftTypography.mono(10.5, weight: .medium))
                        .foregroundStyle(palette.primaryText)
                        .lineLimit(1)
                        .frame(maxWidth: 165, alignment: .leading)
                    Button(action: store.toggleMusicPlayPause) {
                        Image(systemName: "pause.fill").font(.system(size: 9.5))
                            .foregroundStyle(palette.secondaryText)
                    }
                    .buttonStyle(.plain)
                    Button(action: store.nextMusicTrack) {
                        Image(systemName: "forward.fill").font(.system(size: 9.5))
                            .foregroundStyle(palette.terminalGreen)
                    }
                    .buttonStyle(.plain)
                }
                .padding(.horizontal, 11)
                .padding(.vertical, 6.5)
                .background(palette.panelBackground, in: .rect(cornerRadius: 9))
                .overlay {
                    RoundedRectangle(cornerRadius: 9)
                        .strokeBorder(palette.panelBorder, lineWidth: 1)
                }
            }

            if showSurfaceChip {
                HStack(spacing: 8) {
                    Image(systemName: store.effectiveSurface.systemImage)
                        .font(.system(size: 11.5, weight: .semibold))
                        .foregroundStyle(palette.terminalGreen)
                    Text(store.effectiveSurface.shortName.uppercased())
                        .font(ShiftTypography.mono(11, weight: .semibold))
                        .foregroundStyle(palette.primaryText)
                    Button(store.isVoiceListening ? "● PTT" : "Voice", action: store.toggleVoiceListening)
                        .buttonStyle(.plain)
                        .font(ShiftTypography.mono(11, weight: .bold))
                        .foregroundStyle(palette.terminalGreen)
                    Button("\(Int(round(store.activeHUDOpacity * 100)))%", action: store.cycleActiveHUDOpacity)
                        .buttonStyle(.plain)
                        .font(ShiftTypography.mono(10.5, weight: .semibold))
                        .foregroundStyle(palette.mutedText)
                        .help("Cycle per-game HUD opacity (100% / 85% / 65%)")
                    Button(store.activeShortcut.displayString, action: openOverlay)
                        .buttonStyle(.plain)
                        .font(ShiftTypography.mono(11, weight: .bold))
                        .foregroundStyle(palette.secondaryText)
                }
                .padding(.horizontal, 11)
                .padding(.vertical, 6)
                .background(palette.panelBackground, in: .rect(cornerRadius: 9))
                .overlay {
                    RoundedRectangle(cornerRadius: 9)
                        .strokeBorder(palette.panelBorder, lineWidth: 1)
                }
            }
        }
        .padding(8)
        .opacity(store.activeHUDOpacity)
        .animation(.easeOut(duration: 0.14), value: store.activeHUDOpacity)
        .frame(maxWidth: .infinity, maxHeight: .infinity, alignment: .topTrailing)
        .preferredColorScheme(store.appearance.colorScheme)
    }

    private func openOverlay() {
        store.onToggleOverlay?()
    }
}

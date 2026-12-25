import SwiftUI

struct PinnedHUDView: View {
    let store: ShiftStore
    @State private var isHovered = false
    @Environment(\.accessibilityReduceMotion) private var reduceMotion

    private let hudWidth: CGFloat = 276
    private let cardRadius: CGFloat = 10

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

    /// Apple-style vibrancy split: at 65% HUD opacity, fade the card backdrop strongly
    /// while keeping foreground typography crisp & legible; restore full opacity on hover.
    private var effectiveOpacity: Double {
        isHovered ? 1.0 : store.activeHUDOpacity
    }

    private var cardSurfaceOpacity: Double {
        let t = effectiveOpacity
        return min(0.98, max(0.52, t * 0.96))
    }

    private var contentLegibilityOpacity: Double {
        let t = effectiveOpacity
        return min(1.0, 0.72 + t * 0.28)
    }

    private var chipTransition: AnyTransition {
        reduceMotion
            ? .opacity
            : .scale(scale: 0.96, anchor: .trailing).combined(with: .opacity)
    }

    /// Compact party label ("Maya · Kai +3") that never collides into the Mute pill.
    private var compactPartyLabel: String {
        let humans = store.friends.filter(\.inParty).map { $0.name.split(separator: " ").first.map(String.init) ?? $0.name }
        let partyAgents = store.agents.filter(\.inParty).map(\.handle)
        let total = humans.count + partyAgents.count
        guard total > 0 else { return "Solo Session" }
        let lead = Array((humans + partyAgents).prefix(2)).joined(separator: " · ")
        let extra = total - min(2, total)
        return extra > 0 ? "\(lead) +\(extra)" : lead
    }

    private static func formattedScore(_ score: Int) -> String {
        let f = NumberFormatter()
        f.locale = Locale(identifier: "en_US")
        f.numberStyle = .decimal
        f.usesGroupingSeparator = true
        f.groupingSeparator = ","
        f.groupingSize = 3
        return f.string(from: NSNumber(value: score)) ?? "\(score)"
    }

    var body: some View {
        VStack(alignment: .trailing, spacing: 7) {
            // 1. Live Incoming Party Game Ping / Invite Toast (1-click Join)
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
                    Spacer(minLength: 6)
                    Button("Join") {
                        store.acceptIncomingPing(ping)
                    }
                    .buttonStyle(ShiftPrimaryButtonStyle(palette: palette, compact: true))
                    Button("×") {
                        store.dismissIncomingPing()
                    }
                    .buttonStyle(ShiftMicroButtonStyle())
                    .font(ShiftTypography.mono(11, weight: .bold))
                    .foregroundStyle(palette.mutedText)
                    .padding(3)
                }
                .padding(.horizontal, 12)
                .padding(.vertical, 8)
                .frame(width: hudWidth)
                .modifier(HUDCardChrome(
                    palette: palette,
                    radius: cardRadius,
                    accentBorder: true,
                    surfaceOpacity: cardSurfaceOpacity,
                    contentOpacity: contentLegibilityOpacity
                ))
                .transition(chipTransition)
            }

            // 2. Live Ghost Delta & Daily Seed Chip (Auto-appears while playing)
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
                        Spacer(minLength: 8)
                        Text(store.formattedGhostDelta)
                            .font(ShiftTypography.mono(12, weight: .bold))
                            .foregroundStyle(s.deltaMs <= 0 ? palette.terminalGreen : palette.mutedRed)
                            .monospacedDigit()
                    }
                    HStack(spacing: 6) {
                        Text("vs \(s.rivalName)")
                            .font(ShiftTypography.mono(11))
                            .foregroundStyle(palette.secondaryText)
                            .lineLimit(1)
                        Text("·")
                            .foregroundStyle(palette.mutedText)
                        Text("Rank #\(s.dailyRank)")
                            .font(ShiftTypography.mono(11, weight: .semibold))
                            .foregroundStyle(palette.primaryText)
                            .monospacedDigit()
                        Spacer(minLength: 8)
                        Text("\(Self.formattedScore(s.score)) pts")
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
                            Spacer(minLength: 8)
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
                .padding(.vertical, 8.5)
                .frame(width: hudWidth)
                .modifier(HUDCardChrome(
                    palette: palette,
                    radius: cardRadius,
                    accentBorder: true,
                    surfaceOpacity: cardSurfaceOpacity,
                    contentOpacity: contentLegibilityOpacity
                ))
                .transition(chipTransition)
            }

            // 3. Squad Voice Chip (Unified Width + Clean Compact Count + Tactile Mute Pill)
            if showPartyChip {
                HStack(spacing: 8) {
                    Image(systemName: store.isMicMuted ? "mic.slash.fill" : "waveform")
                        .font(.system(size: 11.5, weight: .semibold))
                        .foregroundStyle(store.isMicMuted ? palette.mutedRed : palette.terminalGreen)
                        .frame(width: 14)
                    Text(compactPartyLabel)
                        .font(ShiftTypography.mono(11.5, weight: .semibold))
                        .foregroundStyle(palette.primaryText)
                        .lineLimit(1)
                    Spacer(minLength: 8)
                    Button(action: store.toggleMic) {
                        Text(store.isMicMuted ? "Unmute" : "Mute")
                            .font(ShiftTypography.mono(10.5, weight: .bold))
                            .foregroundStyle(store.isMicMuted ? palette.mutedRed : palette.terminalGreen)
                            .padding(.horizontal, 7)
                            .padding(.vertical, 2.5)
                            .background(
                                store.isMicMuted ? palette.mutedRed.opacity(0.14) : palette.terminalGreenFill,
                                in: .rect(cornerRadius: 5, style: .continuous)
                            )
                    }
                    .buttonStyle(ShiftMicroButtonStyle())
                }
                .padding(.horizontal, 12)
                .padding(.vertical, 7)
                .frame(width: hudWidth)
                .modifier(HUDCardChrome(
                    palette: palette,
                    radius: cardRadius,
                    accentBorder: false,
                    surfaceOpacity: cardSurfaceOpacity,
                    contentOpacity: contentLegibilityOpacity
                ))
                .transition(chipTransition)
            }

            // 4. Working Agent Progress Chip (Tabular Digits + Unified Width)
            if showAgentChip, let lead = store.leadWorkingAgent {
                VStack(alignment: .leading, spacing: 5) {
                    HStack(spacing: 6) {
                        Circle()
                            .fill(palette.terminalGreen)
                            .frame(width: 7, height: 7)
                        Text(lead.handle)
                            .font(ShiftTypography.mono(12, weight: .semibold))
                            .foregroundStyle(palette.primaryText)
                            .lineLimit(1)
                        Spacer(minLength: 8)
                        Text(lead.status == .working ? "\(Int(lead.progress * 100))%" : lead.status.label.uppercased())
                            .font(ShiftTypography.mono(11, weight: .semibold))
                            .foregroundStyle(palette.terminalGreen)
                            .monospacedDigit()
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
                .frame(width: hudWidth)
                .modifier(HUDCardChrome(
                    palette: palette,
                    radius: cardRadius,
                    accentBorder: false,
                    surfaceOpacity: cardSurfaceOpacity,
                    contentOpacity: contentLegibilityOpacity
                ))
                .transition(chipTransition)
            }

            // 5. Now Playing Music Chip (Unified Width)
            if let track = store.nowPlayingTrack, track.isPlaying {
                HStack(spacing: 8) {
                    Image(systemName: "music.note")
                        .font(.system(size: 11, weight: .bold))
                        .foregroundStyle(palette.terminalGreen)
                        .frame(width: 14)
                    Text(track.compactLabel)
                        .font(ShiftTypography.mono(11, weight: .medium))
                        .foregroundStyle(palette.primaryText)
                        .lineLimit(1)
                    Spacer(minLength: 8)
                    Button(action: store.toggleMusicPlayPause) {
                        Image(systemName: "pause.fill")
                            .font(.system(size: 10))
                            .foregroundStyle(palette.secondaryText)
                            .padding(3)
                    }
                    .buttonStyle(ShiftMicroButtonStyle())
                    Button(action: store.nextMusicTrack) {
                        Image(systemName: "forward.fill")
                            .font(.system(size: 10))
                            .foregroundStyle(palette.terminalGreen)
                            .padding(3)
                    }
                    .buttonStyle(ShiftMicroButtonStyle())
                }
                .padding(.horizontal, 12)
                .padding(.vertical, 7)
                .frame(width: hudWidth)
                .modifier(HUDCardChrome(
                    palette: palette,
                    radius: cardRadius,
                    accentBorder: false,
                    surfaceOpacity: cardSurfaceOpacity,
                    contentOpacity: contentLegibilityOpacity
                ))
                .transition(chipTransition)
            }

            // 6. Surface & Quick-Control Footer Chip (Unified Width + Aligned Right Controls)
            if showSurfaceChip {
                HStack(spacing: 8) {
                    Image(systemName: store.effectiveSurface.systemImage)
                        .font(.system(size: 11.5, weight: .semibold))
                        .foregroundStyle(palette.terminalGreen)
                        .frame(width: 14)
                    Text(store.effectiveSurface.shortName.uppercased())
                        .font(ShiftTypography.mono(11, weight: .bold))
                        .foregroundStyle(palette.primaryText)
                        .lineLimit(1)

                    Spacer(minLength: 6)

                    Button(action: store.toggleVoiceListening) {
                        Text(store.isVoiceListening ? "● PTT" : "Voice")
                            .font(ShiftTypography.mono(10.5, weight: .bold))
                            .foregroundStyle(palette.terminalGreen)
                            .padding(.horizontal, 6)
                            .padding(.vertical, 2.5)
                            .background(palette.terminalGreenFill, in: .rect(cornerRadius: 5, style: .continuous))
                    }
                    .buttonStyle(ShiftMicroButtonStyle())

                    Button(action: store.cycleActiveHUDOpacity) {
                        Text("\(Int(round(store.activeHUDOpacity * 100)))%")
                            .font(ShiftTypography.mono(10.5, weight: .semibold))
                            .foregroundStyle(palette.secondaryText)
                            .monospacedDigit()
                            .frame(width: 34)
                            .padding(.vertical, 2.5)
                            .background(palette.subtleFill, in: .rect(cornerRadius: 5, style: .continuous))
                    }
                    .buttonStyle(ShiftMicroButtonStyle())
                    .help("Cycle per-game HUD opacity (100% / 85% / 65%)")

                    Button(action: openOverlay) {
                        Text(store.activeShortcut.displayString)
                            .font(ShiftTypography.mono(10.5, weight: .semibold))
                            .foregroundStyle(palette.secondaryText)
                            .padding(.horizontal, 5)
                            .padding(.vertical, 2.5)
                    }
                    .buttonStyle(ShiftMicroButtonStyle())
                }
                .padding(.horizontal, 12)
                .padding(.vertical, 6.5)
                .frame(width: hudWidth)
                .modifier(HUDCardChrome(
                    palette: palette,
                    radius: cardRadius,
                    accentBorder: false,
                    surfaceOpacity: cardSurfaceOpacity,
                    contentOpacity: contentLegibilityOpacity
                ))
                .transition(chipTransition)
            }
        }
        .padding(8)
        .frame(maxWidth: .infinity, maxHeight: .infinity, alignment: .topTrailing)
        .animation(ShiftMotion.drawer(reduceMotion: reduceMotion), value: store.activeIncomingPing?.id)
        .animation(ShiftMotion.drawer(reduceMotion: reduceMotion), value: showGhostChip)
        .animation(ShiftMotion.drawer(reduceMotion: reduceMotion), value: showPartyChip)
        .animation(ShiftMotion.drawer(reduceMotion: reduceMotion), value: showAgentChip)
        .animation(.easeOut(duration: 0.14), value: effectiveOpacity)
        .onHover { isHovered = $0 }
        .preferredColorScheme(store.appearance.colorScheme)
    }

    private func openOverlay() {
        store.onToggleOverlay?()
    }
}

private struct HUDCardChrome: ViewModifier {
    let palette: ShiftPalette
    let radius: CGFloat
    let accentBorder: Bool
    let surfaceOpacity: Double
    let contentOpacity: Double

    func body(content: Content) -> some View {
        content
            .opacity(contentOpacity)
            .background(
                palette.panelBackground.opacity(surfaceOpacity),
                in: RoundedRectangle(cornerRadius: radius, style: .continuous)
            )
            .overlay {
                RoundedRectangle(cornerRadius: radius, style: .continuous)
                    .strokeBorder(
                        (accentBorder ? palette.terminalGreenBorder : palette.panelBorder)
                            .opacity(min(1.0, surfaceOpacity + 0.12)),
                        lineWidth: 1
                    )
            }
    }
}

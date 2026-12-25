import SwiftUI

/// Floating Live-Ops & Daily Seed Ghosts side panel over Play.
/// Features clean Tuning vs Ghosts tabs, AI Patch Approval Gate, and a sticky bottom dock.
struct LiveOpsPanelView: View {
    enum LiveTab: String, CaseIterable, Identifiable {
        case tuning = "Live Sliders"
        case ghosts = "Daily Ghosts"

        var id: String { rawValue }
    }

    let store: ShiftStore
    var onClose: (() -> Void)? = nil

    @State private var selectedTab: LiveTab = .tuning
    @State private var dragOffsetX: CGFloat = 0
    @Namespace private var liveTabNamespace
    @Environment(\.accessibilityReduceMotion) private var reduceMotion

    private var palette: ShiftPalette { store.palette }
    private var session: LiveGameSession { store.activeLiveSession }

    var body: some View {
        VStack(spacing: 0) {
            // Drawer Header
            HStack(spacing: 10) {
                ZStack {
                    Circle()
                        .fill(session.isConnectedLive ? palette.terminalGreenFill : palette.subtleFill)
                        .frame(width: 28, height: 28)
                    Circle()
                        .fill(session.isConnectedLive ? palette.terminalGreen : palette.mutedText)
                        .frame(width: 8, height: 8)
                }

                VStack(alignment: .leading, spacing: 2) {
                    Text(session.title)
                        .font(.system(size: 14, weight: .bold))
                        .foregroundStyle(palette.primaryText)
                        .lineLimit(1)
                    Text("Seed #\(session.seed) · Rank #\(session.dailyRank) · \(store.formattedGhostDelta)")
                        .font(ShiftTypography.mono(10.5))
                        .foregroundStyle(palette.secondaryText)
                        .lineLimit(1)
                }
                Spacer()
                if let onClose {
                    Button(action: onClose) {
                        Image(systemName: "xmark")
                            .font(.system(size: 10.5, weight: .bold))
                            .foregroundStyle(palette.secondaryText)
                            .frame(width: 26, height: 26)
                            .background(palette.elevatedControlFill, in: .circle)
                    }
                    .buttonStyle(.plain)
                    .help("Hide Live-Ops (Tab)")
                }
            }
            .padding(.horizontal, 16)
            .padding(.vertical, 12)
            .background(palette.footerBackground)

            Rectangle().fill(palette.divider).frame(height: 1)

            // Live Run Telemetry Strip + Segmented Switcher
            VStack(spacing: 10) {
                HStack(spacing: 7) {
                    statBox("SCORE", value: "\(session.score)")
                    statBox("TIME", value: String(format: "%.1fs", Double(session.elapsedMs) / 1000.0))
                    statBox("DELTA", value: store.formattedGhostDelta, highlight: session.deltaMs <= 0)
                }

                if session.checkpoint != nil || session.speedKmh != nil {
                    HStack(spacing: 7) {
                        if let cp = session.checkpoint, !cp.isEmpty {
                            statBox("CHECKPOINT", value: cp)
                        }
                        if let spd = session.speedKmh, spd > 0 {
                            statBox("SPEED", value: "\(Int(spd.rounded())) km/h", highlight: true)
                        }
                    }
                }

                HStack(spacing: 3) {
                    ForEach(LiveTab.allCases) { tab in
                        let active = selectedTab == tab
                        Button {
                            withAnimation(ShiftMotion.segment(reduceMotion: reduceMotion)) { selectedTab = tab }
                        } label: {
                            Text(tab.rawValue)
                                .font(ShiftTypography.mono(10.5, weight: active ? .bold : .medium))
                                .foregroundStyle(active ? palette.terminalGreen : palette.secondaryText)
                                .frame(maxWidth: .infinity)
                                .padding(.vertical, 5.5)
                                .background {
                                    if active {
                                        RoundedRectangle(cornerRadius: 6)
                                            .fill(palette.elevatedControlFill)
                                            .overlay {
                                                RoundedRectangle(cornerRadius: 6)
                                                    .strokeBorder(palette.terminalGreenBorder, lineWidth: 0.9)
                                            }
                                            .matchedGeometryEffect(id: "liveops-tab-pill", in: liveTabNamespace)
                                    }
                                }
                        }
                        .buttonStyle(.plain)
                    }
                }
                .padding(3)
                .background(palette.subtleFill, in: .rect(cornerRadius: 8))
                .overlay {
                    RoundedRectangle(cornerRadius: 8).strokeBorder(palette.cardBorder, lineWidth: 1)
                }
            }
            .padding(.horizontal, 16)
            .padding(.top, 12)
            .padding(.bottom, 10)

            ScrollView {
                VStack(alignment: .leading, spacing: 12) {
                    // Pending AI Patch Gate (always floats to top)
                    if let pending = store.pendingLiveOpsPatches.first {
                        VStack(alignment: .leading, spacing: 8) {
                            HStack {
                                Text("[! AI LIVE-OPS PATCH]")
                                    .font(ShiftTypography.mono(10, weight: .bold))
                                    .foregroundStyle(palette.terminalGreen)
                                Spacer()
                                Text(pending.proposedBy)
                                    .font(ShiftTypography.mono(10))
                                    .foregroundStyle(palette.secondaryText)
                                    .lineLimit(1)
                            }
                            Text(pending.reason)
                                .font(.system(size: 12))
                                .foregroundStyle(palette.primaryText)
                            HStack(spacing: 8) {
                                Button("Approve & Push") { store.approveLiveOpsPatch(pending.id) }
                                    .buttonStyle(ShiftPrimaryButtonStyle(palette: palette, compact: true))
                                Button("Deny") { store.denyLiveOpsPatch(pending.id) }
                                    .buttonStyle(ShiftSecondaryButtonStyle(palette: palette, compact: true))
                            }
                        }
                        .padding(11)
                        .background(palette.terminalGreenFill, in: .rect(cornerRadius: 10))
                        .overlay {
                            RoundedRectangle(cornerRadius: 10).strokeBorder(palette.terminalGreenBorder, lineWidth: 1)
                        }
                    }

                    if selectedTab == .tuning {
                        HStack {
                            Text("REAL-TIME PARAMETERS (v\(store.liveParamsVersion))")
                                .font(ShiftTypography.mono(9.5, weight: .bold))
                                .tracking(0.8)
                                .foregroundStyle(palette.mutedText)
                            Spacer()
                            Button("Reset Defaults", action: store.resetLiveTunablesToDefault)
                                .buttonStyle(.plain)
                                .font(ShiftTypography.mono(10, weight: .semibold))
                                .foregroundStyle(palette.secondaryText)
                        }

                        ForEach(session.tunables) { param in
                            VStack(alignment: .leading, spacing: 5) {
                                HStack {
                                    Text(param.label)
                                        .font(.system(size: 12.5, weight: .semibold))
                                        .foregroundStyle(palette.primaryText)
                                    Spacer()
                                    Text("\(String(format: param.step >= 1 ? "%.0f" : "%.2f", param.value))\(param.unit ?? "")")
                                        .font(ShiftTypography.mono(12, weight: .bold))
                                        .foregroundStyle(palette.terminalGreen)
                                        .monospacedDigit()
                                }
                                Slider(
                                    value: Binding(
                                        get: { param.value },
                                        set: { store.updateLiveParam(key: param.key, value: $0, source: "Slider") }
                                    ),
                                    in: param.minValue...param.maxValue,
                                    step: param.step
                                )
                                .tint(palette.terminalGreen)
                            }
                            .padding(11)
                            .background(palette.cardFill, in: .rect(cornerRadius: 10))
                            .overlay {
                                RoundedRectangle(cornerRadius: 10).strokeBorder(palette.cardBorder, lineWidth: 1)
                            }
                        }
                    } else {
                        HStack {
                            Text("DAILY SEED LEADERBOARD")
                                .font(ShiftTypography.mono(9.5, weight: .bold))
                                .tracking(0.8)
                                .foregroundStyle(palette.mutedText)
                            Spacer()
                            Button("Share Seed on X ↗") { store.shareChallengeOnX() }
                                .buttonStyle(.plain)
                                .font(ShiftTypography.mono(10, weight: .semibold))
                                .foregroundStyle(palette.terminalGreen)
                        }

                        ForEach(Array(store.ghostRuns.prefix(6).enumerated()), id: \.element.id) { idx, run in
                            HStack(spacing: 9) {
                                Text("#\(idx + 1)")
                                    .font(ShiftTypography.mono(11.5, weight: .bold))
                                    .foregroundStyle(idx == 0 ? palette.terminalGreen : palette.secondaryText)
                                    .frame(width: 24, alignment: .leading)
                                VStack(alignment: .leading, spacing: 1.5) {
                                    Text(run.playerName)
                                        .font(.system(size: 12.5, weight: .semibold))
                                        .foregroundStyle(palette.primaryText)
                                        .lineLimit(1)
                                    Text(String(format: "%.2fs · Seed #%@", Double(run.elapsedMs) / 1000.0, run.seed))
                                        .font(ShiftTypography.mono(10))
                                        .foregroundStyle(palette.mutedText)
                                }
                                Spacer()
                                Text("\(run.score)")
                                    .font(ShiftTypography.mono(12.5, weight: .bold))
                                    .foregroundStyle(palette.primaryText)
                                    .monospacedDigit()
                                Button("Race") {
                                    store.launchLocalDemoGame(seed: run.seed, rival: run.playerName)
                                }
                                .buttonStyle(ShiftSecondaryButtonStyle(palette: palette, compact: true))
                            }
                            .padding(10)
                            .background(palette.cardFill, in: .rect(cornerRadius: 10))
                            .overlay {
                                RoundedRectangle(cornerRadius: 10).strokeBorder(palette.cardBorder, lineWidth: 1)
                            }
                        }
                    }
                }
                .padding(.horizontal, 16)
                .padding(.bottom, 14)
            }
            .scrollIndicators(.hidden)

            Rectangle().fill(palette.divider).frame(height: 1)

            // Sticky Translucent Bottom Dock
            HStack(spacing: 8) {
                Button {
                    store.launchLocalDemoGame()
                } label: {
                    HStack(spacing: 5) {
                        Image(systemName: "play.fill").font(.system(size: 10, weight: .bold))
                        Text("Play Live Demo")
                    }
                    .frame(maxWidth: .infinity)
                }
                .buttonStyle(ShiftPrimaryButtonStyle(palette: palette))

                Button("AI Patch [!]") {
                    store.simulateAIDirectorProposal()
                }
                .buttonStyle(ShiftSecondaryButtonStyle(palette: palette))
            }
            .padding(.horizontal, 16)
            .padding(.vertical, 11)
            .background {
                ZStack {
                    Rectangle().fill(.ultraThinMaterial)
                    palette.footerBackground.opacity(0.84)
                }
            }
            .overlay(alignment: .top) {
                Rectangle().fill(Color.white.opacity(palette.isDark ? 0.08 : 0.35)).frame(height: 0.75)
            }
        }
        .background {
            ZStack {
                Rectangle().fill(.ultraThinMaterial)
                palette.inspectorBackground.opacity(palette.isDark ? 0.88 : 0.92)
            }
        }
        .clipShape(.rect(cornerRadius: 14))
        .overlay {
            RoundedRectangle(cornerRadius: 14)
                .strokeBorder(Color.white.opacity(palette.isDark ? 0.14 : 0.35), lineWidth: 1)
        }
        .shadow(color: .black.opacity(palette.isDark ? 0.56 : 0.22), radius: 28, x: -10, y: 10)
        .offset(x: dragOffsetX)
        .gesture(
            DragGesture(minimumDistance: 12)
                .onChanged { value in
                    let dx = value.translation.width
                    if dx >= 0 {
                        dragOffsetX = dx
                    } else {
                        dragOffsetX = -ShiftMotion.rubberBand(-dx, dimension: 240, constant: 0.35)
                    }
                }
                .onEnded { value in
                    if let onClose, (value.translation.width > 96 || value.predictedEndTranslation.width > 160) {
                        onClose()
                        dragOffsetX = 0
                    } else {
                        withAnimation(ShiftMotion.drawer(reduceMotion: reduceMotion)) {
                            dragOffsetX = 0
                        }
                    }
                }
        )
    }

    private func statBox(_ title: String, value: String, highlight: Bool = false) -> some View {
        VStack(alignment: .leading, spacing: 2.5) {
            Text(title)
                .font(ShiftTypography.mono(9, weight: .semibold))
                .tracking(0.6)
                .foregroundStyle(palette.mutedText)
            Text(value)
                .font(ShiftTypography.mono(13.5, weight: .bold))
                .foregroundStyle(highlight ? palette.terminalGreen : palette.primaryText)
                .monospacedDigit()
                .lineLimit(1)
        }
        .padding(9)
        .frame(maxWidth: .infinity, alignment: .leading)
        .background(palette.cardFill, in: .rect(cornerRadius: 9))
        .overlay {
            RoundedRectangle(cornerRadius: 9)
                .strokeBorder(highlight ? palette.terminalGreenBorder : palette.cardBorder, lineWidth: 1)
        }
    }
}

import AppKit
import SwiftUI

/// Context-Aware Menubar Popover:
/// Surfaces ONE smart hero card at the top based on what's most urgent right now:
///   1. Pending [!] Approval (Live-Ops Patch / Mesh Relay / Agent)
///   2. Active Live Game on the local bridge (Ghost Delta + Quick Gravity slider)
///   3. #1 For You Visual Game Cover Card (1-click Play + Voice PTT)
struct MenuBarPopoverView: View {
    let store: ShiftStore
    @State private var showingShortcutPopover = false
    @State private var showingThemePopover = false

    private var palette: ShiftPalette { store.palette }

    private var compactPartyLabel: String {
        let humans = store.friends.filter(\.inParty).map { $0.name.split(separator: " ").first.map(String.init) ?? $0.name }
        let partyAgents = store.agents.filter(\.inParty).map(\.handle)
        let total = humans.count + partyAgents.count
        guard total > 0 else { return "Solo Session" }
        let lead = Array((humans + partyAgents).prefix(2)).joined(separator: " · ")
        let extra = total - min(2, total)
        return extra > 0 ? "\(lead) +\(extra)" : lead
    }

    var body: some View {
        VStack(alignment: .leading, spacing: 12) {
            // 1. Compact Header (MacBook Caps Lock keycap + phosphor green LED)
            HStack(spacing: 10) {
                ZStack(alignment: .topLeading) {
                    Image(systemName: "capslock.fill")
                        .font(.system(size: 13.5, weight: .semibold))
                        .foregroundStyle(palette.primaryText)
                        .frame(width: 32, height: 32)
                        .background(palette.elevatedControlFill, in: .rect(cornerRadius: 8))
                        .overlay {
                            RoundedRectangle(cornerRadius: 8)
                                .strokeBorder(palette.terminalGreenBorder, lineWidth: 1)
                        }

                    Circle()
                        .fill(palette.terminalGreen)
                        .frame(width: 5.5, height: 5.5)
                        .shadow(color: palette.terminalGreen.opacity(0.8), radius: 3)
                        .padding(4.5)
                }

                VStack(alignment: .leading, spacing: 1.5) {
                    HStack(spacing: 6) {
                        Text("CAPSLOCK · \(store.effectiveSurface.shortName)")
                            .font(ShiftTypography.mono(13, weight: .bold))
                            .tracking(0.3)
                            .foregroundStyle(palette.primaryText)
                        if store.isLocalDaemonOnline {
                            Text(":\(String(store.daemonPort))")
                                .font(ShiftTypography.mono(9.5, weight: .bold))
                                .foregroundStyle(palette.terminalGreen)
                                .padding(.horizontal, 5)
                                .padding(.vertical, 1.5)
                                .background(palette.terminalGreenFill, in: .rect(cornerRadius: 4))
                        }
                    }
                    Text("Tracking \(store.frontmostAppName)")
                        .font(ShiftTypography.mono(11))
                        .foregroundStyle(palette.secondaryText)
                }

                Spacer()

                Button(store.activeShortcut.displayString, action: openOverlay)
                    .buttonStyle(ShiftPrimaryButtonStyle(palette: palette, compact: true))
            }

            // 2. ONE Context-Aware Smart Hero Card
            if let pendingPatch = store.pendingLiveOpsPatches.first {
                approvalCard(
                    tag: "LIVE-OPS PATCH",
                    title: pendingPatch.proposedBy,
                    body: pendingPatch.reason,
                    primaryLabel: "Approve & Push",
                    onApprove: { store.approveLiveOpsPatch(pendingPatch.id) },
                    onSecondary: { store.denyLiveOpsPatch(pendingPatch.id) },
                    secondaryLabel: "Deny"
                )
            } else if let pendingRelay = store.relayEvents.first(where: { $0.status == .awaitingApproval }) {
                approvalCard(
                    tag: "MESH RELAY",
                    title: "\(pendingRelay.fromHandle) → \(pendingRelay.toHandle)",
                    body: pendingRelay.message,
                    primaryLabel: "Approve Relay",
                    onApprove: { store.approveRelayEvent(pendingRelay.id) },
                    onSecondary: {
                        store.selectedTab = .squad
                        openOverlay()
                    },
                    secondaryLabel: "Inspect"
                )
            } else if let pendingAgent = store.agents.first(where: { $0.status == .awaitingApproval }) {
                approvalCard(
                    tag: pendingAgent.surface.shortName.uppercased(),
                    title: "\(pendingAgent.handle) awaits approval",
                    body: pendingAgent.currentTask,
                    primaryLabel: "Approve & Deploy",
                    onApprove: { store.approveAgent(pendingAgent.id) },
                    onSecondary: {
                        store.selectedTab = .squad
                        openOverlay()
                    },
                    secondaryLabel: "Inspect"
                )
            } else if store.activeLiveSession.isConnectedLive {
                // Live Game Telemetry & Quick Gravity Nudge
                let s = store.activeLiveSession
                VStack(alignment: .leading, spacing: 8) {
                    HStack {
                        HStack(spacing: 6) {
                            Circle().fill(palette.terminalGreen).frame(width: 7, height: 7)
                            Text(s.title)
                                .font(.system(size: 13.5, weight: .semibold))
                                .foregroundStyle(palette.primaryText)
                        }
                        Spacer()
                        Text(store.formattedGhostDelta)
                            .font(ShiftTypography.mono(12.5, weight: .bold))
                            .foregroundStyle(s.deltaMs <= 0 ? palette.terminalGreen : palette.mutedRed)
                    }
                    Text("Rank #\(s.dailyRank) · \(s.score) pts · vs \(s.rivalName)")
                        .font(ShiftTypography.mono(11.5))
                        .foregroundStyle(palette.secondaryText)
                    if let grav = s.tunables.first(where: { $0.key == "gravity" }) {
                        HStack(spacing: 8) {
                            Text("Gravity \(String(format: "%.2fg", grav.value))")
                                .font(ShiftTypography.mono(11))
                                .foregroundStyle(palette.secondaryText)
                            Slider(
                                value: Binding(
                                    get: { grav.value },
                                    set: { store.updateLiveParam(key: "gravity", value: $0, source: "Menubar") }
                                ),
                                in: grav.minValue...grav.maxValue,
                                step: grav.step
                            )
                            .tint(palette.terminalGreen)
                        }
                    }
                }
                .padding(12)
                .background(palette.terminalGreenFill, in: .rect(cornerRadius: 11))
                .overlay {
                    RoundedRectangle(cornerRadius: 11).strokeBorder(palette.terminalGreenBorder, lineWidth: 1)
                }
            } else if let topPick = store.recommendedWorlds.first {
                // #1 For You Visual Cover Card
                ZStack(alignment: .bottomLeading) {
                    WorldArtworkBannerView(
                        style: topPick.artworkStyle,
                        palette: palette,
                        artworkName: topPick.artworkName,
                        localImagePath: topPick.localImagePath,
                        remoteImageURL: topPick.remoteImageURL,
                        pageURLForOG: topPick.pageURLForOG
                    )
                    .frame(height: 118)

                    VStack(alignment: .leading, spacing: 6) {
                        HStack {
                            Text("#1 FOR YOU · \(topPick.matchPercent)%")
                                .font(ShiftTypography.mono(9.5, weight: .bold))
                                .foregroundStyle(palette.terminalGreenInk)
                                .padding(.horizontal, 6.5)
                                .padding(.vertical, 2.5)
                                .background(palette.terminalGreen, in: .rect(cornerRadius: 4))
                            Spacer()
                            Text("~\(topPick.sessionMinutes)m")
                                .font(ShiftTypography.mono(10, weight: .semibold))
                                .foregroundStyle(.white)
                                .padding(.horizontal, 6)
                                .padding(.vertical, 2)
                                .background(.black.opacity(0.6), in: .rect(cornerRadius: 4))
                        }

                        Spacer()

                        HStack(alignment: .bottom) {
                            VStack(alignment: .leading, spacing: 1.5) {
                                Text(topPick.title)
                                    .font(.system(size: 14.5, weight: .bold))
                                    .foregroundStyle(.white)
                                    .lineLimit(1)
                                Text(topPick.primaryReason)
                                    .font(ShiftTypography.mono(10.5))
                                    .foregroundStyle(.white.opacity(0.84))
                                    .lineLimit(1)
                            }
                            Spacer()
                            Button("▶ Play") {
                                store.launchRecommendation(topPick)
                            }
                            .buttonStyle(ShiftPrimaryButtonStyle(palette: palette, compact: true))
                        }
                    }
                    .padding(10)
                }
                .frame(height: 118)
                .clipShape(.rect(cornerRadius: 11))
                .overlay {
                    RoundedRectangle(cornerRadius: 11).strokeBorder(palette.cardBorder, lineWidth: 1)
                }
            }

            // 3. Compact Party & Voice Bar
            HStack(spacing: 8) {
                Image(systemName: store.isMicMuted ? "mic.slash.fill" : "waveform")
                    .font(.system(size: 13, weight: .semibold))
                    .foregroundStyle(store.isMicMuted ? palette.mutedRed : palette.terminalGreen)
                VStack(alignment: .leading, spacing: 1) {
                    Text("Squad Voice")
                        .font(.system(size: 12.5, weight: .semibold))
                        .foregroundStyle(palette.primaryText)
                    Text(compactPartyLabel)
                        .font(ShiftTypography.mono(11))
                        .foregroundStyle(palette.secondaryText)
                        .lineLimit(1)
                }
                Spacer()
                Button(store.isVoiceListening ? "Stop PTT" : "Voice", action: store.toggleVoiceListening)
                    .buttonStyle(ShiftPrimaryButtonStyle(palette: palette, compact: true))
                Button(store.isMicMuted ? "Unmute" : "Mute", action: store.toggleMic)
                    .buttonStyle(ShiftSecondaryButtonStyle(palette: palette, compact: true))
            }
            .padding(10)
            .background(palette.cardFill, in: .rect(cornerRadius: 10, style: .continuous))
            .overlay {
                RoundedRectangle(cornerRadius: 10, style: .continuous).strokeBorder(palette.cardBorder, lineWidth: 1)
            }

            // 3b. Live Music Bar (Spotify / Apple Music — auto-appears only when running)
            if let track = store.nowPlayingTrack {
                HStack(spacing: 8) {
                    Image(systemName: track.isPlaying ? "music.note" : "pause.circle")
                        .font(.system(size: 12, weight: .bold))
                        .foregroundStyle(palette.terminalGreen)
                    VStack(alignment: .leading, spacing: 1) {
                        Text(track.title)
                            .font(.system(size: 12, weight: .semibold))
                            .foregroundStyle(palette.primaryText)
                            .lineLimit(1)
                        Text("\(track.appName)\(track.artist.isEmpty ? "" : " · \(track.artist)")")
                            .font(ShiftTypography.mono(10))
                            .foregroundStyle(palette.secondaryText)
                            .lineLimit(1)
                    }
                    Spacer()
                    Button(action: store.previousMusicTrack) {
                        Image(systemName: "backward.fill").font(.system(size: 10))
                    }
                    .buttonStyle(ShiftSecondaryButtonStyle(palette: palette, compact: true))
                    Button(action: store.toggleMusicPlayPause) {
                        Image(systemName: track.isPlaying ? "pause.fill" : "play.fill").font(.system(size: 10))
                    }
                    .buttonStyle(ShiftPrimaryButtonStyle(palette: palette, compact: true))
                    Button(action: store.nextMusicTrack) {
                        Image(systemName: "forward.fill").font(.system(size: 10))
                    }
                    .buttonStyle(ShiftSecondaryButtonStyle(palette: palette, compact: true))
                }
                .padding(9)
                .background(palette.cardFill, in: .rect(cornerRadius: 10))
                .overlay {
                    RoundedRectangle(cornerRadius: 10).strokeBorder(palette.cardBorder, lineWidth: 1)
                }
            }

            // 3c. Quick CoreAudio Output / Mic Switcher + OBS Save Replay
            HStack(spacing: 6) {
                Menu {
                    ForEach(store.audioOutputDevices) { dev in
                        Button {
                            store.selectAudioOutput(uid: dev.uid)
                        } label: {
                            HStack {
                                Text(dev.name)
                                if dev.uid == store.activeAudioOutputUID {
                                    Image(systemName: "checkmark")
                                }
                            }
                        }
                    }
                } label: {
                    HStack(spacing: 5) {
                        Image(systemName: "headphones").font(.system(size: 10, weight: .semibold))
                        Text(store.audioDeviceName(forUID: store.activeAudioOutputUID) ?? "Output")
                            .font(ShiftTypography.mono(10.5, weight: .medium))
                            .lineLimit(1)
                        Spacer(minLength: 2)
                    }
                    .foregroundStyle(palette.primaryText)
                }
                .menuStyle(.borderlessButton)
                .padding(.horizontal, 8)
                .padding(.vertical, 5.5)
                .frame(maxWidth: .infinity, alignment: .leading)
                .background(palette.elevatedControlFill, in: .rect(cornerRadius: 7, style: .continuous))
                .overlay {
                    RoundedRectangle(cornerRadius: 7, style: .continuous)
                        .strokeBorder(palette.elevatedControlBorder, lineWidth: 1)
                }

                Menu {
                    ForEach(store.audioInputDevices) { dev in
                        Button {
                            store.selectAudioInput(uid: dev.uid)
                        } label: {
                            HStack {
                                Text(dev.name)
                                if dev.uid == store.activeAudioInputUID {
                                    Image(systemName: "checkmark")
                                }
                            }
                        }
                    }
                } label: {
                    HStack(spacing: 5) {
                        Image(systemName: "mic").font(.system(size: 10, weight: .semibold))
                        Text(store.audioDeviceName(forUID: store.activeAudioInputUID) ?? "Mic")
                            .font(ShiftTypography.mono(10.5, weight: .medium))
                            .lineLimit(1)
                        Spacer(minLength: 2)
                    }
                    .foregroundStyle(palette.primaryText)
                }
                .menuStyle(.borderlessButton)
                .padding(.horizontal, 8)
                .padding(.vertical, 5.5)
                .frame(maxWidth: .infinity, alignment: .leading)
                .background(palette.elevatedControlFill, in: .rect(cornerRadius: 7, style: .continuous))
                .overlay {
                    RoundedRectangle(cornerRadius: 7, style: .continuous)
                        .strokeBorder(palette.elevatedControlBorder, lineWidth: 1)
                }

                Button("Clip") {
                    if store.clipsEnabled {
                        store.saveClip()
                    } else {
                        store.triggerOBSReplaySave()
                    }
                }
                .buttonStyle(ShiftSecondaryButtonStyle(palette: palette, compact: true))
                .help(store.clipsEnabled ? store.clipStatusText : "Save OBS Replay Buffer (:4455)")
            }

            // 4. Compact Working Agents (only shown when agents are actively working)
            let workingAgents = store.agents.filter { $0.status == .working }
            if !workingAgents.isEmpty {
                VStack(alignment: .leading, spacing: 6) {
                    ForEach(workingAgents.prefix(2)) { agent in
                        VStack(alignment: .leading, spacing: 6) {
                            HStack {
                                Circle().fill(palette.terminalGreen).frame(width: 6, height: 6)
                                Text(agent.handle)
                                    .font(ShiftTypography.mono(12, weight: .semibold))
                                    .foregroundStyle(palette.primaryText)
                                Spacer()
                                Text("\(Int(agent.progress * 100))%")
                                    .font(ShiftTypography.mono(11, weight: .semibold))
                                    .foregroundStyle(palette.terminalGreen)
                                    .monospacedDigit()
                            }
                            ShiftProgressBar(value: agent.progress, palette: palette)
                        }
                        .padding(10)
                        .background(palette.cardFill, in: .rect(cornerRadius: 10, style: .continuous))
                        .overlay {
                            RoundedRectangle(cornerRadius: 10, style: .continuous)
                                .strokeBorder(palette.cardBorder, lineWidth: 1)
                        }
                    }
                }
            }

            // 5. Quick Jump Friends (Compact 2-row list)
            VStack(alignment: .leading, spacing: 6) {
                HStack {
                    Text("SQUAD LIVE")
                        .font(ShiftTypography.mono(10.5, weight: .semibold))
                        .tracking(0.8)
                        .foregroundStyle(palette.mutedText)
                    Spacer()
                    Button("All →") {
                        store.selectedTab = .squad
                        openOverlay()
                    }
                    .buttonStyle(ShiftMicroButtonStyle())
                    .font(ShiftTypography.mono(10.5, weight: .semibold))
                    .foregroundStyle(palette.terminalGreen)
                }

                ForEach(store.friends.prefix(2)) { friend in
                    HStack(spacing: 9) {
                        Text(friend.initials)
                            .font(ShiftTypography.mono(11, weight: .bold))
                            .foregroundStyle(palette.avatarText)
                            .frame(width: 26, height: 26)
                            .background(palette.avatarFill, in: .circle)
                        VStack(alignment: .leading, spacing: 1) {
                            Text(friend.name)
                                .font(.system(size: 12.5, weight: .semibold))
                                .foregroundStyle(palette.primaryText)
                            Text("\(friend.surface.shortName) · \(friend.activity)")
                                .font(.system(size: 11.5))
                                .foregroundStyle(palette.secondaryText)
                                .lineLimit(1)
                        }
                        Spacer()
                        Button("Join") {
                            store.joinFriend(friend.id)
                        }
                        .buttonStyle(ShiftSecondaryButtonStyle(palette: palette, compact: true))
                    }
                }
            }

            Rectangle().fill(palette.divider).frame(height: 1)

            // 6. Clean Footer
            HStack(spacing: 10) {
                Toggle("Auto HUD", isOn: autoHUDBinding)
                    .toggleStyle(.switch)
                    .controlSize(.mini)
                    .tint(palette.terminalGreen)
                    .font(.system(size: 12, weight: .medium))
                    .foregroundStyle(palette.primaryText)

                Spacer()

                Button {
                    showingShortcutPopover.toggle()
                } label: {
                    Text(store.activeShortcut.displayString)
                        .font(ShiftTypography.mono(11, weight: .medium))
                        .foregroundStyle(palette.secondaryText)
                }
                .buttonStyle(ShiftMicroButtonStyle())
                .popover(isPresented: $showingShortcutPopover, arrowEdge: .top) {
                    ShortcutRecorderView(store: store) {
                        showingShortcutPopover = false
                    }
                }

                Button {
                    showingThemePopover.toggle()
                } label: {
                    HStack(spacing: 4) {
                        Circle().fill(palette.terminalGreen).frame(width: 7, height: 7)
                        Text("Theme")
                            .font(.system(size: 11.5, weight: .medium))
                    }
                    .foregroundStyle(palette.secondaryText)
                }
                .buttonStyle(ShiftMicroButtonStyle())
                .popover(isPresented: $showingThemePopover, arrowEdge: .top) {
                    ThemePickerView(store: store) {
                        showingThemePopover = false
                    }
                }

                Button("Quit", action: quitApp)
                    .buttonStyle(ShiftMicroButtonStyle())
                    .font(.system(size: 12, weight: .medium))
                    .foregroundStyle(palette.secondaryText)
            }
        }
        .padding(14)
        .frame(width: 365)
        .background(palette.panelBackground)
        .preferredColorScheme(store.appearance.colorScheme)
    }

    private func approvalCard(
        tag: String,
        title: String,
        body: String,
        primaryLabel: String,
        onApprove: @escaping () -> Void,
        onSecondary: @escaping () -> Void,
        secondaryLabel: String
    ) -> some View {
        VStack(alignment: .leading, spacing: 8) {
            HStack {
                HStack(spacing: 5) {
                    Text("[!]")
                        .font(ShiftTypography.mono(11.5, weight: .bold))
                        .foregroundStyle(palette.terminalGreen)
                    Text(title)
                        .font(.system(size: 12.5, weight: .semibold))
                        .foregroundStyle(palette.primaryText)
                        .lineLimit(1)
                }
                Spacer()
                Text(tag)
                    .font(ShiftTypography.mono(9.5, weight: .bold))
                    .foregroundStyle(palette.terminalGreen)
            }
            Text(body)
                .font(.system(size: 12))
                .foregroundStyle(palette.secondaryText)
                .lineLimit(2)
            HStack(spacing: 8) {
                Button(primaryLabel, action: onApprove)
                    .buttonStyle(ShiftPrimaryButtonStyle(palette: palette, compact: true))
                Button(secondaryLabel, action: onSecondary)
                    .buttonStyle(ShiftSecondaryButtonStyle(palette: palette, compact: true))
            }
        }
        .padding(12)
        .background(palette.terminalGreenFill, in: .rect(cornerRadius: 11, style: .continuous))
        .overlay {
            RoundedRectangle(cornerRadius: 11, style: .continuous).strokeBorder(palette.terminalGreenBorder, lineWidth: 1)
        }
    }

    private var autoHUDBinding: Binding<Bool> {
        Binding(
            get: { store.hudPins.autoMode },
            set: { enabled in
                store.hudPins.autoMode = enabled
                store.onHUDSettingsChanged?()
            }
        )
    }

    private func openOverlay() {
        store.onToggleOverlay?()
    }

    private func quitApp() {
        NSApp.terminate(nil)
    }
}

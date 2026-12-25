import SwiftUI

/// Unified Squad space merging Friends, Federated Friend Agents, Your Multi-Vendor Agents,
/// Async Ghost Challenges, and the Live Cross-Vendor Relay Bus in one calm 2-column layout.
struct SquadPanelView: View {
    enum RightPaneMode: String, CaseIterable, Identifiable {
        case squadChat = "Squad Chat"
        case meshRelays = "AI Mesh"
        var id: String { rawValue }
    }

    let store: ShiftStore

    @State private var rightPaneMode: RightPaneMode = .squadChat
    @State private var chatInput = ""
    @State private var showingRelayPopover = false
    @State private var relayRoomInput = ""
    @State private var relayURLInput = ""
    @State private var pasteRoomLinkInput = ""
    @State private var fromAgentID = "kai_grok"
    @State private var toAgentID = "claude_duet"
    @State private var messageText = ""
    @State private var hoveredID: String?
    @State private var showingSocialConnect = false

    private var palette: ShiftPalette { store.palette }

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
        VStack(spacing: 0) {
            // Top Active Party Bar (Humans + Agents + Live clay.now VoiceRoomDO Opus Audio)
            HStack(spacing: 10) {
                HStack(spacing: 8) {
                    Image(systemName: store.isMicMuted ? "mic.slash.fill" : (store.isVoiceRoomJoined ? "waveform.circle.fill" : "waveform"))
                        .font(.system(size: 15, weight: .semibold))
                        .foregroundStyle(store.isMicMuted ? palette.mutedRed : palette.terminalGreen)
                    VStack(alignment: .leading, spacing: 1) {
                        HStack(spacing: 6) {
                            Text(store.isVoiceRoomJoined ? "Voice Live · \(max(1, store.voicePeers.count)) in room" : "Active Party · \(store.activeMeshVendorCount) AI vendors")
                                .font(.system(size: 13.5, weight: .semibold))
                                .foregroundStyle(palette.primaryText)
                            if store.isVoiceRoomJoined {
                                Text(store.isLocalVoiceSpeaking ? "SPEAKING ●" : "OPUS 28K")
                                    .font(ShiftTypography.mono(9, weight: .bold))
                                    .foregroundStyle(store.isLocalVoiceSpeaking ? palette.terminalGreenInk : palette.terminalGreen)
                                    .padding(.horizontal, 5)
                                    .padding(.vertical, 1.5)
                                    .background(store.isLocalVoiceSpeaking ? palette.terminalGreen : palette.terminalGreenFill, in: .rect(cornerRadius: 4))
                            }
                            if !store.installedAgentCLIs.isEmpty {
                                Text("\(store.installedAgentCLIs.map(\.binaryName).joined(separator: "·")) CLI")
                                    .font(ShiftTypography.mono(9, weight: .semibold))
                                    .foregroundStyle(palette.secondaryText)
                                    .padding(.horizontal, 5)
                                    .padding(.vertical, 1.5)
                                    .background(palette.subtleFill, in: .rect(cornerRadius: 4))
                            }
                        }
                        Text(store.isVoiceRoomJoined ? store.voiceRoomStatus : store.partyMembersSummary)
                            .font(ShiftTypography.mono(11))
                            .foregroundStyle(palette.secondaryText)
                            .lineLimit(1)
                    }
                }

                Spacer()

                Button(store.isVoiceRoomJoined ? "Leave Voice" : "Join Voice", action: store.toggleSquadVoice)
                    .buttonStyle(ShiftPrimaryButtonStyle(palette: palette, compact: true))
                Button(store.isMicMuted ? "Unmute" : "Mute", action: store.toggleMic)
                    .buttonStyle(ShiftSecondaryButtonStyle(palette: palette, compact: true))
                if store.isVoiceRoomJoined {
                    Button(store.isVoiceDeafened ? "Undeafen" : "Deafen", action: store.toggleVoiceDeafen)
                        .buttonStyle(ShiftSecondaryButtonStyle(palette: palette, compact: true))
                } else {
                    Button(store.isStreamingViewport ? "Stop Stream" : "Share Viewport", action: store.toggleViewportShare)
                        .buttonStyle(ShiftSecondaryButtonStyle(palette: palette, compact: true))
                }
            }
            .padding(.horizontal, 18)
            .padding(.vertical, 10)
            .background(palette.footerBackground)

            Rectangle().fill(palette.divider).frame(height: 1)

            // Social Graph & Friend Discovery Bar (GitHub · X · Steam · Discord RPC · shift://)
            HStack(spacing: 8) {
                ForEach(SocialProvider.allCases) { provider in
                    let connected = provider == .discord
                        ? store.isDiscordRPCConnected
                        : store.socialProfile(for: provider) != nil
                    Button {
                        showingSocialConnect = true
                    } label: {
                        HStack(spacing: 5) {
                            Circle()
                                .fill(connected ? palette.terminalGreen : palette.mutedText.opacity(0.45))
                                .frame(width: 6, height: 6)
                            Text(store.socialProfile(for: provider)?.handle ?? provider.displayName)
                                .font(ShiftTypography.mono(10.5, weight: connected ? .semibold : .medium))
                                .foregroundStyle(connected ? palette.primaryText : palette.secondaryText)
                                .lineLimit(1)
                        }
                        .padding(.horizontal, 8)
                        .padding(.vertical, 4)
                        .background(connected ? palette.terminalGreenFill : palette.subtleFill, in: .rect(cornerRadius: 6))
                        .overlay {
                            RoundedRectangle(cornerRadius: 6)
                                .strokeBorder(connected ? palette.terminalGreenBorder : palette.cardBorder, lineWidth: 1)
                        }
                    }
                    .buttonStyle(.plain)
                }

                Spacer(minLength: 4)

                Button("Share on X ↗") {
                    store.shareChallengeOnX()
                }
                .buttonStyle(ShiftSecondaryButtonStyle(palette: palette, compact: true))

                Button("Copy Invite") {
                    store.copyMyShiftInviteLink()
                }
                .buttonStyle(ShiftSecondaryButtonStyle(palette: palette, compact: true))

                Button(store.isSyncingSocial ? "Syncing..." : "+ Connect") {
                    showingSocialConnect = true
                }
                .buttonStyle(ShiftPrimaryButtonStyle(palette: palette, compact: true))
                .popover(isPresented: $showingSocialConnect, arrowEdge: .bottom) {
                    SocialConnectSheetView(store: store) {
                        showingSocialConnect = false
                    }
                }
            }
            .padding(.horizontal, 18)
            .padding(.vertical, 8)
            .background(palette.panelBackground)

            Rectangle().fill(palette.divider).frame(height: 1)

            // Incoming Ghost Challenge Banner (if any)
            if let incoming = store.ghostChallenges.first(where: { $0.status == "incoming" }) {
                HStack(spacing: 10) {
                    Image(systemName: "flag.checkered")
                        .font(.system(size: 13.5, weight: .bold))
                        .foregroundStyle(palette.terminalGreen)
                    Text("\(incoming.fromName) challenged you on \(incoming.gameTitle) · Beat \(Self.formattedScore(incoming.targetScore)) pts (Seed #\(incoming.seed))")
                        .font(ShiftTypography.mono(11.5, weight: .medium))
                        .foregroundStyle(palette.primaryText)
                        .monospacedDigit()
                        .lineLimit(1)
                    Spacer()
                    Button("Race Ghost ⏎") {
                        store.acceptGhostChallenge(incoming)
                    }
                    .buttonStyle(ShiftPrimaryButtonStyle(palette: palette, compact: true))
                }
                .padding(.horizontal, 18)
                .padding(.vertical, 8)
                .background(palette.terminalGreenFill)
                Rectangle().fill(palette.terminalGreenBorder).frame(height: 1)
            }

            // Main 2-Column Split: Left = Friends (+ their agents) & Your Agents | Right = Live Relay & Dispatch
            HStack(spacing: 0) {
                // LEFT: People & Connected Agents
                ScrollView {
                    VStack(alignment: .leading, spacing: 16) {
                        // Friend Discovery Radar (Real GitHub Mutuals, Steam Friends & X Imports)
                        if !store.discoveredCandidates.isEmpty {
                            VStack(alignment: .leading, spacing: 8) {
                                HStack {
                                    Text("FRIEND RADAR · \(store.discoveredCandidates.count) DISCOVERED")
                                        .font(ShiftTypography.mono(10.5, weight: .bold))
                                        .tracking(0.8)
                                        .foregroundStyle(palette.terminalGreen)
                                    Spacer()
                                    Button("Sync") {
                                        store.syncAllSocialGraphs()
                                    }
                                    .buttonStyle(.plain)
                                    .font(ShiftTypography.mono(10.5, weight: .semibold))
                                    .foregroundStyle(palette.secondaryText)
                                }

                                ForEach(store.discoveredCandidates.prefix(8)) { cand in
                                    discoveredCandidateCard(cand)
                                }
                            }
                        } else if store.connectedSocialCount == 0 {
                            HStack(spacing: 10) {
                                Image(systemName: "person.2.wave.2.fill")
                                    .font(.system(size: 13))
                                    .foregroundStyle(palette.terminalGreen)
                                VStack(alignment: .leading, spacing: 1) {
                                    Text("Discover real friends from GitHub, X & Steam")
                                        .font(.system(size: 12, weight: .semibold))
                                        .foregroundStyle(palette.primaryText)
                                    Text("1-click `gh` CLI mutuals, free @x cross-links & Steam In-Game presence")
                                        .font(.system(size: 11))
                                        .foregroundStyle(palette.secondaryText)
                                }
                                Spacer()
                                Button("Connect") {
                                    showingSocialConnect = true
                                }
                                .buttonStyle(ShiftPrimaryButtonStyle(palette: palette, compact: true))
                            }
                            .padding(10)
                            .background(palette.terminalGreenFill, in: .rect(cornerRadius: 10))
                            .overlay {
                                RoundedRectangle(cornerRadius: 10)
                                    .strokeBorder(palette.terminalGreenBorder, lineWidth: 1)
                            }
                        }

                        // Friends + Nested Federated Agent
                        VStack(alignment: .leading, spacing: 8) {
                            Text("FRIENDS & THEIR AGENTS")
                                .font(ShiftTypography.mono(10.5, weight: .bold))
                                .tracking(0.8)
                                .foregroundStyle(palette.mutedText)

                            ForEach(store.visibleFriends) { friend in
                                friendWithAgentCard(friend)
                            }
                        }

                        // Your Multi-Vendor Agents
                        VStack(alignment: .leading, spacing: 8) {
                            HStack {
                                Text("YOUR AGENTS · MULTI-VENDOR")
                                    .font(ShiftTypography.mono(10.5, weight: .bold))
                                    .tracking(0.8)
                                    .foregroundStyle(palette.mutedText)
                                Spacer()
                                Text("Click scope to cycle")
                                    .font(ShiftTypography.mono(10))
                                    .foregroundStyle(palette.mutedText)
                            }

                            ForEach(store.ownAgents) { agent in
                                ownAgentRow(agent)
                            }
                        }
                    }
                    .padding(14)
                }
                .scrollIndicators(.hidden)
                .frame(width: 470)

                Rectangle().fill(palette.divider).frame(width: 1)

                // RIGHT: Live E2EE Squad Chat (Cloudflare DO) + Cross-Vendor AI Mesh Relay Bus
                VStack(spacing: 0) {
                    // Right-Column Mode Switcher + Live Room Status
                    HStack(spacing: 8) {
                        HStack(spacing: 3) {
                            ForEach(RightPaneMode.allCases) { mode in
                                let active = rightPaneMode == mode
                                Button(mode.rawValue) {
                                    rightPaneMode = mode
                                }
                                .buttonStyle(.plain)
                                .font(ShiftTypography.mono(10.5, weight: active ? .bold : .medium))
                                .foregroundStyle(active ? palette.terminalGreen : palette.secondaryText)
                                .padding(.horizontal, 8)
                                .padding(.vertical, 4)
                                .background(active ? palette.terminalGreenFill : Color.clear, in: .rect(cornerRadius: 6))
                                .overlay {
                                    if active {
                                        RoundedRectangle(cornerRadius: 6)
                                            .strokeBorder(palette.terminalGreenBorder, lineWidth: 1)
                                    }
                                }
                            }
                        }
                        .padding(2.5)
                        .background(palette.subtleFill, in: .rect(cornerRadius: 8))

                        Spacer()

                        if rightPaneMode == .squadChat {
                            HStack(spacing: 5) {
                                Circle()
                                    .fill(store.partyRelayState == .connected ? palette.terminalGreen : palette.mutedText)
                                    .frame(width: 6, height: 6)
                                Text(store.partyRelayState.rawValue)
                                    .font(ShiftTypography.mono(9.5, weight: .bold))
                                    .foregroundStyle(store.partyRelayState == .connected ? palette.terminalGreen : palette.mutedText)
                            }
                            .padding(.horizontal, 7)
                            .padding(.vertical, 3.5)
                            .background(palette.subtleFill, in: .rect(cornerRadius: 5))

                            Button("Relay") {
                                relayRoomInput = store.partyRoomCode
                                relayURLInput = store.partyRelayURL
                                showingRelayPopover = true
                            }
                            .buttonStyle(ShiftSecondaryButtonStyle(palette: palette, compact: true))
                            .popover(isPresented: $showingRelayPopover, arrowEdge: .bottom) {
                                partyRelaySetupPopover
                            }
                        } else {
                            Button("Grok → Claude") { store.runMeshRecipe("grok_claude_savi") }
                                .buttonStyle(ShiftSecondaryButtonStyle(palette: palette, compact: true))
                            Button("GPT → UE5 [!]") { store.runMeshRecipe("gpt_gemini_ue") }
                                .buttonStyle(ShiftSecondaryButtonStyle(palette: palette, compact: true))
                        }
                    }
                    .padding(.horizontal, 12)
                    .padding(.vertical, 8)

                    Rectangle().fill(palette.divider).frame(height: 1)

                    if rightPaneMode == .squadChat {
                        squadChatColumn
                    } else {
                        ScrollView {
                            LazyVStack(alignment: .leading, spacing: 10) {
                                ForEach(store.relayEvents) { event in
                                    relayCard(event)
                                }
                            }
                            .padding(14)
                        }
                        .scrollIndicators(.hidden)

                        Rectangle().fill(palette.divider).frame(height: 1)

                        // Unified Relay / Agent Dispatch Composer
                        VStack(alignment: .leading, spacing: 8) {
                            HStack(spacing: 6) {
                                Picker("From", selection: $fromAgentID) {
                                    ForEach(store.agents) { ag in
                                        Text(ag.handle).tag(ag.id)
                                    }
                                }
                                .labelsHidden()

                                Text("→")
                                    .font(ShiftTypography.mono(12, weight: .bold))
                                    .foregroundStyle(palette.terminalGreen)

                                Picker("To", selection: $toAgentID) {
                                    ForEach(store.agents) { ag in
                                        Text(ag.handle).tag(ag.id)
                                    }
                                }
                                .labelsHidden()
                            }

                            HStack(spacing: 8) {
                                TextField("Relay task or message across vendors...", text: $messageText)
                                    .textFieldStyle(.plain)
                                    .font(ShiftTypography.mono(12.5))
                                    .foregroundStyle(palette.primaryText)
                                    .padding(.horizontal, 10)
                                    .padding(.vertical, 6.5)
                                    .background(palette.cardFill, in: .rect(cornerRadius: 7))
                                    .overlay {
                                        RoundedRectangle(cornerRadius: 7).strokeBorder(palette.cardBorder, lineWidth: 1)
                                    }
                                    .onSubmit(sendRelay)

                                Button("Send ⏎", action: sendRelay)
                                    .buttonStyle(ShiftPrimaryButtonStyle(palette: palette, compact: true))
                                    .disabled(messageText.trimmingCharacters(in: .whitespacesAndNewlines).isEmpty || fromAgentID == toAgentID)
                            }
                        }
                        .padding(12)
                        .background(palette.footerBackground)
                    }
                }
                .frame(maxWidth: .infinity, maxHeight: .infinity)
                .background(palette.inspectorBackground)
            }
        }
    }

    private func friendWithAgentCard(_ friend: FriendPresence) -> some View {
        let linkedAgent = store.friendAgents.first { $0.ownerName == friend.name }
        let isHovered = hoveredID == friend.id

        return VStack(alignment: .leading, spacing: 9) {
            HStack(spacing: 10) {
                ZStack(alignment: .bottomTrailing) {
                    friendAvatar(urlString: friend.avatarURL, initials: friend.initials, size: 34)
                    Circle()
                        .fill(friend.isOnline ? palette.terminalGreen : palette.mutedText)
                        .frame(width: 9, height: 9)
                        .overlay {
                            Circle().strokeBorder(palette.cardFill, lineWidth: 1.5)
                        }
                }

                VStack(alignment: .leading, spacing: 2) {
                    HStack(spacing: 5) {
                        Text(friend.name)
                            .font(.system(size: 14, weight: .semibold))
                            .foregroundStyle(palette.primaryText)
                            .lineLimit(1)
                        Text(friend.surface.shortName.uppercased())
                            .font(ShiftTypography.mono(9.5, weight: .bold))
                            .padding(.horizontal, 5.5)
                            .padding(.vertical, 2)
                            .background(palette.monoBadgeFill, in: .rect(cornerRadius: 4))
                            .foregroundStyle(palette.secondaryText)
                        if friend.isLiveOnTwitch {
                            Text("● LIVE TWITCH")
                                .font(ShiftTypography.mono(9, weight: .bold))
                                .padding(.horizontal, 5)
                                .padding(.vertical, 1.5)
                                .background(Color.purple.opacity(0.85), in: .rect(cornerRadius: 4))
                                .foregroundStyle(.white)
                        }
                        ForEach(friend.linkedPlatformBadges.prefix(3), id: \.self) { badge in
                            Text(badge)
                                .font(ShiftTypography.mono(9, weight: .bold))
                                .padding(.horizontal, 4.5)
                                .padding(.vertical, 1.5)
                                .background(palette.terminalGreenFill, in: .rect(cornerRadius: 4))
                                .foregroundStyle(palette.terminalGreen)
                        }
                    }
                    Text(friend.activity)
                        .font(.system(size: 12))
                        .foregroundStyle(palette.secondaryText)
                        .lineLimit(1)
                }

                Spacer(minLength: 4)

                // Clean secondary hierarchy so Join Voice / Race Ghost stay the unmistakable primary CTAs
                Button("Join") {
                    store.joinFriend(friend.id)
                }
                .buttonStyle(ShiftSecondaryButtonStyle(palette: palette, compact: true))

                Menu {
                    Button("Direct Message (E2EE Room)", systemImage: "lock.bubble.fill") {
                        store.openDirectMessage(with: friend)
                        rightPaneMode = .squadChat
                    }
                    Button("Message via iMessage / Steam / Discord", systemImage: "message.fill") {
                        store.messageFriendWithFallback(friend)
                    }
                    Divider()
                    if let playableURL = friend.playableURL {
                        Button("Play \(friend.playableTitle ?? "Friend's World")", systemImage: "play.circle.fill") {
                            _ = store.externalService.openURI(playableURL)
                            store.postBanner("Opening \(friend.name)'s playable world")
                        }
                    }
                    if let tw = friend.twitchHandle {
                        Button("Watch @\(tw) on Twitch", systemImage: "tv.fill") {
                            _ = store.externalService.openURI("https://twitch.tv/\(tw)")
                        }
                    }
                    if let bsky = friend.blueskyHandle {
                        Button("Open @\(bsky) on Bluesky", systemImage: "cloud.fill") {
                            _ = store.externalService.openURI("https://bsky.app/profile/\(bsky)")
                        }
                    }
                    if let x = friend.xHandle {
                        Button("Open @\(x) on X", systemImage: "at") {
                            _ = store.externalService.openURI("https://x.com/\(x)")
                        }
                    }
                    if let gh = friend.githubHandle {
                        Button("Open @\(gh) on GitHub", systemImage: "chevron.left.forwardslash.chevron.right") {
                            _ = store.externalService.openURI("https://github.com/\(gh)")
                        }
                    }
                    Divider()
                    Button("Challenge to Beat Last Run", systemImage: "flag.checkered") {
                        store.sendGhostChallenge(toFriendID: friend.id)
                    }
                    Button(friend.inParty ? "Send Instant Portal Link" : "Pull into Active Party", systemImage: "person.badge.plus") {
                        store.pullFriendToParty(friend.id)
                    }
                } label: {
                    Image(systemName: "ellipsis")
                        .font(.system(size: 11.5, weight: .semibold))
                        .foregroundStyle(palette.secondaryText)
                }
                .menuStyle(.borderlessButton)
                .frame(width: 28, height: 26)
                .background(palette.elevatedControlFill, in: .rect(cornerRadius: 7, style: .continuous))
                .overlay {
                    RoundedRectangle(cornerRadius: 7, style: .continuous)
                        .strokeBorder(palette.elevatedControlBorder, lineWidth: 1)
                }
                .fixedSize()
            }

            // Nested federated agent row (e.g. Maya Lin → @maya/gpt)
            if let linkedAgent {
                HStack(spacing: 8) {
                    Text("↳")
                        .font(ShiftTypography.mono(11, weight: .bold))
                        .foregroundStyle(palette.terminalGreen)
                    Text(linkedAgent.handle)
                        .font(ShiftTypography.mono(11.5, weight: .bold))
                        .foregroundStyle(palette.primaryText)
                    Text(linkedAgent.vendor.shortTag)
                        .font(ShiftTypography.mono(9.5, weight: .bold))
                        .padding(.horizontal, 5)
                        .padding(.vertical, 1.5)
                        .background(palette.terminalGreenFill, in: .rect(cornerRadius: 4))
                        .foregroundStyle(palette.terminalGreen)
                    Spacer()
                    Button(linkedAgent.permission.shortLabel) {
                        store.cyclePermission(for: linkedAgent.id)
                    }
                    .buttonStyle(.plain)
                    .font(ShiftTypography.mono(10, weight: .semibold))
                    .foregroundStyle(palette.secondaryText)
                    .padding(.horizontal, 6)
                    .padding(.vertical, 2)
                    .background(palette.subtleFill, in: .rect(cornerRadius: 4))

                    Button(linkedAgent.inParty ? "In Mesh ●" : "Connect") {
                        store.toggleAgentParty(linkedAgent.id)
                    }
                    .buttonStyle(.plain)
                    .font(ShiftTypography.mono(10.5, weight: .semibold))
                    .foregroundStyle(linkedAgent.inParty ? palette.terminalGreen : palette.secondaryText)
                }
                .padding(.horizontal, 10)
                .padding(.vertical, 6)
                .background(palette.subtleFill, in: .rect(cornerRadius: 7))
            }
        }
        .padding(12)
        .background(palette.cardFill, in: .rect(cornerRadius: 11))
        .overlay {
            RoundedRectangle(cornerRadius: 11)
                .strokeBorder(isHovered ? palette.terminalGreenBorder : palette.cardBorder, lineWidth: 1)
        }
        .onHover { hovering in
            hoveredID = hovering ? friend.id : (hoveredID == friend.id ? nil : hoveredID)
        }
    }

    private func ownAgentRow(_ agent: AIAgent) -> some View {
        VStack(alignment: .leading, spacing: 6) {
            HStack(spacing: 8) {
                Circle()
                    .fill(palette.isHighlightedStatus(agent.status) ? palette.terminalGreen : palette.mutedText)
                    .frame(width: 7, height: 7)
                Text(agent.handle)
                    .font(ShiftTypography.mono(12.5, weight: .bold))
                    .foregroundStyle(palette.primaryText)
                Text(agent.vendor.shortTag)
                    .font(ShiftTypography.mono(10, weight: .bold))
                    .padding(.horizontal, 5.5)
                    .padding(.vertical, 2)
                    .background(palette.monoBadgeFill, in: .rect(cornerRadius: 4))
                    .foregroundStyle(palette.secondaryText)
                Spacer()
                Button(agent.permission.shortLabel) {
                    store.cyclePermission(for: agent.id)
                }
                .buttonStyle(.plain)
                .font(ShiftTypography.mono(10, weight: .semibold))
                .foregroundStyle(palette.primaryText)
                .padding(.horizontal, 6.5)
                .padding(.vertical, 2.5)
                .background(palette.elevatedControlFill, in: .rect(cornerRadius: 5))

                if agent.status == .awaitingApproval {
                    Button("Approve") {
                        store.approveAgent(agent.id)
                    }
                    .buttonStyle(ShiftPrimaryButtonStyle(palette: palette, compact: true))
                } else {
                    Text(agent.status == .working ? "\(Int(agent.progress * 100))%" : agent.status.label)
                        .font(ShiftTypography.mono(10.5, weight: .semibold))
                        .foregroundStyle(agent.status == .working ? palette.terminalGreen : palette.secondaryText)
                }
            }

            Text(agent.currentTask)
                .font(.system(size: 12))
                .foregroundStyle(palette.secondaryText)
                .lineLimit(1)

            if agent.status == .working {
                ProgressView(value: agent.progress)
                    .tint(palette.terminalGreen)
            }
        }
        .padding(11)
        .background(palette.cardFill, in: .rect(cornerRadius: 10))
        .overlay {
            RoundedRectangle(cornerRadius: 10)
                .strokeBorder(agent.status == .awaitingApproval ? palette.terminalGreenBorder : palette.cardBorder, lineWidth: 1)
        }
    }

    private func relayCard(_ event: AgentRelayEvent) -> some View {
        let isPending = event.status == .awaitingApproval
        return VStack(alignment: .leading, spacing: 7) {
            HStack(spacing: 6) {
                Text(event.fromHandle)
                    .font(ShiftTypography.mono(12, weight: .bold))
                    .foregroundStyle(palette.primaryText)
                Text("→")
                    .font(ShiftTypography.mono(11.5, weight: .bold))
                    .foregroundStyle(palette.terminalGreen)
                Text(event.toHandle)
                    .font(ShiftTypography.mono(12, weight: .bold))
                    .foregroundStyle(palette.terminalGreen)
                Spacer()
                Text(event.status.badgeText)
                    .font(ShiftTypography.mono(10, weight: .bold))
                    .foregroundStyle(isPending || event.status == .approved ? palette.terminalGreen : palette.secondaryText)
            }

            Text(event.message)
                .font(.system(size: 12.5))
                .foregroundStyle(palette.primaryText)
                .lineSpacing(2)

            HStack(spacing: 8) {
                Text("\(event.fromVendor.shortTag) → \(event.toVendor.shortTag) · \(event.timestampLabel)")
                    .font(ShiftTypography.mono(10.5))
                    .foregroundStyle(palette.mutedText)
                Spacer()
                if isPending {
                    Button("Deny") { store.denyRelayEvent(event.id) }
                        .buttonStyle(ShiftSecondaryButtonStyle(palette: palette, compact: true))
                    Button("Approve") { store.approveRelayEvent(event.id) }
                        .buttonStyle(ShiftPrimaryButtonStyle(palette: palette, compact: true))
                } else {
                    Button("A2A JSON") { store.copyRelayEnvelope(event) }
                        .buttonStyle(.plain)
                        .font(ShiftTypography.mono(10.5, weight: .medium))
                        .foregroundStyle(palette.mutedText)
                }
            }
        }
        .padding(12)
        .background(isPending ? palette.terminalGreenFill : palette.cardFill, in: .rect(cornerRadius: 10))
        .overlay {
            RoundedRectangle(cornerRadius: 10)
                .strokeBorder(isPending ? palette.terminalGreenBorder : palette.cardBorder, lineWidth: 1)
        }
    }

    private func discoveredCandidateCard(_ cand: DiscoveredFriendCandidate) -> some View {
        HStack(spacing: 10) {
            friendAvatar(urlString: cand.avatarURL, initials: cand.initials, size: 30)

            VStack(alignment: .leading, spacing: 2) {
                HStack(spacing: 5) {
                    Text(cand.name)
                        .font(.system(size: 13, weight: .semibold))
                        .foregroundStyle(palette.primaryText)
                        .lineLimit(1)
                    ForEach(cand.linkedBadges.prefix(3), id: \.self) { badge in
                        Text(badge)
                            .font(ShiftTypography.mono(9, weight: .bold))
                            .padding(.horizontal, 4.5)
                            .padding(.vertical, 1.5)
                            .background(palette.terminalGreenFill, in: .rect(cornerRadius: 4))
                            .foregroundStyle(palette.terminalGreen)
                    }
                }
                Text(cand.activity)
                    .font(.system(size: 11.5))
                    .foregroundStyle(palette.secondaryText)
                    .lineLimit(1)
            }

            Spacer(minLength: 4)

            Button("+ Squad") {
                store.addDiscoveredFriend(cand)
            }
            .buttonStyle(ShiftPrimaryButtonStyle(palette: palette, compact: true))

            Button {
                store.dismissDiscoveredCandidate(cand.id)
            } label: {
                Image(systemName: "xmark")
                    .font(.system(size: 10, weight: .semibold))
                    .foregroundStyle(palette.mutedText)
                    .frame(width: 22, height: 22)
            }
            .buttonStyle(.plain)
        }
        .padding(9)
        .background(palette.subtleFill, in: .rect(cornerRadius: 9))
        .overlay {
            RoundedRectangle(cornerRadius: 9)
                .strokeBorder(palette.cardBorder, lineWidth: 1)
        }
    }

    @ViewBuilder
    private func friendAvatar(urlString: String?, initials: String, size: CGFloat) -> some View {
        if let urlString, let url = URL(string: urlString) {
            AsyncImage(url: url) { phase in
                switch phase {
                case .success(let image):
                    image
                        .resizable()
                        .scaledToFill()
                default:
                    Text(initials)
                        .font(ShiftTypography.mono(size * 0.35, weight: .bold))
                        .foregroundStyle(palette.avatarText)
                }
            }
            .frame(width: size, height: size)
            .background(palette.avatarFill, in: .circle)
            .clipShape(.circle)
            .overlay {
                Circle().strokeBorder(palette.elevatedControlBorder, lineWidth: 1)
            }
        } else {
            Text(initials)
                .font(ShiftTypography.mono(size * 0.35, weight: .bold))
                .foregroundStyle(palette.avatarText)
                .frame(width: size, height: size)
                .background(palette.avatarFill, in: .circle)
                .overlay {
                    Circle().strokeBorder(palette.elevatedControlBorder, lineWidth: 1)
                }
        }
    }

    // MARK: - Live E2EE Squad Chat & Cloudflare Durable Objects Party Relay

    private var squadChatColumn: some View {
        VStack(spacing: 0) {
            // Room Info & Quick Invite Strip
            HStack(spacing: 6) {
                Image(systemName: "lock.fill")
                    .font(.system(size: 10, weight: .bold))
                    .foregroundStyle(palette.terminalGreen)
                if let dmFriend = store.activeDMFriendName {
                    Text("DM · \(dmFriend)")
                        .font(ShiftTypography.mono(10.5, weight: .bold))
                        .foregroundStyle(palette.terminalGreen)
                        .lineLimit(1)
                    Button("← Squad") {
                        store.returnToMainSquadRoom()
                    }
                    .buttonStyle(.plain)
                    .font(ShiftTypography.mono(9.5, weight: .semibold))
                    .foregroundStyle(palette.secondaryText)
                } else {
                    Text("#\(store.partyRoomCode)")
                        .font(ShiftTypography.mono(10.5, weight: .bold))
                        .foregroundStyle(palette.primaryText)
                        .lineLimit(1)
                }

                if !store.partyOnlinePeers.isEmpty {
                    Text("· \(store.partyOnlinePeers.count) live")
                        .font(ShiftTypography.mono(10, weight: .semibold))
                        .foregroundStyle(palette.terminalGreen)
                }

                Spacer()

                Button("Ping Game") {
                    let activeTitle = store.activeLiveSession.isConnectedLive
                        ? store.activeLiveSession.title
                        : (store.recommendedWorlds.first?.title ?? "Meshy Land")
                    let url = store.activeLiveSession.isConnectedLive
                        ? store.activeLiveSession.url
                        : store.recommendedWorlds.first?.playableEntry?.urlString
                    store.sendPartyGamePing(title: activeTitle, urlString: url)
                }
                .buttonStyle(ShiftSecondaryButtonStyle(palette: palette, compact: true))

                Button("Copy Key Link") {
                    store.copyPartyRoomInviteLink()
                }
                .buttonStyle(ShiftSecondaryButtonStyle(palette: palette, compact: true))

                Button("iMessage ↗") {
                    store.shareRoomViaiMessage()
                }
                .buttonStyle(ShiftSecondaryButtonStyle(palette: palette, compact: true))
            }
            .padding(.horizontal, 12)
            .padding(.vertical, 7)
            .background(palette.panelBackground)

            Rectangle().fill(palette.divider).frame(height: 1)

            // Message Feed
            ScrollViewReader { proxy in
                ScrollView {
                    LazyVStack(alignment: .leading, spacing: 8) {
                        ForEach(store.partyMessages) { msg in
                            partyChatBubble(msg)
                                .id(msg.id)
                        }
                    }
                    .padding(12)
                }
                .scrollIndicators(.hidden)
                .onChange(of: store.partyMessages.count) { _, _ in
                    if let lastID = store.partyMessages.last?.id {
                        proxy.scrollTo(lastID, anchor: .bottom)
                    }
                }
            }

            Rectangle().fill(palette.divider).frame(height: 1)

            // Chat Composer
            HStack(alignment: .center, spacing: 8) {
                TextField("Message #\(store.partyRoomCode) (AES-256-GCM E2EE)...", text: $chatInput)
                    .textFieldStyle(.plain)
                    .font(ShiftTypography.mono(12.5))
                    .foregroundStyle(palette.primaryText)
                    .padding(.horizontal, 10)
                    .frame(height: 32)
                    .background(palette.cardFill, in: .rect(cornerRadius: 8, style: .continuous))
                    .overlay {
                        RoundedRectangle(cornerRadius: 8, style: .continuous)
                            .strokeBorder(palette.cardBorder, lineWidth: 1)
                    }
                    .onSubmit(sendSquadChat)

                Button("Send ⏎", action: sendSquadChat)
                    .buttonStyle(ShiftPrimaryButtonStyle(palette: palette, compact: true))
                    .frame(height: 32)
                    .disabled(chatInput.trimmingCharacters(in: .whitespacesAndNewlines).isEmpty)
            }
            .padding(12)
            .background(palette.footerBackground)
        }
    }

    private func partyChatBubble(_ msg: PartyChatMessage) -> some View {
        VStack(alignment: .leading, spacing: 4) {
            HStack(spacing: 6) {
                Text(msg.senderName)
                    .font(ShiftTypography.mono(10.5, weight: .bold))
                    .foregroundStyle(msg.isFromSelf ? palette.terminalGreen : palette.primaryText)
                if msg.kind == .ping {
                    Text("GAME PING")
                        .font(ShiftTypography.mono(8.5, weight: .bold))
                        .foregroundStyle(palette.terminalGreenInk)
                        .padding(.horizontal, 5)
                        .padding(.vertical, 1.5)
                        .background(palette.terminalGreen, in: .rect(cornerRadius: 4))
                }
                if msg.isEncrypted {
                    Image(systemName: "lock.fill")
                        .font(.system(size: 8.5))
                        .foregroundStyle(palette.terminalGreen.opacity(0.8))
                }
                Spacer()
                Text(msg.timestampLabel)
                    .font(ShiftTypography.mono(9.5))
                    .foregroundStyle(palette.mutedText)
            }

            Text(msg.body)
                .font(.system(size: 12.5))
                .foregroundStyle(palette.primaryText)
                .textSelection(.enabled)

            if let targetUrl = msg.targetUrl, !targetUrl.isEmpty, let url = URL(string: targetUrl) {
                Button {
                    _ = store.browserLauncher.launch(
                        url: url,
                        useAppMode: store.webAppModeEnabled,
                        preferredBrowserID: store.preferredBrowserID,
                        chromeProfileDir: store.preferredChromeProfile
                    )
                } label: {
                    HStack(spacing: 4) {
                        Image(systemName: "play.fill").font(.system(size: 8.5, weight: .bold))
                        Text("Drop In →").font(ShiftTypography.mono(10, weight: .bold))
                    }
                }
                .buttonStyle(ShiftPrimaryButtonStyle(palette: palette, compact: true))
                .padding(.top, 2)
            }
        }
        .padding(10)
        .frame(maxWidth: .infinity, alignment: .leading)
        .background(
            msg.kind == .ping ? palette.terminalGreenFill : palette.cardFill,
            in: .rect(cornerRadius: 9)
        )
        .overlay {
            RoundedRectangle(cornerRadius: 9)
                .strokeBorder(
                    msg.kind == .ping ? palette.terminalGreenBorder : palette.cardBorder,
                    lineWidth: 1
                )
        }
    }

    private var partyRelaySetupPopover: some View {
        VStack(alignment: .leading, spacing: 11) {
            HStack {
                Text("CLOUDFLARE PARTY RELAY · E2EE")
                    .font(ShiftTypography.mono(11, weight: .bold))
                    .foregroundStyle(palette.terminalGreen)
                Spacer()
                Button("Done") { showingRelayPopover = false }
                    .buttonStyle(ShiftSecondaryButtonStyle(palette: palette, compact: true))
            }

            Text("Zero-knowledge AES-256-GCM over Cloudflare Durable Objects Hibernatable WebSockets ($0 idle).")
                .font(.system(size: 11.5))
                .foregroundStyle(palette.secondaryText)

            VStack(alignment: .leading, spacing: 5) {
                Text("ROOM CODE")
                    .font(ShiftTypography.mono(9.5, weight: .bold))
                    .foregroundStyle(palette.mutedText)
                TextField("capslock-squad", text: $relayRoomInput)
                    .textFieldStyle(.plain)
                    .font(ShiftTypography.mono(12))
                    .foregroundStyle(palette.primaryText)
                    .padding(.horizontal, 9)
                    .padding(.vertical, 6)
                    .background(palette.subtleFill, in: .rect(cornerRadius: 6))
                    .overlay {
                        RoundedRectangle(cornerRadius: 6).strokeBorder(palette.cardBorder, lineWidth: 1)
                    }
            }

            VStack(alignment: .leading, spacing: 5) {
                Text("CLOUDFLARE WORKER URL (OR ws://127.0.0.1:8787)")
                    .font(ShiftTypography.mono(9.5, weight: .bold))
                    .foregroundStyle(palette.mutedText)
                TextField("wss://capslock-party-relay.deadweb.workers.dev", text: $relayURLInput)
                    .textFieldStyle(.plain)
                    .font(ShiftTypography.mono(11.5))
                    .foregroundStyle(palette.primaryText)
                    .padding(.horizontal, 9)
                    .padding(.vertical, 6)
                    .background(palette.subtleFill, in: .rect(cornerRadius: 6))
                    .overlay {
                        RoundedRectangle(cornerRadius: 6).strokeBorder(palette.cardBorder, lineWidth: 1)
                    }
            }

            HStack(spacing: 8) {
                Button("Save & Connect") {
                    store.configurePartyRelay(roomCode: relayRoomInput, relayURL: relayURLInput)
                    showingRelayPopover = false
                }
                .buttonStyle(ShiftPrimaryButtonStyle(palette: palette, compact: true))

                if store.partyRelayState != .localOnly {
                    Button("Disconnect") {
                        store.disconnectPartyRelay()
                    }
                    .buttonStyle(ShiftSecondaryButtonStyle(palette: palette, compact: true))
                }

                Spacer()

                Button("Rotate Key") {
                    _ = store.partyRelayService.rotateRoomKey()
                    store.postBanner("Rotated 256-bit E2EE room key — copy new invite link for friends")
                }
                .buttonStyle(ShiftSecondaryButtonStyle(palette: palette, compact: true))
            }

            Rectangle().fill(palette.divider).frame(height: 1)

            VStack(alignment: .leading, spacing: 5) {
                Text("JOIN FRIEND'S E2EE ROOM (`capslock://room?...`)")
                    .font(ShiftTypography.mono(9.5, weight: .bold))
                    .foregroundStyle(palette.mutedText)
                HStack(spacing: 6) {
                    TextField("Paste capslock://room?code=...&key=...", text: $pasteRoomLinkInput)
                        .textFieldStyle(.plain)
                        .font(ShiftTypography.mono(11))
                        .foregroundStyle(palette.primaryText)
                        .padding(.horizontal, 8)
                        .padding(.vertical, 5.5)
                        .background(palette.subtleFill, in: .rect(cornerRadius: 6))
                        .overlay {
                            RoundedRectangle(cornerRadius: 6).strokeBorder(palette.cardBorder, lineWidth: 1)
                        }
                    Button("Join ⏎") {
                        if store.joinPartyRoomInviteLink(pasteRoomLinkInput) {
                            pasteRoomLinkInput = ""
                            showingRelayPopover = false
                        }
                    }
                    .buttonStyle(ShiftPrimaryButtonStyle(palette: palette, compact: true))
                    .disabled(pasteRoomLinkInput.trimmingCharacters(in: .whitespacesAndNewlines).isEmpty)
                }
            }
        }
        .padding(14)
        .frame(width: 390)
        .background(palette.panelBackground)
        .preferredColorScheme(store.appearance.colorScheme)
    }

    private func sendSquadChat() {
        store.sendPartyChatMessage(chatInput)
        chatInput = ""
    }

    private func sendRelay() {
        store.sendMeshRelay(fromAgentID: fromAgentID, toAgentID: toAgentID, message: messageText)
        messageText = ""
    }
}

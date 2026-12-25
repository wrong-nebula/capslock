import AppKit
import Foundation

extension ShiftStore {
    func setupPartyRelay() {
        partyRoomCode = partyRelayService.config.roomCode
        partyRelayURL = partyRelayService.config.relayBaseURL

        partyRelayService.onStateChanged = { [weak self] state in
            self?.partyRelayState = state
        }
        partyRelayService.onHistoryLoaded = { [weak self] messages in
            guard let self else { return }
            self.partyMessages = messages
        }
        partyRelayService.onMessageReceived = { [weak self] msg in
            guard let self else { return }
            if !self.partyMessages.contains(where: { $0.id == msg.id }) {
                self.partyMessages.append(msg)
                if self.partyMessages.count > 200 {
                    self.partyMessages.removeFirst(self.partyMessages.count - 200)
                }
            }
        }
        partyRelayService.onPeersUpdated = { [weak self] peers in
            guard let self else { return }
            self.partyOnlinePeers = peers
            self.mergeLiveRelayPeersIntoRoster(peers)
        }
        partyRelayService.onIncomingPing = { [weak self] ping in
            guard let self else { return }
            self.activeIncomingPing = ping
            self.onHUDSettingsChanged?()
            if !self.isOverlayVisible {
                NSSound(named: NSSound.Name("Glass"))?.play()
            }
            self.postBanner("⚡ \(ping.senderName): \(ping.message)")
        }
        partyRelayService.onRemoteAgentRelay = { [weak self] fromHandle, toHandle, message, surfaceRaw in
            guard let self else { return }
            let target = self.agents.first(where: {
                $0.handle.lowercased() == toHandle.lowercased() || $0.id.lowercased() == toHandle.lowercased()
            }) ?? self.agents.first
            let event = AgentRelayEvent(
                id: UUID().uuidString,
                fromHandle: fromHandle,
                fromVendor: .localMCP,
                toHandle: target?.handle ?? toHandle,
                toVendor: target?.vendor ?? .claude,
                targetAgentID: target?.id ?? "claude_duet",
                message: message,
                surface: SurfaceKind(rawValue: surfaceRaw) ?? .spawn,
                status: .awaitingApproval,
                timestampLabel: Self.shortTimeString(),
                isCrossOwner: true
            )
            self.relayEvents.insert(event, at: 0)
            self.postBanner("🔒 [PARTY RELAY] \(fromHandle) → \(event.toHandle) awaiting [!] approval")
            self.logTimeline(kind: .daemon, title: "Remote E2EE Agent Relay", detail: "\(fromHandle) → \(event.toHandle)")
        }

        if partyMessages.isEmpty {
            let nowMs = Int64(Date().timeIntervalSince1970 * 1000)
            partyMessages = [
                PartyChatMessage(
                    id: "welcome-e2ee",
                    kind: .system,
                    senderId: "relay",
                    senderName: "CAPSLOCK E2EE",
                    body: "Room #\(partyRoomCode) ready · AES-256-GCM key stored in macOS Keychain. Connect a Cloudflare Party Relay URL or send via iMessage/Steam/Discord.",
                    targetUrl: nil,
                    timestampLabel: Self.shortTimeString(),
                    timestampMs: nowMs,
                    isFromSelf: false,
                    isEncrypted: true
                )
            ]
        }

        if partyRelayService.config.autoConnect && !partyRelayService.config.relayBaseURL.isEmpty {
            connectPartyRelay()
        }

        // Wire clay.now VoiceRoomDO WebRTC client callbacks
        partyVoiceService.onVoiceStateChanged = { [weak self] joined, statusText in
            guard let self else { return }
            self.isVoiceRoomJoined = joined
            self.voiceRoomStatus = statusText
            self.onHUDSettingsChanged?()
        }
        partyVoiceService.onPeersChanged = { [weak self] peers in
            self?.voicePeers = peers
        }
        partyVoiceService.onLocalSpeakingChanged = { [weak self] speaking in
            self?.isLocalVoiceSpeaking = speaking
        }
    }

    // MARK: - clay.now VoiceRoomDO Squad Voice Controls

    func toggleSquadVoice() {
        if isVoiceRoomJoined {
            partyVoiceService.leaveVoice()
            postBanner("Left Squad Voice (#\(partyRoomCode))")
        } else {
            guard let authToken = PartyE2EECrypto.deriveRoomAuthToken(
                roomID: partyRoomCode,
                keyBase64URL: partyRelayService.roomKeyBase64URL
            ) else {
                postBanner("Missing room auth key")
                return
            }
            let relay = partyRelayURL.isEmpty ? PartyRoomConfig.defaultRelayBaseURL : partyRelayURL
            partyVoiceService.joinVoice(
                relayBaseURL: relay,
                roomCode: partyRoomCode,
                peerID: partyRelayService.peerID,
                handle: myPartyDisplayName(),
                authToken: authToken
            )
            postBanner("Joining clay.now VoiceRoomDO (#\(partyRoomCode) · Opus 28kbps DTX)")
        }
    }

    func toggleVoiceDeafen() {
        isVoiceDeafened.toggle()
        if isVoiceDeafened { isMicMuted = true }
        partyVoiceService.setDeafened(isVoiceDeafened)
        postBanner(isVoiceDeafened ? "Deafened Squad Voice" : "Undeafened Squad Voice")
    }

    // MARK: - 1-on-1 E2EE Friend DM Rooms

    func openDirectMessage(with friend: FriendPresence) {
        let dmCode = PartyE2EECrypto.directMessageRoomCode(peerA: partyRelayService.peerID, peerB: friend.id)
        activeDMFriendName = friend.name
        configurePartyRelay(roomCode: dmCode, relayURL: partyRelayURL.isEmpty ? PartyRoomConfig.defaultRelayBaseURL : partyRelayURL)
        postBanner("Opened E2EE DM with \(friend.name) (#\(dmCode))")
    }

    func returnToMainSquadRoom() {
        activeDMFriendName = nil
        configurePartyRelay(roomCode: "capslock-squad", relayURL: partyRelayURL.isEmpty ? PartyRoomConfig.defaultRelayBaseURL : partyRelayURL)
        postBanner("Returned to #capslock-squad")
    }

    func myPartyDisplayName() -> String {
        socialProfile(for: .github)?.displayName
            ?? socialProfile(for: .steam)?.displayName
            ?? NSFullUserName()
    }

    func connectPartyRelay() {
        partyRelayService.connect(
            displayName: myPartyDisplayName(),
            surface: effectiveSurface.rawValue,
            activity: "In \(effectiveSurface.displayName)"
        )
    }

    func disconnectPartyRelay() {
        partyRelayService.disconnect()
        partyOnlinePeers = []
    }

    func configurePartyRelay(roomCode: String, relayURL: String, keyBase64URL: String? = nil) {
        partyRelayService.updateRoomConfig(
            roomCode: roomCode,
            relayBaseURL: relayURL,
            keyBase64URL: keyBase64URL,
            autoConnect: !relayURL.trimmingCharacters(in: .whitespacesAndNewlines).isEmpty
        )
        partyRoomCode = partyRelayService.config.roomCode
        partyRelayURL = partyRelayService.config.relayBaseURL

        if !partyRelayURL.isEmpty {
            connectPartyRelay()
            postBanner("Connected E2EE Room #\(partyRoomCode) → \(partyRelayURL)")
        } else {
            disconnectPartyRelay()
            postBanner("Room #\(partyRoomCode) set to Local Mode (paste Cloudflare Worker wss:// URL to go live)")
        }
    }

    func copyPartyRoomInviteLink() {
        let link = partyRelayService.inviteLink()
        NSPasteboard.general.clearContents()
        NSPasteboard.general.setString(link, forType: .string)
        postBanner("Copied E2EE Room Invite (includes 256-bit key): #\(partyRoomCode)")
    }

    @discardableResult
    func joinPartyRoomInviteLink(_ raw: String) -> Bool {
        guard let parsed = PartyE2EECrypto.parseRoomInviteLink(raw) else {
            postBanner("Invalid room link — expected capslock://room?code=...&key=...")
            return false
        }
        configurePartyRelay(
            roomCode: parsed.roomCode,
            relayURL: parsed.relayURL ?? partyRelayURL,
            keyBase64URL: parsed.keyBase64URL
        )
        selectedTab = .squad
        logTimeline(kind: .system, title: "Joined E2EE Party Room", detail: "#\(parsed.roomCode)")
        return true
    }

    func sendPartyChatMessage(_ rawText: String) {
        let clean = rawText.trimmingCharacters(in: .whitespacesAndNewlines)
        guard !clean.isEmpty else { return }
        let msg = partyRelayService.sendChat(body: clean, kind: .chat)
        if !partyMessages.contains(where: { $0.id == msg.id }) {
            partyMessages.append(msg)
        }
    }

    func sendPartyGamePing(title: String, urlString: String?) {
        let body = "Drop into \(title) with me!"
        let msg = partyRelayService.sendChat(body: body, kind: .ping, targetUrl: urlString)
        if !partyMessages.contains(where: { $0.id == msg.id }) {
            partyMessages.append(msg)
        }
        postBanner("Sent live Squad Ping: \(title)")
    }

    func acceptIncomingPing(_ ping: PartyIncomingPing) {
        activeIncomingPing = nil
        onHUDSettingsChanged?()
        if let raw = ping.targetUrl, let url = URL(string: raw) {
            if url.scheme == "http" || url.scheme == "https" {
                _ = browserLauncher.launch(
                    url: url,
                    useAppMode: webAppModeEnabled,
                    preferredBrowserID: preferredBrowserID,
                    chromeProfileDir: preferredChromeProfile
                )
            } else {
                NSWorkspace.shared.open(url)
            }
            postBanner("Joining \(ping.senderName)...")
        } else {
            selectedTab = .squad
            onToggleOverlay?()
        }
    }

    func dismissIncomingPing() {
        activeIncomingPing = nil
        onHUDSettingsChanged?()
    }

    func broadcastPartyPresence(activity: String) {
        partyRelayService.sendPresence(surface: effectiveSurface.rawValue, activity: activity)
    }

    // MARK: - Layer-2 Native Messaging Fallbacks (iMessage / Steam / Discord)

    func messageFriendWithFallback(_ friend: FriendPresence, customText: String? = nil) {
        let invite = partyRelayService.inviteLink()
        let text = customText ?? "Hey \(friend.name.split(separator: " ").first.map(String.init) ?? friend.name) — hop into CAPSLOCK squad (#\(partyRoomCode)): \(invite)"

        if let steamID = friend.steamID, !steamID.isEmpty {
            _ = nativeMessageFallback.openSteamChat(steamID: steamID, message: text)
            postBanner("Opened Steam chat for \(friend.name) & copied room invite")
        } else if nativeMessageFallback.shareViaiMessage(text: text) {
            postBanner("Opened iMessage composer for \(friend.name)")
        } else {
            _ = nativeMessageFallback.openDiscordWithCopiedMessage(text)
            postBanner("Copied invite & opened Discord for \(friend.name)")
        }
    }

    func shareRoomViaiMessage() {
        let invite = partyRelayService.inviteLink()
        let text = "Join my CAPSLOCK E2EE squad room (#\(partyRoomCode)): \(invite)"
        if nativeMessageFallback.shareViaiMessage(text: text) {
            postBanner("Opened iMessage with E2EE room invite")
        } else {
            postBanner("Copied E2EE room invite to clipboard")
        }
    }

    private func mergeLiveRelayPeersIntoRoster(_ peers: [PartyOnlinePeer]) {
        for peer in peers where peer.peerId != partyRelayService.peerID {
            let liveID = "relay-\(peer.peerId)"
            let surf = SurfaceKind(rawValue: peer.surface) ?? .spawn
            if let idx = friends.firstIndex(where: { $0.id == liveID }) {
                friends[idx].activity = peer.activity
                friends[idx].surface = surf
                friends[idx].isOnline = true
                friends[idx].inParty = true
            } else {
                friends.insert(
                    FriendPresence(
                        id: liveID,
                        name: peer.name,
                        initials: GitHubSocialService.initials(from: peer.name),
                        surface: surf,
                        activity: peer.activity,
                        joinURI: nil,
                        inParty: true,
                        isSpeaking: false,
                        tintHex: "teal",
                        sourcePlatforms: ["CAPSLOCK", "E2EE"],
                        isOnline: true,
                        isLiveDiscovered: true
                    ),
                    at: 0
                )
            }
        }
    }
}

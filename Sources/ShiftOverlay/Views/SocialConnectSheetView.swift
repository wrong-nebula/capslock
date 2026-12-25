import AppKit
import SwiftUI

/// Self-contained Social Accounts & Friend Discovery panel for GitHub (`gh` CLI / Keychain PAT),
/// X (`@handle` + Mutuals Import + Challenge Share), Steam (`loginusers.vdf` + Web API Key),
/// Discord Rich Presence IPC, and `shift://friend` universal invites.
struct SocialConnectSheetView: View {
    let store: ShiftStore
    let onClose: () -> Void

    @State private var githubPAT = ""
    @State private var showGitHubPAT = false
    @State private var xHandleInput = ""
    @State private var xMutualsImport = ""
    @State private var showXImport = false
    @State private var blueskyHandleInput = ""
    @State private var obsPasswordInput = ""
    @State private var showOBSConfig = false
    @State private var steamAPIKey = ""
    @State private var steamIDInput = ""
    @State private var showSteamKeyInput = false
    @State private var pasteInviteInput = ""

    private var palette: ShiftPalette { store.palette }

    var body: some View {
        VStack(alignment: .leading, spacing: 0) {
            // Header
            HStack(spacing: 10) {
                VStack(alignment: .leading, spacing: 2) {
                    Text("CONNECT ACCOUNTS & FRIEND RADAR")
                        .font(ShiftTypography.mono(11.5, weight: .bold))
                        .tracking(0.8)
                        .foregroundStyle(palette.terminalGreen)
                    Text("Unify GitHub mutuals, X handles, Steam In-Game presence & Discord RPC")
                        .font(.system(size: 11.5))
                        .foregroundStyle(palette.secondaryText)
                }
                Spacer()
                Button(store.isSyncingSocial ? "Syncing..." : "Sync All") {
                    store.syncAllSocialGraphs()
                }
                .buttonStyle(ShiftSecondaryButtonStyle(palette: palette, compact: true))
                .disabled(store.isSyncingSocial)

                Button("Done", action: onClose)
                    .buttonStyle(ShiftPrimaryButtonStyle(palette: palette, compact: true))
            }
            .padding(14)
            .background(palette.footerBackground)

            Rectangle().fill(palette.divider).frame(height: 1)

            ScrollView {
                VStack(alignment: .leading, spacing: 12) {
                    githubSection
                    blueskySection
                    xSection
                    steamSection
                    discordAndInviteSection
                }
                .padding(14)
            }
            .scrollIndicators(.hidden)
        }
        .frame(width: 540, height: 500)
        .background(palette.panelBackground)
        .preferredColorScheme(store.appearance.colorScheme)
        .onAppear {
            if xHandleInput.isEmpty, let x = store.socialProfile(for: .x)?.externalID {
                xHandleInput = "@\(x)"
            }
            if blueskyHandleInput.isEmpty, let bsky = store.socialProfile(for: .bluesky)?.externalID {
                blueskyHandleInput = bsky
            }
            if steamIDInput.isEmpty, let sid = store.socialProfile(for: .steam)?.externalID {
                steamIDInput = sid
            }
        }
    }

    // MARK: - 1. GitHub Connect

    private var githubSection: some View {
        let profile = store.socialProfile(for: .github)
        return VStack(alignment: .leading, spacing: 9) {
            HStack(spacing: 8) {
                Image(systemName: SocialProvider.github.systemImage)
                    .font(.system(size: 13, weight: .bold))
                    .foregroundStyle(profile != nil ? palette.terminalGreen : palette.secondaryText)
                VStack(alignment: .leading, spacing: 1) {
                    HStack(spacing: 6) {
                        Text("GitHub")
                            .font(.system(size: 13.5, weight: .semibold))
                            .foregroundStyle(palette.primaryText)
                        if let profile {
                            statusBadge("\(profile.handle) · \(profile.authSource)", active: true)
                        } else {
                            statusBadge("Not connected", active: false)
                        }
                    }
                    Text("Discovers mutuals, real avatars, free @x cross-links & playable game repos")
                        .font(.system(size: 11.5))
                        .foregroundStyle(palette.secondaryText)
                }
                Spacer()
                if profile != nil {
                    Button("Disconnect") {
                        store.disconnectSocial(.github)
                    }
                    .buttonStyle(ShiftSecondaryButtonStyle(palette: palette, compact: true))
                } else {
                    Button(store.isSyncingSocial ? "Connecting..." : "Connect gh CLI") {
                        store.connectGitHubWithCLI()
                    }
                    .buttonStyle(ShiftPrimaryButtonStyle(palette: palette, compact: true))
                    .disabled(store.isSyncingSocial)
                }
            }

            HStack(spacing: 8) {
                Button(showGitHubPAT ? "Hide PAT" : "Use Personal Access Token (Keychain)") {
                    showGitHubPAT.toggle()
                }
                .buttonStyle(.plain)
                .font(ShiftTypography.mono(10.5, weight: .medium))
                .foregroundStyle(palette.mutedText)
                Spacer()
            }

            if showGitHubPAT {
                HStack(spacing: 8) {
                    SecureField("ghp_... (read:user scope, stored in macOS Keychain)", text: $githubPAT)
                        .textFieldStyle(.plain)
                        .font(ShiftTypography.mono(11.5))
                        .foregroundStyle(palette.primaryText)
                        .padding(.horizontal, 9)
                        .padding(.vertical, 6)
                        .background(palette.subtleFill, in: .rect(cornerRadius: 6))
                        .overlay {
                            RoundedRectangle(cornerRadius: 6).strokeBorder(palette.cardBorder, lineWidth: 1)
                        }
                    Button("Save & Sync") {
                        store.connectGitHub(pat: githubPAT)
                        githubPAT = ""
                        showGitHubPAT = false
                    }
                    .buttonStyle(ShiftPrimaryButtonStyle(palette: palette, compact: true))
                    .disabled(githubPAT.trimmingCharacters(in: .whitespacesAndNewlines).isEmpty)
                }
            }
        }
        .padding(12)
        .background(palette.cardFill, in: .rect(cornerRadius: 10))
        .overlay {
            RoundedRectangle(cornerRadius: 10)
                .strokeBorder(profile != nil ? palette.terminalGreenBorder : palette.cardBorder, lineWidth: 1)
        }
    }

    // MARK: - 1b. Bluesky ATProto Connect (100% Free Public API)

    private var blueskySection: some View {
        let profile = store.socialProfile(for: .bluesky)
        return VStack(alignment: .leading, spacing: 9) {
            HStack(spacing: 8) {
                Image(systemName: SocialProvider.bluesky.systemImage)
                    .font(.system(size: 13, weight: .bold))
                    .foregroundStyle(profile != nil ? palette.terminalGreen : palette.secondaryText)
                VStack(alignment: .leading, spacing: 1) {
                    HStack(spacing: 6) {
                        Text("Bluesky (ATProto)")
                            .font(.system(size: 13.5, weight: .semibold))
                            .foregroundStyle(palette.primaryText)
                        if let profile {
                            statusBadge("\(profile.handle) · Free ATProto", active: true)
                        } else {
                            statusBadge("No API key required", active: false)
                        }
                    }
                    Text("Pulls real Bluesky mutuals, avatars & playable bio links for free")
                        .font(.system(size: 11.5))
                        .foregroundStyle(palette.secondaryText)
                }
                Spacer()
                Button("Share on Bsky ↗") {
                    store.shareChallengeOnBluesky()
                }
                .buttonStyle(ShiftSecondaryButtonStyle(palette: palette, compact: true))
            }

            HStack(spacing: 8) {
                TextField("yourname.bsky.social", text: $blueskyHandleInput)
                    .textFieldStyle(.plain)
                    .font(ShiftTypography.mono(11.5))
                    .foregroundStyle(palette.primaryText)
                    .padding(.horizontal, 9)
                    .padding(.vertical, 6)
                    .background(palette.subtleFill, in: .rect(cornerRadius: 6))
                    .overlay {
                        RoundedRectangle(cornerRadius: 6).strokeBorder(palette.cardBorder, lineWidth: 1)
                    }
                    .onSubmit {
                        store.connectBluesky(handle: blueskyHandleInput)
                    }

                Button(profile != nil ? "Sync Bsky" : "Connect Bsky") {
                    store.connectBluesky(handle: blueskyHandleInput)
                }
                .buttonStyle(ShiftPrimaryButtonStyle(palette: palette, compact: true))
                .disabled(blueskyHandleInput.trimmingCharacters(in: .whitespacesAndNewlines).isEmpty || store.isSyncingSocial)
            }
        }
        .padding(12)
        .background(palette.cardFill, in: .rect(cornerRadius: 10))
        .overlay {
            RoundedRectangle(cornerRadius: 10)
                .strokeBorder(profile != nil ? palette.terminalGreenBorder : palette.cardBorder, lineWidth: 1)
        }
    }

    // MARK: - 2. X (Twitter) Connect

    private var xSection: some View {
        let profile = store.socialProfile(for: .x)
        return VStack(alignment: .leading, spacing: 9) {
            HStack(spacing: 8) {
                Image(systemName: SocialProvider.x.systemImage)
                    .font(.system(size: 13, weight: .bold))
                    .foregroundStyle(profile != nil ? palette.terminalGreen : palette.secondaryText)
                VStack(alignment: .leading, spacing: 1) {
                    HStack(spacing: 6) {
                        Text("X (Twitter)")
                            .font(.system(size: 13.5, weight: .semibold))
                            .foregroundStyle(palette.primaryText)
                        if let profile {
                            statusBadge("\(profile.handle) · \(profile.authSource)", active: true)
                        } else {
                            statusBadge("Link handle", active: false)
                        }
                    }
                    Text("Cross-links with GitHub mutuals, 1-click X Ghost Challenges & handle import")
                        .font(.system(size: 11.5))
                        .foregroundStyle(palette.secondaryText)
                }
                Spacer()
                Button("Share Run on X ↗") {
                    store.shareChallengeOnX()
                }
                .buttonStyle(ShiftSecondaryButtonStyle(palette: palette, compact: true))
            }

            HStack(spacing: 8) {
                TextField("@your_handle", text: $xHandleInput)
                    .textFieldStyle(.plain)
                    .font(ShiftTypography.mono(11.5))
                    .foregroundStyle(palette.primaryText)
                    .padding(.horizontal, 9)
                    .padding(.vertical, 6)
                    .background(palette.subtleFill, in: .rect(cornerRadius: 6))
                    .overlay {
                        RoundedRectangle(cornerRadius: 6).strokeBorder(palette.cardBorder, lineWidth: 1)
                    }
                    .onSubmit {
                        store.connectX(handle: xHandleInput)
                    }

                Button(profile != nil ? "Update @X" : "Link @X") {
                    store.connectX(handle: xHandleInput)
                }
                .buttonStyle(ShiftPrimaryButtonStyle(palette: palette, compact: true))
                .disabled(xHandleInput.trimmingCharacters(in: .whitespacesAndNewlines).isEmpty)

                Button(showXImport ? "Hide Import" : "Import Mutuals") {
                    showXImport.toggle()
                }
                .buttonStyle(ShiftSecondaryButtonStyle(palette: palette, compact: true))
            }

            if showXImport {
                VStack(alignment: .leading, spacing: 6) {
                    TextField("Paste @handles (comma/space) or X mutuals JSON array...", text: $xMutualsImport)
                        .textFieldStyle(.plain)
                        .font(ShiftTypography.mono(11.5))
                        .foregroundStyle(palette.primaryText)
                        .padding(.horizontal, 9)
                        .padding(.vertical, 6)
                        .background(palette.subtleFill, in: .rect(cornerRadius: 6))
                        .overlay {
                            RoundedRectangle(cornerRadius: 6).strokeBorder(palette.cardBorder, lineWidth: 1)
                        }
                    HStack {
                        Text("Duplicates with GitHub mutuals automatically merge into one card.")
                            .font(.system(size: 10.5))
                            .foregroundStyle(palette.mutedText)
                        Spacer()
                        Button("Import to Radar") {
                            store.importXMutuals(xMutualsImport)
                            xMutualsImport = ""
                            showXImport = false
                        }
                        .buttonStyle(ShiftPrimaryButtonStyle(palette: palette, compact: true))
                    }
                }
            }
        }
        .padding(12)
        .background(palette.cardFill, in: .rect(cornerRadius: 10))
        .overlay {
            RoundedRectangle(cornerRadius: 10)
                .strokeBorder(profile != nil ? palette.terminalGreenBorder : palette.cardBorder, lineWidth: 1)
        }
    }

    // MARK: - 3. Steam Friends Connect

    private var steamSection: some View {
        let profile = store.socialProfile(for: .steam)
        return VStack(alignment: .leading, spacing: 9) {
            HStack(spacing: 8) {
                Image(systemName: SocialProvider.steam.systemImage)
                    .font(.system(size: 13, weight: .bold))
                    .foregroundStyle(profile != nil ? palette.terminalGreen : palette.secondaryText)
                VStack(alignment: .leading, spacing: 1) {
                    HStack(spacing: 6) {
                        Text("Steam Friends")
                            .font(.system(size: 13.5, weight: .semibold))
                            .foregroundStyle(palette.primaryText)
                        if let profile {
                            statusBadge("\(profile.handle) · \(profile.authSource)", active: true)
                        } else {
                            statusBadge("Auto-detects loginusers.vdf", active: false)
                        }
                    }
                    Text("Live Steam friend roster, real avatars & real-time In-Game lobby joins")
                        .font(.system(size: 11.5))
                        .foregroundStyle(palette.secondaryText)
                }
                Spacer()
                Button(showSteamKeyInput ? "Hide Key" : "Web API Key") {
                    showSteamKeyInput.toggle()
                }
                .buttonStyle(ShiftSecondaryButtonStyle(palette: palette, compact: true))
            }

            if showSteamKeyInput {
                VStack(alignment: .leading, spacing: 6) {
                    HStack(spacing: 8) {
                        TextField("SteamID64 (auto-detected if Steam installed)", text: $steamIDInput)
                            .textFieldStyle(.plain)
                            .font(ShiftTypography.mono(11.5))
                            .foregroundStyle(palette.primaryText)
                            .padding(.horizontal, 9)
                            .padding(.vertical, 6)
                            .background(palette.subtleFill, in: .rect(cornerRadius: 6))
                            .overlay {
                                RoundedRectangle(cornerRadius: 6).strokeBorder(palette.cardBorder, lineWidth: 1)
                            }
                        Button("Get Free Key ↗") {
                            if let url = URL(string: "https://steamcommunity.com/dev/apikey") {
                                NSWorkspace.shared.open(url)
                            }
                        }
                        .buttonStyle(ShiftSecondaryButtonStyle(palette: palette, compact: true))
                    }

                    HStack(spacing: 8) {
                        SecureField("Steam Web API Key (stored in macOS Keychain)", text: $steamAPIKey)
                            .textFieldStyle(.plain)
                            .font(ShiftTypography.mono(11.5))
                            .foregroundStyle(palette.primaryText)
                            .padding(.horizontal, 9)
                            .padding(.vertical, 6)
                            .background(palette.subtleFill, in: .rect(cornerRadius: 6))
                            .overlay {
                                RoundedRectangle(cornerRadius: 6).strokeBorder(palette.cardBorder, lineWidth: 1)
                            }
                        Button("Connect Steam") {
                            store.connectSteam(apiKey: steamAPIKey, manualSteamID: steamIDInput)
                            steamAPIKey = ""
                            showSteamKeyInput = false
                        }
                        .buttonStyle(ShiftPrimaryButtonStyle(palette: palette, compact: true))
                    }
                }
            }
        }
        .padding(12)
        .background(palette.cardFill, in: .rect(cornerRadius: 10))
        .overlay {
            RoundedRectangle(cornerRadius: 10)
                .strokeBorder(profile != nil ? palette.terminalGreenBorder : palette.cardBorder, lineWidth: 1)
        }
    }

    // MARK: - 4. Discord Rich Presence + shift:// Invite Codes

    private var discordAndInviteSection: some View {
        VStack(alignment: .leading, spacing: 10) {
            HStack(spacing: 8) {
                Image(systemName: SocialProvider.discord.systemImage)
                    .font(.system(size: 13, weight: .bold))
                    .foregroundStyle(store.isDiscordRPCConnected ? palette.terminalGreen : palette.secondaryText)
                VStack(alignment: .leading, spacing: 1) {
                    HStack(spacing: 6) {
                        Text("Discord Rich Presence")
                            .font(.system(size: 13.5, weight: .semibold))
                            .foregroundStyle(palette.primaryText)
                        statusBadge(store.isDiscordRPCConnected ? "IPC Socket Live" : "Waiting for Discord", active: store.isDiscordRPCConnected)
                    }
                    Text("Broadcasts your active game, Spawn/Clay world or UE5 project via local IPC")
                        .font(.system(size: 11.5))
                        .foregroundStyle(palette.secondaryText)
                }
                Spacer()
                Button(store.discordRPCEnabled ? "Enabled ✓" : "Paused") {
                    store.toggleDiscordRPC()
                }
                .buttonStyle(ShiftSecondaryButtonStyle(palette: palette, compact: true))
            }

            Rectangle().fill(palette.divider).frame(height: 1)

            // Real OBS WebSocket v5 (:4455)
            VStack(alignment: .leading, spacing: 7) {
                HStack(spacing: 8) {
                    Text("OBS WEBSOCKET v5 (:4455)")
                        .font(ShiftTypography.mono(10.5, weight: .bold))
                        .foregroundStyle(palette.mutedText)
                    statusBadge(store.obsWebSocketOnline ? "Connected" : "Local :4455", active: store.obsWebSocketOnline)
                    Spacer()
                    Button("Save Replay") { store.triggerOBSReplaySave() }
                        .buttonStyle(ShiftSecondaryButtonStyle(palette: palette, compact: true))
                    Button(showOBSConfig ? "Hide" : "Password") { showOBSConfig.toggle() }
                        .buttonStyle(ShiftSecondaryButtonStyle(palette: palette, compact: true))
                }

                if showOBSConfig {
                    HStack(spacing: 8) {
                        SecureField("OBS WebSocket v5 password (Keychain)", text: $obsPasswordInput)
                            .textFieldStyle(.plain)
                            .font(ShiftTypography.mono(11.5))
                            .foregroundStyle(palette.primaryText)
                            .padding(.horizontal, 9)
                            .padding(.vertical, 6)
                            .background(palette.subtleFill, in: .rect(cornerRadius: 6))
                            .overlay {
                                RoundedRectangle(cornerRadius: 6).strokeBorder(palette.cardBorder, lineWidth: 1)
                            }
                        Button("Save") {
                            store.saveOBSPassword(obsPasswordInput)
                            obsPasswordInput = ""
                            showOBSConfig = false
                        }
                        .buttonStyle(ShiftPrimaryButtonStyle(palette: palette, compact: true))
                    }
                }
            }

            Rectangle().fill(palette.divider).frame(height: 1)

            VStack(alignment: .leading, spacing: 7) {
                HStack {
                    Text("CAPSLOCK UNIVERSAL INVITE (`capslock://`)")
                        .font(ShiftTypography.mono(10.5, weight: .bold))
                        .foregroundStyle(palette.mutedText)
                    Spacer()
                    Button("Copy My Invite Link") {
                        store.copyMyShiftInviteLink()
                    }
                    .buttonStyle(ShiftPrimaryButtonStyle(palette: palette, compact: true))
                }

                HStack(spacing: 8) {
                    TextField("Paste a friend's capslock://friend?... link to pair human + AI agent", text: $pasteInviteInput)
                        .textFieldStyle(.plain)
                        .font(ShiftTypography.mono(11.5))
                        .foregroundStyle(palette.primaryText)
                        .padding(.horizontal, 9)
                        .padding(.vertical, 6)
                        .background(palette.subtleFill, in: .rect(cornerRadius: 6))
                        .overlay {
                            RoundedRectangle(cornerRadius: 6).strokeBorder(palette.cardBorder, lineWidth: 1)
                        }
                        .onSubmit {
                            store.importShiftInviteLink(pasteInviteInput)
                            pasteInviteInput = ""
                        }
                    Button("Pair ⏎") {
                        store.importShiftInviteLink(pasteInviteInput)
                        pasteInviteInput = ""
                    }
                    .buttonStyle(ShiftSecondaryButtonStyle(palette: palette, compact: true))
                    .disabled(pasteInviteInput.trimmingCharacters(in: .whitespacesAndNewlines).isEmpty)
                }
            }
        }
        .padding(12)
        .background(palette.cardFill, in: .rect(cornerRadius: 10))
        .overlay {
            RoundedRectangle(cornerRadius: 10)
                .strokeBorder(palette.cardBorder, lineWidth: 1)
        }
    }

    private func statusBadge(_ text: String, active: Bool) -> some View {
        Text(text)
            .font(ShiftTypography.mono(9.5, weight: .semibold))
            .padding(.horizontal, 6)
            .padding(.vertical, 2)
            .background(active ? palette.terminalGreenFill : palette.subtleFill, in: .rect(cornerRadius: 4))
            .foregroundStyle(active ? palette.terminalGreen : palette.mutedText)
            .lineLimit(1)
    }
}

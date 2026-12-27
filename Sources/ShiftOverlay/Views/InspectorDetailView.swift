import SwiftUI

/// Refined Command & Type-Anywhere Search Side Inspector.
/// Shows rich live cover art for games, real avatars for friends, inline Live-Ops sliders,
/// and a pinned bottom execution dock.
struct InspectorDetailView: View {
    let store: ShiftStore
    let command: ShiftCommand?

    private var palette: ShiftPalette { store.palette }

    var body: some View {
        VStack(spacing: 0) {
            if let command {
                ScrollView {
                    VStack(alignment: .leading, spacing: 14) {
                        // Optional rich cover preview when searching a game / world
                        if command.category == .experience,
                           let exp = store.experiences.first(where: { $0.id == command.targetID }) {
                            WorldArtworkBannerView(
                                style: ShiftStore.artworkStyleFor(surface: exp.surface),
                                palette: palette,
                                artworkName: exp.artworkName,
                                localImagePath: exp.localImagePath,
                                remoteImageURL: exp.remoteImageURL,
                                customCoverURL: store.stats(for: exp.id).customCoverURL,
                                appIconPath: exp.filePath
                            )
                            .frame(height: 126)
                            .clipShape(.rect(cornerRadius: 10))
                            .overlay {
                                RoundedRectangle(cornerRadius: 10).strokeBorder(Color.white.opacity(0.10), lineWidth: 0.9)
                            }
                        }

                        // Header Icon + Title
                        HStack(spacing: 12) {
                            Image(systemName: command.surface.systemImage)
                                .font(.system(size: 18, weight: .semibold))
                                .foregroundStyle(palette.terminalGreen)
                                .frame(width: 40, height: 40)
                                .background(palette.terminalGreenFill, in: .rect(cornerRadius: 10))
                                .overlay {
                                    RoundedRectangle(cornerRadius: 10)
                                        .strokeBorder(palette.terminalGreenBorder, lineWidth: 1)
                                }

                            VStack(alignment: .leading, spacing: 2.5) {
                                Text(command.category.rawValue.uppercased())
                                    .font(ShiftTypography.mono(10, weight: .bold))
                                    .tracking(0.8)
                                    .foregroundStyle(palette.terminalGreen)
                                Text(command.title)
                                    .font(.system(size: 15.5, weight: .bold))
                                    .foregroundStyle(palette.primaryText)
                                    .lineLimit(2)
                            }
                        }

                        Text(command.subtitle)
                            .font(.system(size: 12.5))
                            .foregroundStyle(palette.secondaryText)
                            .lineSpacing(2.5)

                        if command.actionTag == "tune_param",
                           let param = store.activeLiveSession.tunables.first(where: { $0.key == command.targetID }) {
                            VStack(alignment: .leading, spacing: 11) {
                                HStack {
                                    Text("INLINE LIVE SLIDER")
                                        .font(ShiftTypography.mono(10, weight: .bold))
                                        .foregroundStyle(palette.terminalGreen)
                                    Spacer()
                                    Text("\(String(format: param.step >= 1 ? "%.0f" : "%.2f", param.value))\(param.unit ?? "")")
                                        .font(ShiftTypography.mono(14, weight: .bold))
                                        .foregroundStyle(palette.primaryText)
                                        .monospacedDigit()
                                }

                                Slider(
                                    value: Binding(
                                        get: { param.value },
                                        set: { store.updateLiveParam(key: param.key, value: $0, source: "Search Slider") }
                                    ),
                                    in: param.minValue...param.maxValue,
                                    step: param.step
                                )
                                .tint(palette.terminalGreen)

                                Text("Pushes immediately to \(store.activeLiveSession.title) via :\(String(store.daemonPort))/v1/live/params")
                                    .font(.system(size: 11.5))
                                    .foregroundStyle(palette.secondaryText)
                            }
                            .padding(12)
                            .background(palette.cardFill, in: .rect(cornerRadius: 10))
                            .overlay {
                                RoundedRectangle(cornerRadius: 10).strokeBorder(palette.terminalGreenBorder, lineWidth: 1)
                            }
                        } else if command.category == .integration,
                                  let spec = store.integrations.first(where: { $0.id == command.targetID }) {
                            VStack(alignment: .leading, spacing: 10) {
                                metaCard {
                                    metaRow("PROTOCOL", value: spec.protocolDescription)
                                    Rectangle().fill(palette.divider).frame(height: 1)
                                    metaRow("ENDPOINT", value: spec.endpointOrScheme, monospaced: true)
                                }

                                Text("INTEGRATION FLOWS")
                                    .font(ShiftTypography.mono(10, weight: .bold))
                                    .tracking(0.8)
                                    .foregroundStyle(palette.mutedText)
                                    .padding(.top, 2)

                                VStack(alignment: .leading, spacing: 7) {
                                    ForEach(spec.flows, id: \.self) { flow in
                                        HStack(alignment: .top, spacing: 8) {
                                            Text("→")
                                                .font(ShiftTypography.mono(12, weight: .bold))
                                                .foregroundStyle(palette.terminalGreen)
                                            Text(flow)
                                                .font(.system(size: 12.5))
                                                .foregroundStyle(palette.primaryText)
                                                .lineSpacing(2)
                                        }
                                    }
                                }
                            }
                        } else if command.category == .agent,
                                  let agent = store.agents.first(where: { $0.id == command.targetID }) {
                            VStack(alignment: .leading, spacing: 10) {
                                metaCard {
                                    metaRow("HANDLE", value: "\(agent.handle) (\(agent.vendor.productLabel))", monospaced: true)
                                    Rectangle().fill(palette.divider).frame(height: 1)
                                    metaRow("OWNER", value: agent.ownerName)
                                    Rectangle().fill(palette.divider).frame(height: 1)
                                    metaRow("SCOPE", value: "\(agent.permission.shortLabel) — \(agent.permission.description)")
                                    Rectangle().fill(palette.divider).frame(height: 1)
                                    metaRow("ENDPOINT", value: agent.endpoint, monospaced: true)
                                }
                                Button("Cycle Scope (\(agent.permission.shortLabel))") {
                                    store.cyclePermission(for: agent.id)
                                }
                                .buttonStyle(ShiftSecondaryButtonStyle(palette: palette, compact: true))
                                if agent.status == .working {
                                    ProgressView(value: agent.progress)
                                        .tint(palette.terminalGreen)
                                }
                            }
                        } else if command.category == .friend,
                                  let friend = store.friends.first(where: { $0.id == command.targetID }) {
                            VStack(alignment: .leading, spacing: 10) {
                                metaCard {
                                    metaRow("SURFACE", value: friend.surface.displayName)
                                    Rectangle().fill(palette.divider).frame(height: 1)
                                    metaRow("PARTY", value: friend.inParty ? "Connected in Voice" : "Not in Party")
                                    if !friend.linkedPlatformBadges.isEmpty {
                                        Rectangle().fill(palette.divider).frame(height: 1)
                                        metaRow("ACCOUNTS", value: friend.linkedPlatformBadges.joined(separator: " · "), monospaced: true)
                                    }
                                }
                                Button(friend.inParty ? "Copy Instant Portal Link" : "Pull into Party") {
                                    store.pullFriendToParty(friend.id)
                                }
                                .buttonStyle(ShiftSecondaryButtonStyle(palette: palette))
                            }
                        } else {
                            metaCard {
                                metaRow("ACTIVE CONTEXT", value: "Routes into \(command.surface.displayName) while keeping Party voice and AI agents synced.")
                            }
                        }
                    }
                    .padding(16)
                }
                .scrollIndicators(.hidden)

                Rectangle().fill(palette.divider).frame(height: 1)

                // Sticky Bottom Execute Dock
                HStack(spacing: 8) {
                    Button {
                        store.execute(command: command)
                    } label: {
                        HStack(spacing: 6) {
                            Text("Run Action")
                                .font(.system(size: 12.5, weight: .semibold))
                            Text("⏎")
                                .font(ShiftTypography.mono(11, weight: .bold))
                                .opacity(0.8)
                        }
                        .frame(maxWidth: .infinity)
                    }
                    .buttonStyle(ShiftPrimaryButtonStyle(palette: palette))
                }
                .padding(.horizontal, 16)
                .padding(.vertical, 11)
                .background(palette.footerBackground)
            } else {
                ContentUnavailableView(
                    "No Matching Commands",
                    systemImage: "terminal",
                    description: Text("Try searching for Meshy, Steam, Unreal, Spawn, Savi, VRChat, or a friend.")
                )
                .frame(maxWidth: .infinity, maxHeight: .infinity)
            }
        }
        .frame(maxWidth: .infinity, maxHeight: .infinity, alignment: .topLeading)
        .background(palette.inspectorBackground)
    }

    private func metaCard<Content: View>(@ViewBuilder content: () -> Content) -> some View {
        VStack(alignment: .leading, spacing: 8) {
            content()
        }
        .padding(11)
        .frame(maxWidth: .infinity, alignment: .leading)
        .background(palette.cardFill, in: .rect(cornerRadius: 10))
        .overlay {
            RoundedRectangle(cornerRadius: 10).strokeBorder(palette.cardBorder, lineWidth: 1)
        }
    }

    private func metaRow(_ label: String, value: String, monospaced: Bool = false) -> some View {
        VStack(alignment: .leading, spacing: 2.5) {
            Text(label)
                .font(ShiftTypography.mono(9.5, weight: .bold))
                .tracking(0.7)
                .foregroundStyle(palette.mutedText)
            Text(value)
                .font(monospaced ? ShiftTypography.mono(11.5) : .system(size: 12.5, weight: .medium))
                .foregroundStyle(palette.primaryText)
                .textSelection(.enabled)
        }
    }
}

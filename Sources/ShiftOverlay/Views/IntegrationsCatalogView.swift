import SwiftUI

struct IntegrationsCatalogView: View {
    let store: ShiftStore
    @State private var showsDeveloper = false

    private var palette: ShiftPalette { store.palette }

    /// Running apps first, then installed, then ones we can't check, then missing ones.
    private var apps: [IntegrationSpec] {
        let all = store.integrations
        return (0...3).flatMap { rank in all.filter { $0.listRank == rank } }
    }

    var body: some View {
        StudioPage(isBottomOpen: showsDeveloper) {
            StudioSection(title: "Apps", palette: palette) {
                StudioRows(palette: palette) {
                    ForEach(apps) { appRow($0) }
                }
            }

            StudioSection(
                title: "AI tools",
                note: "Found in your other AI apps. Keys and passwords stay hidden.",
                palette: palette
            ) {
                if store.discoveredMCPServers.isEmpty {
                    Text("None found. Tools you add to Claude Desktop, Cursor or Antigravity show up here.")
                        .font(.system(size: 13))
                        .foregroundStyle(palette.secondaryText)
                } else {
                    StudioRows(palette: palette) {
                        ForEach(store.discoveredMCPServers) { server in
                            StudioRow(title: server.name, palette: palette) {
                                Text("From \(server.sourceLabel)")
                                    .font(.system(size: 12.5))
                                    .foregroundStyle(palette.secondaryText)
                            }
                            .help("\(server.transport) · \(server.targetSummary)")
                        }
                    }
                }
            }

            StudioSection(
                title: "Extensions",
                note: "Extra commands you can click or say.",
                palette: palette
            ) {
                StudioQuietButton(title: "Open folder", palette: palette) { store.openConfigFolder("extensions") }
            } content: {
                if store.userExtensions.isEmpty {
                    Text("None yet. Add an extension file to the folder, then reload.")
                        .font(.system(size: 13))
                        .foregroundStyle(palette.secondaryText)
                } else {
                    StudioRows(palette: palette) {
                        ForEach(store.userExtensions) { ext in
                            ForEach(ext.commands) { command in
                                StudioRow(
                                    title: command.title,
                                    detail: command.voicePhrase.map { "Say \"\($0)\"" },
                                    palette: palette
                                ) {
                                    Button("Run") { store.runUserExtensionCommand(command, extensionName: ext.name) }
                                        .buttonStyle(ShiftSecondaryButtonStyle(palette: palette, compact: true))
                                        .accessibilityLabel("Run \(command.title)")
                                }
                                .help("\(ext.name) \(ext.version)")
                            }
                        }
                    }
                }
            }

            StudioDisclosure(title: "For developers", palette: palette, isExpanded: $showsDeveloper) {
                StudioRows(palette: palette) {
                    StudioRow(
                        title: store.isLocalDaemonOnline ? "Local bridge is on" : "Local bridge is off",
                        detail: "http://127.0.0.1:\(String(store.daemonPort)) with /v1/state, /v1/relay, /v1/agent/progress and /v1/voice",
                        palette: palette
                    ) {
                        Button("Copy test command", action: store.copyDaemonCurlExample)
                            .buttonStyle(ShiftSecondaryButtonStyle(palette: palette, compact: true))
                    }
                    StudioRow(
                        title: "Reload from disk",
                        detail: "Picks up changes to extensions, AI tools and Shifts.",
                        palette: palette
                    ) {
                        Button("Reload", action: store.reloadExtensionsAndMCP)
                            .buttonStyle(ShiftSecondaryButtonStyle(palette: palette, compact: true))
                    }
                }
            }
        }
    }

    private func appRow(_ spec: IntegrationSpec) -> some View {
        HStack(spacing: 12) {
            Image(systemName: spec.surface.systemImage)
                .font(.system(size: 14))
                .foregroundStyle(palette.secondaryText)
                .frame(width: 20)
                .accessibilityHidden(true)
            VStack(alignment: .leading, spacing: 2) {
                Text(spec.plainName)
                    .font(.system(size: 13, weight: .medium))
                    .foregroundStyle(palette.primaryText)
                if let status = spec.checkedStatus {
                    HStack(spacing: 5) {
                        if spec.status == .connected {
                            Circle().fill(palette.terminalGreen).frame(width: 6, height: 6)
                        }
                        Text(status)
                    }
                    .font(.system(size: 12))
                    .foregroundStyle(palette.secondaryText)
                } else {
                    Text(spec.plainCategory)
                        .font(.system(size: 12))
                        .foregroundStyle(palette.secondaryText)
                }
            }
            Spacer(minLength: 12)
            if let action = spec.plainAction {
                Button(action) { store.runIntegrationQuickAction(spec) }
                    .buttonStyle(ShiftSecondaryButtonStyle(palette: palette, compact: true))
            }
        }
        .padding(.horizontal, 14)
        .padding(.vertical, 10)
        .frame(minHeight: 44)
        .help("\(spec.protocolDescription)\n\(spec.endpointOrScheme)")
    }
}

private extension IntegrationSpec {
    var plainName: String {
        id == "shift_mesh" ? "Agent Mesh" : name
    }

    var plainCategory: String {
        id == "shift_mesh" ? "Lets AI agents work together" : category
    }

    var listRank: Int {
        guard checkedStatus != nil else { return 2 }
        switch status {
        case .connected: return 0
        case .detected: return 1
        case .available: return 3
        }
    }

    /// Only the apps whose state is really looked up get a status. The others have a fixed value in the store.
    var checkedStatus: String? {
        guard ["steam", "unreal", "discord", "obs", "blender", "unity_godot"].contains(id) else { return nil }
        switch status {
        case .connected: return "Running"
        case .detected: return "Installed"
        case .available: return "Not found on this Mac"
        }
    }

    /// `nil` for connectors whose quick action is not implemented yet, so no button promises something it can't do.
    var plainAction: String? {
        switch quickActionKind {
        case "mesh_open": "Open"
        case "steam_friends": "Open friends"
        case "ue_remote_ping": "Test connection"
        case "spawn_portal": "Open and copy link"
        case "discord_voice": "Open"
        case "vrchat_osc": "Send test message"
        case "obs_replay": "Save replay"
        default: nil
        }
    }
}

import SwiftUI

struct IntegrationsCatalogView: View {
    let store: ShiftStore

    private var palette: ShiftPalette { store.palette }

    var body: some View {
        ScrollView {
            VStack(alignment: .leading, spacing: 18) {
                // 1. Live Local Mesh Daemon Card
                HStack(spacing: 12) {
                    Circle()
                        .fill(store.isLocalDaemonOnline ? palette.terminalGreen : palette.mutedRed)
                        .frame(width: 9, height: 9)
                    VStack(alignment: .leading, spacing: 2) {
                        Text("LOCAL MESH DAEMON · http://127.0.0.1:\(String(store.daemonPort))")
                            .font(.system(size: 12.5, weight: .bold, design: .monospaced))
                            .foregroundStyle(palette.primaryText)
                        Text("Routes: GET /v1/state · POST /v1/relay · POST /v1/agent/progress · POST /v1/voice")
                            .font(.system(size: 11.5, design: .monospaced))
                            .foregroundStyle(palette.secondaryText)
                    }
                    Spacer()
                    Button("Copy curl Test", action: store.copyDaemonCurlExample)
                        .buttonStyle(ShiftPrimaryButtonStyle(palette: palette, compact: true))
                    Button("Reload Disk", action: store.reloadExtensionsAndMCP)
                        .buttonStyle(ShiftSecondaryButtonStyle(palette: palette, compact: true))
                }
                .padding(14)
                .background(palette.terminalGreenFill, in: .rect(cornerRadius: 12))
                .overlay {
                    RoundedRectangle(cornerRadius: 12).strokeBorder(palette.terminalGreenBorder, lineWidth: 1)
                }

                // 2. Auto-Imported MCP Servers (Antigravity / Claude Desktop / Cursor)
                VStack(alignment: .leading, spacing: 8) {
                    HStack {
                        Text("AUTO-IMPORTED MCP SERVERS (\(store.discoveredMCPServers.count))")
                            .font(.system(size: 11.5, weight: .semibold, design: .monospaced))
                            .tracking(0.8)
                            .foregroundStyle(palette.mutedText)
                        Spacer()
                        Text("Secrets redacted automatically")
                            .font(.system(size: 11, design: .monospaced))
                            .foregroundStyle(palette.mutedText)
                    }

                    if store.discoveredMCPServers.isEmpty {
                        Text("No MCP servers detected in ~/.gemini/config/mcp_config.json, Claude Desktop, or Cursor.")
                            .font(.system(size: 12.5))
                            .foregroundStyle(palette.secondaryText)
                            .padding(12)
                            .frame(maxWidth: .infinity, alignment: .leading)
                            .background(palette.cardFill, in: .rect(cornerRadius: 10))
                    } else {
                        LazyVGrid(
                            columns: [GridItem(.flexible(), spacing: 10), GridItem(.flexible(), spacing: 10)],
                            spacing: 10
                        ) {
                            ForEach(store.discoveredMCPServers) { mcp in
                                HStack(spacing: 10) {
                                    Circle().fill(palette.terminalGreen).frame(width: 7, height: 7)
                                    VStack(alignment: .leading, spacing: 2) {
                                        HStack(spacing: 6) {
                                            Text(mcp.name)
                                                .font(.system(size: 13.5, weight: .bold, design: .monospaced))
                                                .foregroundStyle(palette.primaryText)
                                            Text(mcp.sourceLabel.uppercased())
                                                .font(.system(size: 10, weight: .bold, design: .monospaced))
                                                .padding(.horizontal, 5)
                                                .padding(.vertical, 1.5)
                                                .background(palette.monoBadgeFill, in: .rect(cornerRadius: 4))
                                                .foregroundStyle(palette.secondaryText)
                                        }
                                        Text("\(mcp.transport) · \(mcp.targetSummary)")
                                            .font(.system(size: 11.5, design: .monospaced))
                                            .foregroundStyle(palette.mutedText)
                                            .lineLimit(1)
                                    }
                                    Spacer(minLength: 0)
                                }
                                .padding(11)
                                .background(palette.cardFill, in: .rect(cornerRadius: 10))
                                .overlay {
                                    RoundedRectangle(cornerRadius: 10).strokeBorder(palette.cardBorder, lineWidth: 1)
                                }
                            }
                        }
                    }
                }

                // 3. Drop-In User Extensions (~/.config/capslock/extensions/)
                VStack(alignment: .leading, spacing: 8) {
                    HStack {
                        Text("DROP-IN EXTENSIONS (~/.config/capslock/extensions/)")
                            .font(.system(size: 11.5, weight: .semibold, design: .monospaced))
                            .tracking(0.8)
                            .foregroundStyle(palette.mutedText)
                        Spacer()
                        Button("Open Folder") {
                            store.openConfigFolder("extensions")
                        }
                        .buttonStyle(ShiftSecondaryButtonStyle(palette: palette, compact: true))
                    }

                    ForEach(store.userExtensions) { ext in
                        VStack(alignment: .leading, spacing: 8) {
                            HStack {
                                Text(ext.name)
                                    .font(.system(size: 14, weight: .semibold))
                                    .foregroundStyle(palette.primaryText)
                                Text("v\(ext.version)")
                                    .font(.system(size: 11, design: .monospaced))
                                    .foregroundStyle(palette.mutedText)
                                Spacer()
                                Text("\(ext.commands.count) commands · T0 voice enabled")
                                    .font(.system(size: 11, design: .monospaced))
                                    .foregroundStyle(palette.terminalGreen)
                            }
                            HStack(spacing: 8) {
                                ForEach(ext.commands) { cmd in
                                    Button(cmd.title) {
                                        store.runUserExtensionCommand(cmd, extensionName: ext.name)
                                    }
                                    .buttonStyle(ShiftSecondaryButtonStyle(palette: palette, compact: true))
                                }
                            }
                        }
                        .padding(13)
                        .background(palette.cardFill, in: .rect(cornerRadius: 11))
                        .overlay {
                            RoundedRectangle(cornerRadius: 11).strokeBorder(palette.cardBorder, lineWidth: 1)
                        }
                    }
                }

                // 4. Built-in Gaming / VR / Engine Connectors
                VStack(alignment: .leading, spacing: 8) {
                    Text("BUILT-IN CONNECTORS")
                        .font(.system(size: 11.5, weight: .semibold, design: .monospaced))
                        .tracking(0.8)
                        .foregroundStyle(palette.mutedText)

                    LazyVGrid(
                        columns: [GridItem(.flexible(), spacing: 14), GridItem(.flexible(), spacing: 14)],
                        spacing: 14
                    ) {
                        ForEach(store.integrations) { spec in
                            let isLive = spec.status == .connected
                            VStack(alignment: .leading, spacing: 10) {
                                HStack(spacing: 10) {
                                    Image(systemName: spec.surface.systemImage)
                                        .font(.system(size: 14, weight: .semibold))
                                        .foregroundStyle(isLive ? palette.terminalGreen : palette.secondaryText)
                                        .frame(width: 32, height: 32)
                                        .background(isLive ? palette.terminalGreenFill : palette.monoBadgeFill, in: .rect(cornerRadius: 8))
                                        .overlay {
                                            RoundedRectangle(cornerRadius: 8)
                                                .strokeBorder(isLive ? palette.terminalGreenBorder : palette.monoBadgeBorder, lineWidth: 1)
                                        }

                                    VStack(alignment: .leading, spacing: 1) {
                                        Text(spec.name)
                                            .font(.system(size: 14.5, weight: .semibold))
                                            .foregroundStyle(palette.primaryText)
                                        Text(spec.category)
                                            .font(.system(size: 12))
                                            .foregroundStyle(palette.mutedText)
                                    }

                                    Spacer()

                                    Text(spec.status.label.uppercased())
                                        .font(.system(size: 10.5, weight: .semibold, design: .monospaced))
                                        .padding(.horizontal, 7)
                                        .padding(.vertical, 3)
                                        .background(isLive ? palette.terminalGreenFill : palette.monoBadgeFill, in: .rect(cornerRadius: 5))
                                        .overlay {
                                            RoundedRectangle(cornerRadius: 5)
                                                .strokeBorder(isLive ? palette.terminalGreenBorder : palette.monoBadgeBorder, lineWidth: 0.75)
                                        }
                                        .foregroundStyle(isLive ? palette.terminalGreen : palette.secondaryText)
                                }

                                Text(spec.protocolDescription)
                                    .font(.system(size: 12.5))
                                    .foregroundStyle(palette.secondaryText)

                                Text(spec.endpointOrScheme)
                                    .font(.system(size: 11.5, design: .monospaced))
                                    .foregroundStyle(palette.mutedText)
                                    .lineLimit(1)

                                Spacer(minLength: 2)

                                Button(spec.quickActionTitle) {
                                    store.runIntegrationQuickAction(spec)
                                }
                                .buttonStyle(ShiftSecondaryButtonStyle(palette: palette, compact: true))
                            }
                            .padding(14)
                            .background(palette.cardFill, in: .rect(cornerRadius: 12))
                            .overlay {
                                RoundedRectangle(cornerRadius: 12).strokeBorder(palette.cardBorder, lineWidth: 1)
                            }
                        }
                    }
                }
            }
            .padding(16)
        }
        .scrollIndicators(.hidden)
    }
}

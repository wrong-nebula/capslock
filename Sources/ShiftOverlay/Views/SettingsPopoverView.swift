import SwiftUI

/// Compact ⋯ Settings popover that keeps the main Overlay header decluttered
/// while keeping Themes, Shortcuts, Auto-HUD overrides, and the local bridge 1 click away.
struct SettingsPopoverView: View {
    @Bindable var store: ShiftStore
    let onClose: () -> Void
    @State private var showingRecorder = false
    @State private var showingSocialConnect = false

    private var palette: ShiftPalette { store.palette }

    var body: some View {
        VStack(alignment: .leading, spacing: 14) {
            HStack {
                Text("CAPSLOCK SETTINGS")
                    .font(ShiftTypography.mono(11.5, weight: .bold))
                    .tracking(0.8)
                    .foregroundStyle(palette.terminalGreen)
                Spacer()
                Button("Done", action: onClose)
                    .buttonStyle(ShiftSecondaryButtonStyle(palette: palette, compact: true))
            }
            .padding(.horizontal, 16)

            // The list is taller than a laptop screen, so it scrolls under the header
            ScrollView {
                settingsList
                    .padding(.horizontal, 16)
                    .padding(.bottom, 16)
            }
        }
        .padding(.top, 16)
        .frame(width: 340, height: 640)
        .background(palette.panelBackground)
        .preferredColorScheme(store.appearance.colorScheme)
    }

    private var settingsList: some View {
        VStack(alignment: .leading, spacing: 14) {
            // 1. Themes Grid
            VStack(alignment: .leading, spacing: 6) {
                Text("THEME")
                    .font(ShiftTypography.mono(10.5, weight: .semibold))
                    .foregroundStyle(palette.mutedText)

                LazyVGrid(columns: [GridItem(.flexible(), spacing: 6), GridItem(.flexible(), spacing: 6)], spacing: 6) {
                    ForEach(OverlayAppearance.allCases) { theme in
                        let preview = ShiftPalette(appearance: theme)
                        let selected = store.appearance == theme
                        Button {
                            store.setAppearance(theme)
                        } label: {
                            HStack(spacing: 7) {
                                Circle()
                                    .fill(preview.terminalGreen)
                                    .frame(width: 9, height: 9)
                                Text(theme.label)
                                    .font(.system(size: 12, weight: selected ? .semibold : .medium))
                                    .foregroundStyle(palette.primaryText)
                                    .lineLimit(1)
                                Spacer(minLength: 0)
                            }
                            .padding(.horizontal, 8)
                            .padding(.vertical, 6)
                            .background(selected ? palette.terminalGreenFill : palette.cardFill, in: .rect(cornerRadius: 7))
                            .overlay {
                                RoundedRectangle(cornerRadius: 7)
                                    .strokeBorder(selected ? palette.terminalGreenBorder : palette.cardBorder, lineWidth: 1)
                            }
                        }
                        .buttonStyle(.plain)
                    }
                }
            }

            Rectangle().fill(palette.divider).frame(height: 1)

            // 2. Global Shortcuts
            VStack(alignment: .leading, spacing: 8) {
                Text("GLOBAL SHORTCUTS")
                    .font(ShiftTypography.mono(10.5, weight: .semibold))
                    .foregroundStyle(palette.mutedText)

                HStack {
                    Text("Overlay Toggle")
                        .font(.system(size: 12.5))
                        .foregroundStyle(palette.primaryText)
                    Spacer()
                    Button(store.activeShortcut.displayString) {
                        showingRecorder.toggle()
                    }
                    .buttonStyle(ShiftSecondaryButtonStyle(palette: palette, compact: true))
                    .popover(isPresented: $showingRecorder, arrowEdge: .trailing) {
                        ShortcutRecorderView(store: store) {
                            showingRecorder = false
                        }
                    }
                }

                HStack {
                    Text("Voice Push-to-Talk")
                        .font(.system(size: 12.5))
                        .foregroundStyle(palette.primaryText)
                    Spacer()
                    Text(store.activeVoiceShortcut?.displayString ?? "⌃⌥V")
                        .font(ShiftTypography.mono(11.5, weight: .semibold))
                        .foregroundStyle(palette.secondaryText)
                        .padding(.horizontal, 8)
                        .padding(.vertical, 4)
                        .background(palette.subtleFill, in: .rect(cornerRadius: 5))
                }

                HStack {
                    VStack(alignment: .leading, spacing: 1) {
                        Text("Physical ⇪ Caps Lock Mode")
                            .font(.system(size: 12.5, weight: .semibold))
                            .foregroundStyle(palette.primaryText)
                        Text("Tap ⇪ Overlay · Hold ⇪ Voice · ⇧⇪ ALL CAPS")
                            .font(.system(size: 10))
                            .foregroundStyle(palette.secondaryText)
                    }
                    Spacer()
                    Toggle("Physical Caps Lock", isOn: capsLockTriggerBinding)
                        .labelsHidden()
                        .toggleStyle(.switch)
                        .controlSize(.small)
                        .tint(palette.terminalGreen)
                }

                HStack {
                    Text("Launch at Login")
                        .font(.system(size: 12.5))
                        .foregroundStyle(palette.primaryText)
                    Spacer()
                    Toggle("Launch at Login", isOn: launchAtLoginBinding)
                        .labelsHidden()
                        .toggleStyle(.switch)
                        .controlSize(.small)
                        .tint(palette.terminalGreen)
                }

                HStack {
                    VStack(alignment: .leading, spacing: 1) {
                        Text("Clean Mode (Hide Sample Friends)")
                            .font(.system(size: 12))
                            .foregroundStyle(palette.primaryText)
                        Text("Only show real connected GitHub/Steam/E2EE friends")
                            .font(.system(size: 10))
                            .foregroundStyle(palette.secondaryText)
                    }
                    Spacer()
                    Toggle("Hide Demo Data", isOn: hideDemoDataBinding)
                        .labelsHidden()
                        .toggleStyle(.switch)
                        .controlSize(.small)
                        .tint(palette.terminalGreen)
                }
            }

            Rectangle().fill(palette.divider).frame(height: 1)

            // 3. Smart Auto-HUD + Manual Overrides
            VStack(alignment: .leading, spacing: 8) {
                HStack {
                    VStack(alignment: .leading, spacing: 1) {
                        Text("Smart Auto-HUD")
                            .font(.system(size: 13, weight: .semibold))
                            .foregroundStyle(palette.primaryText)
                        Text("Shows Ghost, Agent & Voice chips only when live")
                            .font(.system(size: 11))
                            .foregroundStyle(palette.secondaryText)
                    }
                    Spacer()
                    Toggle("Auto HUD", isOn: autoHUDBinding)
                        .labelsHidden()
                        .toggleStyle(.switch)
                        .controlSize(.small)
                        .tint(palette.terminalGreen)
                }

                if !store.hudPins.autoMode {
                    HStack(spacing: 6) {
                        manualPinChip("Ghost", active: store.hudPins.showLiveGhost) {
                            store.togglePin(\.showLiveGhost, label: "Ghost HUD")
                        }
                        manualPinChip("Party", active: store.hudPins.showParty) {
                            store.togglePin(\.showParty, label: "Party HUD")
                        }
                        manualPinChip("Agent", active: store.hudPins.showAgentProgress) {
                            store.togglePin(\.showAgentProgress, label: "Agent HUD")
                        }
                        manualPinChip("Perf", active: store.hudPins.showSurfaceTelemetry) {
                            store.togglePin(\.showSurfaceTelemetry, label: "Surface Pill")
                        }
                    }
                }
            }

            Rectangle().fill(palette.divider).frame(height: 1)

            // 4. Web Launcher (Chrome App Mode — keeps real Chrome cookies & logins)
            VStack(alignment: .leading, spacing: 7) {
                HStack {
                    VStack(alignment: .leading, spacing: 1) {
                        Text("Chrome App Mode (--app)")
                            .font(.system(size: 12.5, weight: .semibold))
                            .foregroundStyle(palette.primaryText)
                        Text("Frameless game windows · keeps Chrome logins")
                            .font(.system(size: 10.5))
                            .foregroundStyle(palette.secondaryText)
                    }
                    Spacer()
                    Toggle("App Mode", isOn: webAppModeBinding)
                        .labelsHidden()
                        .toggleStyle(.switch)
                        .controlSize(.small)
                        .tint(palette.terminalGreen)
                }

                if store.webAppModeEnabled && !store.availableBrowsers.isEmpty {
                    HStack(spacing: 6) {
                        Menu {
                            ForEach(store.availableBrowsers) { b in
                                Button(b.name) { store.setPreferredBrowser(b.id) }
                            }
                        } label: {
                            Text(store.availableBrowsers.first(where: { $0.id == store.preferredBrowserID })?.name ?? "Chrome")
                                .font(ShiftTypography.mono(10.5, weight: .semibold))
                                .foregroundStyle(palette.primaryText)
                                .padding(.horizontal, 7)
                                .padding(.vertical, 4)
                                .background(palette.elevatedControlFill, in: .rect(cornerRadius: 5))
                        }
                        .menuStyle(.borderlessButton)
                        .fixedSize()

                        if store.preferredBrowserID == "chrome" && !store.availableChromeProfiles.isEmpty {
                            Menu {
                                ForEach(store.availableChromeProfiles) { prof in
                                    Button(prof.displayName) { store.setPreferredChromeProfile(prof.id) }
                                }
                            } label: {
                                Text(store.availableChromeProfiles.first(where: { $0.id == store.preferredChromeProfile })?.displayName ?? "Default")
                                    .font(ShiftTypography.mono(10.5, weight: .semibold))
                                    .foregroundStyle(palette.secondaryText)
                                    .padding(.horizontal, 7)
                                    .padding(.vertical, 4)
                                    .background(palette.subtleFill, in: .rect(cornerRadius: 5))
                            }
                            .menuStyle(.borderlessButton)
                            .fixedSize()
                        }

                        Spacer()

                        Button("Bridge Ext →", action: store.openChromeExtensionsPage)
                            .buttonStyle(ShiftSecondaryButtonStyle(palette: palette, compact: true))
                            .help("Reveal Chrome Live Bridge extension for auto capslock-live.js")
                    }
                }
            }

            Rectangle().fill(palette.divider).frame(height: 1)

            // 5. Connected Social Accounts (GitHub · X · Steam · Discord RPC)
            VStack(alignment: .leading, spacing: 7) {
                HStack {
                    Text("SOCIAL & FRIEND DISCOVERY")
                        .font(ShiftTypography.mono(10.5, weight: .semibold))
                        .foregroundStyle(palette.mutedText)
                    Spacer()
                    Button("Connect →") {
                        showingSocialConnect = true
                    }
                    .buttonStyle(ShiftSecondaryButtonStyle(palette: palette, compact: true))
                    .popover(isPresented: $showingSocialConnect, arrowEdge: .trailing) {
                        SocialConnectSheetView(store: store) {
                            showingSocialConnect = false
                        }
                    }
                }

                HStack(spacing: 6) {
                    ForEach(SocialProvider.allCases) { provider in
                        let active = provider == .discord
                            ? store.isDiscordRPCConnected
                            : store.socialProfile(for: provider) != nil
                        HStack(spacing: 4) {
                            Circle()
                                .fill(active ? palette.terminalGreen : palette.mutedText.opacity(0.45))
                                .frame(width: 6, height: 6)
                            Text(provider.shortTag)
                                .font(ShiftTypography.mono(10, weight: .semibold))
                                .foregroundStyle(active ? palette.primaryText : palette.mutedText)
                        }
                        .padding(.horizontal, 7)
                        .padding(.vertical, 3.5)
                        .background(active ? palette.terminalGreenFill : palette.subtleFill, in: .rect(cornerRadius: 5))
                    }
                }
            }

            Rectangle().fill(palette.divider).frame(height: 1)

            // 5b. Audio Output & Mic Quick-Switch
            VStack(alignment: .leading, spacing: 6) {
                HStack {
                    Text("AUDIO DEVICES")
                        .font(ShiftTypography.mono(10.5, weight: .semibold))
                        .foregroundStyle(palette.mutedText)
                    Spacer()
                    Button("Refresh") { store.refreshAudioDevices() }
                        .buttonStyle(.plain)
                        .font(ShiftTypography.mono(10, weight: .semibold))
                        .foregroundStyle(palette.terminalGreen)
                }

                HStack(spacing: 6) {
                    Menu {
                        ForEach(store.audioOutputDevices) { dev in
                            Button(dev.name) { store.selectAudioOutput(uid: dev.uid) }
                        }
                    } label: {
                        HStack(spacing: 4) {
                            Image(systemName: "headphones").font(.system(size: 10))
                            Text(store.audioDeviceName(forUID: store.activeAudioOutputUID) ?? "Output")
                                .font(ShiftTypography.mono(10, weight: .medium))
                                .lineLimit(1)
                        }
                        .foregroundStyle(palette.primaryText)
                        .padding(.horizontal, 7)
                        .padding(.vertical, 4.5)
                        .frame(maxWidth: .infinity, alignment: .leading)
                        .background(palette.elevatedControlFill, in: .rect(cornerRadius: 6))
                    }
                    .menuStyle(.borderlessButton)

                    Menu {
                        ForEach(store.audioInputDevices) { dev in
                            Button(dev.name) { store.selectAudioInput(uid: dev.uid) }
                        }
                    } label: {
                        HStack(spacing: 4) {
                            Image(systemName: "mic").font(.system(size: 10))
                            Text(store.audioDeviceName(forUID: store.activeAudioInputUID) ?? "Mic")
                                .font(ShiftTypography.mono(10, weight: .medium))
                                .lineLimit(1)
                        }
                        .foregroundStyle(palette.primaryText)
                        .padding(.horizontal, 7)
                        .padding(.vertical, 4.5)
                        .frame(maxWidth: .infinity, alignment: .leading)
                        .background(palette.elevatedControlFill, in: .rect(cornerRadius: 6))
                    }
                    .menuStyle(.borderlessButton)
                }
            }

            Rectangle().fill(palette.divider).frame(height: 1)

            // Clips
            VStack(alignment: .leading, spacing: 4) {
                Toggle(isOn: clipsBinding) {
                    Text("Record clips")
                        .font(.system(size: 12.5, weight: .medium))
                        .foregroundStyle(palette.primaryText)
                        .frame(maxWidth: .infinity, alignment: .leading)
                }
                .toggleStyle(.switch)
                .controlSize(.mini)
                .tint(palette.terminalGreen)
                Text("Keeps the last 30 seconds of your game's window and sound in memory. Saved only when you press the shortcut, never uploaded. In a party, clips include everyone's voices, and you can remove them before sharing. In browser games, sound from your other tabs is recorded too.")
                    .font(.system(size: 11))
                    .foregroundStyle(palette.mutedText)
                    .fixedSize(horizontal: false, vertical: true)
                if store.clipsEnabled {
                    Text(store.clipStatusText)
                        .font(.system(size: 11, weight: .medium))
                        .foregroundStyle(palette.secondaryText)
                        .fixedSize(horizontal: false, vertical: true)
                }
                if store.clipState == .needsPermission {
                    Button("Open Screen Recording settings", action: store.openScreenRecordingSettings)
                        .buttonStyle(ShiftSecondaryButtonStyle(palette: palette, compact: true))
                }
            }

            Rectangle().fill(palette.divider).frame(height: 1)

            // 6. Anonymous play counts
            VStack(alignment: .leading, spacing: 4) {
                Toggle(isOn: shareUsageStatsBinding) {
                    Text("Share anonymous play counts")
                        .font(.system(size: 12.5, weight: .medium))
                        .foregroundStyle(palette.primaryText)
                        .frame(maxWidth: .infinity, alignment: .leading)
                }
                .toggleStyle(.switch)
                .controlSize(.mini)
                .tint(palette.terminalGreen)
                Text("Counts app opens, library plays and library searches, with your country. Never your installed games, pinned links, friends, or voice. No account or device ID.")
                    .font(.system(size: 11))
                    .foregroundStyle(palette.mutedText)
                    .fixedSize(horizontal: false, vertical: true)
            }

            Rectangle().fill(palette.divider).frame(height: 1)

            // 7. Local Daemon Status
            HStack {
                HStack(spacing: 6) {
                    Circle()
                        .fill(store.isLocalDaemonOnline ? palette.terminalGreen : palette.mutedRed)
                        .frame(width: 7, height: 7)
                    Text("Daemon :\(String(store.daemonPort))")
                        .font(ShiftTypography.mono(11.5, weight: .semibold))
                        .foregroundStyle(palette.primaryText)
                }
                Spacer()
                Button("Copy curl Test", action: store.copyDaemonCurlExample)
                    .buttonStyle(ShiftSecondaryButtonStyle(palette: palette, compact: true))
            }
        }
    }

    private var autoHUDBinding: Binding<Bool> {
        Binding(
            get: { store.hudPins.autoMode },
            set: { newVal in
                store.hudPins.autoMode = newVal
                store.onHUDSettingsChanged?()
                store.postBanner(newVal ? "Smart Auto-HUD enabled" : "Manual HUD pin controls enabled")
            }
        )
    }

    private var webAppModeBinding: Binding<Bool> {
        Binding(
            get: { store.webAppModeEnabled },
            set: { store.setWebAppModeEnabled($0) }
        )
    }

    private var capsLockTriggerBinding: Binding<Bool> {
        Binding(
            get: { store.capsLockTriggerEnabled },
            set: { store.setCapsLockHardwareTrigger($0) }
        )
    }

    private var launchAtLoginBinding: Binding<Bool> {
        Binding(
            get: { store.launchAtLoginEnabled },
            set: { store.setLaunchAtLogin($0) }
        )
    }

    private var clipsBinding: Binding<Bool> {
        Binding(get: { store.clipsEnabled }, set: { store.setClipsEnabled($0) })
    }

    private var shareUsageStatsBinding: Binding<Bool> {
        Binding(
            get: { store.shareUsageStats },
            set: { store.setShareUsageStats($0) }
        )
    }

    private var hideDemoDataBinding: Binding<Bool> {
        Binding(
            get: { store.hideDemoData },
            set: { store.setHideDemoData($0) }
        )
    }

    private func manualPinChip(_ title: String, active: Bool, action: @escaping () -> Void) -> some View {
        Button(title, action: action)
            .buttonStyle(.plain)
            .font(ShiftTypography.mono(10.5, weight: .semibold))
            .foregroundStyle(active ? palette.terminalGreen : palette.secondaryText)
            .padding(.horizontal, 8)
            .padding(.vertical, 4)
            .background(active ? palette.terminalGreenFill : palette.subtleFill, in: .rect(cornerRadius: 6))
            .overlay {
                RoundedRectangle(cornerRadius: 6)
                    .strokeBorder(active ? palette.terminalGreenBorder : palette.cardBorder, lineWidth: 1)
            }
    }
}

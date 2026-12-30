import SwiftUI

struct WorkflowsPanelView: View {
    let store: ShiftStore

    @State private var openShiftID: String?
    @State private var isCreating = false
    @State private var newName = ""
    @State private var newVoiceTrigger = ""
    @State private var newSurface: SurfaceKind = .unreal

    private var palette: ShiftPalette { store.palette }
    private var canSave: Bool { !newName.trimmingCharacters(in: .whitespacesAndNewlines).isEmpty }

    var body: some View {
        StudioPage {
            StudioSection(
                title: "Run several steps at once",
                note: "Start a Shift with one click, or by saying its phrase.",
                palette: palette
            ) {
                if !isCreating {
                    Button("New Shift") { isCreating = true }
                        .buttonStyle(ShiftPrimaryButtonStyle(palette: palette, compact: true))
                }
            } content: {
                VStack(alignment: .leading, spacing: 14) {
                    if isCreating { creator.padding(.top, 6) }
                    if store.workflows.isEmpty {
                        Text("No Shifts yet. Create one to set up your apps in one go.")
                            .font(.system(size: 13))
                            .foregroundStyle(palette.secondaryText)
                    } else {
                        StudioRows(palette: palette) {
                            ForEach(store.workflows) { shiftRow($0) }
                        }
                    }
                    StudioQuietButton(title: "Open Shifts folder", palette: palette) {
                        store.openConfigFolder("workflows")
                    }
                }
            }
        }
    }

    private func shiftRow(_ shift: ShiftWorkflow) -> some View {
        let isOpen = openShiftID == shift.id
        return VStack(alignment: .leading, spacing: 0) {
            HStack(spacing: 12) {
                Button {
                    openShiftID = isOpen ? nil : shift.id
                } label: {
                    HStack(spacing: 10) {
                        Image(systemName: "chevron.right")
                            .font(.system(size: 10, weight: .bold))
                            .foregroundStyle(palette.secondaryText)
                            .rotationEffect(.degrees(isOpen ? 90 : 0))
                        VStack(alignment: .leading, spacing: 2) {
                            Text(shift.name)
                                .font(.system(size: 13, weight: .medium))
                                .foregroundStyle(palette.primaryText)
                                .lineLimit(1)
                            Text("Say \"\(shift.voiceTrigger)\"\(shift.autoTriggerEnabled ? ", or runs by itself" : "")")
                                .font(.system(size: 12))
                                .foregroundStyle(palette.secondaryText)
                                .lineLimit(1)
                        }
                        Spacer(minLength: 0)
                    }
                    .contentShape(.rect)
                }
                .buttonStyle(ShiftCardButtonStyle())
                .help(shift.subtitle)
                .accessibilityValue(isOpen ? "Expanded" : "Collapsed")

                Button("Run") { store.runWorkflow(shift) }
                    .buttonStyle(ShiftSecondaryButtonStyle(palette: palette, compact: true))
                    .accessibilityLabel("Run \(shift.name)")
            }
            .padding(.horizontal, 14)
            .padding(.vertical, 10)

            if isOpen {
                VStack(alignment: .leading, spacing: 7) {
                    ForEach(Array(shift.steps.enumerated()), id: \.element.id) { index, step in
                        HStack(alignment: .firstTextBaseline, spacing: 8) {
                            Text("\(index + 1)")
                                .font(.system(size: 12).monospacedDigit())
                                .foregroundStyle(palette.secondaryText)
                                .frame(width: 14, alignment: .trailing)
                            Text(step.label)
                                .font(.system(size: 12.5))
                                .foregroundStyle(palette.primaryText)
                        }
                    }
                    if let surface = shift.autoTriggerSurface {
                        let app = SurfaceKind(rawValue: surface)?.displayName ?? surface
                        Toggle("Run when I switch to \(app)", isOn: Binding(
                            get: { shift.autoTriggerEnabled },
                            set: { _ in store.toggleWorkflowAutoTrigger(shift.id) }
                        ))
                        .toggleStyle(.switch)
                        .controlSize(.small)
                        .tint(palette.terminalGreen)
                        .font(.system(size: 12.5))
                        .foregroundStyle(palette.primaryText)
                        .padding(.top, 6)
                    }
                }
                .padding(.leading, 34)
                .padding(.trailing, 14)
                .padding(.bottom, 14)
            }
        }
    }

    private var creator: some View {
        VStack(alignment: .leading, spacing: 12) {
            HStack(spacing: 10) {
                field("Name") {
                    StudioTextField(placeholder: "Blender lookdev", text: $newName, palette: palette)
                        .onSubmit(create)
                }
                field("Phrase to say (optional)") {
                    StudioTextField(placeholder: "lookdev mode", text: $newVoiceTrigger, palette: palette)
                        .onSubmit(create)
                }
                field("App") {
                    Picker("App", selection: $newSurface) {
                        ForEach([SurfaceKind.unreal, .steam, .spawn, .vr, .blender, .obs]) {
                            Text($0.displayName).tag($0)
                        }
                    }
                    .labelsHidden()
                    .frame(width: 140, height: 32)
                }
            }
            HStack(spacing: 8) {
                Spacer()
                Button("Cancel", action: closeCreator)
                    .buttonStyle(ShiftSecondaryButtonStyle(palette: palette, compact: true))
                Button("Save Shift", action: create)
                    .buttonStyle(ShiftPrimaryButtonStyle(palette: palette, compact: true))
                    .disabled(!canSave)
                    .opacity(canSave ? 1 : 0.45)
            }
        }
    }

    private func field(_ label: String, @ViewBuilder content: () -> some View) -> some View {
        VStack(alignment: .leading, spacing: 5) {
            Text(label)
                .font(.system(size: 12, weight: .medium))
                .foregroundStyle(palette.secondaryText)
            content()
        }
    }

    private func create() {
        guard canSave else { return }
        store.createQuickWorkflow(name: newName, voiceTrigger: newVoiceTrigger, surface: newSurface)
        closeCreator()
    }

    private func closeCreator() {
        newName = ""
        newVoiceTrigger = ""
        isCreating = false
    }
}

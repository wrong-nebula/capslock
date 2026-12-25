import SwiftUI

struct WorkflowsPanelView: View {
    let store: ShiftStore

    @State private var newName = ""
    @State private var newVoiceTrigger = ""
    @State private var newSurface: SurfaceKind = .unreal

    private var palette: ShiftPalette { store.palette }

    var body: some View {
        VStack(spacing: 0) {
            HStack(spacing: 10) {
                HStack(spacing: 8) {
                    Circle().fill(palette.terminalGreen).frame(width: 8, height: 8)
                    Text("COMPOSABLE WORKFLOWS & TRIGGERS")
                        .font(.system(size: 12, weight: .bold, design: .monospaced))
                        .tracking(0.8)
                        .foregroundStyle(palette.primaryText)
                }
                Spacer()
                Button("Open ~/.config/capslock/workflows") {
                    store.openConfigFolder("workflows")
                }
                .buttonStyle(ShiftSecondaryButtonStyle(palette: palette, compact: true))
            }
            .padding(.horizontal, 16)
            .padding(.vertical, 10)
            .background(palette.footerBackground)

            Rectangle().fill(palette.divider).frame(height: 1)

            ScrollView {
                LazyVGrid(
                    columns: [GridItem(.flexible(), spacing: 14), GridItem(.flexible(), spacing: 14)],
                    spacing: 14
                ) {
                    ForEach(store.workflows) { workflow in
                        VStack(alignment: .leading, spacing: 10) {
                            HStack(spacing: 8) {
                                Text(workflow.name)
                                    .font(.system(size: 15, weight: .semibold))
                                    .foregroundStyle(palette.primaryText)
                                Spacer()
                                Text("\"\(workflow.voiceTrigger)\"")
                                    .font(.system(size: 11, weight: .semibold, design: .monospaced))
                                    .padding(.horizontal, 7)
                                    .padding(.vertical, 3)
                                    .background(palette.terminalGreenFill, in: .rect(cornerRadius: 5))
                                    .overlay {
                                        RoundedRectangle(cornerRadius: 5)
                                            .strokeBorder(palette.terminalGreenBorder, lineWidth: 0.75)
                                    }
                                    .foregroundStyle(palette.terminalGreen)
                            }

                            Text(workflow.subtitle)
                                .font(.system(size: 12.5))
                                .foregroundStyle(palette.secondaryText)
                                .lineLimit(2)

                            VStack(alignment: .leading, spacing: 4) {
                                ForEach(workflow.steps) { step in
                                    HStack(alignment: .top, spacing: 6) {
                                        Text("→")
                                            .font(.system(size: 11.5, weight: .bold, design: .monospaced))
                                            .foregroundStyle(palette.terminalGreen)
                                        Text(step.label)
                                            .font(.system(size: 12))
                                            .foregroundStyle(palette.primaryText.opacity(0.9))
                                            .lineLimit(1)
                                    }
                                }
                            }

                            Spacer(minLength: 4)

                            HStack(spacing: 8) {
                                if let autoSurface = workflow.autoTriggerSurface {
                                    Button(workflow.autoTriggerEnabled ? "Auto on \(autoSurface.uppercased()) ●" : "Auto-Trigger: Off") {
                                        store.toggleWorkflowAutoTrigger(workflow.id)
                                    }
                                    .buttonStyle(ShiftSecondaryButtonStyle(palette: palette, compact: true))
                                }
                                Spacer()
                                Button("Run Shift ⏎") {
                                    store.runWorkflow(workflow)
                                }
                                .buttonStyle(ShiftPrimaryButtonStyle(palette: palette, compact: true))
                            }
                        }
                        .padding(15)
                        .background(palette.cardFill, in: .rect(cornerRadius: 12))
                        .overlay {
                            RoundedRectangle(cornerRadius: 12)
                                .strokeBorder(workflow.autoTriggerEnabled ? palette.terminalGreenBorder : palette.cardBorder, lineWidth: 1)
                        }
                    }
                }
                .padding(16)
            }
            .scrollIndicators(.hidden)

            Rectangle().fill(palette.divider).frame(height: 1)

            // Quick Workflow Creator
            HStack(spacing: 8) {
                TextField("New Shift name (e.g. Blender Lookdev)", text: $newName)
                    .textFieldStyle(.plain)
                    .font(.system(size: 13, design: .monospaced))
                    .foregroundStyle(palette.primaryText)
                    .padding(.horizontal, 10)
                    .padding(.vertical, 7)
                    .background(palette.cardFill, in: .rect(cornerRadius: 7))
                    .overlay {
                        RoundedRectangle(cornerRadius: 7).strokeBorder(palette.cardBorder, lineWidth: 1)
                    }

                TextField("Voice phrase", text: $newVoiceTrigger)
                    .textFieldStyle(.plain)
                    .font(.system(size: 13, design: .monospaced))
                    .foregroundStyle(palette.primaryText)
                    .frame(width: 150)
                    .padding(.horizontal, 10)
                    .padding(.vertical, 7)
                    .background(palette.cardFill, in: .rect(cornerRadius: 7))
                    .overlay {
                        RoundedRectangle(cornerRadius: 7).strokeBorder(palette.cardBorder, lineWidth: 1)
                    }

                Picker("Surface", selection: $newSurface) {
                    ForEach([SurfaceKind.unreal, .steam, .spawn, .vr, .blender, .obs]) { s in
                        Text(s.shortName).tag(s)
                    }
                }
                .labelsHidden()
                .frame(width: 95)

                Button("Save Shift", action: createWorkflow)
                    .buttonStyle(ShiftPrimaryButtonStyle(palette: palette))
                    .disabled(newName.trimmingCharacters(in: .whitespacesAndNewlines).isEmpty)
            }
            .padding(12)
            .background(palette.footerBackground)
        }
    }

    private func createWorkflow() {
        store.createQuickWorkflow(name: newName, voiceTrigger: newVoiceTrigger, surface: newSurface)
        newName = ""
        newVoiceTrigger = ""
    }
}

import AppKit
import SwiftUI

/// Publishes one browser game to itch.io: pick the folder, review what would change, then upload.
struct PublishPanelView: View {
    let store: ShiftStore
    @Bindable var model: PublishModel

    private var palette: ShiftPalette { store.palette }

    var body: some View {
        ScrollView {
            VStack(alignment: .leading, spacing: 12) {
                VStack(alignment: .leading, spacing: 4) {
                    Text("Publish a browser game to itch.io")
                        .font(.system(size: 17, weight: .semibold))
                        .foregroundStyle(palette.primaryText)
                    note("Nothing is uploaded until you’ve seen what would change.")
                }
                .padding(.bottom, 4)

                card("1. Game folder") { folderStep }
                card("2. itch.io page") { pageStep }
                card("3. Review and upload") { uploadStep }
                if model.step == .done {
                    card("4. Finish") { finishStep }
                }
            }
            .frame(maxWidth: 720, alignment: .leading)
            .frame(maxWidth: .infinity)
            .padding(18)
        }
        .onAppear { model.refresh() }
    }

    // MARK: 1. Folder

    @ViewBuilder private var folderStep: some View {
        HStack(spacing: 10) {
            if let folder = model.folder {
                VStack(alignment: .leading, spacing: 2) {
                    Text(folder.lastPathComponent)
                        .font(.system(size: 13, weight: .semibold))
                        .foregroundStyle(palette.primaryText)
                    note((folder.path as NSString).abbreviatingWithTildeInPath)
                        .lineLimit(1)
                        .truncationMode(.middle)
                }
            } else {
                note("Choose the finished game: the folder with index.html in it.")
            }
            Spacer(minLength: 12)
            Button(model.folder == nil ? "Choose folder…" : "Change…", action: chooseFolder)
                .buttonStyle(ShiftSecondaryButtonStyle(palette: palette, compact: true))
                .disabled(model.isBusy)
        }
        if model.step == .checking {
            note("Checking the files…")
        } else if let report = model.report {
            if report.problems.isEmpty {
                line("checkmark.circle.fill", palette.terminalGreen, "\(report.fileCount.formatted()) files, \(WebGameChecker.size(report.totalBytes)). No problems found.")
            }
            ForEach(report.problems) { problem in
                VStack(alignment: .leading, spacing: 2) {
                    line(
                        problem.level == .mustFix ? "xmark.octagon.fill" : "exclamationmark.triangle.fill",
                        problem.level == .mustFix ? palette.mutedRed : palette.secondaryText,
                        problem.level == .mustFix ? problem.title : "\(problem.title) (you can still upload)"
                    )
                    note(problem.detail).padding(.leading, 21).textSelection(.enabled)
                }
            }
            if let finished = report.finishedFolder {
                Button("Use the “\(finished.lastPathComponent)” folder instead") { model.choose(finished) }
                    .buttonStyle(ShiftPrimaryButtonStyle(palette: palette, compact: true))
            } else if !report.problems.isEmpty, let folder = model.folder {
                Button("Check again") { model.choose(folder) }
                    .buttonStyle(ShiftSecondaryButtonStyle(palette: palette, compact: true))
                    .disabled(model.isBusy)
            }
        }
    }

    // MARK: 2. Page and sign-in

    @ViewBuilder private var pageStep: some View {
        HStack(spacing: 8) {
            field("https://yourname.itch.io/your-game", text: $model.pageText, label: "itch.io page link")
            field(PublishModel.usualChannel, text: $model.channel, label: "Channel name")
                .frame(width: 110)
        }
        .disabled(model.isBusy)
        if !model.pageText.isEmpty, model.page == nil {
            note("Paste the link to your game’s page, such as https://yourname.itch.io/your-game.")
        } else if !ItchPage.isName(model.channel) {
            note("A channel name has small letters, numbers and dashes. “\(PublishModel.usualChannel)” is a good choice.")
        } else {
            HStack(spacing: 4) {
                note("No page yet?")
                link("Create one on itch.io", "https://itch.io/game/new")
                note("· The second box is the upload’s name. Keep it the same each time.")
            }
        }

        Rectangle().fill(palette.divider).frame(height: 1)

        if model.butlerPath == nil {
            note("Uploads use butler, itch.io’s free upload tool. It isn’t on this Mac yet. The itch app includes it, or you can download it alone.")
            HStack(spacing: 8) {
                Button("Get butler") { open("https://itchio.itch.io/butler") }
                    .buttonStyle(ShiftPrimaryButtonStyle(palette: palette, compact: true))
                Button("Look again") { model.refreshButler() }
                    .buttonStyle(ShiftSecondaryButtonStyle(palette: palette, compact: true))
                Button("Choose the butler file…", action: chooseButler)
                    .buttonStyle(ShiftSecondaryButtonStyle(palette: palette, compact: true))
            }
        } else if model.isSigningIn {
            HStack {
                note("Finish signing in on itch.io in your browser, then come back here.")
                Spacer()
                Button("Cancel") { model.cancel() }
                    .buttonStyle(ShiftSecondaryButtonStyle(palette: palette, compact: true))
            }
        } else if model.isSignedIn {
            HStack {
                line("checkmark.circle.fill", palette.terminalGreen, "Signed in to itch.io")
                Spacer()
                Button("Use another account") { signIn(replacing: true) }
                    .buttonStyle(ShiftSecondaryButtonStyle(palette: palette, compact: true))
                    .disabled(model.isBusy)
            }
        } else {
            HStack {
                note("butler keeps the sign-in on this Mac. CAPSLOCK never sees it.")
                Spacer()
                Button("Sign in to itch.io") { signIn() }
                    .buttonStyle(ShiftPrimaryButtonStyle(palette: palette, compact: true))
                    .disabled(model.isBusy)
            }
        }
    }

    // MARK: 3. Review and upload

    @ViewBuilder private var uploadStep: some View {
        switch model.step {
        case .editing, .checking:
            HStack {
                note("See which files are new, changed or removed. This changes nothing on itch.io.")
                Spacer(minLength: 12)
                Button("Review changes") { model.review() }
                    .buttonStyle(ShiftPrimaryButtonStyle(palette: palette))
                    .disabled(!model.canReview)
                    .opacity(model.canReview ? 1 : 0.45)
            }
        case .comparing:
            HStack {
                note("Comparing with itch.io…")
                Spacer()
                Button("Cancel") { model.cancel() }
                    .buttonStyle(ShiftSecondaryButtonStyle(palette: palette, compact: true))
            }
        case .ready:
            if let preview = model.preview, let page = model.page { review(preview, page) }
        case .uploading:
            ShiftProgressBar(value: model.progress, palette: palette, height: 6)
            HStack {
                note(model.progress > 0 ? "Uploading… \(Int(model.progress * 100))%" : "Starting the upload…")
                Spacer()
                Button("Stop") { model.cancel() }
                    .buttonStyle(ShiftSecondaryButtonStyle(palette: palette, compact: true))
            }
        case .done:
            HStack {
                line("checkmark.circle.fill", palette.terminalGreen, model.uploadedSomething ? "Uploaded to itch.io." : "itch.io already had these files, so nothing was uploaded.")
                Spacer()
                Button("Upload another version") { model.startAgain() }
                    .buttonStyle(ShiftSecondaryButtonStyle(palette: palette, compact: true))
            }
        }
        if let error = model.errorText {
            line("xmark.octagon.fill", palette.mutedRed, error).textSelection(.enabled)
        }
    }

    @ViewBuilder private func review(_ preview: UploadPreview, _ page: ItchPage) -> some View {
        if preview.isFirstUpload {
            line("info.circle.fill", palette.secondaryText, "First upload named “\(model.channel)” on this page, so everything is new.")
            note("If the game is already there under another name, change the second box above. Otherwise players would see two uploads.")
        }
        if preview.hasChanges {
            HStack(spacing: 14) {
                count(preview.new, "new")
                count(preview.modified, "changed")
                count(preview.deleted, "removed")
                Spacer()
            }
            VStack(alignment: .leading, spacing: 3) {
                ForEach(preview.largest) { file in
                    HStack(spacing: 8) {
                        Text(["new": "New", "modified": "Changed", "deleted": "Removed"][file.status] ?? file.status)
                            .foregroundStyle(palette.mutedText)
                            .frame(width: 62, alignment: .leading)
                        Text(file.path).foregroundStyle(palette.primaryText).lineLimit(1).truncationMode(.middle)
                        Spacer()
                        Text(WebGameChecker.size(file.size)).foregroundStyle(palette.mutedText)
                    }
                    .font(ShiftTypography.mono(11))
                }
                if preview.new + preview.modified + preview.deleted > preview.largest.count {
                    note("These are the largest. The counts above include folders.")
                }
            }
            HStack {
                note("If the page is public, players get this version right away.")
                Spacer(minLength: 12)
                Button("Not now") { model.discardReview() }
                    .buttonStyle(ShiftSecondaryButtonStyle(palette: palette))
                Button("Upload to \(page.displayName)") { model.upload() }
                    .buttonStyle(ShiftPrimaryButtonStyle(palette: palette))
            }
        } else {
            HStack {
                line("checkmark.circle.fill", palette.terminalGreen, "itch.io already has exactly these files.")
                Spacer()
                Button("OK") { model.discardReview() }
                    .buttonStyle(ShiftSecondaryButtonStyle(palette: palette, compact: true))
            }
        }
    }

    // MARK: 4. Finish

    @ViewBuilder private var finishStep: some View {
        if model.preview?.isFirstUpload == true {
            note("Once per game, on itch.io: open the game’s edit page, set the kind of project to HTML, mark this upload as playable in the browser, then save.")
            Button("Open my itch.io games") { open("https://itch.io/dashboard") }
                .buttonStyle(ShiftPrimaryButtonStyle(palette: palette, compact: true))
            Rectangle().fill(palette.divider).frame(height: 1)
        }
        if let page = model.page {
            HStack(spacing: 8) {
                note("When the page is public and the game runs there, add it to CAPSLOCK. This sends only its link.")
                Spacer(minLength: 12)
                Button("Open the page") { NSWorkspace.shared.open(page.url) }
                    .buttonStyle(ShiftSecondaryButtonStyle(palette: palette, compact: true))
                if !model.wasSubmitted {
                    Button(model.isSubmitting ? "Sending…" : "Add to CAPSLOCK") { model.submitToCapslock() }
                        .buttonStyle(ShiftPrimaryButtonStyle(palette: palette, compact: true))
                        .disabled(model.isSubmitting)
                }
            }
            if let text = model.submitText {
                line(model.wasSubmitted ? "checkmark.circle.fill" : "info.circle.fill", model.wasSubmitted ? palette.terminalGreen : palette.secondaryText, text)
            }
        }
    }

    // MARK: Actions

    /// The overlay hides when another window takes over, so it is brought back after a choice.
    private func chooseFolder() {
        let panel = NSOpenPanel()
        panel.message = "Choose the folder with your finished game. It has index.html in it."
        panel.prompt = "Choose"
        panel.canChooseDirectories = true
        panel.canChooseFiles = false
        panel.directoryURL = model.folder?.deletingLastPathComponent()
        run(panel) { model.choose($0) }
    }

    private func chooseButler() {
        let panel = NSOpenPanel()
        panel.message = "Choose the file named “butler” that you downloaded from itch.io."
        panel.prompt = "Choose"
        run(panel) { model.chooseButler($0) }
    }

    private func run(_ panel: NSOpenPanel, then use: (URL) -> Void) {
        let answer = panel.runModal()
        if answer == .OK, let url = panel.url { use(url) }
        if !store.isOverlayVisible { store.onToggleOverlay?() }
    }

    private func signIn(replacing: Bool = false) {
        model.signIn(replacing: replacing) { url in
            Task { @MainActor in NSWorkspace.shared.open(url) }
        }
    }

    private func open(_ address: String) {
        if let url = URL(string: address) { NSWorkspace.shared.open(url) }
    }

    // MARK: Pieces

    private func card(_ title: String, @ViewBuilder content: () -> some View) -> some View {
        VStack(alignment: .leading, spacing: 10) {
            Text(title)
                .font(.system(size: 13.5, weight: .semibold))
                .foregroundStyle(palette.primaryText)
            content()
        }
        .frame(maxWidth: .infinity, alignment: .leading)
        .padding(15)
        .background(palette.cardFill, in: .rect(cornerRadius: 12))
        .overlay { RoundedRectangle(cornerRadius: 12).strokeBorder(palette.cardBorder, lineWidth: 1) }
    }

    private func note(_ text: String) -> some View {
        Text(text)
            .font(.system(size: 12))
            .foregroundStyle(palette.secondaryText)
            .fixedSize(horizontal: false, vertical: true)
    }

    private func line(_ icon: String, _ color: Color, _ text: String) -> some View {
        HStack(alignment: .firstTextBaseline, spacing: 7) {
            Image(systemName: icon).font(.system(size: 12)).foregroundStyle(color).frame(width: 14)
            Text(text)
                .font(.system(size: 12.5, weight: .medium))
                .foregroundStyle(palette.primaryText)
                .fixedSize(horizontal: false, vertical: true)
        }
    }

    private func count(_ number: Int, _ label: String) -> some View {
        HStack(spacing: 4) {
            Text(number.formatted()).font(.system(size: 15, weight: .semibold)).foregroundStyle(palette.primaryText)
            Text(label).font(.system(size: 12)).foregroundStyle(palette.secondaryText)
        }
    }

    private func link(_ title: String, _ address: String) -> some View {
        Button(title) { open(address) }
            .buttonStyle(.plain)
            .font(.system(size: 12, weight: .medium))
            .foregroundStyle(palette.terminalGreen)
            .underline()
    }

    private func field(_ placeholder: String, text: Binding<String>, label: String) -> some View {
        TextField(placeholder, text: text)
            .textFieldStyle(.plain)
            .font(.system(size: 13))
            .foregroundStyle(palette.primaryText)
            .padding(.horizontal, 10)
            .padding(.vertical, 7)
            .background(palette.inspectorBackground, in: .rect(cornerRadius: 7))
            .overlay { RoundedRectangle(cornerRadius: 7).strokeBorder(palette.cardBorder, lineWidth: 1) }
            .accessibilityLabel(label)
    }
}

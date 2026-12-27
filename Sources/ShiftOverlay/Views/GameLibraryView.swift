import SwiftUI

/// Play → Library: every game on capslock.run, searchable and playable without leaving the launcher.
struct GameLibraryView: View {
    @Bindable var store: ShiftStore
    let columns: [GridItem]
    @FocusState private var searchFocused: Bool

    private var palette: ShiftPalette { store.palette }

    var body: some View {
        let games = store.visibleCatalogGames
        VStack(alignment: .leading, spacing: 14) {
            searchField(resultCount: games.count)

            if !store.catalogTags.isEmpty {
                ScrollView(.horizontal) {
                    HStack(spacing: 5) {
                        tagChip("All", tag: nil)
                        ForEach(store.catalogTags, id: \.self) { tag in
                            tagChip(CapslockCatalogService.displayName(forTag: tag), tag: tag)
                        }
                    }
                }
                .scrollIndicators(.hidden)
            }

            if games.isEmpty {
                emptyState
            } else {
                LazyVGrid(columns: columns, spacing: 14) {
                    ForEach(games) { game in
                        PlayWebCoverTileView(store: store, entry: game)
                            .id(game.id)
                    }
                }
            }

            Text(
                store.shareUsageStats
                    ? "CAPSLOCK counts library plays and searches anonymously. You can turn this off in Settings."
                    : "Anonymous play counts are off."
            )
            .font(.system(size: 11.5))
            .foregroundStyle(palette.mutedText)
        }
        .onAppear {
            store.refreshCatalogIfStale()
            searchFocused = true
        }
    }

    private func searchField(resultCount: Int) -> some View {
        HStack(spacing: 8) {
            Image(systemName: "magnifyingglass")
                .font(.system(size: 12, weight: .semibold))
                .foregroundStyle(palette.secondaryText)
            TextField("Search the game library", text: $store.catalogQuery)
                .textFieldStyle(.plain)
                .font(.system(size: 14))
                .foregroundStyle(palette.primaryText)
                .focused($searchFocused)
                .onSubmit {
                    guard !store.catalogQuery.isEmpty else { return }
                    store.confirmFocusedPlayItem()
                }
            if store.isLoadingCatalog && store.catalogGames.isEmpty {
                ProgressView().controlSize(.small)
            } else {
                Text("\(resultCount) \(resultCount == 1 ? "game" : "games")")
                    .font(ShiftTypography.mono(10.5))
                    .foregroundStyle(palette.mutedText)
                    .monospacedDigit()
            }
            if !store.catalogQuery.isEmpty {
                Button {
                    store.catalogQuery = ""
                    searchFocused = true
                } label: {
                    Image(systemName: "xmark.circle.fill")
                        .font(.system(size: 13))
                        .foregroundStyle(palette.secondaryText)
                }
                .buttonStyle(.plain)
                .accessibilityLabel("Clear search")
            }
        }
        .padding(.horizontal, 12)
        .padding(.vertical, 9)
        .background(palette.cardFill, in: .rect(cornerRadius: 9))
        .overlay {
            RoundedRectangle(cornerRadius: 9)
                .strokeBorder(searchFocused ? palette.terminalGreenBorder : palette.cardBorder, lineWidth: 1)
        }
    }

    private func tagChip(_ title: String, tag: String?) -> some View {
        let active = store.catalogTag == tag
        return Button(title) {
            store.catalogTag = tag
        }
        .buttonStyle(.plain)
        .font(ShiftTypography.mono(10.5, weight: active ? .bold : .medium))
        .foregroundStyle(active ? palette.terminalGreen : palette.secondaryText)
        .padding(.horizontal, 9)
        .padding(.vertical, 4.5)
        .background(active ? palette.terminalGreenFill : palette.subtleFill, in: .rect(cornerRadius: 6))
        .overlay {
            RoundedRectangle(cornerRadius: 6)
                .strokeBorder(active ? palette.terminalGreenBorder : palette.cardBorder, lineWidth: 0.9)
        }
        .accessibilityAddTraits(active ? .isSelected : [])
    }

    private var emptyState: some View {
        VStack(spacing: 8) {
            if !store.catalogGames.isEmpty {
                Text("No games match")
                    .font(.system(size: 14.5, weight: .semibold))
                    .foregroundStyle(palette.primaryText)
                Text("Try another word, or clear the filter.")
                    .font(.system(size: 12.5))
                    .foregroundStyle(palette.secondaryText)
                Button("Show all games") {
                    store.catalogQuery = ""
                    store.catalogTag = nil
                }
                .buttonStyle(ShiftSecondaryButtonStyle(palette: palette, compact: true))
            } else if store.catalogLoadFailed {
                Text("Could not load the library")
                    .font(.system(size: 14.5, weight: .semibold))
                    .foregroundStyle(palette.primaryText)
                Text("Check your connection and try again.")
                    .font(.system(size: 12.5))
                    .foregroundStyle(palette.secondaryText)
                Button("Try again") {
                    Task { await store.refreshCatalog() }
                }
                .buttonStyle(ShiftSecondaryButtonStyle(palette: palette, compact: true))
            } else {
                Text("Loading games")
                    .font(.system(size: 12.5))
                    .foregroundStyle(palette.secondaryText)
            }
        }
        .frame(maxWidth: .infinity)
        .padding(.vertical, 56)
    }
}

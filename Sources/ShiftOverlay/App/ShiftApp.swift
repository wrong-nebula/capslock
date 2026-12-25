import SwiftUI

@main
struct ShiftApp: App {
    @NSApplicationDelegateAdaptor(AppDelegate.self) private var appDelegate

    var body: some Scene {
        MenuBarExtra {
            MenuBarPopoverView(store: appDelegate.store)
        } label: {
            MenuBarLabelView(store: appDelegate.store)
        }
        .menuBarExtraStyle(.window)
    }
}

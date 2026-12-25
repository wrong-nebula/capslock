import Foundation

struct UserExtensionCommand: Identifiable, Codable, Sendable {
    var id: String
    var title: String
    var subtitle: String
    var voicePhrase: String?
    var actionType: String // "uri", "osc", "voice", "httpPost"
    var target: String
}

struct UserExtensionManifest: Identifiable, Codable, Sendable {
    var id: String
    var name: String
    var category: String
    var surface: String
    var version: String
    var commands: [UserExtensionCommand]
}

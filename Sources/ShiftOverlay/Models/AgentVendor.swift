import Foundation

enum AgentVendor: String, CaseIterable, Identifiable, Sendable {
    case claude
    case chatgpt
    case grok
    case gemini
    case spawnSavi
    case muse
    case localMCP

    var id: String { rawValue }

    var shortTag: String {
        switch self {
        case .claude: "CLAUDE"
        case .chatgpt: "GPT"
        case .grok: "GROK"
        case .gemini: "GEMINI"
        case .spawnSavi: "SAVI"
        case .muse: "MUSE"
        case .localMCP: "LOCAL"
        }
    }

    var productLabel: String {
        switch self {
        case .claude: "Claude (Duet)"
        case .chatgpt: "ChatGPT (Dots)"
        case .grok: "Grok Bot"
        case .gemini: "Gemini"
        case .spawnSavi: "Spawn Savi"
        case .muse: "Muse"
        case .localMCP: "Local MCP / Ollama"
        }
    }

    var transportLabel: String {
        switch self {
        case .claude: "MCP · A2A"
        case .chatgpt: "A2A · Relay"
        case .grok: "A2A · Stream"
        case .gemini: "MCP · UE5 :30010"
        case .spawnSavi: "Spawn Bridge"
        case .muse: "Muse · A2A"
        case .localMCP: "stdio · Local"
        }
    }
}

import Foundation
import Testing
@testable import ShiftOverlay

@Suite("Party Relay E2EE Crypto & Room Invites")
struct PartyRelayE2EETests {

    @Test("AES-256-GCM E2EE round-trip encrypts and authenticates messages per room")
    func e2eeRoundTripAndRoomBinding() throws {
        let key = PartyE2EECrypto.generateRoomKeyBase64URL()
        let plaintext = "Drop into Meshy Land — Daily Seed #2026-12-24!"

        let ciphertext = try #require(
            PartyE2EECrypto.seal(plaintext: plaintext, roomID: "squad-94", keyBase64URL: key)
        )
        #expect(!ciphertext.contains("Meshy"), "Ciphertext must never leak plaintext")

        // Decrypting with matching room + key succeeds
        let decrypted = PartyE2EECrypto.open(ciphertextBase64: ciphertext, roomID: "squad-94", keyBase64URL: key)
        #expect(decrypted == plaintext)

        // Cross-room replay MUST fail AEAD AAD verification
        let wrongRoom = PartyE2EECrypto.open(ciphertextBase64: ciphertext, roomID: "other-room", keyBase64URL: key)
        #expect(wrongRoom == nil)

        // Wrong key MUST fail decryption
        let wrongKey = PartyE2EECrypto.generateRoomKeyBase64URL()
        #expect(PartyE2EECrypto.open(ciphertextBase64: ciphertext, roomID: "squad-94", keyBase64URL: wrongKey) == nil)
    }

    @Test("capslock://room invite link round-trip preserves roomCode, 256-bit key, and wss:// relay")
    func roomInviteRoundTrip() throws {
        let key = PartyE2EECrypto.generateRoomKeyBase64URL()
        let link = PartyE2EECrypto.makeRoomInviteLink(
            roomCode: "My Squad 94!",
            keyBase64URL: key,
            relayURL: "https://capslock-party-relay.example.workers.dev/"
        )

        #expect(link.hasPrefix("capslock://room?"))
        let parsed = try #require(PartyE2EECrypto.parseRoomInviteLink(link))
        #expect(parsed.roomCode == "mysquad94")
        #expect(parsed.keyBase64URL == key)
        #expect(parsed.relayURL == "wss://capslock-party-relay.example.workers.dev")

        // Rejects dangerous schemes and invalid keys
        #expect(PartyE2EECrypto.parseRoomInviteLink("javascript:alert(1)") == nil)
        #expect(PartyE2EECrypto.parseRoomInviteLink("capslock://friend?name=Sam") == nil)
        #expect(PartyE2EECrypto.sanitizeRelayURL("javascript://evil") == nil)
        #expect(PartyE2EECrypto.sanitizeRelayURL("file:///etc/passwd") == nil)
    }

    @Test("Sending a party chat message locally seals with E2EE and appends to ShiftStore.partyMessages")
    @MainActor
    func storeLocalPartyChatSend() throws {
        let store = ShiftStore()
        let beforeCount = store.partyMessages.count
        store.sendPartyChatMessage("Ready for BossArena in 5m")

        #expect(store.partyMessages.count == beforeCount + 1)
        let last = try #require(store.partyMessages.last)
        #expect(last.body == "Ready for BossArena in 5m")
        #expect(last.isFromSelf)
        #expect(last.isEncrypted)
    }

    @Test("HMAC room auth token derivation and deterministic DM room codes")
    func roomAuthAndDirectMessages() throws {
        let keyA = PartyE2EECrypto.generateRoomKeyBase64URL()
        let keyB = PartyE2EECrypto.generateRoomKeyBase64URL()

        let tok1 = try #require(PartyE2EECrypto.deriveRoomAuthToken(roomID: "capslock-squad", keyBase64URL: keyA))
        let tok2 = try #require(PartyE2EECrypto.deriveRoomAuthToken(roomID: "capslock-squad", keyBase64URL: keyA))
        let tokDiffRoom = try #require(PartyE2EECrypto.deriveRoomAuthToken(roomID: "other-room", keyBase64URL: keyA))
        let tokDiffKey = try #require(PartyE2EECrypto.deriveRoomAuthToken(roomID: "capslock-squad", keyBase64URL: keyB))

        #expect(tok1 == tok2)
        #expect(tok1 != tokDiffRoom)
        #expect(tok1 != tokDiffKey)
        #expect(tok1 != keyA)

        // Symmetric DM room code regardless of peer order
        let dmAB = PartyE2EECrypto.directMessageRoomCode(peerA: "peer-sam", peerB: "maya")
        let dmBA = PartyE2EECrypto.directMessageRoomCode(peerA: "MAYA", peerB: "peer-sam")
        #expect(dmAB == dmBA)
        #expect(dmAB.hasPrefix("dm-"))
    }

    @Test("Clean Production Mode hides seeded sample friends while keeping real discovered friends")
    @MainActor
    func cleanProductionModeFiltering() {
        let store = ShiftStore()
        store.hideDemoData = false
        let withDemos = store.visibleFriends.count
        #expect(withDemos >= 4)

        store.friends.insert(
            FriendPresence(
                id: "real-octocat", name: "Octocat", initials: "OC",
                surface: .spawn, activity: "Playing Meshy Land", joinURI: nil,
                inParty: true, isSpeaking: false, tintHex: "teal",
                sourcePlatforms: ["GH"], isOnline: true, isLiveDiscovered: true
            ),
            at: 0
        )

        store.hideDemoData = true
        #expect(store.visibleFriends.contains(where: { $0.id == "real-octocat" }))
        #expect(!store.visibleFriends.contains(where: { $0.id == "maya" }))
        #expect(!store.visibleFriends.contains(where: { $0.id == "kai" }))
    }
}

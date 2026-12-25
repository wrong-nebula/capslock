import AVFoundation
import Foundation
@preconcurrency import Speech

@MainActor
final class VoiceControlService {
    var onPartialTranscript: (@MainActor (String) -> Void)?
    var onFinalTranscript: (@MainActor (String) -> Void)?
    var onAudioLevel: (@MainActor (Float) -> Void)?
    var onStateChanged: (@MainActor (Bool, String?) -> Void)?

    private let audioEngine = AVAudioEngine()
    private var recognitionRequest: SFSpeechAudioBufferRecognitionRequest?
    private var recognitionTask: SFSpeechRecognitionTask?
    private var speechRecognizer: SFSpeechRecognizer?
    private var silenceTimer: Task<Void, Never>?

    private(set) var isListening = false
    private var latestTranscript = ""

    var authorizationSummary: String {
        let speechStatus = SFSpeechRecognizer.authorizationStatus()
        let micStatus = AVCaptureDevice.authorizationStatus(for: .audio)
        switch (speechStatus, micStatus) {
        case (.authorized, .authorized): return "Authorized (On-Device ANE)"
        case (.denied, _), (_, .denied): return "Denied — enable in System Settings"
        case (.restricted, _), (_, .restricted): return "Restricted"
        default: return "Ready to request on first PTT"
        }
    }

    var isAuthorized: Bool {
        SFSpeechRecognizer.authorizationStatus() == .authorized &&
        AVCaptureDevice.authorizationStatus(for: .audio) == .authorized
    }

    func toggleListening() {
        if isListening {
            stopAndCommit()
        } else {
            Task {
                await startListening()
            }
        }
    }

    func cancelListening() {
        silenceTimer?.cancel()
        silenceTimer = nil
        latestTranscript = ""
        teardownAudio()
        onStateChanged?(false, nil)
    }

    func stopAndCommit() {
        let committed = latestTranscript.trimmingCharacters(in: .whitespacesAndNewlines)
        silenceTimer?.cancel()
        silenceTimer = nil
        teardownAudio()
        onStateChanged?(false, nil)
        if !committed.isEmpty {
            latestTranscript = ""
            onFinalTranscript?(committed)
        }
    }

    func startListening() async {
        guard !isListening else { return }

        let granted = await ensurePermissions()
        guard granted else {
            onStateChanged?(false, "Mic or Speech permission denied — open System Settings → Privacy & Security")
            return
        }

        let recognizer = SFSpeechRecognizer(locale: Locale.current) ?? SFSpeechRecognizer(locale: Locale(identifier: "en-US"))
        guard let recognizer, recognizer.isAvailable else {
            onStateChanged?(false, "On-device Speech recognizer unavailable")
            return
        }
        speechRecognizer = recognizer

        let request = SFSpeechAudioBufferRecognitionRequest()
        request.shouldReportPartialResults = true
        if recognizer.supportsOnDeviceRecognition {
            request.requiresOnDeviceRecognition = true
        }
        recognitionRequest = request
        latestTranscript = ""

        let inputNode = audioEngine.inputNode
        let recordingFormat = inputNode.outputFormat(forBus: 0)
        guard recordingFormat.sampleRate > 0 else {
            onStateChanged?(false, "No active microphone input device detected")
            return
        }

        inputNode.removeTap(onBus: 0)
        let audioTap = AudioTapForwarder(request: request) { [weak self] level in
            Task { @MainActor in
                self?.onAudioLevel?(level)
            }
        }
        Self.installAudioTap(on: inputNode, format: recordingFormat, forwarder: audioTap)

        do {
            audioEngine.prepare()
            try audioEngine.start()
            isListening = true
            onStateChanged?(true, nil)
        } catch {
            teardownAudio()
            onStateChanged?(false, "Audio engine failed: \(error.localizedDescription)")
            return
        }

        recognitionTask = Self.startRecognitionTask(
            recognizer: recognizer,
            request: request
        ) { [weak self] text, isFinal, hasError in
            Task { @MainActor in
                guard let self, self.isListening else { return }
                if let text, !text.isEmpty {
                    self.latestTranscript = text
                    self.onPartialTranscript?(text)
                    self.armSilenceAutoCommit()
                }
                if isFinal {
                    self.stopAndCommit()
                } else if hasError && self.latestTranscript.isEmpty {
                    self.cancelListening()
                }
            }
        }
    }

    private func armSilenceAutoCommit() {
        silenceTimer?.cancel()
        silenceTimer = Task {
            try? await Task.sleep(for: .milliseconds(1150))
            if !Task.isCancelled && self.isListening {
                self.stopAndCommit()
            }
        }
    }

    private func teardownAudio() {
        isListening = false
        if audioEngine.isRunning {
            audioEngine.stop()
        }
        audioEngine.inputNode.removeTap(onBus: 0)
        recognitionRequest?.endAudio()
        recognitionRequest = nil
        recognitionTask?.cancel()
        recognitionTask = nil
        onAudioLevel?(0)
    }

    private func ensurePermissions() async -> Bool {
        let micOK = await Self.requestMicrophoneAccessNonisolated()
        guard micOK else { return false }
        return await Self.requestSpeechAccessNonisolated()
    }

    // MARK: - Nonisolated Obj-C / CoreAudio / TCC Wrappers
    // Swift 6 infers @MainActor isolation on closures created inside @MainActor methods when passed
    // to Obj-C blocks that lack @Sendable, causing _dispatch_assert_queue_fail (SIGTRAP) when macOS
    // invokes them on TCC XPC, CoreAudio realtime, or Speech background queues.

    private nonisolated static func requestMicrophoneAccessNonisolated() async -> Bool {
        switch AVCaptureDevice.authorizationStatus(for: .audio) {
        case .authorized:
            return true
        case .notDetermined:
            return await withCheckedContinuation { continuation in
                AVCaptureDevice.requestAccess(for: .audio) { granted in
                    continuation.resume(returning: granted)
                }
            }
        default:
            return false
        }
    }

    private nonisolated static func requestSpeechAccessNonisolated() async -> Bool {
        switch SFSpeechRecognizer.authorizationStatus() {
        case .authorized:
            return true
        case .notDetermined:
            return await withCheckedContinuation { continuation in
                SFSpeechRecognizer.requestAuthorization { status in
                    continuation.resume(returning: status == .authorized)
                }
            }
        default:
            return false
        }
    }

    private nonisolated static func installAudioTap(
        on inputNode: AVAudioInputNode,
        format: AVAudioFormat,
        forwarder: AudioTapForwarder
    ) {
        inputNode.installTap(onBus: 0, bufferSize: 1024, format: format) { buffer, _ in
            forwarder.process(buffer)
        }
    }

    private nonisolated static func startRecognitionTask(
        recognizer: SFSpeechRecognizer,
        request: SFSpeechAudioBufferRecognitionRequest,
        onEvent: @escaping @Sendable (String?, Bool, Bool) -> Void
    ) -> SFSpeechRecognitionTask {
        recognizer.recognitionTask(with: request) { result, error in
            let text = result?.bestTranscription.formattedString
            let isFinal = result?.isFinal ?? false
            let hasError = error != nil
            onEvent(text, isFinal, hasError)
        }
    }
}

private final class AudioTapForwarder: @unchecked Sendable {
    private let request: SFSpeechAudioBufferRecognitionRequest
    private let onLevel: @Sendable (Float) -> Void

    init(request: SFSpeechAudioBufferRecognitionRequest, onLevel: @escaping @Sendable (Float) -> Void) {
        self.request = request
        self.onLevel = onLevel
    }

    func process(_ buffer: AVAudioPCMBuffer) {
        request.append(buffer)
        guard let channelData = buffer.floatChannelData?[0] else { return }
        let count = Int(buffer.frameLength)
        guard count > 0 else { return }
        var sum: Float = 0
        for i in 0..<count {
            let s = channelData[i]
            sum += s * s
        }
        let rms = sqrt(sum / Float(count))
        let normalized = min(max(rms * 14.0, 0), 1)
        onLevel(normalized)
    }
}

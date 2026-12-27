// CapslockBridge.cs — Drop-in Unity Adapter for CAPSLOCK Open Standard (capslock/0.1)
// Attach to a persistent GameObject. Silently no-ops if no local overlay daemon is running.
using System.Collections;
using System.Text;
using UnityEngine;
using UnityEngine.Networking;

public sealed class CapslockBridge : MonoBehaviour
{
    public string endpoint = "http://127.0.0.1:1337";
    public string gameId = "unity-world";
    public string worldTitle = "Unity World";

    public void StartSession()
    {
        var json = $"{{\"gameId\":\"{gameId}\",\"title\":\"{worldTitle}\",\"platform\":\"unity\"}}";
        StartCoroutine(PostJson("/v1/live/session", json));
    }

    public void EmitTelemetry(int score, int elapsedMs, int deltaMs, string checkpoint = "", float speedKmh = 0f)
    {
        var cp = string.IsNullOrEmpty(checkpoint) ? "" : $",\"checkpoint\":\"{checkpoint}\"";
        var spd = speedKmh > 0f ? $",\"speedKmh\":{speedKmh:F1}" : "";
        var json = $"{{\"gameId\":\"{gameId}\",\"score\":{score},\"elapsedMs\":{Mathf.Max(0, elapsedMs)},\"deltaMs\":{deltaMs},\"state\":\"playing\"{cp}{spd}}}";
        StartCoroutine(PostJson("/v1/live/telemetry", json));
    }

    public void FinishRun(int score, int elapsedMs, string ghostHash)
    {
        var json = $"{{\"gameId\":\"{gameId}\",\"score\":{score},\"elapsedMs\":{Mathf.Max(0, elapsedMs)},\"ghostHash\":\"{ghostHash}\"}}";
        StartCoroutine(PostJson("/v1/live/run", json));
    }

    private IEnumerator PostJson(string path, string payload)
    {
        using var req = new UnityWebRequest(endpoint + path, "POST");
        req.uploadHandler = new UploadHandlerRaw(Encoding.UTF8.GetBytes(payload));
        req.downloadHandler = new DownloadHandlerBuffer();
        req.timeout = 2;
        req.SetRequestHeader("Content-Type", "application/json");
        yield return req.SendWebRequest();
    }
}

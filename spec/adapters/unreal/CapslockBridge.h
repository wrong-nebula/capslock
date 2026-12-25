// CapslockBridge.h — Minimal Unreal Engine 5 Adapter for CAPSLOCK Open Standard (capslock/0.1)
// Requires "HTTP" module in Build.cs. Silently no-ops when local overlay daemon is offline.
#pragma once

#include "CoreMinimal.h"
#include "HttpModule.h"
#include "Interfaces/IHttpRequest.h"

namespace Capslock
{
    static constexpr const TCHAR* DefaultEndpoint = TEXT("http://127.0.0.1:4820");

    inline void PostJson(const FString& Path, const FString& Body)
    {
        auto Req = FHttpModule::Get().CreateRequest();
        Req->SetURL(FString(DefaultEndpoint) + Path);
        Req->SetVerb(TEXT("POST"));
        Req->SetHeader(TEXT("Content-Type"), TEXT("application/json"));
        Req->SetTimeout(1.5f);
        Req->SetContentAsString(Body);
        Req->ProcessRequest();
    }

    inline void StartSession(const FString& GameId, const FString& Title)
    {
        const FString Json = FString::Printf(
            TEXT("{\"gameId\":\"%s\",\"title\":\"%s\",\"platform\":\"ue5\"}"),
            *GameId, *Title
        );
        PostJson(TEXT("/v1/live/session"), Json);
    }

    inline void EmitTelemetry(const FString& GameId, int32 Score, int32 ElapsedMs, int32 DeltaMs, const FString& Checkpoint = TEXT(""))
    {
        const FString Cp = Checkpoint.IsEmpty()
            ? TEXT("")
            : FString::Printf(TEXT(",\"checkpoint\":\"%s\""), *Checkpoint);
        const FString Json = FString::Printf(
            TEXT("{\"gameId\":\"%s\",\"score\":%d,\"elapsedMs\":%d,\"deltaMs\":%d,\"state\":\"playing\"%s}"),
            *GameId, Score, FMath::Max(0, ElapsedMs), DeltaMs, *Cp
        );
        PostJson(TEXT("/v1/live/telemetry"), Json);
    }

    inline void ProposeAgentAction(const FString& FromAgent, const FString& ToAgent, const FString& Summary)
    {
        const FString Json = FString::Printf(
            TEXT("{\"from\":\"%s\",\"to\":\"%s\",\"message\":\"%s\"}"),
            *FromAgent, *ToAgent, *Summary
        );
        PostJson(TEXT("/v1/relay"), Json);
    }
}

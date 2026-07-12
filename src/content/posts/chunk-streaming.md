---
title: "Streaming voxel chunks without stalling the frame"
description: "Separating generation, meshing, and upload work so new terrain arrives predictably as the player moves."
published: 2026-05-27
tags: ["World", "Systems"]
hero: "/images/posts/chunk-streaming-placeholder.png"
heroAlt: "Voxel terrain chunks shown at different stages of generation"
engine: "Unreal Engine 5"
featured: false
draft: false
---

## A pipeline, not a single job

Generating a chunk is only the first part of making it visible. Terrain data must be sampled, converted into a mesh, transferred to the renderer, and registered with the world. Treating that chain as one task produced uneven frame times whenever several chunks completed together.

I split the work into bounded stages:

1. Generate density and material data on worker threads.
2. Build mesh sections using a fixed scratch allocation.
3. Queue completed uploads with a per-frame byte budget.
4. Publish the chunk only after its render resources are ready.

## Keeping ownership explicit

Each chunk advances through a small state machine. A generation token prevents late results from publishing after a chunk has been recycled for another coordinate.

```cpp title="ChunkStreamState.cpp"
void FChunkStreamState::Publish(FChunkResult&& Result)
{
    if (Result.Generation != ActiveGeneration)
    {
        return;
    }

    PendingUploads.Enqueue(MoveTemp(Result));
    State = EChunkState::WaitingForUpload;
}
```

This small check matters during fast camera movement. Work can finish in a different order from the order in which it was requested.

## A budget makes behaviour legible

The upload queue is drained until it reaches the frame’s time or memory budget. That means terrain may take an extra frame to appear, but it avoids one completed batch consuming an unpredictable slice of the game thread.

> Consistent delivery is more useful than the lowest possible latency when a system shares the frame with gameplay and rendering.

For the real article, this section would include a frame-time capture and a short table comparing the original and budgeted paths.

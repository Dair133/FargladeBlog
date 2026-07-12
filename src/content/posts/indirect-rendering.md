---
title: "Drawing the FarGlade world with indirect rendering"
description: "A first pass at moving voxel chunk submission off the CPU and into a compact GPU-driven draw pipeline."
published: 2026-06-18
tags: ["Rendering", "GPU"]
hero: "/images/posts/indirect-rendering-placeholder.png"
heroAlt: "A wide voxel valley lit by the early morning sun"
engine: "Unreal Engine 5"
featured: true
draft: false
---

## The problem with one draw call per chunk

FarGlade divides its world into independently generated chunks. That makes terrain editing and streaming straightforward, but the first renderer submitted each visible chunk separately. It worked well for a small test map. Across a long view distance, the submission cost began to dominate the frame.

The useful number was not the total triangle count. It was the number of times the CPU had to prepare a draw, update state, and hand work to the graphics API.

> **Working assumption:** most visible terrain can share the same material state. The renderer should describe *what changes* between chunks instead of rebuilding an entire draw for each one.

## Building the argument buffer

The revised path gathers visible chunk records into a structured buffer. A compute pass rejects hidden chunks and writes one indirect argument for every surviving mesh section.

```glsl title="build_indirect_args.glsl"
layout(local_size_x = 64) in;

void main() {
    uint chunkIndex = gl_GlobalInvocationID.x;
    if (chunkIndex >= chunkCount) return;

    ChunkDraw draw = chunkDraws[chunkIndex];
    if (!isVisible(draw.bounds)) return;

    uint commandIndex = atomicAdd(commandCount, 1);
    commands[commandIndex] = makeDrawCommand(draw);
}
```

The important part is not the exact compute shader. It is the ownership change: visibility results now stay on the GPU and flow directly into drawing.

## What I would measure next

The sample implementation still needs representative profiling. I would capture CPU submission time, compute occupancy, and the cost of clearing or compacting the command buffer across several camera positions.

This is placeholder article copy, but it shows the intended rhythm: explain the constraint, include the relevant code, and finish with an honest account of what remains uncertain.

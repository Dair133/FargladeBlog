---
title: "Lighting a block world without losing its shape"
description: "Balancing soft atmosphere with the hard edges that make voxel terrain readable at a distance."
published: 2026-04-09
tags: ["Lighting", "Art tech"]
hero: "/images/posts/lighting-placeholder.png"
heroAlt: "A voxel forest clearing illuminated at night"
engine: "Unreal Engine 5"
featured: false
draft: false
---

## Readability before realism

Voxel terrain relies on strong planes and stepped silhouettes. Soft global illumination can make a scene feel natural, but too much low-frequency light removes the contrast that explains the geometry.

The first lighting pass looked pleasant in still images and became difficult to read in motion. Slopes merged together, cave entrances disappeared into the terrain, and distant trees lost their trunks.

## A restrained lighting model

The current experiment separates broad atmosphere from local shape lighting. Sky contribution establishes the time of day, while a small directional term preserves the normal changes between voxel faces.

```hlsl title="VoxelLighting.ush"
float3 EvaluateVoxelLight(float3 normal, float3 albedo)
{
    float sky = SampleSkyIrradiance(normal);
    float shape = saturate(dot(normal, SunDirection));
    shape = lerp(0.35, 1.0, shape);

    return albedo * (sky + SunColour * shape);
}
```

This is intentionally simple. It gives the art direction a stable baseline before adding fog, local lights, and time-of-day variation.

## Rules for the next pass

- Preserve a visible value change between adjacent voxel faces.
- Keep fog from flattening the playable middle distance.
- Test changes in motion and at gameplay camera height.
- Use local lights to guide attention, not to fill every shadow.

The final post could compare three lighting configurations using the same camera position. Consistent comparisons make visual decisions much easier to explain.

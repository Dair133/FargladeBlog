---
title: "The lifecycle of a chunk"
description: "How a 24 × 24 × 4000 column of voxels becomes terrain: generating blocks, keeping them compact, and making them available to the renderer."
published: 2026-09-06
tags: ["World", "Systems"]
hero: "/images/posts/gallery-01-forest-wide.jpg"
heroAlt: "Wide view of a voxel forest"
gallery:
  - src: "/images/posts/gallery-01-forest-wide.jpg"
    caption: "Wide view of a forest"
  - src: "/images/posts/gallery-02-snow-sunset.jpg"
    caption: "Snow pine forest at sunset"
  - src: "/images/posts/gallery-03-mountain-forest.jpg"
    caption: "On top of a mountain looking down on a large forest"
  - src: "/images/posts/gallery-04-jungle-scatter.jpg"
    caption: "Jungle biome, experimenting with different Rayleigh scattering"
  - src: "/images/posts/gallery-05-jungle-day.jpg"
    caption: "Jungle biome during the day"
engine: "Unreal Engine 5"
featured: true
draft: false
---

## Why this project exists

I wanted very large, very tall terrain: Yosemite, the Smokies, whole mountain ranges you can see from a valley floor. Making that scale work in a voxel game is the performance problem behind FarGlade.

My bet is to use metre-sized voxels and spend the detail budget on a wider, taller world. The renderer traces rays through the voxel terrain to find visible surfaces. But before it can draw anything, the right chunks have to be generated, stored, and brought onto the GPU without holding up the game.

A **chunk** here is a column of terrain, 24 × 24 voxels across and 4000 tall. This post follows one of those columns from generation to its first appearance on screen, with thousands of other chunks competing for the same time and memory.

Two terms will come up throughout. **Noise** is a procedural function used to shape the terrain. Together with the terrain rules, it gives each horizontal position information such as its ground height and biome. The **blocks array** is the resulting 3D grid of block types, such as air, stone, or grass. It describes what occupies each voxel in the chunk.

The **game thread** is the main thread running the game. If it takes too long, the next frame is late and the player sees a stutter. Its part in streaming should stay small: queue work, accept completed results, and carry on. Background workers do the expensive building, and GPU storage for resident chunks is allocated ahead of time.

![Five steps: GPU noise, a temporary blocks array on the CPU, sparse CPU storage, a separate GPU upload payload, and a resident GPU slot.](/FargladeBlog/images/posts/chunk-pipeline-flow.svg)

## Stage 1: from noise to blocks

This stage turns a description of the terrain into actual block types. It starts with column data on the GPU and ends with a chunk stored in CPU memory.

### Per-column terrain data

The GPU generates noise for up to 500 chunks at a time. That group is a *batch*, and its results are stored together in textures: one texture element, or *texel*, per horizontal column in each output. Between them, the textures describe each column's height, biome, and terrain features. They do not yet contain the 3D blocks.

The batch is read back into CPU memory together, sharing the transfer setup across all its chunks. Each chunk then joins the worker queue with a reference to its part of that data. Once those results are safely on the CPU, the GPU batch slot can be reused; it does not have to wait for the blocks to be built.

Up to three noise batches can be in flight, so generation and readback can overlap while workers build earlier chunks. A cap on outstanding builds pauses new batches when the CPU falls behind, keeping the queue from growing indefinitely.

### Temporary blocks array

The background workers also prepare distant chunks for rendering, so that work must leave room for block building. Imagine ten available workers: allowing distant packing to occupy all ten would delay the new blocks it depends on. The scheduler reserves some capacity for block building while it has work, then releases that reservation when generation is idle.

A worker takes one chunk from the queue. It starts with a 24 × 24 × 4000 array, one byte per voxel, initialised to air. Then it reads the chunk's 576 columns and fills in their blocks: the height tells it where the ground ends, and the biome helps decide what goes there. A beach might have sand at the surface; grassland might have grass over dirt, with stone beneath. Sky above the terrain stays air.

The result is a complete blocks array, but keeping it would cost about 2.3 MB per chunk. At 15,000 chunks, that is **34.6 GB just for block types**, before rendering, simulation, or anything else. Much of that memory repeats the same air or stone value. Before the worker finishes, it changes how those blocks are stored.

### Sparse blocks, kept for gameplay

The worker divides the array into **8 × 8 × 8 bricks**, each covering 512 voxels:

- A brick containing only one block type stores that value once.
- A brick containing different types keeps its 512 bytes.

A brick deep inside stone therefore stores just “stone”; a brick crossing grass, dirt, and air keeps the individual blocks. A small table records which form each brick uses. Once this sparse version is ready, the temporary dense array is released. Complete layers known to be air can be skipped during the conversion.

In a recorded run on 31 August, **14,274 chunks used 542 MB of CPU block storage instead of a 32.9 GB dense equivalent: a 98.35% saving**. That includes the sparse tables and allocated block storage, but not the rest of the game's memory. The saving varies with the terrain: more mixed bricks mean more bytes.

<!-- Measurement: VoxelPipeline_20260831_225022.txt, CPU block storage: actual=542494528 bytes, denseEquivalent=32887608000 bytes, resident=14274, denseBuilds=0. Decimal MB/GB in prose. -->

Every block is preserved. To read a voxel, find its brick and either return the single value or look up its byte. There is no need to unpack the chunk. Changing a voxel in a uniform brick expands only that brick into individual bytes.

> **After stage 1:** the chunk's blocks are stored compactly on the CPU, ready for gameplay. The next stage builds a separate version for rendering.

## Stage 2: preparing the rendering payload

The worker now starts from the sparse CPU blocks produced in stage 1 and prepares a *rendering payload*: the data that will be uploaded to the GPU. The renderer needs to answer two questions: **where does a ray hit terrain, and what should that surface look like?** It prepares separate data for each:

- **Occupancy** records solid or air. It uses the same 8 × 8 × 8 brick grid as the CPU, but a mixed brick holds 512 bits, or 64 bytes. Completely empty or solid bricks use special marker values instead of a payload.
- **Surface colour** records block IDs for exposed voxels, which the renderer uses for shading. It has its own smaller cells and storage; it is not part of the occupancy brick.

The sparse CPU blocks stay in place. Packing creates a separate rendering representation; it does not replace the gameplay data or upload it unchanged.

### Building the occupancy

The chunk's distance from the player selects its detail tier. With the current thresholds, nearby terrain uses the exact solid-or-air result for every voxel. From 300 m, each 2 × 2 × 2 group is treated as solid if any voxel in it is solid. Beyond 800 m, the same rule applies to 4 × 4 × 4 groups.

This makes distant surfaces blockier. It can thicken a ledge or close a small gap, so it is an approximation, unlike the lossless CPU storage. The benefit is that distant terrain can be built and rendered at a coarser level of detail.

The occupancy format still has one bit per original voxel: a solid group fills all its bits. A mixed brick is still 64 bytes. Coarser detail does **not** automatically make every uploaded brick smaller, and it can increase the number of solid bits.

![Three slices of the same brick: exact occupancy, then whole 2 × 2 and 4 × 4 groups filled when any source voxel is solid. The GPU bit grid stays the same.](/FargladeBlog/images/posts/chunk-detail-tiers.svg)

The worker builds from a snapshot of the sparse blocks. It holds the chunk's lock while taking that snapshot, then releases it before doing the expensive work. Gameplay can continue editing the live chunk while packing uses a consistent copy.

### Building the colour

Only solid voxels with an exposed face need a surface-colour entry. At a chunk boundary, exposure depends on the neighbouring chunk, so packing needs the neighbours' block data too. A face between two solid chunks should not be treated as open air.

These surface entries form a *shell*, including exposed cave walls as well as the ground above. They are stored in 4 × 4 × 4 cells. A cell using two values can store those values and a one-bit selector for each position in 12 bytes, instead of 64 individual bytes. Up to four values use a 20-byte palette; more varied cells use the full 64-byte payload. Uniform cells can be represented by a marker.

Water and foliage have separate rendering data and their own rules. Here, the focus is the solid terrain.

> **After stage 2:** the worker has prepared occupancy and surface-colour data in CPU memory. The chunk still needs an upload before the GPU can use it.

### The GPU storage this is built for

Resident terrain uses slots in large, preallocated GPU buffers. Bringing a chunk in claims space from those pools; removing it returns that space for another chunk. Streaming therefore does not need to create and destroy a GPU buffer for every chunk.

Occupancy is organised into horizontal **slabs**, each eight voxels tall. With three bricks across each horizontal axis, a slab covers nine bricks. A mixed slab gets a page of nine entries, each pointing to a 64-byte occupancy brick or marking it as entirely air or solid.

Whole slabs of air or solid rock do not need those pages or brick payloads. A header records how to interpret them, and the storage can omit uniform space below and empty sky above the represented band. Height still has bookkeeping costs, but it does not require storing every voxel.

For example, if all the mixed terrain fits within a 60-voxel vertical band, it touches about eight or nine slabs, depending on alignment, out of a possible 500. Caves, overhangs, and a larger spread of surface heights can require more. The savings depend on the terrain's structure, not just its height.

Fixed pools also have a limit. If the occupancy brick pool runs out, the affected mixed brick is represented as solid and the failure is counted. Other limits, such as running out of chunk slots, can leave terrain unmapped until a later upload. Capacity has to be sized and monitored; preallocation avoids streaming allocations, but does not make memory unlimited.

## Stage 3: making the chunk available to the renderer

The rendering payload is ready, but still in CPU memory. Now it needs space in the GPU pools and a way for the renderer to find it.

### Taking finished work from the queue

A finished worker hands its result to a queue. During normal streaming, the game thread accepts a limited amount of work each frame. If hundreds of chunks finish together, the rest wait for later frames.

Before accepting a result, it checks that the result still belongs to the current chunk generation. Work left over from before a teleport or terrain regeneration is discarded.

### Claiming a resident chunk slot

The accepted result gets a **chunk ID**. The occupancy and colour buffers use that number to claim their own slots, pages, and bricks, then stage the data for upload. These staging arrays are still in CPU memory.

The game thread also updates the renderer's spatial lookup: a chunk coordinate leads to an ID, and the ID leads to its occupancy and colour slots. This connects the stored data to a place in the world.

### Sending the staged data to the GPU

The **render thread** submits graphics work. It writes the staged data and lookup changes into the preallocated GPU buffers, collecting updates from multiple chunks together.

Once those updates are available to the rendering pass, a ray entering the chunk can find its occupancy, hit a solid voxel, and read the surface block ID for shading. The chunk is ready to draw.

Later updates can replace this rendering data. The replacement gets a new ID; the old version's mappings and storage are cleared before its ID is recycled. That order prevents cleanup for an old chunk from erasing data belonging to a new owner of the same number.

## Ready for raycasting

The chunk's data is now on the GPU, ready to be rendered. Its sparse CPU blocks remain available for gameplay, the temporary blocks array has gone, and the workers can move on to the next chunk.

From here, the raycasting algorithms take over: they trace rays through the occupancy data, find visible surfaces, and use the surface-colour data to shade them. How those algorithms render the terrain efficiently on the GPU deserves its own post.

This is where the streaming pipeline hands over to the renderer. It has turned a description of the terrain into compact, usable data and put it where the GPU can find it.

# RTS-Fiddle

A browser 3D real-time strategy prototype with Total War-style controls, built with Vite, TypeScript and [Shallot](https://www.npmjs.com/package/@dylanebert/shallot) (a WebGPU engine).

## Requirements

- [Bun](https://bun.sh), at least the version under `engines` in `package.json`
- A browser with WebGPU
- For creating or changing 3D models: [Blender](https://www.blender.org) and the [Blender MCP](#blender-mcp)

## Run the game

```sh
bun install
bun run dev
```

`AGENTS.md` lists the checks to run after a change. Game design is described in `docs/design/`, and the asset pipelines in `docs/pipeline/`.

## Blender MCP

MCP for Blender is required for working on the models in `assets/` with an AI agent: it lets the agent see and edit the scene open in Blender. The game itself runs and builds without it.

To install it, follow the [official docs](https://www.mcp-for-blender.com/docs). This project expects safe mode to be on (`BLENDER_MCP_SAFE_MODE=1`).

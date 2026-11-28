# 0001. Vanilla HTML5 Canvas Over Build Frameworks

Status: accepted

## Context
The game is an offline-capable interactive career simulator opened directly from disk (`file:///` or static HTTP) and already has 29 vanilla JS curriculum modules, portrait/scene PNGs, a Web Audio synth, and a headless verification suite. Rebuilding the interactive UI inside Vite, React, or Phaser would require a Node dev server, break double-click `file:///` startup, and force rewriting existing data loaders and tests.

## Decision
Build the top-down walkable Floor, animated Topology graph, interactive terminal, and Phone HUD using HiDPI HTML5 2D `<canvas>` plus modular IIFE vanilla JavaScript loaded via `<script defer>` tags in `index.html`.

## Considered Options
- Vite + TypeScript + Phaser 3 + React
- Pure DOM cards + static SVGs
- HiDPI HTML5 2D `<canvas>` + modular vanilla JavaScript

## Consequences
- Zero build or install steps; every data module, asset, audio engine, and test plugs in immediately.
- We take on strict IIFE namespace discipline (`root.AIPE.<Module>`) and DOM sync hygiene manually without framework reactivity or compile-time types.

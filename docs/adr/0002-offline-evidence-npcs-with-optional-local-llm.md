# 0002. Offline Evidence-Driven NPCs With Optional Local LLM Hook

Status: accepted

## Context
The player wants realistic interactions with the five Kestrel AI teammates (Maya, Devon, Elena, Priya, Lukas) without multiple-choice dialogue menus and without paying for cloud AI tokens on every message. Relying on a mandatory remote LLM API breaks offline play and exposes API keys in static client builds, while downloading a 1–2 GB WebGPU model slows startup.

## Decision
Make a deterministic, zero-cost offline **Evidence- & Action-Driven NPC Engine** (`AIPE.WorldNpcs`) the default conversation layer—reading live repo diffs, cluster metrics, captured Evidence, and Escalation state—and provide an opt-in Phone Settings integration (`AIPE.OptionalLLM` via `XMLHttpRequest`) for players who want to point at free Local Ollama (`localhost:11434`) or supply their own free-tier API key.

## Considered Options
- Mandatory cloud LLM backend
- In-browser 1–2 GB WebGPU model download
- Offline state/evidence engine + optional user-configured Ollama/BYOK hook

## Consequences
- Every teammate interaction works offline instantaneously with zero token cost and deterministic testability.
- Open-ended unscripted phrasing is constrained in offline mode to domain rules unless the player explicitly enables Local Ollama or BYOK.

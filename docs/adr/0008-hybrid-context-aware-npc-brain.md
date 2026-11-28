# 0008. Hybrid Context-Aware NPC Brain and First-Class Optional LLM

Status: accepted

## Context
Teammate NPCs in **Floor** chat previously relied on static keyword matching against Era 1–5 topics and a shallow 6-branch check for **Era 0**. They could not see the player's active **Foundation** step, recent terminal errors, **Working Tree** drift, or recent conversation history, causing follow-ups (*"why?"*, *"explain simpler"*, *"what command?"*) and Era 0 questions (*"what is kubeconfig?"*, *"what is Cilium CNI?"*) to fail or fall back to generic messages. Meanwhile, the optional external LLM integration passed only a 1-line summary and printed the canned offline reply alongside the LLM reply.

## Decision
Adopt a **Hybrid NPC Brain**:
1. **Context-Aware Offline Brain (Default, Zero-Network)**:
   - Track `world.lastTerminal` (last command, output/error, and station), **Working Tree** unapplied files, active **Era 0** Foundation & step, and per-NPC recent topic memory (`world.npcContext`).
   - Support **Two-Gear Coaching**: explain the engineering *why* by default and supply the exact runnable command immediately when requested, plus targeted follow-up handling (*"why?"*, *"explain simpler"*, *"exact command"*).
2. **First-Class Optional Real LLM (Ollama / Gemini / OpenAI-Compatible)**:
   - When enabled in Phone Settings, replace the offline reply with a clean `"<Name> is thinking..."` state, send full live context + recent chat turns to the configured provider, and fall back seamlessly to the upgraded Offline Brain on network error or timeout.

## Considered Options
- Keep only the static keyword matcher and bury Ollama/Gemini as a secondary appendix
- Require an external LLM key for open-ended NPC mentoring (breaks `file:///` offline guarantee)
- Build a context-aware Offline Brain as the guaranteed baseline while making Optional Real LLM a clean drop-in upgrade

## Consequences
- NPCs answer Era 0, Working Tree, terminal error, and follow-up questions accurately offline with zero configuration.
- Players who connect local Ollama, Gemini, or any OpenAI-compatible endpoint get open-ended mentoring grounded in their live cluster state.

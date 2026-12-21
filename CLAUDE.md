## Agent skills

### Issue tracker

Issues are tracked in this repo's GitHub Issues via the `gh` CLI. See `docs/agents/issue-tracker.md`.

### Triage labels

Default five-role vocabulary (needs-triage, needs-info, ready-for-agent, ready-for-human, wontfix). See `docs/agents/triage-labels.md`.

### Domain docs

Single-context: root `GLOSSARY.md` + `docs/adr/`. See `docs/agents/domain.md`.

## Feature backlog

Planned features live in `feature-list.json` (id, ADR refs, dependencies, verification steps, `passes`). Flip `passes` to `true` only after every step is verified and `node tests/verify.mjs` passes. When the `new-feature` skill says `feature-lists.json`, use this `feature-list.json` and its fields instead; don't create a second backlog file.

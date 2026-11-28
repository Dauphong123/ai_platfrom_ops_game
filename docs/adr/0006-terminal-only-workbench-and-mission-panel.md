# 0006. Terminal-Only Build Popup and Active Mission Panel

Status: accepted

## Context
HTML `<textarea>` file editors and multi-card step modals inside Era 0 Foundations and Era 1–5 Your Desk broke the feeling of operating a real terminal, covered the entire Floor including the Mission Rail, and made players scroll through form chrome to find what to do next.

## Decision
Remove `<textarea>` file editors and multi-card build modals across **Era 0 Foundations** and **Era 1–5 Your Desk**. Interacting with a Foundation or Desk opens a **pure Terminal Popup** scoped over the right Floor canvas (with a 1-line `tmux`-style live status strip in its header and `Tab`/`Up`/`Down` ergonomics), while keeping the **Left Mission Panel** visible beside it with an expanded Active Mission Focus Card (live step checklist, current objective, command pattern, word meanings, and opt-in hint). All file inspection and editing happen via real terminal commands (`cat`, `set <file> <KEY> <VALUE>`, `echo "KEY=VALUE" >> <file>`), while specialized visual rooms (`Server Rack`, `Whiteboard`, `War Room`, `Boardroom`) and `NPC Chat` remain visual.

## Considered Options
- Keep a 2-pane workbench modal with `<textarea>` editors alongside a visual diagram
- Permanently dock a terminal underneath the Floor canvas
- Open a pure Terminal Popup over the right Floor canvas while keeping the clear Active Mission Panel visible on the left

## Consequences
- Players work exclusively in a real terminal for building and config tasks without leaving the Floor context or losing sight of their Mission instructions.
- `WorldShell` and Era 0's terminal handler must both support `set`, `echo >>`, `cat`, `test`, and key-level `Tab` autocomplete.

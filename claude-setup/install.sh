#!/usr/bin/env bash
# Copy claude-setup/* into .claude/ so Claude Code picks up the slash commands,
# subagents, and per-project permissions for this repo.
set -euo pipefail

cd "$(dirname "$0")/.."
ROOT="$(pwd)"

mkdir -p "$ROOT/.claude/commands"
mkdir -p "$ROOT/.claude/agents"

cp -v "$ROOT/claude-setup/settings.json" "$ROOT/.claude/settings.json"
cp -v "$ROOT/claude-setup/commands/"*.md "$ROOT/.claude/commands/"
cp -v "$ROOT/claude-setup/agents/"*.md "$ROOT/.claude/agents/"

echo ""
echo "Installed Claude Code config:"
echo "  .claude/settings.json"
echo "  .claude/commands/   ($(ls "$ROOT/.claude/commands" | wc -l | tr -d ' ') slash commands)"
echo "  .claude/agents/     ($(ls "$ROOT/.claude/agents" | wc -l | tr -d ' ') subagents)"
echo ""
echo "Next: cd into this folder and run \`claude\` to start a session."

# Code Reviewer Setup — Your AI Senior Engineer

This gives you a senior engineer that reviews your code before it goes live.
It catches the stuff that vibe-coding misses: security holes, silent failures,
code that works on your laptop but breaks with real users.

## What You Get

| Command | What It Does | When to Use It |
|---------|-------------|----------------|
| `/review` | Reviews recent changes like a PR reviewer | After writing code, before committing |
| `/review-file auth.py` | Reviews one file top to bottom | To gut-check a specific file |
| `/before-deploy` | Pre-deployment security + quality check | Before making the app live |
| `/explain utils/db.py` | What the code ACTUALLY does vs. what it claims | When AI wrote something and you're not sure |
| `@senior-reviewer` | Strict code reviewer subagent | Deep review or second opinion |

## Install (5 minutes)

### Step 1: Get Claude Code (skip if you already have it)

```bash
brew install node           # Node.js is required
npm install -g @anthropic-ai/claude-code
```

You need a Claude Pro ($20/mo), Max, or API key.

### Step 2: Copy reviewer files into your project

```bash
# Go to your project directory
cd "/path/to/your/project"

# Create folders
mkdir -p .claude/commands .claude/agents .claude/hooks

# Copy files (adjust source path to where you extracted this)
cp ~/Downloads/code-reviewer/.claude/commands/*.md    .claude/commands/
cp ~/Downloads/code-reviewer/.claude/agents/*.md      .claude/agents/
cp ~/Downloads/code-reviewer/.claude/hooks/*.sh       .claude/hooks/
cp ~/Downloads/code-reviewer/.claude/settings.json    .claude/settings.json

# Make hooks executable
chmod +x .claude/hooks/*.sh
```

### Step 3: Use it

```bash
cd "/path/to/your/project"
claude
# then type: /review
```

## How the Pieces Work

**`/review`** — Finds your git changes, reads the full files (not just diffs),
and runs through a security + reliability + correctness checklist. Gives a
verdict: 🔴 CHANGES REQUESTED, 🟡 APPROVE WITH COMMENTS, or ✅ APPROVED.

**Post-edit hook** — Runs automatically after every file edit. Scans for
SQL injection, bare excepts, hardcoded secrets, eval(), giant functions.
Prints warnings right in the terminal. No action needed from you.

**`@senior-reviewer` agent** — A subagent tuned to be blunt. Won't soften
findings, won't trust comments over code, thinks like an attacker.

## Works on Any Python Project

This isn't project-specific. Copy the `.claude/` folder into any project.
The post-edit hook only scans `.py` files — extend it for JS/TS if needed.

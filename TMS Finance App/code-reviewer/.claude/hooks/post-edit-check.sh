#!/bin/bash
# PostToolUse hook: Check for common vibe-code antipatterns after file writes
# Runs after Claude Code writes or edits a file. Scans the modified file for
# patterns that frequently appear in AI-generated code and warns the developer.

set -euo pipefail

INPUT=$(cat)

TOOL=$(echo "$INPUT" | python3 -c "import sys,json; print(json.load(sys.stdin).get('tool_name',''))" 2>/dev/null || echo "")
FILE=$(echo "$INPUT" | python3 -c "import sys,json; inp=json.load(sys.stdin).get('tool_input',{}); print(inp.get('file_path', inp.get('path', '')))" 2>/dev/null || echo "")

# Only check after file writes
if [[ "$TOOL" != "Edit" && "$TOOL" != "Write" && "$TOOL" != "MultiEdit" ]]; then
  exit 0
fi

# Only check Python files
if [[ "$FILE" != *.py ]]; then
  exit 0
fi

# Skip if file doesn't exist (was deleted)
if [[ ! -f "$FILE" ]]; then
  exit 0
fi

WARNINGS=""

# Check for bare except
if grep -qn "except:" "$FILE" 2>/dev/null; then
  LINES=$(grep -n "except:" "$FILE" | head -3 | cut -d: -f1 | tr '\n' ', ' | sed 's/,$//')
  WARNINGS="${WARNINGS}\n⚠️  Bare 'except:' found (line ${LINES}) — catches everything including KeyboardInterrupt. Use specific exceptions."
fi

# Check for SQL string interpolation
if grep -qn 'f".*SELECT\|f".*INSERT\|f".*UPDATE\|f".*DELETE\|f".*DROP' "$FILE" 2>/dev/null; then
  WARNINGS="${WARNINGS}\n🔴 SQL query uses f-string interpolation — SQL INJECTION RISK. Use parameterized queries."
fi

# Check for eval/exec
if grep -qn 'eval(\|exec(' "$FILE" 2>/dev/null; then
  WARNINGS="${WARNINGS}\n🔴 eval() or exec() found — potential code injection if user input reaches this."
fi

# Check for hardcoded passwords/secrets
if grep -qin 'password\s*=\s*["\x27][^"\x27]*["\x27]\|secret\s*=\s*["\x27][^"\x27]*["\x27]\|api_key\s*=\s*["\x27][^"\x27]*["\x27]' "$FILE" 2>/dev/null; then
  WARNINGS="${WARNINGS}\n🔴 Possible hardcoded secret/password. Use environment variables."
fi

# Check for shell=True
if grep -qn 'shell=True' "$FILE" 2>/dev/null; then
  WARNINGS="${WARNINGS}\n⚠️  subprocess with shell=True — command injection risk if any input is user-controlled."
fi

# Check for pickle.loads
if grep -qn 'pickle\.loads\|pickle\.load(' "$FILE" 2>/dev/null; then
  WARNINGS="${WARNINGS}\n🔴 pickle.loads() — arbitrary code execution if input is untrusted."
fi

# Check for overly large functions (>100 lines between def and next def/class/EOF)
LONG_FUNCS=$(python3 -c "
import re, sys
lines = open('$FILE').readlines()
func_start = None
func_name = None
for i, line in enumerate(lines, 1):
    m = re.match(r'\s*def (\w+)', line)
    if m:
        if func_start and (i - func_start) > 100:
            print(f'{func_name} ({i - func_start} lines)')
        func_start = i
        func_name = m.group(1)
if func_start and func_name and (len(lines) - func_start + 1) > 100:
    print(f'{func_name} ({len(lines) - func_start + 1} lines)')
" 2>/dev/null || echo "")

if [[ -n "$LONG_FUNCS" ]]; then
  WARNINGS="${WARNINGS}\n⚠️  Giant function(s): ${LONG_FUNCS}. Consider breaking up."
fi

if [[ -n "$WARNINGS" ]]; then
  echo -e "\n━━━ Post-Edit Review ━━━${WARNINGS}\n━━━━━━━━━━━━━━━━━━━━━━━━"
fi

exit 0

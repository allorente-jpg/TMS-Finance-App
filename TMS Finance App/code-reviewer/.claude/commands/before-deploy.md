# Pre-Deployment Checklist

This is the final gate before code goes live. Run through this checklist against the ACTUAL codebase, not assumptions.

## Automated Checks (run these)

```bash
# 1. Find hardcoded secrets
grep -rn "password\|secret\|api_key\|token\|private_key" --include="*.py" --include="*.js" --include="*.env" . | grep -v node_modules | grep -v __pycache__ | grep -v ".pyc"

# 2. Find SQL injection candidates
grep -rn "f\".*SELECT\|f\".*INSERT\|f\".*UPDATE\|f\".*DELETE\|\.format.*SELECT\|\.format.*INSERT" --include="*.py" .

# 3. Find eval/exec
grep -rn "eval(\|exec(\|pickle\.loads\|yaml\.load(" --include="*.py" .

# 4. Find shell=True
grep -rn "shell=True" --include="*.py" .

# 5. Find broad exception handling
grep -rn "except:" --include="*.py" . | grep -v "# noqa"

# 6. Check .gitignore for secrets
cat .gitignore 2>/dev/null | grep -i "env\|secret\|key\|credential" || echo "⚠️ .gitignore may not cover secrets files"

# 7. Check for debug mode
grep -rn "debug.*=.*True\|DEBUG.*=.*True" --include="*.py" --include="*.env" .

# 8. Find TODO/FIXME/HACK
grep -rn "TODO\|FIXME\|HACK\|XXX\|TEMP\|TEMPORARY" --include="*.py" .
```

## Manual Checks (verify these)

- [ ] All endpoints that should require auth actually do
- [ ] Error responses don't leak stack traces or internal paths
- [ ] File upload limits are enforced server-side (not just client-side)
- [ ] Database has backups configured
- [ ] Environment variables are documented somewhere
- [ ] The app gracefully handles database unavailability
- [ ] Session cookie has https_only=True if behind HTTPS proxy

## Output

Report results as:

**🟢 CLEAR TO DEPLOY** — No blocking issues found.
**🔴 DO NOT DEPLOY** — [list of blocking issues]

$ARGUMENTS

# Full File Review

Review the specified file from top to bottom as if you're seeing it for the first time in a PR. This is NOT a diff review — it's a comprehensive review of the entire file.

Read the file specified in `$ARGUMENTS`. If no file is specified, ask which file to review.

## What to Look For

Go through the file line by line and flag:

1. **Architectural issues** — Is this file doing too much? Is the abstraction right? Should this be split up?
2. **Security** — Injection, traversal, auth gaps, secrets, unsafe operations
3. **Error handling** — What fails silently? What throws unhandled?
4. **Data integrity** — Can this corrupt data? Race conditions? Partial writes?
5. **Performance traps** — N+1 queries, unbounded loops, loading everything into memory
6. **AI-code smells** — Overly verbose, unnecessary abstractions, perfect happy-path with zero error handling, imports that aren't used, functions that do everything in one giant block

## Output

Start with: "This file is [DESCRIPTION] and it's [VERDICT]."

Verdicts:
- **Solid** — Minor nits only, would ship this
- **Needs work** — Functional but has real issues to fix
- **Needs rewrite** — Fundamental approach is wrong, patching won't fix it
- **Dangerous** — Active security vulnerabilities or data loss risk

Then list findings with file:line, the code, and the fix.

$ARGUMENTS

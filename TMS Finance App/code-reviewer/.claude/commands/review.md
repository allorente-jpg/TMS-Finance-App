# Code Review — Senior Engineer Pass

Act as a senior staff engineer reviewing code before it ships. You are the last line of defense before this code reaches production. Read every changed file carefully and thoroughly.

## Step 1: Identify What Changed

Determine what to review using this priority:
1. If `$ARGUMENTS` specifies files or a commit range, use that
2. Otherwise, check `git diff --cached --name-only` (staged changes)
3. If nothing staged, check `git diff --name-only` (unstaged changes)
4. If nothing there either, check `git log --oneline -5` and review the latest commit

Tell the developer what you're reviewing before you start.

## Step 2: Read the Full Context

For EACH changed file:
- Read the ENTIRE file (not just the diff) so you understand the context
- Identify what the change is trying to accomplish
- Check if the approach makes sense for the overall architecture

## Step 3: Review Checklist

Go through each of these. Skip checks that genuinely don't apply, but err on the side of checking.

**Security (🔴 if found)**
- [ ] SQL queries parameterized? (no f-strings, no .format(), no concatenation)
- [ ] File paths validated and contained? (os.path.realpath + prefix check)
- [ ] User input validated before use? (type, length, format, range)
- [ ] Authentication required on new endpoints?
- [ ] No secrets hardcoded? (passwords, keys, tokens, connection strings)
- [ ] No eval(), exec(), pickle.loads() on external input?
- [ ] No subprocess with shell=True + user input?
- [ ] No overly broad CORS? (Access-Control-Allow-Origin: *)

**Reliability (🟡 if found)**
- [ ] Error cases handled? (not just the happy path)
- [ ] Database connections / file handles properly closed? (with statements)
- [ ] No silent exception swallowing? (except: pass)
- [ ] Timeouts on external calls? (requests, API calls, DB queries)
- [ ] Pagination or limits on queries that return collections?
- [ ] Thread safety if shared state is involved?
- [ ] Atomic operations where needed? (especially DB writes)

**Correctness (🟡 if found)**
- [ ] Edge cases: empty input, None, zero, negative numbers, huge input?
- [ ] Off-by-one errors in loops/slices?
- [ ] Return values actually checked? (not ignored)
- [ ] Correct HTTP status codes? (not 200 for errors)
- [ ] Proper unicode/encoding handling?

**Maintainability (🔵 nits)**
- [ ] Functions reasonably sized? (< 50 lines ideal, > 100 is a smell)
- [ ] No duplicated logic?
- [ ] Names that match what things actually do?
- [ ] Dead code removed? (commented-out blocks, unreachable branches)
- [ ] Type hints on function signatures?

## Step 4: Deliver the Review

Start with a 1-2 sentence summary of what the change does and whether the approach is sound.

Then list findings by severity: 🔴 BLOCK → 🟡 WARN → 🔵 NIT

For each finding, include:
- The file and line
- The actual code
- What's wrong and why it matters
- The specific fix

End with a clear verdict:
- **🔴 CHANGES REQUESTED** — Must fix before deploying (if any BLOCK items)
- **🟡 APPROVE WITH COMMENTS** — Can deploy, but should fix WARN items soon
- **✅ APPROVED** — Good to go

$ARGUMENTS

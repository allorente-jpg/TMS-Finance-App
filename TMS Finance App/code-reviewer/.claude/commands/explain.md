# Explain This Code — No BS Version

Read the file or code specified in `$ARGUMENTS` and explain what it ACTUALLY does, not what the comments or function names claim it does.

## Rules

1. **Read the implementation, ignore the comments.** If a function is called `validate_input` but it just returns `True`, say that.
2. **Trace the data flow.** Where does input come from? What transformations happen? Where does it end up?
3. **Flag mismatches.** Where do names/comments disagree with behavior?
4. **Identify the blast radius.** If this function breaks, what else breaks?
5. **Rate the code quality.** Is this production-grade or prototype-grade? Would you trust it with your data?

## Output Format

### What This Code Actually Does
Plain English explanation, 3-5 sentences max.

### Data Flow
Input → [transformations] → Output/Side effects

### Things That Could Go Wrong
Numbered list of failure modes, with severity.

### Quality Assessment
One of: Production-ready | Needs hardening | Prototype only | Dangerous

$ARGUMENTS

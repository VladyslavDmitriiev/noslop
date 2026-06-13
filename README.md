# noslop

A linter for the tells that make a reader assume a language model wrote your bug
bounty report. It does not detect AI. It detects the *shape* of AI: the em-dashes,
the preemptive "why this is not a duplicate" sections, the walls of "I did not
exfiltrate, I did not enumerate", the three CVEs loaded in for weight. The stuff a
tired triager pattern-matches in ten seconds and closes before reading your PoC.

Zero dependencies. Heuristics, not magic. It flags; you judge.

Why this matters, and the full reasoning behind each check:
**[Your bug is real. Your report reads like ChatGPT.](https://dmitriiev.dev/posts/anti-ai-tells/)**

## Use

```bash
# one-off, no install
npx github:VladyslavDmitriiev/noslop report.md

# or clone and run
node bin/noslop.mjs report.md another.md

# quiet mode: just the hits, no fix hints
node bin/noslop.mjs report.md --quiet
```

Exit code is `1` if any tells are found, `0` if clean, so it drops straight into a
pre-commit hook or CI step:

```bash
node bin/noslop.mjs reports/*.md || echo "read it aloud before you send it"
```

See it light up on a deliberately awful report:

```bash
npm run demo
```

## What it flags

| Check | What it catches |
|-------|-----------------|
| em-dash | the single loudest LLM tell |
| preemptive defense | "Why this is not a duplicate", "Testing scope and harm avoidance" |
| self-restraint wall | 3+ "I did not crack / enumerate / exfiltrate" disclaimers in one block |
| severity hedging | arguing yourself down from your own CVSS number |
| academic tone | "this demonstrates", "negative control", "authorization primitive" |
| CVE garnish | 3+ CVEs bunched together for ballast |
| frontmatter cosplay | 5+ bold metadata fields before a word about the bug |
| parallel bullets | a run of "X, allowing an attacker to Y" bullets cut from one template |

## It will false-positive

On purpose, in two cases:

- Text that *discusses* the tells (a post about AI writing, say) contains them as
  examples. This README's own repo flags its demo file. That is the demo file's job.
- Some flagged phrases are occasionally fine. "Non-trivial" is not a crime. The tool
  is a smoke alarm, not a copy editor. Read the hit, decide, move on.

If a check is noisy for how you write, the logic is one small file: `bin/noslop.mjs`.

## License

MIT.

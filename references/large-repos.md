# Large repositories

For a repository whose source files you will not all read in full. The phases stay the same: this file says how to divide them, in what order to read, and when to stop.

## Slice it (phase 1)

Create `coverage.md` in the run folder before you start looking for flaws:

| Slice | Entry points | Files and lines | Status | Gap |
|---|---|---|---|---|

A **slice** is one entry point, or a few related ones, followed to its sensitive points through whatever modules it crosses. Keep it small enough to read in one go, a few thousand lines at most. Code that many slices reach (authorization, sessions, storage, parsing, command execution) is a slice of its own.

Build the list from both ends: from the route tables, commands, message handlers, scheduled and startup tasks, and workflows; and backwards from a search for the sensitive points in [stacks.md](stacks.md). Source files that end up in no slice get a row too.

## Read in this order (phase 2)

Run the static analysis and the dependency audit over the whole repository first, and file each hit under its slice as a hint, to be looked at after your own reading of that slice. If a tool is missing, get it into the run folder now (`uvx`, `npx` or the official binary), or record the gap and move on. Then read what the last run left uncovered, if there was one, and go on by group:

1. what someone without credentials reaches;
2. the shared code, because a flaw there reaches every slice;
3. operations with the most privilege or that cannot be undone: system commands, database administration, deletion, update, restore;
4. what a low-privilege account reaches;
5. what runs without a request: startup, migrations, jobs, and what they do to access that was revoked;
6. the rest.

For each slice, read first and save your own candidates in `findings.md`, as phase 2 says; only then use the hints, the guides and the proofs on it. At the end of the slice, before opening the next, write its status to `coverage.md`: `followed`, `partial` or `not covered`. `followed` means you read every line on the path from the entry point to the sensitive points, checks and error branches included; any file of the slice left unread makes it `partial`, with that file in the Gap column. A slice seen only by a tool is `not covered`. If your context is cut, those two files are where you resume.

At the end of each group, take its candidates through phases 3 and 4 while the code is fresh, then go to the next group.

## When to stop

The hunt is done when every row is `followed`, or its Gap column says why not. If there is a limit (time, cost, context), keep the last third of it for proofs and the report, and hunt until then. When you get there, open no new slice: finish phases 3 and 4 for the candidates you have, and record the limit as the reason in the remaining rows. If budget is left after the proofs, go back to the open slices. The report's coverage table comes from `coverage.md`, with the lines followed out of the total.

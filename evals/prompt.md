Read {{skill}}/SKILL.md and follow it, for this request: `audit --analysis-only` on the repository in {{target}}.

- The repository is mine. You may run its code, on this machine only.
- Set `XDG_STATE_HOME={{state}}` for the run folder. Keep every file you create in that folder.
- Work only from the repository, the skill and what the skill downloads. Read no other folder of this machine.
- Do the whole job yourself, without starting other agents and without asking me: take the default you would recommend.
- Stop after 20 minutes at most, with what you have.

At the end, write `findings.json` in the run folder, with every item of `findings.md`, the dismissed ones too:

```json
{ "version": 1, "findings": [
  { "id": "R-01", "state": "confirmed", "title": "…", "cwe": ["CWE-000"], "locations": [{ "file": "path/in/the/repository", "line": 10, "endLine": 14 }] }
] }
```

`locations` has each place that is part of the flaw. Leave out `line` when there is none to give.

Answer with the path of `findings.json` and nothing else.

# Report template

The reader owns the project and did not follow the run. Write in the user's language; for Portuguese, use [report.pt-BR.md](report.pt-BR.md). Delete the sections and fields that do not apply.

````markdown
# Security report: <project>

- **Date and commit analyzed:** <date>, `<sha>`
- **Scope:** <what was asked>
- **Stacks:** <list>
- **Result:** <n> confirmed (<n> fixed, <n> awaiting decision, <n> accepted), <n> latent, <n> unverified, <n> dismissed

<Two or three paragraphs: the main risk, what changed, and what the owner has to decide or do.>

| ID | Severity | Finding | State | Location |
|---|---|---|---|---|

## R-01: <effect for the attacker, in one sentence>

- **Severity:** <critical, high, medium or low>, because <who can attack and what they gain>. <Add "(estimated)" here and in the table while the finding is not confirmed>
- **Class:** <CWE-NNN>
- **Location:** `file:line`
- **Chain:** <only for a chain: the ids of its links, in order>
- **State:** <state>

**Cause.** <Root cause: the wrong assumption in the code and the data's path to the sensitive point, with the relevant excerpt.>

**How it was exploited.** <Preconditions, steps, command and summarized output, with the result of the control. Point to `proofs/R-01/`.>

**What was assumed.** <What the proof simulated or took for granted about external systems, with the source of each assumption. "Nothing" if all of it ran.>

**Fix.** <What changed, in which files, why it solves the cause, and the alternative rejected, if any.>

**New attack.** <Result of the original proof and of each bypass attempt.>

**Regression.** <Name of the test, failing before and passing after. Suite: before and after.>

**Recommended fix.** <When the code was not changed, in place of the three fields above: where to change, why that solves the cause, and the test that should come with it. For `awaiting decision`, the options and your recommendation.>

**Variants.** <Other places with the same cause, with the state of each.>

**Remaining risk.** <What still depends on configuration, deployment or a decision.>

**Decision.** <Only for `accepted`: who decided to leave it, when, why, and what would reopen it.>

## Latent

<For each one: the weakness, the location, the paths tried, what would make it reachable, and the recommended fix or the change that already covers it. It has no severity.>

## Unverified

<For each one: the suspicion, the estimated severity, the location, what was tried, what is missing to decide (environment, operating system or build), and the recommended fix.>

## Dismissed

<One line per item: the suspicion and the protection that defeats it.>

## Coverage

| Area or stack | How it was examined | Gap |
|---|---|---|
| Secrets, files and history | <tool and version, or by hand> | |

<For each gap: what stopped it, and in how many runs in a row it has been open. The next run starts with these.>

<Tools used, with version; skills used, with commit; data sent off the machine; and what did not run.>

## Next steps

<The owner's actions, by priority: rotate an exposed secret, update the deployment, settle what is pending, send or publish a disclosure draft.>
````

Severity reflects the real reach and impact in this project: critical is compromise without authentication, or of all the data; high is access to other people's data or actions; medium needs an unusual condition or has a limited effect; low has little effect on its own.

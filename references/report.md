# Report template

The reader owns the project and did not follow the run. Write in the user's language; for Portuguese, use [report.pt-BR.md](report.pt-BR.md). Delete the sections that do not apply.

````markdown
# Security report: <project>

- **Date and commit analyzed:** <date>, `<sha>`
- **Scope:** <what was asked>
- **Stacks:** <list>
- **Result:** <n> confirmed (<n> fixed, <n> awaiting decision), <n> unverified, <n> dismissed

<Two or three paragraphs: the main risk, what changed, and what the owner has to decide or do.>

| ID | Severity | Finding | State | Location |
|---|---|---|---|---|

## R-01: <effect for the attacker, in one sentence>

- **Severity:** <critical, high, medium or low>, because <who can attack and what they gain>
- **Class:** <CWE-NNN>
- **Location:** `file:line`
- **State:** <state>

**Cause.** <Root cause: the wrong assumption in the code and the data's path to the sensitive point, with the relevant excerpt.>

**How it was exploited.** <Preconditions, steps, command and summarized output. Point to `proofs/R-01/`.>

**Fix.** <What changed, in which files, why it solves the cause, and the alternative rejected, if any.>

**New attack.** <Result of the original proof and of each bypass attempt.>

**Regression.** <Name of the test, failing before and passing after. Suite: before and after.>

**Variants.** <Other places with the same cause, with the state of each.>

**Remaining risk.** <What still depends on configuration, deployment or a decision.>

## Unverified

<Suspicion, reason, and what is missing to decide.>

## Dismissed

<One line per item: the suspicion and the protection that defeats it.>

## Coverage

| Area or stack | How it was examined | Gap |
|---|---|---|

<Tools used, with version; skills used, with commit; data sent off the machine; and what did not run.>

## Next steps

<The owner's actions, by priority: rotate an exposed secret, update the deployment, settle what is pending.>
````

Severity reflects the real reach and impact in this project: critical is compromise without authentication, or of all the data; high is access to other people's data or actions; medium needs an unusual condition or has a limited effect; low has little effect on its own.

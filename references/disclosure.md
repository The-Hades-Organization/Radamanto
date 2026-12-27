# Disclosure

For after phase 8, when a `confirmed` or `fixed` finding affects people other than the owner: a published version of the project, or a flaw in someone else's code.

**A person sends, publishes and requests; you prepare the text.** Sending a report, opening an advisory, asking for a CVE, publishing a release and writing to a maintainer are all the user's to do, each one, after reading what you wrote. Offer the draft, in `disclosure/R-NN.md` in the run folder, and stop there.

## What the draft needs

- **Affected versions.** Find the commit that brought the flaw (`git log -S`, `git blame`) and the releases that have it (`git tag --contains <commit>`), then run the proof on the oldest and on the newest of them. Separate the versions you tested from those you only inferred.
- **The fixed version,** or that there is none.
- **Effect and conditions,** in the terms of the report: who can attack, what they gain, and which configuration it takes.
- **What to do now,** for whoever cannot update: a setting that closes the path, if you tested it. Include rotating a secret that may have leaked, and how to tell if it was used.
- **Class (CWE) and severity,** with the CVSS vector if the channel asks for it.
- **The proof,** for the private report only. The public text leaves it out until people have had time to update.
- **Credit,** as the person wants it.

## The user's own project

1. Prepare the fix out of sight. A public branch, a pull request, a commit message or a test with the attack in it gives the flaw away before there is a version to update to. On GitHub, a draft security advisory has a temporary private fork for this. CI does not run there, so run the suite locally.
2. Release the fixed version. The older lines that still get support need it too: list them.
3. Publish the advisory right after, with the affected and the fixed versions filled in: without a fixed version, dependency alerts go out with no version to move to.
4. Ask for the CVE on the advisory form, before publishing it, when other people depend on the project. GitHub can assign one for a public repository, and usually answers within 72 hours.
5. Name the flaw in the changelog as a security fix, with a link to the advisory.

If there are signs that the flaw is already being used, or it is already public, tell the user at once: a warning with a way to reduce the harm goes before the full fix.

## Someone else's code

1. Check that the flaw is theirs. Reproduce it with their latest version, outside the user's project, and search their advisories and OSV: it may be known.
2. Find the private channel, in this order: `SECURITY.md`, "Report a vulnerability" in the repository's Security tab, `/.well-known/security.txt` on their site, the contact in the package's registry. If there is none, a public issue asks only for a contact, without a word about the flaw.
3. The draft says what was tested and on which version, has the smallest proof, and proposes a date to make it public. Ninety days is a common term. The user agrees on the date with the maintainer, and it can move.
4. No answer: the user tries a second channel, and after that a coordinator such as CERT/CC. Before the date, nothing goes public.
5. Meanwhile, protect the user's project: another version, a setting, or a check before the call. In a public repository, that change says no more than "hardening".

Never test the flaw on somebody's service to see who is affected.

## In the report

Under "Next steps", for each finding that goes out: the channel, the draft's path, the affected versions, and what has to happen first. A finding whose fix is not published stays out of every public text, as "Limits" in `SKILL.md` says.

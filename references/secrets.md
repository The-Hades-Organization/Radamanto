# Secrets

For phase 2, in every audit, and in a review whose change touches configuration, CI or a file of keys.

## Look with a tool

Regular expressions of your own miss most formats. Use `gitleaks` 8.29 or newer; if it is missing, its official binary goes into the run folder (about 8 MB, with a file of checksums in the same release). It works offline, and never tests what it finds.

The repository can silence it: `gitleaks` obeys a `.gitleaks.toml`, a `.gitleaksignore` and `gitleaks:allow` comments that it finds there, and also a `.gitleaksignore` in the folder you run it from. A mirror clone has no working tree, and the two flags turn off the rest (`$RUN/none` does not exist). The environment can also name a configuration, so `env -u` clears it:

```sh
git clone -q --mirror <repository> "$RUN/mirror.git"
env -u GITLEAKS_CONFIG -u GITLEAKS_CONFIG_TOML \
  gitleaks git --log-opts=--all --ignore-gitleaks-allow --gitleaks-ignore-path "$RUN/none" \
  --redact --no-banner --timeout 600 \
  --report-path "$RUN/secrets-history.json" "$RUN/mirror.git"
```

That covers the commits of every branch and tag. For what is not committed, copy the working tree to the run folder without those two files, and scan the copy:

```sh
env -u GITLEAKS_CONFIG -u GITLEAKS_CONFIG_TOML \
  gitleaks dir --ignore-gitleaks-allow --gitleaks-ignore-path "$RUN/none" \
  --redact --no-banner --timeout 600 \
  --report-path "$RUN/secrets-files.json" <copy>
```

It exits with 1 when it finds something. Say in the report which rules the project had silenced, because its reasons may be good.

`trufflehog` knows more formats, and **tests each secret it finds against the real service** unless told not to. Testing a secret needs the authorization of whoever owns it, so keep it off:

```sh
trufflehog git "file://$RUN/mirror.git" --no-verification --no-update --json > "$RUN/trufflehog.json"
```

`trufflehog` has no option that hides the secret: its output has the whole value. Keep the file in the run folder with mode 600, take the location and the first 4 characters from it, and delete it at the end.

Without either tool, search the history by hand (`git log -p --all -G '<expression>'`) and record the gap.

Look also where these tools do not: images and archives in the repository, the output of the build, source maps, and the logs and artifacts of CI that you already have.

## Decide each one

Each hit is a candidate:

- **An example, a test value or a public key:** `dismissed`, with what shows it: the documentation of the service, or the test that uses it.
- **A real credential, in the files or in the history:** `confirmed`. The proof is reading it as anyone with the repository can, plus what shows that it is not an example: the code or the deployment reads it, or it has the format and the length of a live key. The report says that nobody tested if it still works; the owner is the one who knows.
- **You cannot tell a credential from an example:** `unverified`.

A secret that was removed in a later commit is still in the history, and in every clone. The fix is to **revoke it and issue a new one**; that is an action of the owner, under "Next steps". Rewriting the history does not replace it, and is the owner's decision.

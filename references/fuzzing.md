# Fuzzing

For phase 2, after you read the entry points.

## When

Fuzz a function that takes bytes or text from outside and interprets them: a parser, a decoder, a decompressor, a protocol, an expression language, a check that has to agree with another one. It pays most in the project's own parser, in memory-unsafe code, and where a crash or a hang takes down a service.

Skip it, with a line in the coverage table, when the input goes straight to a mature library, or when the flaws that matter are of authorization and logic: a fuzzer does not see those.

## Budget

The default is 10 minutes for each target, with up to three targets, one at a time, 2 GB of memory and 10 seconds for each input. Ask before going beyond an hour in total. Order the targets by what an attacker reaches first.

A fuzzer runs the target's code: "Where to run" in [exploitation.md](exploitation.md) applies. The harness, the corpus and the crashes stay in the run folder.

| Fuzzer | Run with the limits |
|---|---|
| `cargo fuzz` (needs a nightly toolchain) | `cargo fuzz run <target> -- -max_total_time=600 -timeout=10 -rss_limit_mb=2048` |
| libFuzzer, `atheris` | `<binary or script> -max_total_time=600 -timeout=10 -rss_limit_mb=2048 <corpus>` |
| `jazzer.js` | `npx --package=@jazzer.js/core@4.0.0 jazzer <target> <corpus> --timeout=10000 -- -max_total_time=600 -rss_limit_mb=2048` (the package called `jazzer` is another one) |
| Go | `go test -run='^$' -fuzz='^FuzzName$' -fuzztime=10m <package>`, with a limit of memory from outside, such as `systemd-run --user --scope -p MemoryMax=2G`; it has no limit for each input, so the harness sets one |
| AFL++ | `afl-fuzz -V 600 -t 10000 -m 2048 -i <corpus> -o <out> -- <program> @@` (with ASan, `-m none` and a limit from outside) |

No fuzzer for the language, or none you can install: write a loop in the project's own language that changes, cuts, repeats and joins valid inputs, with a fixed seed, a limit for each input and the same budget. Say in the report that it was not guided by coverage.

## The harness

- Call the narrowest function that takes the raw input, in the way the real caller does.
- Start from valid inputs: the project's test files, and one for each kind of record.
- Declare what may happen. The error the function documents is a normal result; anything else is a crash.
- Check a property, when there is one: decoding what was encoded returns the same value, two parsers agree, the output has a limit.
- **Test the harness first:** with a fault you put in a copy of the target, it must fail in seconds. Otherwise ten quiet minutes mean nothing.

## From crash to proof

A crash is a candidate, not a finding.

1. Save the input and make it smaller: `cargo fuzz tmin <target> <input>`, `-minimize_crash=1 -max_total_time=60 <input>` in libFuzzer, `afl-tmin -i <input> -o <small> -- <program> @@`. Go makes it smaller by itself, and saves it in `testdata/fuzz/`: move it to the run folder.
2. Merge the crashes with the same cause. Ten inputs that reach one missing check are one finding.
3. Take it through phase 3: find the path from an entry point to that function. A check on the way may stop the input.
4. Write the proof of phase 4 **without the fuzzer**: send the small input through the real entry point, with a valid one as the control, and check the effect outside the process, such as the service that stops answering. If the input gets no farther than the harness, the finding is `latent`.
5. In phase 5, the small input becomes the regression test.

No crash means that these minutes, on this function, found nothing. In the coverage table, write the target, the time, the number of executions and the size of the corpus, and do not call the function safe.

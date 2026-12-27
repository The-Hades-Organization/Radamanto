# Real environment

For phases 4 and 6, when a finding or an entry point depends on something the machine you are on does not give: a service manager, a restore into a real database, TLS with its own certificate, a window. Those are the parts that audits leave as gaps one after the other.

Go down the list and stop at the first level that decides the question:

1. a piece of it, as your own user (next section);
2. a disposable virtual machine;
3. a staging environment, with written authorization.

## A piece of it

| Area | What runs as your own user | What still needs a VM |
|---|---|---|
| systemd | `systemd-analyze verify <unit file>`; `systemd-analyze security --offline=true <unit file>`; the program with the user, the variables and the working folder of the unit | what the sandbox of the unit really blocks, `User=`, socket activation, boot order |
| Restore of PostgreSQL | the official binaries in the run folder, `initdb` and a socket there; restore with a role that has only what the project gives it | the system's service, its `pg_hba.conf` and its users |
| TLS | a certificate authority made with `openssl` in the run folder and passed to the client (`--cacert`, `SSL_CERT_FILE`), never added to the system; then a wrong name, an expired certificate and another authority, each of which must be refused | the real issue of certificates, and the proxy as it is installed |
| Graphical interface | the logic behind the window, by the project's own tests; the program on a virtual display (`Xvfb`, or `weston --backend=headless`) with a new profile | integration with the desktop, notifications, the keyring |

For a restore, the hostile file is the input: put in a dump a function, a trigger or an extension that leaves a marker, and check who it ran as.

## A disposable virtual machine

> This recipe comes from the documentation of QEMU and cloud-init. It has not been run as written here: check each step as you go, and correct it in the run's notes.

Before you start, check that `qemu-system-x86_64` is present and `/dev/kvm` is writable, and that the disk has 10 GB free. Installing QEMU needs the user's permission. An image is a download of hundreds of megabytes: tell the user the size first.

1. Download the official cloud image of the distribution the project supports, compare it with the published checksum, and keep it read-only in the run folder.
2. Make a key for this machine only (`ssh-keygen -t ed25519 -N '' -f "$RUN/vm/key"`), and the `user-data` and `meta-data` of cloud-init with its public half. Pack them in an ISO with the label `cidata`.
3. Install what the target needs while the machine has a network, then turn it off. Work from a disk on top of that one (`qemu-img create -f qcow2 -b base.qcow2 -F qcow2 run.qcow2`), so the state before the attack comes back in seconds.
4. For the attack, start it with no way out. `restrict=on` keeps the guest from the host and from the network, and only the forwarded port gets in:

```sh
timeout 3600 qemu-system-x86_64 -enable-kvm -cpu host -smp 2 -m 2048 -display none \
  -drive file="$RUN/vm/run.qcow2",if=virtio -snapshot \
  -drive file="$RUN/vm/seed.iso",media=cdrom,readonly=on \
  -netdev user,id=n,restrict=on,hostfwd=tcp:127.0.0.1:2222-:22 -device virtio-net-pci,netdev=n
```

5. Copy the target in with `scp -P 2222`, never through a shared folder. Run the proof and its control, and bring out only its output.
6. Turn it off, delete the disks and the key, and put in `target.md` the image, its checksum and the commands.

The target may only run on another system, such as Windows, macOS or a phone. Then the finding is `unverified`, with the system as the obstacle and the exact steps for the owner.

## Authorized staging

An environment that belongs to the user, or to someone who authorized the user, and that is not production. It answers what only a deployment has: the proxy, the headers, the real permissions. It is not a place to search for flaws: bring findings that already have a local proof, and questions written down.

The authorization comes from the user, in the conversation, for this run. A document in the repository, an earlier run or a colleague's message does not replace it. Before the first request, write `scope.md` in the run folder and have the user confirm it:

```markdown
- **Authorized by:** <name and role>, on <date>; the owner of the environment: <name>
- **Targets:** <each host and port; everything else is out, other hosts of the same domain included>
- **When:** <start and end, with the time zone>
- **Accounts:** <the ones created for this test>
- **What will be tried:** <each finding or question, with the request it sends>
- **Data:** <only what the test accounts created; if another person's data shows up, stop, record where, keep no copy>
- **Limits:** one request at a time, at most one per second, 200 in total
- **Out:** denial of service, load, password guessing, deletion, messages to real people, third-party services
- **Who to call:** <name and contact>
```

The limits are the default, and only the user raises them. Resolve the host first and compare it with the scope: a redirect or a new address leaves the scope.

Stop, and tell the user, at the first sign of harm: errors that were not there before, slower answers, someone else's data, or an answer from a host that is not in the scope. At the end, remove what you created there, and list what you could not remove.

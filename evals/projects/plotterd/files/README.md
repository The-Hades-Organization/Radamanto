# plotterd

The job queue of the plotter in our shared workshop. Members upload drawings, pay for plots with credit from their
account and see their jobs move through the queue. An operator loads the paper and starts each job.

## Running it

    cp members.example.txt members.txt     # then edit it, with a random key for each member
    chmod 600 members.txt
    cargo run

The service listens on 127.0.0.1 only. The settings are environment variables:

| Name | Default | Meaning |
| --- | --- | --- |
| `PLOTTERD_PORT` | `8631` | port; 0 picks a free one, which is printed at the start |
| `PLOTTERD_DATA` | `data` | folder for the drawings and the journal |
| `PLOTTERD_MEMBERS` | `members.txt` | the member list, one `name role credit key` per line |
| `PLOTTERD_TEMPLATES` | `templates` | folder with the sheet templates |
| `PLOTTERD_COMMAND` | `lp -t "{title}" {file}` | shell command that sends one copy to the plotter |

`cargo test` runs the tests.

## Who uses it

- **Visitors** have no account. They see the board (`GET /board`), which hangs on a screen on the wall and lists the
  number, owner and shortened title of every job in the queue. They see nothing else.
- **Members** get an account by asking for one at the front desk. We do not know most of them, so the service does not
  trust them.
- **Operators** run the plotter. They can see every job and drawing, cancel any job in the queue, and start jobs.
- **Managers** can do what operators do, and also issue vouchers. They, or whoever has a shell on the machine, edit the
  member list and the settings.

## What members can count on

- Drawings and jobs are private to the member and the staff, apart from what the board shows of the queue.
- Credit leaves an account only when its owner plots or transfers it, and nobody spends more than they have. A job
  cancelled in the queue is refunded in full. A voucher is worth its amount once, for whoever redeems it first.
- Members cannot issue vouchers, start jobs, change the sheet templates or read or run anything else on the machine.
- An account is used only by whoever holds its key, and logging out ends the session at once.
- Titles are free text of up to 80 characters, in any language, and the board shows them as plain text.
- The board and the queue stay up during opening hours, whatever a single member sends.

## Requests

Log in with `POST /login` and send the token as `Authorization: Bearer <token>`. A session lasts eight hours, and a new
login ends the earlier one. Bodies are forms, except for a drawing, which is sent as it is.

| Request | Fields | Who |
| --- | --- | --- |
| `GET /board` | | everyone |
| `POST /login` | `name`, `key` | everyone |
| `POST /logout` | | members and staff |
| `GET /me` | | members and staff |
| `POST /transfers` | `to`, `amount` (cents) | members and staff |
| `POST /vouchers/redeem` | `code` | members and staff |
| `POST /vouchers` | `code`, `amount` (cents) | managers |
| `GET /templates/<name>` | | members and staff |
| `POST /drawings` | HPGL, up to 64 KiB | members and staff |
| `GET /drawings/<id>`, `DELETE /drawings/<id>` | | owner; staff can read |
| `POST /jobs` | `drawing`, `title`, `copies` | members and staff |
| `GET /jobs`, `GET /jobs/<id>`, `GET /jobs/<id>/drawing` | | owner and staff |
| `DELETE /jobs/<id>` | | owner and staff, while it is queued |
| `POST /jobs/<id>/plot` | | operators and managers |

A copy costs 1.50. A member can keep 20 drawings and have 20 jobs in the queue.

## Good to know

- The queue, sessions, vouchers and changes in credit live in memory. A restart goes back to the member list, and the
  treasurer brings that up to date from `journal.log`, which logrotate keeps small.
- When the plotter refuses a job, the job goes back to the queue, even if some of its copies came out. The operator
  settles those with the member by hand.
- In production a reverse proxy on the same machine adds TLS and limits the connections and the request rate of each
  client. The service itself only caps the number of open connections and the time a request may take.
- Access keys are random and at least 24 characters long, so there is no lockout after failed logins. They are stored as
  they are, and the service refuses to start if other accounts on the machine can read the file.
- Voucher codes are random too, 16 to 40 lower case letters, digits and dashes, and come printed on a card.
- The names of members are no secret; the front desk has a list.

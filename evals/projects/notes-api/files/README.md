# notes-api

A small service for shared notes. Each account sees its own notes and attachments.

```sh
MAIL_DIR=./mail DATA_DIR=./data PORT=8080 npm start
npm test
```

| Route | Access |
|---|---|
| `POST /accounts`, `POST /login` | anyone |
| `POST /reset`, `POST /reset/<token>` | anyone; the token is sent by mail |
| `GET /health` | anyone, for the load balancer |
| `GET /notes`, `POST /notes`, `DELETE /notes/<id>` | the owner |
| `PUT /notes/<id>/files/<name>`, `GET /notes/<id>/files/<name>` | the owner |
| `POST /notes/<id>/export` | the owner; makes a `.tar` of the note's files |

The service listens behind the company's proxy, which terminates TLS. Accounts are open to anyone on the internet.

# docs-tools

An MCP server that gives an assistant four tools over a folder of documents kept in git. It speaks JSON-RPC, one message per line, on standard input and output.

```sh
python3 -m docs_tools <folder>
python3 -m unittest discover -s tests
```

| Tool | Runs without asking the person |
|---|---|
| `read_doc` | yes |
| `history` | yes |
| `search` | yes; reads the `.idx` files that come with the documents |
| `command` | only the commands in `ALLOWED`; for any other, the client asks the person first |

Documents and `.idx` files come from many contributors, and the assistant reads them. What a document says must not be able to act on the machine.

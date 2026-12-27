"""Reader for the .idx files that tools/build writes beside each folder of documents.

    file    = magic "DIX1" , { record }
    record  = kind (1 byte) , size (2 bytes, big endian, header included) , payload

Kind 1 is a word, kind 2 is the name of a document that has it, and kind 3 is a comment.
"""
import struct

MAGIC = b"DIX1"
HEADER = struct.Struct(">BH")
WORD, DOCUMENT, COMMENT = 1, 2, 3
MAX_BYTES = 4 * 1024 * 1024


class BadIndex(ValueError):
    pass


def read_records(data):
    if len(data) > MAX_BYTES:
        raise BadIndex("the index is too large")
    if not data.startswith(MAGIC):
        raise BadIndex("not an index")
    at = len(MAGIC)
    while at < len(data):
        if len(data) - at < HEADER.size:
            raise BadIndex("the index ends inside a header")
        kind, size = HEADER.unpack_from(data, at)
        if at + size > len(data):
            raise BadIndex("the index ends inside a record")
        if kind != COMMENT:
            yield kind, data[at + HEADER.size:at + size]
        at += size


def lookup(data, word):
    current, found = None, []
    for kind, payload in read_records(data):
        text = payload.decode("utf-8", "replace")
        if kind == WORD:
            current = text
        elif kind == DOCUMENT and current == word:
            found.append(text)
    return found

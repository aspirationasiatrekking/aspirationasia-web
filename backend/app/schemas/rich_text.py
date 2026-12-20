# ruff: noqa: TRY004

import re
from typing import Any
from urllib.parse import urlsplit

MAX_NODES = 1000
MAX_DEPTH = 8
MAX_TEXT_LENGTH = 30_000

INTERNAL_LINK = re.compile(r"/(?:[a-zA-Z0-9_-]+/)*[a-zA-Z0-9_-]*")

TEXT_MARKS = {
    "bold",
    "italic",
    "underline",
    "link",
}

BLOCK_TYPES = {
    "paragraph",
    "heading",
    "bulletList",
    "orderedList",
}


def validate_plain_text(value: str) -> str:
    if "\x00" in value:
        raise ValueError("Invalid text character.")

    try:
        value.encode("utf-8")
    except UnicodeEncodeError as exc:
        raise ValueError("Invalid text encoding.") from exc

    return value


def validate_link(href: Any) -> None:
    if not isinstance(href, str):
        raise ValueError("Invalid link.")

    if not href or len(href) > 2048:
        raise ValueError("Invalid link length.")

    validate_plain_text(href)

    if "\\" in href or any(
        char.isspace() or ord(char) < 32 or ord(char) == 127 for char in href
    ):
        raise ValueError("Invalid link characters.")

    if INTERNAL_LINK.fullmatch(href):
        return

    try:
        parsed = urlsplit(href)

        valid = (
            parsed.scheme == "https"
            and bool(parsed.hostname)
            and parsed.username is None
            and parsed.password is None
        )

        # Accessing port also validates its format.
        _ = parsed.port

    except ValueError as exc:
        raise ValueError("Invalid link URL.") from exc

    if not valid:
        raise ValueError("Only internal paths and HTTPS links are allowed.")


def validate_marks(marks: Any) -> None:
    if not isinstance(marks, list) or len(marks) > 4:
        raise ValueError("Invalid text formatting.")

    seen = set()

    for mark in marks:
        if not isinstance(mark, dict):
            raise ValueError("Invalid formatting mark.")

        kind = mark.get("type")

        if not isinstance(kind, str) or kind not in TEXT_MARKS:
            raise ValueError("Unsupported formatting mark.")

        if kind in seen:
            raise ValueError("Duplicate formatting mark.")

        seen.add(kind)

        if kind == "link":
            if set(mark) != {"type", "attrs"}:
                raise ValueError("Invalid link attributes.")

            attrs = mark["attrs"]

            if not isinstance(attrs, dict) or set(attrs) != {"href"}:
                raise ValueError("Invalid link attributes.")

            validate_link(attrs["href"])

        elif set(mark) != {"type"}:
            raise ValueError("Unsupported formatting attributes.")


def validate_overview(
    document: dict[str, Any],
) -> dict[str, Any]:
    node_count = 0
    text_length = 0

    def walk(
        node: Any,
        allowed: set[str],
        depth: int,
    ) -> None:
        nonlocal node_count, text_length

        node_count += 1

        if node_count > MAX_NODES:
            raise ValueError("Overview contains too many elements.")

        if depth > MAX_DEPTH:
            raise ValueError("Overview nesting is too deep.")

        if not isinstance(node, dict):
            raise ValueError("Invalid overview element.")

        kind = node.get("type")

        if not isinstance(kind, str) or kind not in allowed:
            raise ValueError("Unsupported overview element.")

        if kind == "text":
            if set(node) - {"type", "text", "marks"}:
                raise ValueError("Unsupported text attributes.")

            value = node.get("text")

            if not isinstance(value, str) or not value:
                raise ValueError("Invalid text element.")

            validate_plain_text(value)

            text_length += len(value)

            if text_length > MAX_TEXT_LENGTH:
                raise ValueError("Overview is too long.")

            validate_marks(node.get("marks", []))
            return

        if kind == "hardBreak":
            if set(node) != {"type"}:
                raise ValueError("Invalid line break.")

            return

        allowed_keys = {"type", "content"}

        if kind in {"heading", "orderedList"}:
            allowed_keys.add("attrs")

        if set(node) - allowed_keys:
            raise ValueError("Unsupported overview attributes.")

        children = node.get("content", [])

        if not isinstance(children, list):
            raise ValueError("Invalid overview content.")

        if kind == "doc":
            child_types = BLOCK_TYPES

            if not children:
                raise ValueError("Overview requires at least one paragraph.")

        elif kind in {"paragraph", "heading"}:
            child_types = {"text", "hardBreak"}

            if kind == "heading":
                attrs = node.get("attrs")

                if (
                    not isinstance(attrs, dict)
                    or set(attrs) != {"level"}
                    or type(attrs["level"]) is not int
                    or attrs["level"] not in {2, 3, 4}
                ):
                    raise ValueError("Only H2, H3 and H4 headings are allowed.")

        elif kind in {"bulletList", "orderedList"}:
            child_types = {"listItem"}

            if not children:
                raise ValueError("Lists cannot be empty.")

            if kind == "orderedList" and "attrs" in node:
                attrs = node["attrs"]

                if (
                    not isinstance(attrs, dict)
                    or set(attrs) != {"start"}
                    or type(attrs["start"]) is not int
                    or not 1 <= attrs["start"] <= 1000
                ):
                    raise ValueError("Invalid numbered list.")

        elif kind == "listItem":
            child_types = {
                "paragraph",
                "bulletList",
                "orderedList",
            }

            if (
                not children
                or not isinstance(children[0], dict)
                or children[0].get("type") != "paragraph"
            ):
                raise ValueError("List items must begin with a paragraph.")

        else:
            raise ValueError("Unsupported overview element.")

        for child in children:
            walk(child, child_types, depth + 1)

    walk(document, {"doc"}, 0)

    return document

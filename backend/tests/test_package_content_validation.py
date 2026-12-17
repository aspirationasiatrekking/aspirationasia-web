from copy import deepcopy

import pytest
from pydantic import ValidationError

from app.schemas.package_content import PackageContentUpdate


def valid_payload():
    return {
        "short_description": "Explore the beautiful Himalayas.",
        "trip_facts": [
            {
                "icon": "globe",
                "label": "Destination",
                "value": "Nepal",
            }
        ],
        "overview": {
            "type": "doc",
            "content": [
                {
                    "type": "paragraph",
                    "content": [
                        {
                            "type": "text",
                            "text": "Explore Everest.",
                        }
                    ],
                }
            ],
        },
    }


def test_valid_package_content():
    content = PackageContentUpdate.model_validate(valid_payload())

    assert content.trip_facts[0].value == "Nepal"


def test_empty_draft_content():
    payload = {
        "short_description": "",
        "trip_facts": [],
        "overview": {
            "type": "doc",
            "content": [{"type": "paragraph"}],
        },
    }

    content = PackageContentUpdate.model_validate(payload)

    assert content.short_description == ""


@pytest.mark.parametrize("count", [1, 40, 80])
def test_valid_description_length(count):
    payload = valid_payload()

    payload["short_description"] = " ".join(["trek"] * count)

    PackageContentUpdate.model_validate(payload)


def test_description_exceeds_word_limit():
    payload = valid_payload()

    payload["short_description"] = " ".join(["trek"] * 81)

    with pytest.raises(ValidationError):
        PackageContentUpdate.model_validate(payload)


def test_invalid_icon():
    payload = valid_payload()

    payload["trip_facts"][0]["icon"] = "custom-script"

    with pytest.raises(ValidationError):
        PackageContentUpdate.model_validate(payload)


def test_empty_fact_label():
    payload = valid_payload()

    payload["trip_facts"][0]["label"] = "   "

    with pytest.raises(ValidationError):
        PackageContentUpdate.model_validate(payload)


def test_fact_order_preserved():
    payload = valid_payload()

    payload["trip_facts"].append(
        {
            "icon": "mountain",
            "label": "Altitude",
            "value": "5364 m",
        }
    )

    content = PackageContentUpdate.model_validate(payload)

    assert content.trip_facts[0].label == "Destination"
    assert content.trip_facts[1].label == "Altitude"


def test_heading_and_bold():
    payload = valid_payload()

    node = {
        "type": "heading",
        "attrs": {"level": 2},
        "content": [
            {
                "type": "text",
                "text": "About the trek",
                "marks": [{"type": "bold"}],
            }
        ],
    }

    payload["overview"]["content"].append(node)

    PackageContentUpdate.model_validate(payload)


@pytest.mark.parametrize(
    "href",
    [
        "/trips/annapurna-circuit-trek",
        "/",
        "https://example.com",
        "https://example.com/trips",
    ],
)
def test_valid_links(href):
    payload = valid_payload()

    payload["overview"]["content"][0]["content"][0]["marks"] = [
        {
            "type": "link",
            "attrs": {"href": href},
        }
    ]

    PackageContentUpdate.model_validate(payload)


@pytest.mark.parametrize(
    "href",
    [
        "javascript:alert(1)",
        "data:text/html,test",
        "//example.com",
        "http://example.com",
        "https://",
        "/\\example.com",
        " https://example.com",
        "https://user@example.com",
    ],
)
def test_invalid_links(href):
    payload = valid_payload()

    payload["overview"]["content"][0]["content"][0]["marks"] = [
        {
            "type": "link",
            "attrs": {"href": href},
        }
    ]

    with pytest.raises(ValidationError):
        PackageContentUpdate.model_validate(payload)


@pytest.mark.parametrize(
    "node",
    [
        {"type": "script", "content": []},
        {"type": "iframe"},
        {"type": "paragraph", "onclick": "alert(1)"},
        {
            "type": "heading",
            "attrs": {"level": 1},
        },
    ],
)
def test_unsupported_overview_nodes(node):
    payload = valid_payload()

    payload["overview"]["content"].append(deepcopy(node))

    with pytest.raises(ValidationError):
        PackageContentUpdate.model_validate(payload)


def test_protected_fields_rejected():
    payload = valid_payload()

    payload["status"] = "published"

    with pytest.raises(ValidationError):
        PackageContentUpdate.model_validate(payload)

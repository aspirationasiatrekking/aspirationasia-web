from uuid import uuid4

import pytest
from pydantic import ValidationError

from app.schemas.package_itinerary import (
    MAX_ITINERARY_DAYS,
    MAX_ITINERARY_IMAGES,
    MAX_ITINERARY_METRICS,
    ItineraryDayCreate,
    ItineraryDayReorder,
    ItineraryDayUpdate,
    ItineraryImageReorder,
    ItineraryImageUpdate,
)


def valid_description() -> dict:
    return {
        "type": "doc",
        "content": [
            {
                "type": "paragraph",
                "content": [
                    {
                        "type": "text",
                        "text": "Arrival in Kathmandu.",
                    }
                ],
            }
        ],
    }


def valid_metric() -> dict:
    return {
        "icon": "mountain",
        "label": "Altitude",
        "value": "1,400 m",
    }


def valid_payload() -> dict:
    return {
        "title": "Arrival in Kathmandu",
        "description": valid_description(),
        "metrics": [valid_metric()],
        "accommodation": "Hotel",
        "meals": "Dinner",
    }


def test_create_day_with_title_only():
    day = ItineraryDayCreate(
        title="Arrival in Kathmandu",
    )

    assert day.title == "Arrival in Kathmandu"
    assert day.metrics == []
    assert day.accommodation == ""
    assert day.meals == ""

    assert day.description == {
        "type": "doc",
        "content": [{"type": "paragraph"}],
    }


def test_default_values_are_independent():
    first = ItineraryDayCreate(title="First day")
    second = ItineraryDayCreate(title="Second day")

    first.description["content"].append(
        {"type": "paragraph"},
    )

    assert len(second.description["content"]) == 1

    assert first.metrics is not second.metrics


def test_create_complete_day():
    day = ItineraryDayCreate.model_validate(
        valid_payload(),
    )

    assert day.title == "Arrival in Kathmandu"
    assert day.metrics[0].label == "Altitude"
    assert day.accommodation == "Hotel"
    assert day.meals == "Dinner"


def test_update_complete_day():
    day = ItineraryDayUpdate.model_validate(
        valid_payload(),
    )

    assert day.description == valid_description()
    assert len(day.metrics) == 1


def test_update_requires_complete_payload():
    with pytest.raises(ValidationError):
        ItineraryDayUpdate.model_validate(
            {"title": "Updated day"},
        )


def test_whitespace_removed():
    day = ItineraryDayCreate(
        title="  Arrival in Kathmandu  ",
        accommodation="  Hotel  ",
        meals="  Dinner  ",
    )

    assert day.title == "Arrival in Kathmandu"
    assert day.accommodation == "Hotel"
    assert day.meals == "Dinner"


@pytest.mark.parametrize(
    "title",
    [
        "",
        "   ",
        "x" * 201,
        "Invalid\x00title",
        "\ud800",
        123,
        None,
    ],
)
def test_invalid_title(title):
    with pytest.raises(ValidationError):
        ItineraryDayCreate(title=title)


@pytest.mark.parametrize(
    ("field", "value"),
    [
        ("accommodation", "x" * 201),
        ("meals", "x" * 301),
        ("accommodation", "Hotel\x00"),
        ("meals", "Dinner\x00"),
        ("accommodation", 123),
        ("meals", None),
    ],
)
def test_invalid_optional_fields(field, value):
    payload = valid_payload()
    payload[field] = value

    with pytest.raises(ValidationError):
        ItineraryDayUpdate.model_validate(payload)


@pytest.mark.parametrize(
    "field",
    [
        "id",
        "package_id",
        "day_number",
        "images",
        "created_at",
        "updated_at",
        "status",
    ],
)
def test_protected_fields_rejected(field):
    payload = valid_payload()
    payload[field] = "unauthorized"

    with pytest.raises(ValidationError):
        ItineraryDayCreate.model_validate(payload)

    with pytest.raises(ValidationError):
        ItineraryDayUpdate.model_validate(payload)


def test_empty_description_allowed():
    day = ItineraryDayCreate(
        title="Arrival",
        description={
            "type": "doc",
            "content": [
                {"type": "paragraph"},
            ],
        },
    )

    assert day.description["type"] == "doc"


def test_invalid_rich_text_node():
    with pytest.raises(ValidationError):
        ItineraryDayCreate(
            title="Arrival",
            description={
                "type": "doc",
                "content": [
                    {
                        "type": "script",
                        "content": [],
                    }
                ],
            },
        )


def test_unsafe_description_link():
    description = {
        "type": "doc",
        "content": [
            {
                "type": "paragraph",
                "content": [
                    {
                        "type": "text",
                        "text": "Click here",
                        "marks": [
                            {
                                "type": "link",
                                "attrs": {"href": "javascript:alert(1)"},
                            }
                        ],
                    }
                ],
            }
        ],
    }

    with pytest.raises(ValidationError):
        ItineraryDayCreate(
            title="Arrival",
            description=description,
        )


def test_maximum_metrics_allowed():
    day = ItineraryDayCreate(
        title="Arrival",
        metrics=[valid_metric() for _ in range(MAX_ITINERARY_METRICS)],
    )

    assert len(day.metrics) == MAX_ITINERARY_METRICS


def test_excessive_metrics_rejected():
    with pytest.raises(ValidationError):
        ItineraryDayCreate(
            title="Arrival",
            metrics=[valid_metric() for _ in range(MAX_ITINERARY_METRICS + 1)],
        )


def test_invalid_metric_icon():
    metric = valid_metric()
    metric["icon"] = "custom-script"

    with pytest.raises(ValidationError):
        ItineraryDayCreate(
            title="Arrival",
            metrics=[metric],
        )


def test_invalid_metric_text():
    metric = valid_metric()
    metric["label"] = "Invalid\x00label"

    with pytest.raises(ValidationError):
        ItineraryDayCreate(
            title="Arrival",
            metrics=[metric],
        )


def test_valid_day_order():
    ids = [uuid4(), uuid4(), uuid4()]

    order = ItineraryDayReorder.model_validate({"day_ids": [str(item) for item in ids]})

    assert order.day_ids == ids


def test_duplicate_day_ids_rejected():
    day_id = uuid4()

    with pytest.raises(ValidationError):
        ItineraryDayReorder(
            day_ids=[day_id, day_id],
        )


def test_excessive_day_ids_rejected():
    with pytest.raises(ValidationError):
        ItineraryDayReorder(
            day_ids=[uuid4() for _ in range(MAX_ITINERARY_DAYS + 1)],
        )


def test_invalid_day_id_rejected():
    with pytest.raises(ValidationError):
        ItineraryDayReorder.model_validate({"day_ids": ["invalid-uuid"]})


def test_valid_image_order():
    ids = [uuid4() for _ in range(MAX_ITINERARY_IMAGES)]

    order = ItineraryImageReorder(
        image_ids=ids,
    )

    assert order.image_ids == ids


def test_duplicate_image_ids_rejected():
    image_id = uuid4()

    with pytest.raises(ValidationError):
        ItineraryImageReorder(
            image_ids=[image_id, image_id],
        )


def test_excessive_image_ids_rejected():
    with pytest.raises(ValidationError):
        ItineraryImageReorder(
            image_ids=[uuid4() for _ in range(MAX_ITINERARY_IMAGES + 1)],
        )


def test_valid_image_alternative_text():
    result = ItineraryImageUpdate(
        alt_text="  Himalayan mountain view  ",
    )

    assert result.alt_text == "Himalayan mountain view"


@pytest.mark.parametrize(
    "alt_text",
    [
        "x" * 301,
        "Invalid\x00text",
        "\ud800",
        123,
        None,
    ],
)
def test_invalid_image_alternative_text(alt_text):
    with pytest.raises(ValidationError):
        ItineraryImageUpdate(
            alt_text=alt_text,
        )


def test_image_metadata_cannot_be_modified():
    with pytest.raises(ValidationError):
        ItineraryImageUpdate.model_validate(
            {
                "alt_text": "Mountain view",
                "width": 1920,
                "height": 1080,
            },
        )

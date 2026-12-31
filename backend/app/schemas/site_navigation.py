from typing import Literal, Self
from uuid import UUID

from pydantic import BaseModel, ConfigDict, Field, model_validator

GroupKey = Literal["nepal-trekking", "nepal-tours", "mt-kailash", "bhutan", "tibet"]
GROUP_KEYS = {"nepal-trekking", "nepal-tours", "mt-kailash", "bhutan", "tibet"}


class StrictModel(BaseModel):
    model_config = ConfigDict(extra="forbid", str_strip_whitespace=True)


class Subgroup(StrictModel):
    id: UUID
    label: str = Field(min_length=1, max_length=70)
    package_ids: list[UUID] = Field(default_factory=list, max_length=100)


class Group(StrictModel):
    id: GroupKey
    label: str = Field(min_length=1, max_length=70)
    enabled: bool = Field(strict=True)
    package_ids: list[UUID] = Field(default_factory=list, max_length=100)
    subgroups: list[Subgroup] = Field(default_factory=list, max_length=12)


class NavigationConfig(StrictModel):
    groups: list[Group] = Field(min_length=5, max_length=5)
    featured_ids: list[UUID] = Field(default_factory=list, max_length=24)

    @model_validator(mode="after")
    def validate_structure(self) -> Self:
        if {group.id for group in self.groups} != GROUP_KEYS:
            raise ValueError("Exactly the five navigation groups are required.")
        if len({group.label.casefold() for group in self.groups}) != 5:
            raise ValueError("Group names must be unique.")
        subgroup_ids = [sub.id for group in self.groups for sub in group.subgroups]
        if len(set(subgroup_ids)) != len(subgroup_ids):
            raise ValueError("Subgroup IDs must be unique.")
        if len(set(self.featured_ids)) != len(self.featured_ids):
            raise ValueError("Featured packages must be unique.")
        for group in self.groups:
            if len({sub.label.casefold() for sub in group.subgroups}) != len(
                group.subgroups
            ):
                raise ValueError("Subgroup names must be unique within a group.")
            ids = group.package_ids + [
                pid for sub in group.subgroups for pid in sub.package_ids
            ]
            if len(ids) != len(set(ids)):
                raise ValueError("A package may only appear once within a group.")
            if group.package_ids and group.subgroups:
                raise ValueError("Choose either direct packages or subgroups.")
        return self

    def assigned_ids(self) -> set[UUID]:
        return set(self.featured_ids).union(
            pid
            for group in self.groups
            for pid in group.package_ids
            + [pid for sub in group.subgroups for pid in sub.package_ids]
        )


class NavigationUpdate(NavigationConfig):
    version: int = Field(ge=1, le=2147483646, strict=True)

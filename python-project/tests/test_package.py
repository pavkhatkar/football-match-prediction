"""Baseline checks for the project scaffold."""

import python_project


def test_package_imports() -> None:
    """The package can be imported before application code is added."""
    assert python_project.__all__ == []
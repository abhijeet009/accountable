"""NFR-7: the tests refuse to run against the user's database."""

import pytest

from backend import config


def test_nfr7_refuses_when_no_test_database(monkeypatch):
    monkeypatch.delenv("ACCOUNTABLE_DATABASE_URL")
    with pytest.raises(RuntimeError):
        config.refuse_default_database()


def test_nfr7_refuses_the_default_path(monkeypatch):
    monkeypatch.setenv("ACCOUNTABLE_DATABASE_URL", config.DEFAULT_DATABASE_URL)
    with pytest.raises(RuntimeError):
        config.refuse_default_database()
    monkeypatch.setenv(
        "ACCOUNTABLE_DATABASE_URL", f"sqlite:///{config.ROOT}/data/accountable.db"
    )
    with pytest.raises(RuntimeError):
        config.refuse_default_database()


def test_nfr7_this_run_uses_a_temporary_database():
    assert not config.is_default_database()
    assert "test.db" in config.database_url()

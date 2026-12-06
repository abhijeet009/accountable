"""BR-11: today and month boundaries use the local time zone."""

from datetime import date, datetime

from backend import config


def test_br11_today_uses_local_time(monkeypatch):
    monkeypatch.delenv("ACCOUNTABLE_TODAY")
    assert config.today() == datetime.now().date()


def test_br11_fixed_today_for_tests():
    assert config.today() == date(2026, 11, 29)
    assert config.now().date() == date(2026, 11, 29)


def test_br11_month_boundaries_mid_year():
    assert config.month_range(date(2026, 6, 15)) == (date(2026, 6, 1), date(2026, 7, 1))
    assert config.month_range(date(2026, 6, 1)) == (date(2026, 6, 1), date(2026, 7, 1))
    assert config.month_range(date(2026, 6, 30)) == (date(2026, 6, 1), date(2026, 7, 1))


def test_br11_month_boundaries_across_a_year():
    assert config.month_range(date(2026, 12, 31)) == (
        date(2026, 12, 1),
        date(2027, 1, 1),
    )
    assert config.add_months(date(2027, 1, 1), -1) == date(2026, 12, 1)
    assert config.add_months(date(2027, 2, 14), -5) == date(2026, 9, 1)
    assert config.add_months(date(2026, 11, 29), 1) == date(2026, 12, 1)

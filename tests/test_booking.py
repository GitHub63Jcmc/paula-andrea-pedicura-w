import unittest
from datetime import date, datetime, time, timedelta

from routes.booking import (
    _validate_booking_slot, build_slots, has_overlap, is_closed_day,
    parse_closed_dates, parse_weekdays,
)
from utils import ApiError


class BookingSlotTests(unittest.TestCase):
    def test_parse_weekdays_accepts_numbers_names_and_sunday_zero(self):
        self.assertEqual(parse_weekdays("0, 7, domingo, 3"), {7, 3})
        self.assertEqual(parse_weekdays("lunes; miércoles, sábado"), {1, 3, 6})
        self.assertEqual(parse_weekdays(""), set())

    def test_parse_closed_dates_ignores_invalid_values(self):
        self.assertEqual(
            parse_closed_dates("2026-12-25, 2026-01-01; no-es-fecha"),
            {date(2026, 12, 25), date(2026, 1, 1)},
        )

    def test_closed_day_weekday_and_specific_date(self):
        sunday = date(2026, 12, 20)
        self.assertIsNotNone(is_closed_day(sunday, {7}, set()))
        self.assertIsNotNone(is_closed_day(sunday, set(), {sunday}))
        self.assertIsNone(is_closed_day(sunday, {1}, {date(2026, 12, 25)}))

    def test_has_overlap_detects_overlap_but_allows_touching_edges(self):
        busy = [(datetime(2026, 12, 21, 10, 0), datetime(2026, 12, 21, 11, 0))]
        self.assertTrue(has_overlap(datetime(2026, 12, 21, 10, 30), datetime(2026, 12, 21, 11, 30), busy))
        self.assertFalse(has_overlap(datetime(2026, 12, 21, 9, 30), datetime(2026, 12, 21, 10, 0), busy))
        self.assertFalse(has_overlap(datetime(2026, 12, 21, 11, 0), datetime(2026, 12, 21, 11, 30), busy))

    def test_build_slots_skips_busy_intervals_and_respects_closing_time(self):
        day = date(2026, 12, 21)
        busy = [(datetime(2026, 12, 21, 10, 30), datetime(2026, 12, 21, 11, 0))]
        slots = build_slots(
            day,
            9 * 60 + 30,
            20 * 60 + 30,
            45,
            busy,
            now=datetime(2026, 12, 20, 12, 0),
        )
        times = [slot["time"] for slot in slots]
        self.assertEqual(times[0], "09:30")
        self.assertIn("09:45", times)
        self.assertNotIn("10:00", times)
        self.assertNotIn("10:15", times)
        self.assertNotIn("10:30", times)
        self.assertNotIn("10:45", times)
        self.assertIn("11:00", times)
        self.assertEqual(times[-1], "19:45")
        self.assertEqual(slots[-1]["end_at"], "2026-12-21 20:30:00")
        for slot in slots:
            start = datetime.strptime(slot["start_at"], "%Y-%m-%d %H:%M:%S")
            end = datetime.strptime(slot["end_at"], "%Y-%m-%d %H:%M:%S")
            self.assertFalse(has_overlap(start, end, busy))

    def test_build_slots_removes_past_times_for_today(self):
        day = date(2026, 12, 21)
        slots = build_slots(
            day,
            9 * 60 + 30,
            20 * 60 + 30,
            30,
            [],
            now=datetime(2026, 12, 21, 10, 0),
        )
        self.assertEqual(slots[0]["time"], "10:15")

    def test_build_slots_respects_opening_and_closing_limits(self):
        day = date(2026, 12, 21)
        now = datetime(2026, 12, 20, 12, 0)
        slots = build_slots(day, 9 * 60 + 30, 10 * 60, 30, [], now=now)
        self.assertEqual([slot["time"] for slot in slots], ["09:30"])
        self.assertEqual(
            build_slots(day, 9 * 60 + 30, 10 * 60, 45, [], now=now),
            [],
        )

    def test_validate_booking_slot_aligns_with_opening_time(self):
        day = date.today() + timedelta(days=5)
        config = {
            "opening_minutes": 9 * 60 + 10,
            "closing_minutes": 20 * 60 + 30,
            "closed_weekdays": set(),
            "closed_dates": set(),
        }
        _validate_booking_slot(datetime.combine(day, time(9, 25)), 30, config)
        with self.assertRaises(ApiError):
            _validate_booking_slot(datetime.combine(day, time(9, 20)), 30, config)
        with self.assertRaises(ApiError):
            _validate_booking_slot(datetime.combine(day, time(9, 0)), 30, config)
        with self.assertRaises(ApiError):
            _validate_booking_slot(datetime.combine(day, time(20, 30)), 30, config)


if __name__ == "__main__":
    unittest.main()

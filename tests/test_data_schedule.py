import unittest
from datetime import datetime, timezone
from schedule_data import next_run

class ScheduleTests(unittest.TestCase):
    def test_brasilia_slots_and_day_rollover(self):
        for hour, minute, expected in [(0,0,'2026-11-19T03:30:00+00:00'),(3,30,'2026-11-19T09:30:00+00:00'),(21,31,'2026-11-20T03:30:00+00:00')]:
            self.assertEqual(next_run(datetime(2026,11,19,hour,minute,tzinfo=timezone.utc)).isoformat(),expected)

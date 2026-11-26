from pathlib import Path
from tempfile import TemporaryDirectory
from unittest import TestCase

from santri_automation.reliability import ReliabilityCenter
from santri_automation.services.local_cleanup import clean_local_files
from santri_automation.services.operational_monitoring import OperationalMonitoring


class LocalCleanupTest(TestCase):
    def test_monitoring_reports_are_removed_without_touching_recovery_or_catalog(self):
        root = Path(self.enterContext(TemporaryDirectory()))
        center = ReliabilityCenter(root)
        execution = center.start_session("sol", ["compras"], "all", "manual")
        execution.fail("Interrompida")
        catalog = root / "export_catalog.json"
        catalog.write_text('{"history":[{"id":"audit"}]}', encoding="utf-8")
        monitoring = OperationalMonitoring()
        self.assertEqual(
            1,
            monitoring.snapshot({}, center.latest_reports(), {}, {})["overview"][
                "executions_30d"
            ],
        )
        preview = clean_local_files(root)
        self.assertEqual(2, preview["groups"]["reports"]["files"])
        result = clean_local_files(root, preview["token"], ["reports"])
        self.assertEqual(2, result["removed"])
        self.assertEqual(0, result["failed"])
        self.assertEqual([], center.latest_reports())
        self.assertEqual(
            0,
            monitoring.snapshot({}, center.latest_reports(), {}, {})["overview"][
                "executions_30d"
            ],
        )
        self.assertEqual(execution.execution_id, center.pending_checkpoint()["id"])
        self.assertIn('"audit"', catalog.read_text(encoding="utf-8"))

    def test_preview_and_cleanup_preserve_recovery_and_audit(self):
        root = Path(self.enterContext(TemporaryDirectory()))
        reliability = root / "reliability"
        targets = [
            root / "backups/export_catalog-20261125-080000-000000.json",
            root / "app-errors.log",
            reliability / "evidence/run-falha.png",
            reliability / "support/Santri-Diagnostico-20261125-080000.zip",
        ]
        preserved = [
            root / "backups/export_catalog-20261126-080000-000000.json",
            root / "backups/export_catalog-manual-20261125-080000-000000.json",
            reliability / "checkpoints/run.json",
            reliability / "reports/run.json",
            reliability / "notifications.json",
            reliability / "support/avulso.zip",
        ]
        for path in targets + preserved:
            path.parent.mkdir(parents=True, exist_ok=True)
            path.write_bytes(b"example")
        preview = clean_local_files(root)
        self.assertEqual({"files": 1, "bytes": 7}, preview["groups"]["backups"])
        categories = ["backups", "prints", "errors", "support"]
        self.assertEqual(
            28, sum(group["bytes"] for group in preview["groups"].values())
        )
        self.assertTrue(all(path.exists() for path in targets))
        targets[1].write_bytes(b"new error")
        self.assertTrue(clean_local_files(root, preview["token"], categories)["stale"])
        self.assertTrue(all(path.exists() for path in targets))
        preview = clean_local_files(root)
        result = clean_local_files(root, preview["token"], ["errors"])
        self.assertEqual({"ok": True, "removed": 1, "bytes": 9, "failed": 0}, result)
        self.assertTrue(all(path.exists() for path in (targets[0], *targets[2:])))
        preview = clean_local_files(root)
        self.assertFalse(
            clean_local_files(root, preview["token"], ["../unrelated"])["ok"]
        )
        self.assertFalse(clean_local_files(root, preview["token"], [])["ok"])
        result = clean_local_files(root, preview["token"], categories)
        self.assertEqual({"ok": True, "removed": 3, "bytes": 21, "failed": 0}, result)
        self.assertTrue(all(not path.exists() for path in targets))
        self.assertTrue(all(path.exists() for path in preserved))

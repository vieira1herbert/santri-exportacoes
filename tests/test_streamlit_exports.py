import json
from datetime import date
from pathlib import Path
from tempfile import TemporaryDirectory
from unittest import TestCase
from unittest.mock import Mock, patch
from zipfile import ZipFile

from santri_automation.domain.streamlit_exports import (
    STREAMLIT_REPORTS,
    streamlit_purchase_period,
    streamlit_root,
)
from santri_automation.executors import ExecutionContext, StreamlitExecutor
from santri_automation.services.execution_planning import ExecutionRequestPlanner
from santri_automation.services.streamlit_delivery import (
    ConverterPolicyError,
    convert_streamlit_workbook,
    deliver_streamlit_reports,
)
from santri_automation.windows_driver import WindowsSantriDriver


class StreamlitExportTest(TestCase):
    def test_two_sales_warnings_get_one_s_per_window(self):
        module = "santri_automation.windows_driver"
        windows = [Mock(handle=1), Mock(handle=2)]
        for window in windows:
            window.class_name.return_value = "T_FormQuestionar"
            window.descendants.return_value = []
        driver = object.__new__(WindowsSantriDriver)
        driver.log = Mock()
        with (
            patch(f"{module}.Desktop") as desktop,
            patch(f"{module}.keyboard.send_keys") as send_keys,
            patch.object(driver, "_is_sales_warning_shape", return_value=True),
        ):
            desktop.return_value.windows.side_effect = [
                [windows[0]],
                windows,
            ]
            driver._confirm_streamlit_sales_processing(Mock())
        self.assertEqual(
            ["s", "s"], [call.args[0] for call in send_keys.call_args_list]
        )
        for window in windows:
            window.set_focus.assert_called_once()

    def test_policy_block_converts_with_excel_without_retrying_the_script(self):
        module = "santri_automation.services.streamlit_delivery"
        with TemporaryDirectory() as directory:
            root = Path(directory)
            (root / "Desktop").mkdir()
            source = root / "input.ods"
            destination = root / "output.xlsx"

            def convert(_source, output):
                output.write_bytes(b"workbook")

            with (
                patch(f"{module}.Path.home", return_value=root),
                patch(
                    f"{module}.convert_with_desktop_script",
                    side_effect=ConverterPolicyError,
                ) as script,
                patch(f"{module}.convert_with_excel", side_effect=convert) as excel,
            ):
                convert_streamlit_workbook(source, destination, Mock())
            script.assert_called_once_with(source, destination)
            excel.assert_called_once()
            self.assertEqual(b"workbook", destination.read_bytes())

    def test_model_seven_confirms_the_five_most_recent_months(self):
        controls = []
        for label in ("11/2025", "12/2025", "01/2026", "02/2026", "03/2026", "04/2026"):
            control = Mock()
            control.window_text.return_value = label
            control.get_check_state.return_value = int(label == "11/2025")
            control.click_input.side_effect = lambda item=control: setattr(
                item.get_check_state, "return_value", 1 - item.get_check_state()
            )
            controls.append(control)
        ok = Mock()
        ok.window_text.return_value = "&OK"
        dialog = Mock()
        dialog.descendants.return_value = [*reversed(controls), ok]
        driver = object.__new__(WindowsSantriDriver)
        driver._select_streamlit_sales_months(dialog)
        self.assertEqual(
            [0, 1, 1, 1, 1, 1], [control.get_check_state() for control in controls]
        )
        ok.click_input.assert_called_once()

    def test_period_default_and_custom(self):
        self.assertEqual(
            (date(2026, 5, 1), date(2026, 11, 25)),
            streamlit_purchase_period(None, date(2026, 11, 25)),
        )
        self.assertEqual(
            date(2026, 5, 1), streamlit_purchase_period(None, date(2027, 1, 4))[0]
        )
        self.assertEqual(
            (date(2026, 4, 1), date(2026, 4, 2)),
            streamlit_purchase_period(
                {"mode": "custom", "start": "2026-04-01", "end": "2026-04-02"},
                date(2026, 11, 25),
            ),
        )

    def test_delivery_validates_all_outputs_and_protects_existing_files(self):
        def convert(_source, destination):
            with ZipFile(destination, "w") as workbook:
                workbook.writestr("xl/workbook.xml", "<workbook/>")

        with TemporaryDirectory() as directory:
            root = Path(directory)
            source = root / "input.ods"
            source.touch()
            sources = {report.folder: source for report in STREAMLIT_REPORTS}
            for folder in sources:
                (root / "HORUS" / folder).mkdir(parents=True)
            day = date(2026, 11, 25)
            paths = deliver_streamlit_reports(sources, root, "horus", day, convert)
            self.assertEqual(4, len(paths))
            self.assertTrue(all(path.is_file() for path in paths))
            self.assertTrue(
                all(
                    not path.name.upper().startswith(("SOL", "HORUS")) for path in paths
                )
            )
            with self.assertRaises(FileExistsError):
                deliver_streamlit_reports(sources, root, "horus", day, convert)

            def convert_new(_source, destination):
                with ZipFile(destination, "w") as workbook:
                    workbook.writestr("xl/workbook.xml", "<workbook>new</workbook>")

            replaced = deliver_streamlit_reports(
                sources, root, "horus", day, convert_new, replace=True
            )
            self.assertEqual(paths, replaced)
            for path in replaced:
                with ZipFile(path) as workbook:
                    self.assertEqual(
                        b"<workbook>new</workbook>", workbook.read("xl/workbook.xml")
                    )

    def test_single_dashboard_report_runs_only_its_own_export(self):
        def create_ods(path):
            path = Path(path)
            path.write_bytes(b"ods")
            return (path,)

        def convert(_source, destination, _log=print):
            with ZipFile(destination, "w") as workbook:
                workbook.writestr("xl/workbook.xml", "<workbook/>")

        methods = (
            "export_compras",
            "export_estoque_disponivel",
            "export_streamlit_sales_average",
            "export",
        )
        for report in STREAMLIT_REPORTS:
            with self.subTest(report=report.folder), TemporaryDirectory() as directory:
                root = Path(directory)
                home = root / "user"
                ods_root = home / "Desktop" / "ods"
                ods_root.mkdir(parents=True)
                destination_root = home / "Desktop" / "Estoques"
                for candidate in STREAMLIT_REPORTS:
                    candidate.output_path(
                        destination_root, "sol", date.today()
                    ).parent.mkdir(parents=True, exist_ok=True)

                driver = Mock()
                driver.export_compras.side_effect = lambda *_args, **kwargs: create_ods(
                    kwargs["downloads_root"] / "compras.ods"
                )
                driver.export_estoque_disponivel.side_effect = (
                    lambda *_args, **kwargs: create_ods(
                        kwargs["downloads_root"] / "estoque.ods"
                    )
                )
                driver.export_streamlit_sales_average.side_effect = (
                    lambda _company, path, _timeout: create_ods(path)[0]
                )
                driver.export.side_effect = lambda *_args, **kwargs: create_ods(
                    kwargs["downloads_root"] / "produtos.ods"
                )
                context = ExecutionContext(
                    company_key="sol",
                    filename_prefix="",
                    destination=destination_root,
                    downloads_root=root,
                    backup_root=root / "backups",
                    existing_file_policy="block",
                    timeout_seconds=600,
                    date_range={
                        "mode": "custom",
                        "start": "2026-05-01",
                        "end": "2026-11-25",
                    },
                    streamlit_report=report.folder,
                )

                with (
                    patch("santri_automation.executors.Path.home", return_value=home),
                    patch(
                        "santri_automation.executors.convert_streamlit_workbook",
                        side_effect=convert,
                    ),
                ):
                    paths = StreamlitExecutor().execute("export", driver, context)

                expected_path = report.output_path(
                    destination_root, "sol", date.today()
                )
                self.assertEqual((expected_path,), paths)
                self.assertTrue(expected_path.is_file())
                self.assertEqual(
                    [method for method in methods if getattr(driver, method).called],
                    [
                        {
                            "Pendencia": "export_compras",
                            "Estoque Hoje": "export_estoque_disponivel",
                            "MediaVendas": "export_streamlit_sales_average",
                            "Produtos": "export",
                        }[report.folder]
                    ],
                )
                for candidate in STREAMLIT_REPORTS:
                    if candidate.folder != report.folder:
                        self.assertFalse(
                            candidate.output_path(
                                destination_root, "sol", date.today()
                            ).exists()
                        )

    def test_planner_passes_individual_report_as_a_temporary_option(self):
        catalog = json.loads(
            Path(
                "src/santri_automation/resources/config/export_catalog.json"
            ).read_text(encoding="utf-8")
        )
        request = ExecutionRequestPlanner().prepare(
            catalog,
            "sol",
            ["dashboard_streamlit"],
            "export",
            {"streamlit_report": "Pendencia"},
        )

        self.assertEqual("Pendencia", request.workflows[0]["streamlit_report"])
        self.assertEqual(streamlit_root(), Path(request.workflows[0]["destination"]))

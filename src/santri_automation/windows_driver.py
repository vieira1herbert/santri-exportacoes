from __future__ import annotations

import ctypes
import os
import re
import shutil
import subprocess
import tempfile
import time
import zipfile
from collections.abc import Callable, Iterable
from datetime import date, datetime
from pathlib import Path
from typing import ClassVar

from pywinauto import Desktop, keyboard, mouse, win32defines
from pywinauto.controls.hwndwrapper import HwndWrapper, InvalidWindowHandle
from pywinauto.timings import TimeoutError as PywinautoTimeoutError

from .config import AutomationConfig, CompanyDefinition, ExportDefinition
from .security import SecurityViolation, UpdateScriptPolicy

LogCallback = Callable[[str], None]


class SantriAutomationError(RuntimeError):
    pass


class WindowsSantriDriver:
    MAIN_TITLES: ClassVar = {
        "sol": "Santri ADM - CD SIA",
        "horus": "Santri ADM - BRASILIA",
    }
    REPORT_CLASS = "TFormRelacaoProdutos"
    REPORT_MENU_PATHS: ClassVar = (
        "Relatórios->$836->$837",
        "Relatórios->$837->$838",
        "Relatórios->#1->#0",
    )
    TRANSFER_REPORT_CLASS = "TFormRelacaoTransferencias"
    TRANSFER_REPORT_MENU_PATHS: ClassVar = {
        "sol": (
            "Relatórios->$996->$1003->$1004",
            "Relatórios->#8->#2->#0",
        ),
        "horus": (
            "Relatórios->$996->$1003->$1004",
            "Relatórios->#8->#1->#0",
        ),
    }
    COMPANY_SELECTOR_TITLE = "Grupo SH - Login"
    COMPANY_SELECTOR_COORDS: ClassVar = {
        "sol": (126, 193),
        "horus": (319, 193),
    }
    AUTHORIZED_COMPANY_STEPS: ClassVar = {
        "sol": 2,
        "horus": 0,
    }

    FILTERS_OUTER_TAB = (170, 47)
    FILTERS_MAIN_TAB = (205, 76)
    FILTERS_SECONDARY_TAB = (320, 76)
    PROCESS_BUTTON = (70, 50)
    SPREADSHEET_BUTTON = (70, 458)
    SPREADSHEET_SUCCESS_OK = (609, 453)
    GROUP_BY_PRODUCT_RADIO = (870, 812)
    SOB_ENCOMENDA_TARGET = (1118, 598)
    TRANSFER_COMPANY_SEARCH = (642, 95)
    TRANSFER_START_DATE = (734, 176)
    TRANSFER_END_DATE = (875, 176)
    TRANSFER_MARK_ALL_STATUS = (1015, 324)
    TRANSFER_SPREADSHEET_BUTTON = (70, 608)
    TRANSFER_ANALYTIC_OPTION = (25, 75)
    TRANSFER_ANALYTIC_OK = (70, 195)
    TRANSFER_READING_FOLDER = "EXPORTACAO - Base de Transferencias"
    TRANSFER_SCRIPT = "ShellTransferencias.ps1"
    STOCK_REPORT_TITLE = "Relação de Valor do Estoque"
    STOCK_REPORT_MENU_LABELS = ("Relatórios", "Estoque", "Valor do estoque")
    STOCK_REPORT_MENU_PATH = "Relatórios->$1009->$1071"
    STOCK_ASSET_TARGET = (872, 230)
    STOCK_CONSUMPTION_TARGET = (872, 284)
    STOCK_COMBO_CLASSES = frozenset({"TComboBox", "TXComboBox"})
    STOCK_WITH_PENDING_TRANSFERS = "Disponível + transferências pendentes"
    STOCK_SPREADSHEET_BUTTON = (70, 488)
    STOCK_PROCESS_YES = (497, 484)
    STOCK_RESULT_TAB = (235, 47)
    STOCK_READING_FOLDER = "PASTA LEITURA - Arquivo ODS para XLXS"
    STOCK_SCRIPT = "ShellEstoqueDisp.ps1"
    PURCHASE_REPORT_TITLE = "Relação de Compras"
    PURCHASE_REPORT_MENU_PATHS: ClassVar = (
        "Relatórios->Entradas->Compras->Compras",
        "Relatórios->#6->#0->#0",
    )
    PURCHASE_COMPANY_SEARCH = (658, 130)
    PURCHASE_START_DATE = (760, 181)
    PURCHASE_END_DATE = (905, 181)
    PURCHASE_CHECKBOX_FILTERS = (
        ("Aberto", True),
        ("Cancelado", False),
        ("Baixado", True),
        ("Revenda", True),
        ("Bonificação", False),
        ("Uso e cons.", False),
    )
    PURCHASE_SPREADSHEET_BUTTON = (70, 428)
    PURCHASE_READING_FOLDER = "PASTA LEITURA - Arquivo ODS para XLXS"
    PURCHASE_SCRIPT = "ShellComprasImputadas.ps1"

    def __init__(
        self,
        config: AutomationConfig,
        logger: LogCallback | None = None,
    ) -> None:
        self.config = config
        self.log = logger or (lambda _message: None)

    def export(
        self,
        company_key: str,
        export_keys: Iterable[str],
        execution_date: date | None = None,
        filename_prefix: str | None = None,
        downloads_root: Path | None = None,
        existing_file_policy: str = "block",
        timeout_seconds: int = 600,
    ) -> tuple[Path, ...]:
        company = self._company(company_key)
        selected = self._exports(export_keys)
        current_date = execution_date or date.today()

        main, relation = self._open_product_report(company_key, company)
        created: list[Path] = []

        for export in selected:
            destination = self._downloads_path(
                company,
                export,
                current_date,
                filename_prefix,
                downloads_root,
            )
            if destination.exists():
                if existing_file_policy == "replace":
                    if not destination.is_file():
                        raise SantriAutomationError(
                            f"O destino existente não é um arquivo: " f"{destination}."
                        )
                    destination.unlink()
                    self.log(f"Arquivo anterior apagado: {destination.name}.")
                else:
                    raise SantriAutomationError(
                        f"O arquivo já existe em Downloads: "
                        f"{destination.name}. Mova ou renomeie o arquivo "
                        "antes de repetir a exportação."
                    )

            self.log(f"Configurando {export.name}...")
            self._configure_export(relation, export.key)
            self.log(f"Processando {export.name} no Santri...")
            relation.click_input(coords=self.PROCESS_BUTTON)
            self._wait_for_result(
                relation,
                timeout_seconds=timeout_seconds,
            )
            self.log(f"Salvando {destination.name}...")
            self._export_spreadsheet(relation, destination)
            self._validate_ods_file(destination)
            created.append(destination)
            self.log(f"Arquivo criado: {destination}")

        self._return_to_main(relation, main)
        return tuple(created)

    def redirect(
        self,
        company_key: str,
        export_keys: Iterable[str],
        execution_date: date | None = None,
        filename_prefix: str | None = None,
        destination_root: Path | None = None,
        downloads_root: Path | None = None,
        backup_root: Path | None = None,
    ) -> tuple[Path, ...]:
        company = self._company(company_key)
        selected = self._exports(export_keys)
        current_date = execution_date or date.today()
        moved: list[Path] = []
        root = (destination_root or company.network_root).resolve()
        self._validate_company_root(company, root)
        prepared: list[tuple[Path, Path]] = []

        for export in selected:
            source = self._downloads_path(
                company,
                export,
                current_date,
                filename_prefix,
                downloads_root,
            )
            destination = self._network_path(
                company,
                export,
                current_date,
                filename_prefix,
                destination_root,
            )
            if not source.exists():
                raise SantriAutomationError(
                    f"Arquivo não encontrado em Downloads: {source.name}"
                )
            self._validate_ods_file(source)
            self._validate_destination_folder(destination.parent, root)
            prepared.append((source, destination))

        local_app_data = Path(
            os.environ.get("LOCALAPPDATA") or Path.home() / "AppData" / "Local"
        )
        backups = backup_root or local_app_data / "Santri Export" / "file-backups"
        session = backups / company_key / datetime.now().strftime("%Y%m%d-%H%M%S-%f")
        folders = {destination.parent for _, destination in prepared}

        with tempfile.TemporaryDirectory(prefix="santri-redirect-") as temporary:
            staging = Path(temporary)
            staged: list[tuple[Path, Path, Path]] = []
            for index, (source, destination) in enumerate(prepared):
                staged_file = staging / f"{index}-{destination.name}"
                shutil.copy2(source, staged_file)
                self._validate_ods_file(staged_file)
                staged.append((source, staged_file, destination))

            self._backup_destination_folders(folders, root, session)
            try:
                for folder in folders:
                    self._clear_destination_folder(folder, root)
                for source, staged_file, destination in staged:
                    self.log(f"Redirecionando {source.name}...")
                    shutil.copy2(staged_file, destination)
                    self._validate_ods_file(destination)
                    moved.append(destination)
                    self.log(f"Arquivo enviado para: {destination.parent}")
            except Exception as error:
                self._restore_destination_folders(folders, root, session)
                raise SantriAutomationError(
                    "O redirecionamento falhou e os arquivos anteriores foram restaurados."
                ) from error

        for source, _ in prepared:
            source.unlink()
        self._rotate_file_backups(backups / company_key)

        self.log(
            "Redirecionamento concluído. Use “Atualizar Base” para converter "
            "os arquivos e atualizar o Power Query."
        )
        return tuple(moved)

    def export_transferencias(
        self,
        company_key: str,
        start_date: date,
        end_date: date,
        filename_prefix: str | None = None,
        downloads_root: Path | None = None,
        existing_file_policy: str = "block",
        timeout_seconds: int = 600,
    ) -> tuple[Path, ...]:
        if start_date > end_date:
            raise SantriAutomationError(
                "A data inicial não pode ser posterior à data final."
            )
        company = self._company(company_key)
        destination = self._transfer_downloads_path(
            company,
            end_date,
            filename_prefix,
            downloads_root,
        )
        self._prepare_download_destination(
            destination,
            existing_file_policy,
        )
        main = self._get_or_open_main(company_key, company)
        relation = self._get_or_open_transfer_relation(main, company_key)
        # A previous save can leave its confirmation over the reused report.
        if self._dismiss_spreadsheet_success(relation):
            self._prepare_relation_window(main, relation)
        self.log("Configurando empresas, período e status de Transferências...")
        self._configure_transferencias(relation, start_date, end_date)
        self.log("Processando Transferências no Santri...")
        relation.click_input(coords=self.PROCESS_BUTTON)
        self._wait_for_result(
            relation,
            timeout_seconds=timeout_seconds,
        )
        self.log(f"Salvando {destination.name}...")
        self._export_spreadsheet(
            relation,
            destination,
            button_coords=self.TRANSFER_SPREADSHEET_BUTTON,
            confirm_analytic=True,
        )
        self._validate_ods_file(destination)
        self.log(f"Arquivo criado: {destination}")
        self._return_to_main(relation, main)
        return (destination,)

    def redirect_transferencias(
        self,
        company_key: str,
        execution_date: date,
        filename_prefix: str | None,
        destination_root: Path,
        downloads_root: Path | None = None,
        backup_root: Path | None = None,
    ) -> tuple[Path, ...]:
        company = self._company(company_key)
        root = destination_root.resolve()
        self._validate_transfer_root(company, root)
        source = self._transfer_downloads_path(
            company,
            execution_date,
            filename_prefix,
            downloads_root,
        )
        if not source.exists():
            raise SantriAutomationError(
                f"Arquivo não encontrado em Downloads: {source.name}"
            )
        self._validate_ods_file(source)
        folder = root / self.TRANSFER_READING_FOLDER
        self._validate_destination_folder(folder, root)
        destination = folder / source.name
        local_app_data = Path(
            os.environ.get("LOCALAPPDATA") or Path.home() / "AppData" / "Local"
        )
        backups = backup_root or local_app_data / "Santri Export" / "file-backups"
        session = (
            backups
            / company_key
            / "transferencias"
            / datetime.now().strftime("%Y%m%d-%H%M%S-%f")
        )
        with tempfile.TemporaryDirectory(
            prefix="santri-transfer-redirect-"
        ) as temporary:
            staged = Path(temporary) / source.name
            shutil.copy2(source, staged)
            self._validate_ods_file(staged)
            self._backup_destination_folders({folder}, root, session)
            try:
                self._clear_destination_folder(folder, root)
                shutil.copy2(staged, destination)
                self._validate_ods_file(destination)
            except Exception as error:
                self._restore_destination_folders({folder}, root, session)
                raise SantriAutomationError(
                    "O redirecionamento falhou e o arquivo anterior foi restaurado."
                ) from error
        source.unlink()
        self._rotate_file_backups(backups / company_key / "transferencias")
        self.log(f"Arquivo enviado para: {folder}")
        return (destination,)

    def export_estoque_disponivel(
        self,
        company_key: str,
        include_asset_consumption: bool,
        execution_date: date | None = None,
        filename_prefix: str | None = None,
        downloads_root: Path | None = None,
        existing_file_policy: str = "block",
        timeout_seconds: int = 600,
        streamlit_filters: bool = False,
    ) -> tuple[Path, ...]:
        company = self._company(company_key)
        current_date = execution_date or date.today()
        destination = self._stock_downloads_path(
            company,
            current_date,
            filename_prefix,
            downloads_root,
        )
        self._prepare_download_destination(destination, existing_file_policy)
        main = self._get_or_open_main(company_key, company)
        relation = self._get_or_open_stock_relation(main)
        self.log("Selecionando todas as empresas do Estoque Disponível...")
        self._configure_stock_relation(
            relation, include_asset_consumption or streamlit_filters
        )
        if streamlit_filters:
            self._apply_streamlit_stock_filters(relation)
        self.log("Processando Estoque Disponível no Santri...")
        relation.click_input(coords=self.PROCESS_BUTTON)
        self._confirm_long_process(relation)
        self._wait_for_result(
            relation,
            timeout_seconds=timeout_seconds,
            activate_result_tab=True,
        )
        self.log(f"Salvando {destination.name}...")
        self._export_spreadsheet(
            relation,
            destination,
            button_coords=self.STOCK_SPREADSHEET_BUTTON,
            confirm_stock_model=True,
        )
        self._validate_ods_file(destination)
        self.log(f"Arquivo criado: {destination}")
        self._return_to_main(relation, main)
        return (destination,)

    def _click_exact_report_control(self, relation: HwndWrapper, label: str) -> None:
        self._exact_report_control(relation, label).click_input()

    @staticmethod
    def _exact_report_control(relation: HwndWrapper, label: str) -> HwndWrapper:
        controls = [
            control
            for control in relation.descendants()
            if control.is_visible()
            and control.is_enabled()
            and control.window_text().replace("&", "").strip().casefold()
            == label.casefold()
        ]
        if len(controls) != 1:
            raise SantriAutomationError(f'Controle único não localizado: "{label}".')
        return controls[0]

    def _apply_streamlit_stock_filters(self, relation: HwndWrapper) -> None:
        label = "diminuir do estoque locais que estão definidos para ignorar na regra de reserva"
        matches = [
            control
            for control in relation.descendants()
            if control.is_visible()
            and control.is_enabled()
            and " ".join(control.window_text().replace("&", "").casefold().split())
            == label
            and callable(getattr(control, "get_check_state", None))
        ]
        if len(matches) != 1:
            raise SantriAutomationError(
                "A opção de locais ignorados na reserva não foi localizada."
            )
        checkbox = matches[0]
        self._confirm_checkbox_state(checkbox, True, label)
        option = self.STOCK_WITH_PENDING_TRANSFERS
        combos = [
            control
            for control in relation.descendants()
            if control.class_name() in self.STOCK_COMBO_CLASSES
            and control.is_visible()
            and control.is_enabled()
            and option in control.item_texts()
        ]
        if len(combos) != 1:
            raise SantriAutomationError("O seletor de situação do estoque não é único.")
        stock_type = combos[0]
        self._select_combo_text(stock_type, option)
        if stock_type.selected_text().strip() != option:
            raise SantriAutomationError("O Santri não confirmou a situação do estoque.")

    def export_streamlit_sales_average(
        self, company_key: str, destination: Path, timeout_seconds: int
    ) -> Path:
        main = self._get_or_open_main(company_key, self._company(company_key))

        def find_report() -> HwndWrapper | None:
            return next(
                (
                    control
                    for control in main.descendants()
                    if control.is_visible()
                    and control.window_text().startswith("Sugestão de Compra -")
                ),
                None,
            )

        relation = find_report()
        if relation is None:
            self._select_report_menu(
                main,
                ("Entradas->Sugestão de compras", "Entradas->#0"),
                "Entradas > Sugestão de compras",
            )
        deadline = time.monotonic() + 30
        while relation is None and time.monotonic() < deadline:
            relation = find_report()
            if relation is None:
                time.sleep(0.5)
        if relation is None:
            raise SantriAutomationError("O relatório Sugestão de Compra não abriu.")
        self._prepare_relation_window(main, relation)
        relation.click_input(coords=self.PROCESS_BUTTON)
        self._confirm_streamlit_sales_processing(relation)
        self._wait_for_result(relation, timeout_seconds=timeout_seconds)
        self._export_spreadsheet(
            relation,
            destination,
            button_coords=(70, 414),
            model_label="modelo 7",
            confirm_sales_months=True,
        )
        self._validate_ods_file(destination)
        self._return_to_main(relation, main, confirm_sales_exit=True)
        return destination

    def _confirm_streamlit_sales_processing(self, relation: HwndWrapper) -> None:
        prompts = (
            "nenhum produto ou fabricante foi selecionado",
            "não foi definido a quantidade de dias para suprimento",
        )
        confirmed: set[int] = set()
        for index, prompt in enumerate(prompts, start=1):
            deadline = time.monotonic() + 15
            while time.monotonic() < deadline:
                windows = Desktop(backend="win32").windows(
                    process=relation.process_id(), visible_only=True
                )
                for window in windows:
                    if (
                        window.class_name() != "T_FormQuestionar"
                        or window.handle in confirmed
                    ):
                        continue
                    controls = window.descendants()
                    message = " ".join(c.window_text() for c in controls).casefold()
                    if prompt not in message and (
                        message.strip() or not self._is_sales_warning_shape(window)
                    ):
                        continue
                    window.set_focus()
                    keyboard.send_keys("s")
                    confirmed.add(window.handle)
                    self.log(f"Sugestão de Compra: tecla S enviada no aviso {index}.")
                    break
                else:
                    time.sleep(0.2)
                    continue
                break

    @staticmethod
    def _is_sales_warning_shape(window: HwndWrapper) -> bool:
        bounds = window.rectangle()
        # The Santri draws this Yes/No modal itself. Its processing banner is wider.
        return bounds.height() > 0 and 2.7 <= bounds.width() / bounds.height() <= 3.2

    def redirect_estoque_disponivel(
        self,
        company_key: str,
        filename_prefix: str | None,
        destination_root: Path,
        execution_date: date | None = None,
        downloads_root: Path | None = None,
        backup_root: Path | None = None,
    ) -> tuple[Path, ...]:
        company = self._company(company_key)
        current_date = execution_date or date.today()
        root = destination_root.resolve()
        self._validate_stock_root(company, root)
        source = self._stock_downloads_path(
            company,
            current_date,
            filename_prefix,
            downloads_root,
        )
        if not source.exists():
            raise SantriAutomationError(
                f"Arquivo não encontrado em Downloads: {source.name}"
            )
        self._validate_ods_file(source)
        folder = root / self.STOCK_READING_FOLDER
        self._validate_destination_folder(folder, root)
        destination = folder / source.name
        local_app_data = Path(
            os.environ.get("LOCALAPPDATA") or Path.home() / "AppData" / "Local"
        )
        backups = backup_root or local_app_data / "Santri Export" / "file-backups"
        session = (
            backups
            / company_key
            / "estoque_disponivel"
            / datetime.now().strftime("%Y%m%d-%H%M%S-%f")
        )
        with tempfile.TemporaryDirectory(prefix="santri-stock-redirect-") as temporary:
            staged = Path(temporary) / source.name
            shutil.copy2(source, staged)
            self._validate_ods_file(staged)
            self._backup_destination_folders({folder}, root, session)
            try:
                self._clear_destination_folder(folder, root)
                shutil.copy2(staged, destination)
                self._validate_ods_file(destination)
            except Exception as error:
                self._restore_destination_folders({folder}, root, session)
                raise SantriAutomationError(
                    "O redirecionamento falhou e o arquivo anterior foi restaurado."
                ) from error
        source.unlink()
        self._rotate_file_backups(backups / company_key / "estoque_disponivel")
        self.log(f"Arquivo enviado para: {folder}")
        return (destination,)

    def export_compras(
        self,
        company_key: str,
        start_date: date,
        end_date: date,
        filename_prefix: str | None = None,
        downloads_root: Path | None = None,
        existing_file_policy: str = "block",
        timeout_seconds: int = 600,
    ) -> tuple[Path, ...]:
        company = self._company(company_key)
        destination = self._purchase_downloads_path(
            company,
            end_date,
            filename_prefix,
            downloads_root,
        )
        self._prepare_download_destination(destination, existing_file_policy)
        main = self._get_or_open_main(company_key, company)
        relation = self._get_or_open_purchase_relation(main)
        self.log("Configurando empresas, data de cadastro e status de Compras...")
        self._configure_purchase_relation(relation, start_date, end_date)
        self.log("Processando Relação de Compras no Santri...")
        relation.click_input(coords=self.PROCESS_BUTTON)
        self._wait_for_result(relation, timeout_seconds=timeout_seconds)
        self.log(f"Salvando {destination.name}...")
        self._export_spreadsheet(
            relation,
            destination,
            button_coords=self.PURCHASE_SPREADSHEET_BUTTON,
            confirm_analytic=True,
        )
        self._validate_ods_file(destination)
        self.log(f"Arquivo criado: {destination}")
        self._return_to_main(relation, main)
        return (destination,)

    def redirect_compras(
        self,
        company_key: str,
        execution_date: date,
        filename_prefix: str | None,
        destination_root: Path,
        downloads_root: Path | None = None,
        backup_root: Path | None = None,
    ) -> tuple[Path, ...]:
        company = self._company(company_key)
        root = destination_root.resolve()
        self._validate_purchase_root(company, root)
        source = self._purchase_downloads_path(
            company,
            execution_date,
            filename_prefix,
            downloads_root,
        )
        if not source.exists():
            raise SantriAutomationError(
                f"Arquivo não encontrado em Downloads: {source.name}"
            )
        self._validate_ods_file(source)
        folder = root / self.PURCHASE_READING_FOLDER
        self._validate_destination_folder(folder, root)
        destination = folder / source.name
        local_app_data = Path(
            os.environ.get("LOCALAPPDATA") or Path.home() / "AppData" / "Local"
        )
        backups = backup_root or local_app_data / "Santri Export" / "file-backups"
        session = (
            backups
            / company_key
            / "compras_imputadas"
            / datetime.now().strftime("%Y%m%d-%H%M%S-%f")
        )
        with tempfile.TemporaryDirectory(
            prefix="santri-purchase-redirect-"
        ) as temporary:
            staged = Path(temporary) / source.name
            shutil.copy2(source, staged)
            self._validate_ods_file(staged)
            self._backup_destination_folders({folder}, root, session)
            try:
                self._clear_destination_folder(folder, root)
                shutil.copy2(staged, destination)
                self._validate_ods_file(destination)
            except Exception as error:
                self._restore_destination_folders({folder}, root, session)
                raise SantriAutomationError(
                    "O redirecionamento falhou e o arquivo anterior foi restaurado."
                ) from error
        source.unlink()
        self._rotate_file_backups(backups / company_key / "compras_imputadas")
        self.log(f"Arquivo enviado para: {folder}")
        return (destination,)

    def _backup_destination_folders(
        self,
        folders: set[Path],
        destination_root: Path,
        session: Path,
    ) -> None:
        for folder in folders:
            self._validate_destination_folder(folder, destination_root)
            folder.mkdir(parents=True, exist_ok=True)
            backup_folder = session / folder.name
            backup_folder.mkdir(parents=True, exist_ok=True)
            for item in folder.iterdir():
                if item.is_symlink():
                    raise SantriAutomationError(
                        f"Link simbólico não permitido na pasta de leitura: {item}"
                    )
                target = backup_folder / item.name
                if item.is_dir():
                    shutil.copytree(item, target)
                else:
                    shutil.copy2(item, target)

    def _restore_destination_folders(
        self,
        folders: set[Path],
        destination_root: Path,
        session: Path,
    ) -> None:
        for folder in folders:
            self._clear_destination_folder(folder, destination_root)
            backup_folder = session / folder.name
            if not backup_folder.exists():
                continue
            for item in backup_folder.iterdir():
                target = folder / item.name
                if item.is_dir():
                    shutil.copytree(item, target)
                else:
                    shutil.copy2(item, target)

    @staticmethod
    def _rotate_file_backups(company_root: Path) -> None:
        if not company_root.exists():
            return
        sessions = sorted(
            (path for path in company_root.iterdir() if path.is_dir()),
            key=lambda path: path.stat().st_mtime,
            reverse=True,
        )
        for expired in sessions[10:]:
            shutil.rmtree(expired)

    def update_base(
        self,
        company_key: str,
        destination_root: Path,
        timeout_seconds: int = 600,
    ) -> Path:
        company = self._company(company_key)
        root = destination_root.resolve()
        self._validate_company_root(company, root)
        return self._run_update_script(
            company,
            root,
            "ShellCadastroProdutos.ps1",
            timeout_seconds,
            success_markers=("Processo finalizado com sucesso.",),
        )

    def update_transferencias(
        self,
        company_key: str,
        destination_root: Path,
        timeout_seconds: int = 600,
    ) -> Path:
        company = self._company(company_key)
        root = destination_root.resolve()
        self._validate_transfer_root(company, root)
        return self._run_update_script(
            company,
            root,
            self.TRANSFER_SCRIPT,
            timeout_seconds,
        )

    def update_estoque_disponivel(
        self,
        company_key: str,
        destination_root: Path,
        timeout_seconds: int = 600,
    ) -> Path:
        company = self._company(company_key)
        root = destination_root.resolve()
        self._validate_stock_root(company, root)
        return self._run_update_script(
            company,
            root,
            self.STOCK_SCRIPT,
            timeout_seconds,
        )

    def update_compras(
        self,
        company_key: str,
        destination_root: Path,
        timeout_seconds: int = 600,
    ) -> Path:
        company = self._company(company_key)
        root = destination_root.resolve()
        self._validate_purchase_root(company, root)
        return self._run_update_script(
            company,
            root,
            self.PURCHASE_SCRIPT,
            timeout_seconds,
        )

    def _run_update_script(
        self,
        company: CompanyDefinition,
        root: Path,
        script_name: str,
        timeout_seconds: int,
        success_markers: tuple[str, ...] = (
            "Processo finalizado com sucesso.",
            "Importacao para o Access concluida com sucesso.",
            "FIM DA EXECUCAO",
        ),
    ) -> Path:
        if not root.exists() or not root.is_dir():
            raise SantriAutomationError(f"Pasta da automação não encontrada: {root}")
        script = root / script_name
        if not script.is_file() or script.parent.resolve() != root:
            raise SantriAutomationError(f"{script_name} não encontrado em: {root}")
        try:
            script, source = UpdateScriptPolicy.read_authorized_source(script, root)
        except SecurityViolation as error:
            raise SantriAutomationError(str(error)) from error
        self.log(f"Atualizando a base da {company.label} com {script_name}...")
        environment = os.environ.copy()
        environment["SANTRI_SCRIPT_ROOT"] = str(root)
        environment["SANTRI_SCRIPT_PATH"] = str(script)
        try:
            result = subprocess.run(
                self._powershell_stdin_command(),
                cwd=root,
                input=self._prepare_powershell_source(source),
                capture_output=True,
                text=True,
                errors="replace",
                timeout=timeout_seconds,
                check=False,
                env=environment,
                creationflags=getattr(subprocess, "CREATE_NO_WINDOW", 0),
            )
        except subprocess.TimeoutExpired as error:
            raise SantriAutomationError(
                "A atualização da base excedeu o tempo limite configurado."
            ) from error
        output = "\n".join(
            part.strip()
            for part in (result.stdout, result.stderr)
            if part and part.strip()
        )
        if (
            result.returncode != 0
            or "FIM DA EXECUCAO COM ERRO" in output
            or not any(marker in output for marker in success_markers)
        ):
            detail = output[-1200:] if output else "Sem detalhes adicionais."
            raise SantriAutomationError(
                f"Falha ao atualizar a base da {company.label}: {detail}"
            )
        self.log("Conversão concluída e Power Query atualizado com sucesso.")
        return script

    @staticmethod
    def _powershell_stdin_command() -> list[str]:
        return [
            str(UpdateScriptPolicy.powershell_executable()),
            "-NoLogo",
            "-NoProfile",
            "-NonInteractive",
            "-Command",
            "-",
        ]

    @staticmethod
    def _prepare_powershell_source(source: str) -> str:
        prepared = source.replace("$PSScriptRoot", "$env:SANTRI_SCRIPT_ROOT")
        prepared = prepared.replace("$PSCommandPath", "$env:SANTRI_SCRIPT_PATH")
        # Windows PowerShell parses stdin in chunks. Keep try/catch/finally
        # together even when the source places their clauses on separate lines.
        return (
            "& {\nfunction global:pause {}\n"
            + prepared
            + "\n}\n\nif (-not $?) { exit 1 }\n"
        )

    def _clear_destination_folder(
        self,
        folder: Path,
        destination_root: Path,
    ) -> None:
        self._validate_destination_folder(folder, destination_root)
        folder.mkdir(parents=True, exist_ok=True)
        removed = 0
        for item in folder.iterdir():
            if item.is_symlink() or item.is_file():
                item.unlink()
            elif item.is_dir():
                shutil.rmtree(item)
            removed += 1
        self.log(f"Pasta de leitura limpa: {folder} ({removed} item(ns) removido(s)).")

    @staticmethod
    def _validate_destination_folder(
        folder: Path,
        destination_root: Path,
    ) -> None:
        root = destination_root.resolve()
        resolved = folder.resolve()
        if resolved == root or resolved.parent != root:
            raise SantriAutomationError(
                "A limpeza foi bloqueada porque a pasta de leitura não é uma "
                f"subpasta direta do destino configurado: {resolved}"
            )

    @staticmethod
    def _validate_company_root(
        company: CompanyDefinition,
        destination_root: Path,
    ) -> None:
        expected = company.network_root.resolve()
        if destination_root.resolve() != expected:
            raise SantriAutomationError(
                f"Destino não autorizado para {company.label}: " f"{destination_root}"
            )

    @staticmethod
    def _validate_transfer_root(
        company: CompanyDefinition,
        destination_root: Path,
    ) -> None:
        expected = (company.network_root.parent / "Transferencias").resolve()
        if destination_root.resolve() != expected:
            raise SantriAutomationError(
                f"Destino de Transferências não autorizado para "
                f"{company.label}: {destination_root}"
            )

    @staticmethod
    def _validate_stock_root(
        company: CompanyDefinition,
        destination_root: Path,
    ) -> None:
        base = (company.network_root.parent / "Gestao de Estoque Disponivel").resolve()
        resolved = destination_root.resolve()
        if resolved.parent != base:
            raise SantriAutomationError(
                f"Destino mensal de Estoque Disponível não autorizado para "
                f"{company.label}: {destination_root}"
            )

    @staticmethod
    def _validate_purchase_root(
        company: CompanyDefinition,
        destination_root: Path,
    ) -> None:
        expected = (company.network_root.parent / "Compras Imputadas").resolve()
        if destination_root.resolve() != expected:
            raise SantriAutomationError(
                f"Destino de Compras não autorizado para "
                f"{company.label}: {destination_root}"
            )

    @staticmethod
    def _validate_ods_file(path: Path) -> None:
        if not path.is_file() or path.stat().st_size < 1024:
            raise SantriAutomationError(f"O arquivo parece incompleto: {path.name}")
        try:
            with zipfile.ZipFile(path) as archive:
                mimetype = archive.read("mimetype").decode("ascii").strip()
        except (OSError, KeyError, UnicodeDecodeError, zipfile.BadZipFile) as error:
            raise SantriAutomationError(
                f"O arquivo não é uma planilha ODS válida: {path.name}"
            ) from error
        if mimetype != "application/vnd.oasis.opendocument.spreadsheet":
            raise SantriAutomationError(
                f"O arquivo não é uma planilha ODS válida: {path.name}"
            )

    def _get_or_open_main(
        self,
        company_key: str,
        company: CompanyDefinition,
    ) -> HwndWrapper:
        title = self.MAIN_TITLES[company_key]
        desktop = Desktop(backend="win32")
        spec = desktop.window(title=title)

        if not spec.exists(timeout=1):
            selector = desktop.window(title=self.COMPANY_SELECTOR_TITLE)
            authorized = desktop.window(title="Empresas Autorizadas")
            if authorized.exists(timeout=1):
                self._select_authorized(
                    authorized.wrapper_object(),
                    company_key,
                )
            elif not selector.exists(timeout=1):
                self.log(f"Abrindo o Santri da {company.label}...")
                shortcut = company.shortcut
                if not shortcut.exists():
                    raise SantriAutomationError(
                        f"Atalho do Santri não encontrado: {shortcut}"
                    )
                os.startfile(shortcut)
                self._wait_and_select_company(company_key, desktop, spec)
            else:
                self._select_company(selector.wrapper_object(), company_key)
                self._wait_and_select_authorized(
                    company_key,
                    desktop,
                    spec,
                )
            try:
                spec.wait("exists visible", timeout=90)
            except PywinautoTimeoutError as error:
                raise SantriAutomationError(
                    "O Santri foi aberto, mas a tela principal não apareceu "
                    "depois da seleção da empresa."
                ) from error

        main = spec.wrapper_object()
        self._ensure_main_maximized(main)
        return main

    def _ensure_main_maximized(self, main: HwndWrapper) -> None:
        if main.is_minimized():
            main.restore()
        for _ in range(3):
            main.maximize()
            time.sleep(0.35)
            if main.is_maximized():
                main.set_focus()
                return
        raise SantriAutomationError(
            "Não foi possível manter a janela principal do Santri maximizada."
        )

    def _prepare_relation_window(
        self,
        main: HwndWrapper,
        relation: HwndWrapper,
    ) -> None:
        if relation.is_maximized():
            relation.restore()
            time.sleep(0.3)
        self._ensure_main_maximized(main)
        relation.set_focus()

    def _wait_and_select_company(
        self,
        company_key: str,
        desktop: Desktop,
        main_spec,
    ) -> None:
        selector = desktop.window(title=self.COMPANY_SELECTOR_TITLE)
        deadline = time.monotonic() + 30
        while time.monotonic() < deadline:
            if main_spec.exists(timeout=0.2):
                return
            if selector.exists(timeout=0.2):
                self._select_company(
                    selector.wrapper_object(),
                    company_key,
                )
                self._wait_and_select_authorized(
                    company_key,
                    desktop,
                    main_spec,
                )
                return
            time.sleep(0.5)
        raise SantriAutomationError("O seletor SOL/HORUS não apareceu.")

    def _select_company(
        self,
        selector: HwndWrapper,
        company_key: str,
    ) -> None:
        self.log(
            "Selecionando 1045 (SOL)..."
            if company_key == "sol"
            else "Selecionando 753 (HORUS)..."
        )
        selector.set_focus()
        selector.click_input(coords=self.COMPANY_SELECTOR_COORDS[company_key])

    def _wait_and_select_authorized(
        self,
        company_key: str,
        desktop: Desktop,
        main_spec,
    ) -> None:
        authorized = desktop.window(title="Empresas Autorizadas")
        deadline = time.monotonic() + 45
        while time.monotonic() < deadline:
            if main_spec.exists(timeout=0.2):
                return
            if authorized.exists(timeout=0.2):
                self._select_authorized(
                    authorized.wrapper_object(),
                    company_key,
                )
                return
            time.sleep(0.5)
        raise SantriAutomationError("A tela Empresas Autorizadas não apareceu.")

    def _select_authorized(
        self,
        window: HwndWrapper,
        company_key: str,
    ) -> None:
        self.log(
            "Selecionando 9 - CD - DF..."
            if company_key == "sol"
            else "Selecionando 1 - BRASILIA..."
        )
        window.set_focus()
        window.click_input(coords=(90, 85))
        keyboard.send_keys("{HOME}")
        for _ in range(self.AUTHORIZED_COMPANY_STEPS[company_key]):
            keyboard.send_keys("{DOWN}")
            time.sleep(0.12)
        keyboard.send_keys("{ENTER}")

    def _open_product_report(
        self, company_key: str, company: CompanyDefinition
    ) -> tuple[HwndWrapper, HwndWrapper]:
        for attempt in range(3):
            try:
                main = self._get_or_open_main(company_key, company)
                return main, self._get_or_open_relation(main)
            except InvalidWindowHandle as error:
                if attempt == 2:
                    raise SantriAutomationError(
                        "A janela da Relação de Produtos foi recriada pelo Santri "
                        "e não estabilizou após três tentativas."
                    ) from error
                self.log("Janela de Produtos mudou; localizando novamente no Santri...")
                time.sleep(1)
        raise AssertionError("Tentativas de abertura esgotadas.")

    def _get_or_open_relation(self, main: HwndWrapper) -> HwndWrapper:
        relation = self._find_relation(main)
        if relation is None:
            self.log("Abrindo Relatórios > Produtos > Produtos...")
            self._select_report_menu(
                main,
                self.REPORT_MENU_PATHS,
                "Relatórios > Produtos > Produtos",
            )
            deadline = time.monotonic() + 30
            while time.monotonic() < deadline:
                relation = self._find_relation(main)
                if relation is not None:
                    break
                time.sleep(0.5)
        if relation is None:
            raise SantriAutomationError("Não foi possível abrir a Relação de Produtos.")
        self._prepare_relation_window(main, relation)
        return relation

    def _find_relation(
        self,
        main: HwndWrapper,
    ) -> HwndWrapper | None:
        for control in main.descendants():
            if control.class_name() == self.REPORT_CLASS and control.is_visible():
                return control
        return None

    def _get_or_open_transfer_relation(
        self,
        main: HwndWrapper,
        company_key: str,
    ) -> HwndWrapper:
        relation = self._find_transfer_relation(main)
        if relation is None:
            self.log(
                "Abrindo Relatórios > Estoque > Transferências > " "Transferências..."
            )
            self._select_report_menu(
                main,
                self.TRANSFER_REPORT_MENU_PATHS[company_key],
                "Relatórios > Estoque > Transferências > Transferências",
            )
            deadline = time.monotonic() + 30
            while time.monotonic() < deadline:
                relation = self._find_transfer_relation(main)
                if relation is not None:
                    break
                time.sleep(0.5)
        if relation is None:
            raise SantriAutomationError(
                "Não foi possível abrir a Relação de Transferências."
            )
        self._prepare_relation_window(main, relation)
        return relation

    def _find_transfer_relation(
        self,
        main: HwndWrapper,
    ) -> HwndWrapper | None:
        for control in main.descendants():
            title = control.window_text()
            if not control.is_visible():
                continue
            if control.class_name() == self.TRANSFER_REPORT_CLASS:
                return control
            if "Relação de Transferências" in title:
                return control
        return None

    def _get_or_open_stock_relation(
        self,
        main: HwndWrapper,
    ) -> HwndWrapper:
        relation = self._find_stock_relation(main)
        if relation is None:
            self.log("Abrindo Relatórios > Estoque > Valor do estoque...")
            self._select_stock_report_menu(main)
            deadline = time.monotonic() + 30
            while time.monotonic() < deadline:
                relation = self._find_stock_relation(main)
                if relation is not None:
                    break
                time.sleep(0.5)
        if relation is None:
            raise SantriAutomationError(
                "Não foi possível abrir a Relação de Valor do Estoque."
            )
        self._prepare_relation_window(main, relation)
        return relation

    @classmethod
    def _select_stock_report_menu(cls, main: HwndWrapper) -> None:
        try:
            cls._select_exact_report_menu(main, cls.STOCK_REPORT_MENU_LABELS)
        except SantriAutomationError:
            # Recent Santri builds draw submenu captions themselves; Win32
            # exposes empty captions, but still exposes their command IDs.
            try:
                path = main.menu().get_menu_path(cls.STOCK_REPORT_MENU_PATH)
                if len(path) != 3 or [item.item_id() for item in path[1:]] != [
                    1009,
                    1071,
                ]:
                    raise LookupError("Caminho do relatório incompleto.")
                path[-1].select()
            except (LookupError, ValueError, RuntimeError, OSError) as error:
                raise SantriAutomationError(
                    'Não foi possível localizar "Valor do estoque" no menu do Santri.'
                ) from error

    @staticmethod
    def _select_exact_report_menu(main: HwndWrapper, labels: tuple[str, ...]) -> None:
        path = " > ".join(labels)
        try:
            menu = main.menu()
            for index, label in enumerate(labels):
                matches = [
                    item
                    for item in (menu.items() if menu is not None else ())
                    if item.text().split("\t", 1)[0].replace("&", "").strip().casefold()
                    == label.casefold()
                ]
                if len(matches) != 1:
                    raise LookupError(f'Rótulo ausente ou ambíguo: "{label}".')
                item = matches[0]
                if index == len(labels) - 1:
                    item.select()
                    return
                menu = item.sub_menu()
        except (LookupError, ValueError, RuntimeError, OSError) as error:
            raise SantriAutomationError(
                f'Não foi possível selecionar o menu exato "{path}": {error}'
            ) from error

    @staticmethod
    def _select_report_menu(
        main: HwndWrapper,
        candidates: tuple[str, ...],
        label: str,
    ) -> None:
        errors = []
        for path in candidates:
            try:
                main.menu_select(path)
                return
            except (LookupError, ValueError, RuntimeError, OSError) as error:
                errors.append(error)
        detail = type(errors[-1]).__name__ if errors else "menu indisponível"
        cause = errors[-1] if errors else None
        raise SantriAutomationError(
            f'O menu "{label}" não foi localizado na versão atual do Santri '
            f"({detail})."
        ) from cause

    def _find_stock_relation(
        self,
        main: HwndWrapper,
    ) -> HwndWrapper | None:
        for control in main.descendants():
            if not control.is_visible():
                continue
            if self.STOCK_REPORT_TITLE in control.window_text():
                return control
        return None

    def _get_or_open_purchase_relation(
        self,
        main: HwndWrapper,
    ) -> HwndWrapper:
        relation = self._find_purchase_relation(main)
        if relation is None:
            self.log("Abrindo Relatórios > Entradas > Compras > Compras...")
            self._select_report_menu(
                main,
                self.PURCHASE_REPORT_MENU_PATHS,
                "Relatórios > Entradas > Compras > Compras",
            )
            deadline = time.monotonic() + 30
            while time.monotonic() < deadline:
                relation = self._find_purchase_relation(main)
                if relation is not None:
                    break
                time.sleep(0.5)
        if relation is None:
            raise SantriAutomationError("Não foi possível abrir a Relação de Compras.")
        self._prepare_relation_window(main, relation)
        return relation

    def _find_purchase_relation(
        self,
        main: HwndWrapper,
    ) -> HwndWrapper | None:
        for control in main.descendants():
            if (
                control.is_visible()
                and self.PURCHASE_REPORT_TITLE in control.window_text()
            ):
                return control
        return None

    def _configure_purchase_relation(
        self,
        relation: HwndWrapper,
        start_date: date,
        end_date: date,
    ) -> None:
        relation.click_input(coords=self.FILTERS_OUTER_TAB)
        time.sleep(0.4)
        self._select_all_companies(
            relation,
            self.PURCHASE_COMPANY_SEARCH,
            "Compras",
        )
        self._set_date_at(relation, self.PURCHASE_START_DATE, start_date)
        self._set_date_at(relation, self.PURCHASE_END_DATE, end_date)
        self._apply_purchase_checkbox_filters(relation)

    def _apply_purchase_checkbox_filters(self, relation: HwndWrapper) -> None:
        for label, checked in self.PURCHASE_CHECKBOX_FILTERS:
            self._set_checkbox_state(relation, label, checked)

    def _select_all_companies(
        self,
        relation: HwndWrapper,
        search_target: tuple[int, int],
        report_name: str,
    ) -> None:
        relation.click_input(coords=search_target)
        selector = Desktop(backend="win32").window(title="Pesquisa de Empresas")
        try:
            selector.wait("exists visible enabled", timeout=20)
        except PywinautoTimeoutError as error:
            raise SantriAutomationError(
                f"A pesquisa de empresas de {report_name} não foi aberta."
            ) from error
        search = selector.wrapper_object()
        search.set_focus()
        search.click_input(coords=(540, 70))
        keyboard.send_keys("{ENTER}")
        time.sleep(1.5)
        keyboard.send_keys("^t")
        time.sleep(0.5)
        search.click_input(coords=(70, 442))
        try:
            selector.wait_not("visible", timeout=10)
        except PywinautoTimeoutError as error:
            raise SantriAutomationError(
                f"Não foi possível confirmar as empresas de {report_name}."
            ) from error

    def _set_checkbox_state(
        self,
        relation: HwndWrapper,
        label: str,
        checked: bool,
    ) -> None:
        checkbox = self._exact_report_control(relation, label)
        if checkbox.class_name() != "TCheckBox":
            raise SantriAutomationError(f'"{label}" não é uma caixa de seleção.')
        self._confirm_checkbox_state(checkbox, checked, label)

    @staticmethod
    def _confirm_checkbox_state(
        checkbox: HwndWrapper, checked: bool, label: str
    ) -> None:
        expected = int(checked)
        if checkbox.get_check_state() != expected:
            # Target the indicator, not the middle of the caption. Dispatch
            # to the control so overlapping report windows cannot take the click.
            checkbox.click(coords=(8, checkbox.rectangle().height() // 2))
            time.sleep(0.2)
        if checkbox.get_check_state() != expected:
            raise SantriAutomationError(f'O Santri não confirmou o filtro "{label}".')

    def _configure_stock_relation(
        self,
        relation: HwndWrapper,
        include_asset_consumption: bool,
    ) -> None:
        relation.click_input(coords=self.FILTERS_OUTER_TAB)
        time.sleep(0.4)
        relation.click_input(coords=self.TRANSFER_COMPANY_SEARCH)
        selector = Desktop(backend="win32").window(title="Pesquisa de Empresas")
        try:
            selector.wait("exists visible enabled", timeout=20)
        except PywinautoTimeoutError as error:
            raise SantriAutomationError(
                "A pesquisa de empresas do Estoque Disponível não foi aberta."
            ) from error
        search = selector.wrapper_object()
        search.set_focus()
        search.click_input(coords=(540, 70))
        keyboard.send_keys("{ENTER}")
        time.sleep(1.5)
        keyboard.send_keys("^t")
        time.sleep(0.5)
        search.click_input(coords=(70, 442))
        try:
            selector.wait_not("visible", timeout=10)
        except PywinautoTimeoutError as error:
            raise SantriAutomationError(
                "Não foi possível confirmar as empresas selecionadas."
            ) from error
        if not include_asset_consumption:
            self.log("Filtros Ativo imobilizado e Uso e consumo foram ignorados.")
            return
        self._apply_stock_asset_filters(relation)

    def _apply_stock_asset_filters(self, relation: HwndWrapper) -> None:
        asset = self._nearest_control(
            relation,
            self.STOCK_ASSET_TARGET,
            {"TComboBox", "TXComboBox"},
            "Ativo imobilizado",
            max_distance=20,
        )
        consumption = self._nearest_control(
            relation,
            self.STOCK_CONSUMPTION_TARGET,
            {"TComboBox", "TXComboBox"},
            "Uso e consumo",
            max_distance=20,
        )
        for label, control in (
            ("Ativo imobilizado", asset),
            ("Uso e consumo", consumption),
        ):
            if {"Sim", "Não", "Não filtrar"} != set(control.item_texts()):
                raise SantriAutomationError(
                    f"As opções do campo {label} mudaram no Santri."
                )
        self._select_combo_text(asset, "Não")
        self._select_combo_text(consumption, "Não")
        for label, control in (
            ("Ativo imobilizado", asset),
            ("Uso e consumo", consumption),
        ):
            if control.selected_text().strip().casefold() != "não":
                raise SantriAutomationError(f"O Santri não confirmou Não em {label}.")
        self.log("Ativo imobilizado e Uso e consumo definidos como Não.")

    def _confirm_long_process(
        self,
        relation: HwndWrapper,
        allow_fallback: bool = True,
        prompt: str = "processo poderá levar alguns minutos",
    ) -> None:
        deadline = time.monotonic() + 2.5
        while time.monotonic() < deadline:
            for window in Desktop(backend="win32").windows(visible_only=True):
                texts = [window.window_text()]
                try:
                    texts.extend(
                        control.window_text() for control in window.descendants()
                    )
                except Exception:
                    pass
                joined = " ".join(texts).lower()
                if prompt not in joined:
                    continue
                window.set_focus()
                for control in window.descendants():
                    if control.window_text().replace("&", "").strip().lower() == "sim":
                        control.click_input()
                        return
                if not allow_fallback:
                    raise SantriAutomationError(
                        "Botão Sim não localizado na confirmação."
                    )
                keyboard.send_keys("{ENTER}")
                return
            time.sleep(0.3)
        if not allow_fallback:
            return
        rectangle = relation.rectangle()
        mouse.click(
            coords=(
                rectangle.left + self.STOCK_PROCESS_YES[0],
                rectangle.top + self.STOCK_PROCESS_YES[1],
            )
        )
        time.sleep(0.8)
        self.log("Confirmação de processamento acionada.")

    def _configure_transferencias(
        self,
        relation: HwndWrapper,
        start_date: date,
        end_date: date,
    ) -> None:
        relation.click_input(coords=self.FILTERS_OUTER_TAB)
        time.sleep(0.4)
        relation.click_input(coords=self.TRANSFER_COMPANY_SEARCH)
        selector = Desktop(backend="win32").window(title="Pesquisa de Empresas")
        try:
            selector.wait("exists visible enabled", timeout=20)
        except PywinautoTimeoutError as error:
            raise SantriAutomationError(
                "A pesquisa de empresas de origem não foi aberta."
            ) from error
        search = selector.wrapper_object()
        search.set_focus()
        search.click_input(coords=(540, 70))
        keyboard.send_keys("{ENTER}")
        time.sleep(1.5)
        keyboard.send_keys("^t")
        time.sleep(0.5)
        search.click_input(coords=(70, 442))
        try:
            selector.wait_not("visible", timeout=10)
        except PywinautoTimeoutError as error:
            raise SantriAutomationError(
                "Não foi possível confirmar as empresas de origem."
            ) from error
        self._set_date_at(relation, self.TRANSFER_START_DATE, start_date)
        self._set_date_at(relation, self.TRANSFER_END_DATE, end_date)
        relation.click_input(coords=self.TRANSFER_MARK_ALL_STATUS)
        time.sleep(0.5)

    @staticmethod
    def _set_date_at(
        relation: HwndWrapper,
        target: tuple[int, int],
        value: date,
    ) -> None:
        relation.click_input(coords=target)
        keyboard.send_keys("{HOME}")
        keyboard.send_keys(value.strftime("%d%m%Y"))
        time.sleep(0.2)

    def _nearest_control(
        self,
        relation: HwndWrapper,
        target: tuple[int, int],
        classes: set[str],
        field_name: str,
        *,
        max_distance: int = 70,
    ) -> HwndWrapper:
        root = relation.rectangle()
        candidates: list[tuple[float, HwndWrapper]] = []
        for control in relation.descendants():
            if control.class_name() not in classes or not control.is_visible():
                continue
            rectangle = control.rectangle()
            center_x = (rectangle.left + rectangle.right) / 2 - root.left
            center_y = (rectangle.top + rectangle.bottom) / 2 - root.top
            distance = (center_x - target[0]) ** 2 + (center_y - target[1]) ** 2
            candidates.append((distance, control))
        if not candidates:
            raise SantriAutomationError(f"O campo {field_name} não foi encontrado.")
        candidates.sort(key=lambda item: item[0])
        distance, control = candidates[0]
        if distance > max_distance**2:
            raise SantriAutomationError(
                f"A posição do campo {field_name} mudou no Santri."
            )
        return control

    @staticmethod
    def _set_date_control(control: HwndWrapper, value: date) -> None:
        formatted = value.strftime("%d/%m/%Y")
        control.set_focus()
        try:
            control.set_edit_text(formatted)
        except Exception:
            keyboard.send_keys("^a")
            keyboard.send_keys(formatted)
        time.sleep(0.2)

    def _configure_export(
        self,
        relation: HwndWrapper,
        export_key: str,
    ) -> None:
        combo = self._open_product_filters(relation)

        if export_key == "sob_encomenda":
            self._select_combo_text(combo, "Sim")
            return

        if export_key == "completo":
            self._select_combo_text(combo, "Não filtrar")
            relation.click_input(coords=self.FILTERS_SECONDARY_TAB)
            time.sleep(0.4)
            relation.click_input(coords=self.GROUP_BY_PRODUCT_RADIO)
            return

        raise SantriAutomationError(f"Tipo de exportação não suportado: {export_key}")

    def _open_product_filters(self, relation: HwndWrapper) -> HwndWrapper:
        deadline = time.monotonic() + 15
        last_error: Exception | None = None
        while time.monotonic() < deadline:
            if self._dismiss_spreadsheet_success(relation) or not relation.is_enabled():
                time.sleep(0.5)
                continue
            relation.click_input(coords=self.FILTERS_OUTER_TAB)
            time.sleep(0.4)
            relation.click_input(coords=self.FILTERS_MAIN_TAB)
            time.sleep(0.4)
            try:
                return self._nearest_combo(relation, self.SOB_ENCOMENDA_TARGET)
            except SantriAutomationError as error:
                last_error = error
        raise SantriAutomationError(
            "A aba Filtros da Relação de Produtos não ficou disponível. "
            "Verifique se há um aviso aberto no Santri."
        ) from last_error

    def _nearest_combo(
        self,
        relation: HwndWrapper,
        target: tuple[int, int],
    ) -> HwndWrapper:
        root = relation.rectangle()
        candidates: list[tuple[float, HwndWrapper]] = []
        for control in relation.descendants():
            if control.class_name() not in {"TComboBox", "TXComboBox"}:
                continue
            rectangle = control.rectangle()
            if not control.is_visible():
                continue
            center_x = (rectangle.left + rectangle.right) / 2 - root.left
            center_y = (rectangle.top + rectangle.bottom) / 2 - root.top
            distance = (center_x - target[0]) ** 2 + (center_y - target[1]) ** 2
            candidates.append((distance, control))

        if not candidates:
            raise SantriAutomationError(
                "O campo Produto sob encomenda não foi encontrado."
            )
        candidates.sort(key=lambda item: item[0])
        distance, combo = candidates[0]
        if distance > 80**2:
            raise SantriAutomationError(
                "A posição do campo Produto sob encomenda mudou no Santri."
            )
        return combo

    @staticmethod
    def _select_combo_text(combo: HwndWrapper, value: str) -> None:
        try:
            combo.select(value)
        except Exception as error:
            items = []
            try:
                items = combo.item_texts()
            except Exception:
                pass
            raise SantriAutomationError(
                f"Não foi possível selecionar '{value}'. Opções: {items}"
            ) from error
        time.sleep(0.3)

    def _wait_for_result(
        self,
        relation: HwndWrapper,
        timeout_seconds: int,
        activate_result_tab: bool = False,
    ) -> None:
        deadline = time.monotonic() + timeout_seconds
        if activate_result_tab:
            self._wait_for_processing_completion(relation, deadline)
            if not self._result_tab_visible(relation):
                relation.click_input(coords=self.STOCK_RESULT_TAB)

        while time.monotonic() < deadline:
            if self._result_tab_visible(relation):
                return
            time.sleep(0.5)
        raise SantriAutomationError(
            f"O processamento do relatório excedeu {timeout_seconds} segundos."
        )

    def _wait_for_processing_completion(
        self,
        relation: HwndWrapper,
        deadline: float,
    ) -> None:
        ready = self._wait_until_window_ready(
            relation,
            deadline,
            stable_seconds=1.5,
            responsive_grace_seconds=4,
        )
        if ready:
            self.log("Processamento concluído; abrindo o resultado.")
            return

        raise SantriAutomationError(
            "O Santri não voltou a responder dentro do tempo limite configurado."
        )

    def _wait_until_window_ready(
        self,
        relation: HwndWrapper,
        deadline: float,
        *,
        stable_seconds: float,
        responsive_grace_seconds: float,
        dismiss_save_notice: bool = False,
    ) -> bool:
        started_at = time.monotonic()
        busy_observed = False
        responsive_since: float | None = None

        while time.monotonic() < deadline:
            now = time.monotonic()
            notice_dismissed = (
                dismiss_save_notice and self._dismiss_spreadsheet_success(relation)
            )
            responsive = not notice_dismissed and self._window_accepts_messages(
                relation.handle
            )
            if responsive:
                responsive = (
                    relation.is_enabled()
                    and not self._processing_indicator_visible(relation)
                )
            if not responsive:
                busy_observed = True
                responsive_since = None
            elif busy_observed:
                responsive_since = responsive_since or now
                if now - responsive_since >= stable_seconds:
                    return True
            elif now - started_at >= responsive_grace_seconds:
                return True
            time.sleep(0.5)
        return False

    @staticmethod
    def _processing_indicator_visible(relation: HwndWrapper) -> bool:
        controls = relation.top_level_parent().descendants()
        return any(
            control.is_visible()
            and "aguarde" in control.window_text().casefold()
            and "processando" in control.window_text().casefold()
            for control in controls
        )

    def _finish_spreadsheet_export(self, relation: HwndWrapper) -> None:
        self._dismiss_spreadsheet_success(relation)
        self.log("Aguardando o Santri finalizar a geração da planilha...")
        if not self._wait_until_window_ready(
            relation,
            time.monotonic() + 120,
            stable_seconds=2,
            responsive_grace_seconds=4,
            dismiss_save_notice=True,
        ):
            raise SantriAutomationError(
                "A planilha foi gerada, mas o Santri não liberou a interface "
                "em 120 segundos. Aguarde a conclusão antes de retomar."
            )

    @staticmethod
    def _window_accepts_messages(handle: int) -> bool:
        response = ctypes.c_size_t()
        return bool(
            ctypes.windll.user32.SendMessageTimeoutW(
                int(handle),
                0,
                0,
                0,
                0x0003,
                300,
                ctypes.byref(response),
            )
        )

    @staticmethod
    def _result_tab_visible(relation: HwndWrapper) -> bool:
        for control in relation.descendants():
            if (
                control.class_name() == "TTabSheet"
                and control.window_text() == "Resultado"
                and control.is_visible()
            ):
                return True
        return False

    def _export_spreadsheet(
        self,
        relation: HwndWrapper,
        destination: Path,
        button_coords: tuple[int, int] | None = None,
        confirm_analytic: bool = False,
        confirm_stock_model: bool = False,
        model_label: str | None = None,
        confirm_sales_months: bool = False,
    ) -> None:
        before_handles = {
            window.handle
            for window in Desktop(backend="win32").windows(visible_only=True)
        }
        relation.click_input(coords=button_coords or self.SPREADSHEET_BUTTON)
        if confirm_analytic:
            self._confirm_transfer_analytic()
        if confirm_stock_model:
            self._confirm_stock_model(relation.process_id())
        if model_label:
            self._confirm_report_model(model_label, relation.process_id())
        if confirm_sales_months:
            self._confirm_streamlit_sales_months()

        deadline = time.monotonic() + 45
        dialog = None
        while time.monotonic() < deadline:
            if destination.exists() and destination.stat().st_size >= 1024:
                self._finish_spreadsheet_export(relation)
                return
            for window in Desktop(backend="win32").windows(visible_only=True):
                title = window.window_text().lower()
                if (
                    window.process_id() == relation.process_id()
                    and window.handle not in before_handles
                    and (
                        "salvar" in title
                        or "save" in title
                        or (
                            not confirm_sales_months and window.class_name() == "#32770"
                        )
                    )
                ):
                    dialog = window
                    break
            if dialog is not None:
                break
            time.sleep(0.5)

        if dialog is None:
            raise SantriAutomationError(
                "O Santri não abriu a janela para salvar a planilha."
            )

        self._save_spreadsheet_dialog(dialog, destination)

        deadline = time.monotonic() + 120
        while time.monotonic() < deadline:
            if destination.exists() and destination.stat().st_size >= 1024:
                self._finish_spreadsheet_export(relation)
                return
            time.sleep(1)
        raise SantriAutomationError(f"O arquivo não foi criado em {destination}.")

    def _save_spreadsheet_dialog(self, dialog: HwndWrapper, destination: Path) -> None:
        dialog.set_focus()
        edits = [
            control
            for control in dialog.descendants(class_name="Edit")
            if control.is_visible()
            and control.is_enabled()
            and control.control_id() == 1001
        ]
        if len(edits) != 1:
            raise SantriAutomationError(
                "O campo Nome do diálogo Salvar como não foi localizado."
            )
        edits[0].set_edit_text(str(destination))
        if edits[0].window_text() != str(destination):
            raise SantriAutomationError("O Santri não aceitou o caminho de gravação.")
        self._click_exact_report_control(dialog, "Salvar")

    def _confirm_transfer_analytic(self) -> None:
        selector = Desktop(backend="win32").window(title="Selecionar")
        try:
            selector.wait("exists visible enabled", timeout=15)
        except PywinautoTimeoutError as error:
            raise SantriAutomationError(
                "A seleção Analítico/Sintético não foi aberta."
            ) from error
        dialog = selector.wrapper_object()
        dialog.set_focus()
        dialog.click_input(coords=self.TRANSFER_ANALYTIC_OPTION)
        dialog.click_input(coords=self.TRANSFER_ANALYTIC_OK)
        try:
            selector.wait_not("visible", timeout=10)
        except PywinautoTimeoutError as error:
            raise SantriAutomationError(
                "Não foi possível confirmar o relatório analítico."
            ) from error

    def _confirm_stock_model(self, process_id: int) -> None:
        self._confirm_report_model("dados por empresa - modelo 2", process_id)
        self.log(
            "Formato de Valor do Estoque confirmado: Dados por empresa - modelo 2."
        )

    def _confirm_streamlit_sales_months(self) -> None:
        selector = Desktop(backend="win32").window(title="Buscar Dados Gerais")
        try:
            selector.wait("exists visible enabled", timeout=20)
        except PywinautoTimeoutError as error:
            raise SantriAutomationError(
                "A seleção de meses do Modelo 7 não abriu."
            ) from error
        dialog = selector.wrapper_object()
        self._select_streamlit_sales_months(dialog)
        try:
            selector.wait_not("visible", timeout=15)
        except PywinautoTimeoutError as error:
            raise SantriAutomationError(
                "O Santri não confirmou os meses do Modelo 7."
            ) from error

    def _select_streamlit_sales_months(self, dialog: HwndWrapper) -> None:
        months = {}
        for control in dialog.descendants():
            match = re.fullmatch(
                r"(0[1-9]|1[0-2])/(\d{4})", control.window_text().strip()
            )
            if not match or not control.is_visible() or not control.is_enabled():
                continue
            month, year = map(int, match.groups())
            key = (year, month)
            if key in months or not callable(getattr(control, "get_check_state", None)):
                raise SantriAutomationError(
                    "Não foi possível identificar os controles de mês."
                )
            months[key] = control
        if not months:
            raise SantriAutomationError(
                "Nenhum mês disponível foi encontrado no Modelo 7."
            )
        selected = set(sorted(months)[-5:])
        for desired in (False, True):
            for key, control in months.items():
                if (key in selected) != desired:
                    continue
                if control.get_check_state() != int(desired):
                    control.click_input()
                if control.get_check_state() != int(desired):
                    raise SantriAutomationError(
                        "O Santri não aplicou a seleção de meses."
                    )
        if dialog.class_name() == "TFormBuscarDadosGerais":
            bounds = dialog.rectangle()
            dialog.click_input(
                coords=(round(bounds.width() * 0.17), round(bounds.height() * 0.92))
            )
        else:
            self._click_exact_report_control(dialog, "OK")

    def _confirm_report_model(self, label: str, process_id: int) -> None:
        deadline = time.monotonic() + 15
        while time.monotonic() < deadline:
            for window in Desktop(backend="win32").windows(
                process=process_id, visible_only=True
            ):
                if window.class_name() != "T_FormSelecionarOpcao":
                    continue
                descendants = []
                try:
                    descendants = window.descendants()
                except Exception:
                    continue
                texts = [
                    window.window_text(),
                    *(control.window_text() for control in descendants),
                ]
                joined = " ".join(texts).lower()
                if label not in joined:
                    continue
                window.set_focus()
                option = next(
                    (
                        control
                        for control in descendants
                        if label == control.window_text().strip().casefold()
                        and control.is_visible()
                        and control.is_enabled()
                    ),
                    None,
                )
                if option is None:
                    continue
                option.click_input()
                if option.get_check_state() != 1:
                    raise SantriAutomationError(f"O Santri não marcou '{label}'.")
                bounds = window.rectangle()
                window.click_input(
                    coords=(round(bounds.width() * 0.11), round(bounds.height() * 0.94))
                )
                try:
                    Desktop(backend="win32").window(handle=window.handle).wait_not(
                        "visible", timeout=15
                    )
                except PywinautoTimeoutError as error:
                    raise SantriAutomationError(
                        f"O Santri não confirmou '{label}'."
                    ) from error
                return
            time.sleep(0.3)
        raise SantriAutomationError(f"A seleção '{label}' não foi aberta.")

    def _return_to_main(
        self,
        relation: HwndWrapper,
        main: HwndWrapper,
        *,
        confirm_sales_exit: bool = False,
    ) -> None:
        handle = relation.handle
        close_deadline = time.monotonic() + 60
        if not self._wait_until_window_ready(
            relation,
            close_deadline,
            stable_seconds=2,
            responsive_grace_seconds=2,
        ):
            raise SantriAutomationError(
                "A planilha foi gerada, mas o Santri continuou processando e "
                "não liberou a tela do relatório dentro de 60 segundos."
            )

        relation_spec = Desktop(backend="win32").window(handle=handle)
        process_id = relation.process_id() if confirm_sales_exit else None
        last_error: Exception | None = None
        for attempt in range(2):
            try:
                existing_questions = (
                    {window.handle for window in self._sales_exit_questions(process_id)}
                    if confirm_sales_exit
                    else set()
                )
                if confirm_sales_exit:
                    # close() waits for the window to disappear, which cannot
                    # happen until the modal confirmation has been answered.
                    relation.post_message(win32defines.WM_CLOSE)
                    self._confirm_sales_exit(
                        relation_spec, process_id, existing_questions
                    )
                else:
                    relation.close()
                relation_spec.wait_not("exists visible", timeout=10)
                last_error = None
                break
            except Exception as error:
                last_error = error
                if attempt == 0:
                    self.log(
                        "O primeiro fechamento foi ignorado; aguardando o Santri "
                        "para repetir com segurança."
                    )
                    self._wait_until_window_ready(
                        relation,
                        time.monotonic() + 15,
                        stable_seconds=1.5,
                        responsive_grace_seconds=1.5,
                    )

        if last_error is not None:
            raise SantriAutomationError(
                "Não foi possível fechar a tela do relatório no Santri."
            ) from last_error
        if not main.is_enabled():
            self._dismiss_spreadsheet_success(main)
        if not self._wait_until_window_ready(
            main, time.monotonic() + 15, stable_seconds=1, responsive_grace_seconds=0
        ):
            raise SantriAutomationError(
                "A tela principal ainda está bloqueada após a exportação."
            )
        self._ensure_main_maximized(main)
        self.log("Tela do relatório fechada; Santri pronto na tela inicial.")

    @staticmethod
    def _sales_exit_questions(process_id: int) -> list[HwndWrapper]:
        return [
            window
            for window in Desktop(backend="win32").windows(
                process=process_id, visible_only=True
            )
            if window.class_name() == "T_FormQuestionar"
        ]

    def _confirm_sales_exit(
        self, relation_spec, process_id: int, existing_questions: set[int]
    ) -> None:
        deadline = time.monotonic() + 15
        while time.monotonic() < deadline:
            if not relation_spec.exists(timeout=0.1) or not relation_spec.is_visible():
                return
            questions = self._sales_exit_questions(process_id)
            if len(questions) == 1:
                window = questions[0]
                if window.handle not in existing_questions:
                    message = " ".join(
                        c.window_text() for c in window.descendants()
                    ).casefold()
                    if (
                        "coluna" in message and "pedir" in message and "sair" in message
                    ) or (not message.strip() and self._is_sales_warning_shape(window)):
                        window.set_focus()
                        keyboard.send_keys("s")
                        self.log(
                            "Sugestão de Compra: tecla S enviada para confirmar a saída."
                        )
                        return
            time.sleep(0.2)

    def _dismiss_spreadsheet_success(
        self,
        relation: HwndWrapper,
    ) -> bool:
        for window in Desktop(backend="win32").windows(
            process=relation.process_id(), visible_only=True
        ):
            try:
                descendants = window.descendants()
            except Exception:
                continue
            joined = " ".join(
                [window.window_text(), *(item.window_text() for item in descendants)]
            ).lower()
            bounds = window.rectangle()
            native_notice = (
                window.class_name() == "T_FormInformacoes"
                and window.window_text().strip().casefold() == "aviso"
                and not descendants
                and bounds.height() > 0
                and 3.2 <= bounds.width() / bounds.height() <= 3.8
            )
            if not native_notice and not any(
                phrase in joined
                for phrase in (
                    "planilha gerada com sucesso",
                    "planilha salva com sucesso",
                )
            ):
                continue
            # Send Enter to the notice itself, never to the foreground app.
            # Windows may deny SetForegroundWindow during a long export.
            notice = Desktop(backend="win32").window(handle=window.handle)
            try:
                window.post_message(
                    win32defines.WM_KEYDOWN, win32defines.VK_RETURN, 0x001C0001
                )
                window.post_message(
                    win32defines.WM_KEYUP, win32defines.VK_RETURN, 0xC01C0001
                )
            except InvalidWindowHandle:
                if not notice.exists(timeout=0):
                    return True
                raise
            try:
                notice.wait_not("visible", timeout=2)
            except PywinautoTimeoutError as error:
                if not native_notice:
                    raise SantriAutomationError(
                        "O aviso de gravação não fechou após Enter."
                    ) from error
                # The custom-drawn Santri dialog can ignore posted keystrokes.
                # Its OK button is centered at the bottom of the notice.
                window.click(
                    coords=(bounds.width() // 2, round(bounds.height() * 0.88))
                )
                try:
                    notice.wait_not("visible", timeout=6)
                except PywinautoTimeoutError as close_error:
                    raise SantriAutomationError(
                        "O aviso de gravação não fechou após Enter e clique em OK."
                    ) from close_error
            self.log("Aviso de planilha salva confirmado.")
            return True
        return False

    def _company(self, company_key: str) -> CompanyDefinition:
        try:
            return self.config.companies[company_key]
        except KeyError as error:
            raise SantriAutomationError(f"Empresa inválida: {company_key}") from error

    def _exports(
        self,
        export_keys: Iterable[str],
    ) -> tuple[ExportDefinition, ...]:
        selected_keys = set(export_keys)
        selected = tuple(
            export
            for export in self.config.workflow.exports
            if export.key in selected_keys
        )
        if not selected:
            raise SantriAutomationError("Selecione ao menos uma exportação.")
        return selected

    @staticmethod
    def _filename(
        company: CompanyDefinition,
        export: ExportDefinition,
        execution_date: date,
        filename_prefix: str | None = None,
    ) -> str:
        prefix = (
            filename_prefix.strip()
            if filename_prefix is not None
            else company.filename_prefix
        )
        if not prefix:
            prefix = company.filename_prefix
        if any(character in prefix for character in '<>:"/\\|?*'):
            raise SantriAutomationError(
                "O prefixo do arquivo contém um caractere inválido."
            )
        return export.filename_template.format(
            company=prefix,
            date=execution_date.strftime("%d-%m-%Y"),
        )

    def _downloads_path(
        self,
        company: CompanyDefinition,
        export: ExportDefinition,
        execution_date: date,
        filename_prefix: str | None = None,
        downloads_root: Path | None = None,
    ) -> Path:
        root = downloads_root or Path.home() / "Downloads"
        return root / self._filename(
            company,
            export,
            execution_date,
            filename_prefix,
        )

    def _transfer_downloads_path(
        self,
        company: CompanyDefinition,
        execution_date: date,
        filename_prefix: str | None,
        downloads_root: Path | None,
    ) -> Path:
        root = downloads_root or Path.home() / "Downloads"
        prefix = (
            filename_prefix.strip()
            if filename_prefix is not None
            else company.filename_prefix
        )
        if any(character in prefix for character in '<>:"/\\|?*'):
            raise SantriAutomationError(
                "O prefixo do arquivo contém um caractere inválido."
            )
        original = (
            "Relação de Transferências - Analítico - "
            f"{execution_date.strftime('%d-%m-%Y')}.ods"
        )
        filename = f"{prefix}_{original}" if prefix else original
        return root / filename

    def _stock_downloads_path(
        self,
        company: CompanyDefinition,
        execution_date: date,
        filename_prefix: str | None,
        downloads_root: Path | None,
    ) -> Path:
        root = downloads_root or Path.home() / "Downloads"
        prefix = (
            filename_prefix.strip()
            if filename_prefix is not None
            else company.filename_prefix
        )
        if any(character in prefix for character in '<>:"/\\|?*'):
            raise SantriAutomationError(
                "O prefixo do arquivo contém um caractere inválido."
            )
        original = (
            "Valor do estoque analítico - " f"{execution_date.strftime('%d-%m-%Y')}.ods"
        )
        filename = f"{prefix}_{original}" if prefix else original
        return root / filename

    def _purchase_downloads_path(
        self,
        company: CompanyDefinition,
        execution_date: date,
        filename_prefix: str | None,
        downloads_root: Path | None,
    ) -> Path:
        root = downloads_root or Path.home() / "Downloads"
        prefix = (
            filename_prefix.strip()
            if filename_prefix is not None
            else company.filename_prefix
        )
        if any(character in prefix for character in '<>:"/\\|?*'):
            raise SantriAutomationError(
                "O prefixo do arquivo contém um caractere inválido."
            )
        original = (
            "Relação de Compras - Analítico - "
            f"{execution_date.strftime('%d-%m-%Y')}.ods"
        )
        filename = f"{prefix}_{original}" if prefix else original
        return root / filename

    def _prepare_download_destination(
        self,
        destination: Path,
        existing_file_policy: str,
    ) -> None:
        destination.parent.mkdir(parents=True, exist_ok=True)
        if not destination.exists():
            return
        if existing_file_policy != "replace":
            raise SantriAutomationError(
                f"O arquivo já existe em Downloads: {destination.name}. "
                "Mova ou renomeie o arquivo antes de repetir a exportação."
            )
        if not destination.is_file():
            raise SantriAutomationError(
                f"O destino existente não é um arquivo: {destination}."
            )
        destination.unlink()
        self.log(f"Arquivo anterior apagado: {destination.name}.")

    def _network_path(
        self,
        company: CompanyDefinition,
        export: ExportDefinition,
        execution_date: date,
        filename_prefix: str | None = None,
        destination_root: Path | None = None,
    ) -> Path:
        root = destination_root or company.network_root
        return (
            root
            / export.destination_subfolder
            / self._filename(
                company,
                export,
                execution_date,
                filename_prefix,
            )
        )

from __future__ import annotations

from collections.abc import Callable
from dataclasses import dataclass
from datetime import date
from pathlib import Path
from shutil import copyfile
from tempfile import TemporaryDirectory
from typing import Any, Protocol
from zipfile import ZipFile

from .date_ranges import resolve_date_range
from .domain.streamlit_exports import (
    STREAMLIT_REPORTS,
    StreamlitReport,
    streamlit_purchase_period,
)
from .services.streamlit_delivery import (
    StreamlitCleanupError,
    convert_streamlit_workbook,
    deliver_streamlit_reports,
)
from .windows_driver import SantriAutomationError


@dataclass(frozen=True)
class ExecutionContext:
    company_key: str
    filename_prefix: str
    destination: Path | None
    downloads_root: Path
    backup_root: Path
    existing_file_policy: str
    timeout_seconds: int
    date_range: dict[str, str] | None = None
    include_asset_consumption: bool = False
    streamlit_report: str | None = None
    workflow_id: str = ""
    step_runner: (
        Callable[[str, Callable[[], tuple[Path, ...]]], tuple[Path, ...]] | None
    ) = None

    def run_step(
        self,
        name: str,
        operation: Callable[[], tuple[Path, ...]],
    ) -> tuple[Path, ...]:
        if self.step_runner is None:
            return operation()
        return self.step_runner(name, operation)


class WorkflowExecutor(Protocol):
    workflow_id: str

    def execute(
        self,
        action: str,
        driver: Any,
        context: ExecutionContext,
    ) -> tuple[Path, ...]: ...


class CadastroProdutosExecutor:
    workflow_id = "cadastro_produtos"
    export_keys = ("sob_encomenda", "completo")

    def execute(
        self,
        action: str,
        driver: Any,
        context: ExecutionContext,
    ) -> tuple[Path, ...]:
        if action in {"redirect", "update", "all"} and context.destination is None:
            raise SantriAutomationError(
                "Configure a pasta de destino desta exportação."
            )
        if action == "export":
            return context.run_step(
                "Exportar Cadastro de Produtos",
                lambda: driver.export(
                    context.company_key,
                    self.export_keys,
                    filename_prefix=context.filename_prefix,
                    downloads_root=context.downloads_root,
                    existing_file_policy=context.existing_file_policy,
                    timeout_seconds=context.timeout_seconds,
                ),
            )
        if action == "redirect":
            return context.run_step(
                "Redirecionar Cadastro de Produtos",
                lambda: driver.redirect(
                    context.company_key,
                    self.export_keys,
                    filename_prefix=context.filename_prefix,
                    destination_root=context.destination,
                    downloads_root=context.downloads_root,
                    backup_root=context.backup_root,
                ),
            )
        if action == "update":
            return context.run_step(
                "Atualizar Base de Cadastro de Produtos",
                lambda: (
                    driver.update_base(
                        context.company_key,
                        destination_root=context.destination,
                        timeout_seconds=context.timeout_seconds,
                    ),
                ),
            )
        if action != "all":
            raise SantriAutomationError(f"Ação não suportada: {action}")

        self._log(driver, "Etapa 1 de 3: exportando pelo Santri.")
        exported = self.execute("export", driver, context)
        self._log(driver, "Etapa 2 de 3: redirecionando arquivos.")
        redirected = self.execute("redirect", driver, context)
        self._log(driver, "Etapa 3 de 3: atualizando a base.")
        updated = self.execute("update", driver, context)
        return (*exported, *redirected, *updated)

    @staticmethod
    def _log(driver: Any, message: str) -> None:
        callback = getattr(driver, "log", None) or getattr(driver, "logger", None)
        if callable(callback):
            callback(message)


class TransferenciasExecutor:
    workflow_id = "transfer_ncias"

    def execute(
        self,
        action: str,
        driver: Any,
        context: ExecutionContext,
    ) -> tuple[Path, ...]:
        if action in {"redirect", "update", "all"} and context.destination is None:
            raise SantriAutomationError(
                "Configure a pasta de destino desta exportação."
            )
        start_date, end_date = resolve_date_range(context.date_range)
        if action == "export":
            return context.run_step(
                "Exportar Transferências",
                lambda: driver.export_transferencias(
                    context.company_key,
                    start_date=start_date,
                    end_date=end_date,
                    filename_prefix=context.filename_prefix,
                    downloads_root=context.downloads_root,
                    existing_file_policy=context.existing_file_policy,
                    timeout_seconds=context.timeout_seconds,
                ),
            )
        if action == "redirect":
            return context.run_step(
                "Redirecionar Transferências",
                lambda: driver.redirect_transferencias(
                    context.company_key,
                    execution_date=end_date,
                    filename_prefix=context.filename_prefix,
                    destination_root=context.destination,
                    downloads_root=context.downloads_root,
                    backup_root=context.backup_root,
                ),
            )
        if action == "update":
            return context.run_step(
                "Atualizar Base de Transferências",
                lambda: (
                    driver.update_transferencias(
                        context.company_key,
                        destination_root=context.destination,
                        timeout_seconds=context.timeout_seconds,
                    ),
                ),
            )
        if action != "all":
            raise SantriAutomationError(f"Ação não suportada: {action}")
        self._log(driver, "Etapa 1 de 3: exportando Transferências pelo Santri.")
        exported = self.execute("export", driver, context)
        self._log(driver, "Etapa 2 de 3: redirecionando a planilha.")
        redirected = self.execute("redirect", driver, context)
        self._log(driver, "Etapa 3 de 3: convertendo e atualizando a base.")
        updated = self.execute("update", driver, context)
        return (*exported, *redirected, *updated)

    @staticmethod
    def _log(driver: Any, message: str) -> None:
        callback = getattr(driver, "log", None) or getattr(driver, "logger", None)
        if callable(callback):
            callback(message)


class EstoqueDisponivelExecutor:
    workflow_id = "estoque_disponivel"

    def execute(
        self,
        action: str,
        driver: Any,
        context: ExecutionContext,
    ) -> tuple[Path, ...]:
        if action in {"redirect", "update", "all"} and context.destination is None:
            raise SantriAutomationError(
                "Configure a pasta mensal de destino desta exportação."
            )
        if action == "export":
            return context.run_step(
                "Exportar Estoque Disponível",
                lambda: driver.export_estoque_disponivel(
                    context.company_key,
                    include_asset_consumption=context.include_asset_consumption,
                    filename_prefix=context.filename_prefix,
                    downloads_root=context.downloads_root,
                    existing_file_policy=context.existing_file_policy,
                    timeout_seconds=context.timeout_seconds,
                ),
            )
        if action == "redirect":
            return context.run_step(
                "Redirecionar Estoque Disponível",
                lambda: driver.redirect_estoque_disponivel(
                    context.company_key,
                    filename_prefix=context.filename_prefix,
                    destination_root=context.destination,
                    downloads_root=context.downloads_root,
                    backup_root=context.backup_root,
                ),
            )
        if action == "update":
            return context.run_step(
                "Atualizar Base de Estoque Disponível",
                lambda: (
                    driver.update_estoque_disponivel(
                        context.company_key,
                        destination_root=context.destination,
                        timeout_seconds=context.timeout_seconds,
                    ),
                ),
            )
        if action != "all":
            raise SantriAutomationError(f"Ação não suportada: {action}")
        self._log(driver, "Etapa 1 de 3: exportando Estoque Disponível pelo Santri.")
        exported = self.execute("export", driver, context)
        self._log(driver, "Etapa 2 de 3: redirecionando a planilha.")
        redirected = self.execute("redirect", driver, context)
        self._log(driver, "Etapa 3 de 3: convertendo e atualizando a base.")
        updated = self.execute("update", driver, context)
        return (*exported, *redirected, *updated)

    @staticmethod
    def _log(driver: Any, message: str) -> None:
        callback = getattr(driver, "log", None) or getattr(driver, "logger", None)
        if callable(callback):
            callback(message)


class ComprasExecutor:
    workflow_id = "compras_imputadas"

    def execute(
        self,
        action: str,
        driver: Any,
        context: ExecutionContext,
    ) -> tuple[Path, ...]:
        if action in {"redirect", "update", "all"} and context.destination is None:
            raise SantriAutomationError(
                "Configure a pasta de destino desta exportação."
            )
        start_date, end_date = resolve_date_range(
            context.date_range or {"mode": "year_start_to_today"}
        )
        if action == "export":
            return context.run_step(
                "Exportar Relação de Compras",
                lambda: driver.export_compras(
                    context.company_key,
                    start_date=start_date,
                    end_date=end_date,
                    filename_prefix=context.filename_prefix,
                    downloads_root=context.downloads_root,
                    existing_file_policy=context.existing_file_policy,
                    timeout_seconds=context.timeout_seconds,
                ),
            )
        if action == "redirect":
            return context.run_step(
                "Redirecionar Relação de Compras",
                lambda: driver.redirect_compras(
                    context.company_key,
                    execution_date=end_date,
                    filename_prefix=context.filename_prefix,
                    destination_root=context.destination,
                    downloads_root=context.downloads_root,
                    backup_root=context.backup_root,
                ),
            )
        if action == "update":
            return context.run_step(
                "Atualizar Base de Compras",
                lambda: (
                    driver.update_compras(
                        context.company_key,
                        destination_root=context.destination,
                        timeout_seconds=context.timeout_seconds,
                    ),
                ),
            )
        if action != "all":
            raise SantriAutomationError(f"Ação não suportada: {action}")
        self._log(driver, "Etapa 1 de 3: exportando a Relação de Compras.")
        exported = self.execute("export", driver, context)
        self._log(driver, "Etapa 2 de 3: redirecionando a planilha.")
        redirected = self.execute("redirect", driver, context)
        self._log(driver, "Etapa 3 de 3: convertendo e atualizando a base.")
        updated = self.execute("update", driver, context)
        return (*exported, *redirected, *updated)

    @staticmethod
    def _log(driver: Any, message: str) -> None:
        callback = getattr(driver, "log", None) or getattr(driver, "logger", None)
        if callable(callback):
            callback(message)


class StreamlitExecutor:
    workflow_id = "dashboard_streamlit"

    def execute(
        self, action: str, driver: Any, context: ExecutionContext
    ) -> tuple[Path, ...]:
        if context.destination is None:
            raise SantriAutomationError(
                "Configure a pasta Estoques do Dashboard Streamlit."
            )
        reports = STREAMLIT_REPORTS
        if context.streamlit_report:
            report = next(
                (
                    item
                    for item in STREAMLIT_REPORTS
                    if item.folder == context.streamlit_report
                ),
                None,
            )
            if report is None:
                raise SantriAutomationError(
                    "Selecione uma das quatro exportações do Dashboard Streamlit."
                )
            reports = (report,)
        if action not in {"all", "export", "update", "redirect"}:
            raise SantriAutomationError("Ação inválida para o Dashboard Streamlit.")
        run_date = date.today()
        desktop = Path.home() / "Desktop"
        ods = {
            r.folder: r.output_path(
                desktop / "ods", context.company_key, run_date
            ).with_suffix(".ods")
            for r in reports
        }
        xlsx = {
            r.folder: r.output_path(desktop / "xlsx", context.company_key, run_date)
            for r in reports
        }
        if action in {"all", "export"}:
            result = context.run_step(
                "Exportar ODS do Dashboard Streamlit",
                lambda: self._export_reports(driver, context, reports, ods, run_date),
            )
            if action == "export":
                return result
        if action in {"all", "update"}:
            result = context.run_step(
                "Converter ODS em XLSX",
                lambda: self._convert_reports(driver, ods, xlsx),
            )
            if action == "update":
                return result
        return context.run_step(
            "Direcionar XLSX do Dashboard Streamlit",
            lambda: self._deliver_reports(context, xlsx, run_date),
        )

    @staticmethod
    def _convert_reports(
        driver: Any, ods: dict[str, Path], xlsx: dict[str, Path]
    ) -> tuple[Path, ...]:
        StreamlitExecutor._require_files(ods, "ODS", "Exportar ODS")
        for folder, destination in xlsx.items():
            destination.parent.mkdir(parents=True, exist_ok=True)
            with TemporaryDirectory(dir=destination.parent) as staging:
                candidate = Path(staging) / destination.name
                convert_streamlit_workbook(
                    ods[folder], candidate, getattr(driver, "log", print)
                )
                with ZipFile(candidate) as archive:
                    if (
                        "xl/workbook.xml" not in archive.namelist()
                        or archive.testzip() is not None
                    ):
                        raise SantriAutomationError(f"XLSX inválido: {candidate.name}")
                candidate.replace(destination)
        return tuple(xlsx.values())

    @staticmethod
    def _require_files(paths: dict[str, Path], extension: str, action: str) -> None:
        missing = [str(path) for path in paths.values() if not path.is_file()]
        if missing:
            raise SantriAutomationError(
                f"{extension} não encontrado. Execute {action} ou coloque os arquivos nos caminhos esperados: "
                + "; ".join(missing)
            )

    @staticmethod
    def _deliver_reports(
        context: ExecutionContext, xlsx: dict[str, Path], run_date: date
    ) -> tuple[Path, ...]:
        StreamlitExecutor._require_files(xlsx, "XLSX", "Converter")
        try:
            return deliver_streamlit_reports(
                xlsx,
                context.destination,
                context.company_key,
                run_date,
                copyfile,
                report_folders=tuple(xlsx),
                replace=True,
            )
        except StreamlitCleanupError as error:
            raise SantriAutomationError(str(error)) from error

    @staticmethod
    def _export_reports(
        driver: Any,
        context: ExecutionContext,
        reports: tuple[StreamlitReport, ...],
        ods: dict[str, Path],
        run_date: date,
    ) -> tuple[Path, ...]:
        root = context.destination
        for report in reports:
            destination = report.output_path(root, context.company_key, run_date)
            if not destination.parent.is_dir() or (
                destination.exists() and not destination.is_file()
            ):
                raise SantriAutomationError(
                    f"Destino ausente ou arquivo já existente: {destination}"
                )
        ods_root = Path.home() / "Desktop" / "ods"
        ods_root.mkdir(exist_ok=True)
        with TemporaryDirectory(prefix="santri-streamlit-", dir=ods_root) as directory:
            working = Path(directory)
            common = {
                "downloads_root": working,
                "timeout_seconds": context.timeout_seconds,
            }
            for report in reports:
                if report.folder == "Pendencia":
                    start, end = streamlit_purchase_period(context.date_range, run_date)
                    (source,) = driver.export_compras(
                        context.company_key, start, end, **common
                    )
                elif report.folder == "Estoque Hoje":
                    (source,) = driver.export_estoque_disponivel(
                        context.company_key,
                        True,
                        execution_date=run_date,
                        streamlit_filters=True,
                        **common,
                    )
                elif report.folder == "MediaVendas":
                    source = driver.export_streamlit_sales_average(
                        context.company_key,
                        working / "media.ods",
                        context.timeout_seconds,
                    )
                elif report.folder == "Produtos":
                    (source,) = driver.export(
                        context.company_key,
                        ("completo",),
                        execution_date=run_date,
                        **common,
                    )
                else:
                    raise SantriAutomationError(
                        f"Relatório Streamlit não reconhecido: {report.folder}."
                    )
                destination = ods[report.folder]
                destination.parent.mkdir(parents=True, exist_ok=True)
                source.replace(destination)
                # A new ODS invalidates any previous conversion of that report.
                converted = report.output_path(
                    Path.home() / "Desktop" / "xlsx", context.company_key, run_date
                )
                if converted.is_file():
                    converted.unlink()
            return tuple(ods.values())


class ExecutorRegistry:
    def __init__(self, executors: list[WorkflowExecutor]) -> None:
        self._executors = {executor.workflow_id: executor for executor in executors}

    def get(self, workflow_id: str) -> WorkflowExecutor:
        executor = self._executors.get(workflow_id)
        if executor is None:
            raise SantriAutomationError(
                "Esta automação ainda não possui um executor Windows."
            )
        return executor


def build_default_registry() -> ExecutorRegistry:
    return ExecutorRegistry(
        [
            CadastroProdutosExecutor(),
            ComprasExecutor(),
            TransferenciasExecutor(),
            EstoqueDisponivelExecutor(),
            StreamlitExecutor(),
        ]
    )

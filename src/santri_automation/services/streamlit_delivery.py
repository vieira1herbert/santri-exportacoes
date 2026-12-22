from __future__ import annotations

from argparse import ArgumentParser
from collections.abc import Callable, Mapping
from contextlib import ExitStack
from datetime import date
from pathlib import Path
from shutil import copyfileobj
from stat import S_ISREG
from tempfile import TemporaryDirectory
from zipfile import ZipFile

from ..domain.streamlit_exports import STREAMLIT_REPORTS, StreamlitReport


class StreamlitCleanupError(RuntimeError):
    """The new workbooks were delivered, but old exports remain."""


def _remove_previous_exports(
    report: StreamlitReport, root: Path, folder: Path, run_date: date
) -> None:
    try:
        directory = folder.resolve(strict=True)
        if directory != root.resolve(strict=True) / folder.relative_to(root):
            raise StreamlitCleanupError(
                f"As novas planilhas foram entregues, mas a limpeza foi bloqueada: "
                f"a pasta {folder} aponta para outro local."
            )
        for candidate in directory.iterdir():
            exported_on = report.output_date(candidate.name)
            if exported_on is None or exported_on >= run_date:
                continue
            try:
                mode = candidate.lstat().st_mode
            except FileNotFoundError:
                continue
            if S_ISREG(mode):
                candidate.unlink(missing_ok=True)
    except OSError as error:
        raise StreamlitCleanupError(
            f"As novas planilhas foram entregues, mas não foi possível limpar "
            f"{folder}: {error}. Se uma planilha estiver aberta, feche-a e tente novamente."
        ) from error


def deliver_streamlit_reports(
    sources: Mapping[str, Path],
    root: Path,
    company: str,
    run_date: date,
    convert: Callable[[Path, Path], None],
    *,
    report_folders: tuple[str, ...] | None = None,
    replace: bool = False,
) -> tuple[Path, ...]:
    """Deliver validated workbooks, pruning older exports only on replacement."""
    available = {report.folder for report in STREAMLIT_REPORTS}
    selected_folders = available if report_folders is None else set(report_folders)
    if not selected_folders or not selected_folders.issubset(available):
        raise ValueError("A seleção de relatórios do Dashboard Streamlit é inválida.")
    if set(sources) != selected_folders:
        raise ValueError("As planilhas não correspondem aos relatórios selecionados.")
    reports = [
        report for report in STREAMLIT_REPORTS if report.folder in selected_folders
    ]
    destinations = {
        report.folder: report.output_path(root, company, run_date) for report in reports
    }
    for folder, destination in destinations.items():
        if not sources[folder].is_file():
            raise FileNotFoundError(sources[folder])
        if not destination.parent.is_dir():
            raise FileNotFoundError(destination.parent)
        if destination.exists() and (not replace or not destination.is_file()):
            raise FileExistsError(destination)

    created: list[Path] = []
    with TemporaryDirectory() as staging:
        staged = {}
        for folder, destination in destinations.items():
            workbook = Path(staging) / destination.name
            convert(sources[folder], workbook)
            with ZipFile(workbook) as package:
                if "xl/workbook.xml" not in package.namelist():
                    raise ValueError(f"Planilha XLSX inválida: {workbook.name}")
            staged[folder] = workbook
        if replace:
            with ExitStack() as stack:
                prepared = {}
                for folder, destination in destinations.items():
                    directory = stack.enter_context(
                        TemporaryDirectory(prefix=".santri-", dir=destination.parent)
                    )
                    candidate = Path(directory) / destination.name
                    with (
                        staged[folder].open("rb") as source,
                        candidate.open("xb") as output,
                    ):
                        copyfileobj(source, output)
                    prepared[destination] = candidate
                for destination, candidate in prepared.items():
                    candidate.replace(destination)
            for report in reports:
                _remove_previous_exports(
                    report, root, destinations[report.folder].parent, run_date
                )
            return tuple(destinations.values())
        try:
            for folder, destination in destinations.items():
                with staged[folder].open("rb") as source, destination.open("xb") as out:
                    created.append(destination)
                    copyfileobj(source, out)
        except BaseException:
            for path in created:
                path.unlink(missing_ok=True)
            raise
    return tuple(created)


def convert_with_excel(source: Path, destination: Path) -> None:
    from win32com.client import DispatchEx

    excel = DispatchEx("Excel.Application")
    try:
        excel.DisplayAlerts = False
        excel.AutomationSecurity = 3
        workbook = excel.Workbooks.Open(
            str(source.resolve()), UpdateLinks=0, ReadOnly=True
        )
        try:
            workbook.SaveAs(str(destination.resolve()), FileFormat=51)
        finally:
            workbook.Close(SaveChanges=False)
    finally:
        excel.Quit()


def convert_streamlit_workbook(
    source: Path, destination: Path, log: Callable[[str], None] = print
) -> None:
    """Convert through Excel directly, without invoking external scripts."""
    if not source.is_file():
        raise FileNotFoundError(source)
    if destination.exists():
        raise FileExistsError(destination)
    log(f"Convertendo pelo Excel: {source.name}")
    with TemporaryDirectory(prefix="santri-converter-") as directory:
        staging = Path(directory) / destination.name
        convert_with_excel(source, staging)
        with ZipFile(staging) as package:
            if (
                "xl/workbook.xml" not in package.namelist()
                or package.testzip() is not None
            ):
                raise ValueError(f"Planilha XLSX inválida: {staging.name}")
        with staging.open("rb") as workbook, destination.open("xb") as output:
            copyfileobj(workbook, output)


def main() -> None:
    parser = ArgumentParser(description="Entrega local das quatro bases do Streamlit.")
    parser.add_argument("--root", required=True, type=Path)
    parser.add_argument("--company", required=True, choices=("sol", "horus"))
    parser.add_argument("--date", type=date.fromisoformat, default=date.today())
    parser.add_argument("--compras", required=True, type=Path)
    parser.add_argument("--estoque", required=True, type=Path)
    parser.add_argument("--media", required=True, type=Path)
    parser.add_argument("--produtos", required=True, type=Path)
    args = parser.parse_args()
    for path in deliver_streamlit_reports(
        {
            "Pendencia": args.compras,
            "Estoque Hoje": args.estoque,
            "MediaVendas": args.media,
            "Produtos": args.produtos,
        },
        args.root,
        args.company,
        args.date,
        convert_streamlit_workbook,
    ):
        print(path)


if __name__ == "__main__":
    main()

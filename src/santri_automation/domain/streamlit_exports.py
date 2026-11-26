from __future__ import annotations

from dataclasses import dataclass
from datetime import date
from pathlib import Path
from typing import Any

from ..date_ranges import MAY_TO_DATE_MODE, resolve_date_range

STREAMLIT_ID = "dashboard_streamlit"


def streamlit_root() -> Path:
    return Path.home() / "Desktop" / "Estoques"


@dataclass(frozen=True)
class StreamlitReport:
    folder: str
    prefix: str

    def output_path(self, root: Path, company: str, run_date: date) -> Path:
        company_folder = {"sol": "SOL", "horus": "HORUS"}.get(company)
        if company_folder is None:
            raise ValueError("Empresa inválida para o Dashboard Streamlit.")
        return (
            root
            / company_folder
            / self.folder
            / f"{self.prefix} - {run_date:%d-%m-%Y}.xlsx"
        )


STREAMLIT_REPORTS = (
    StreamlitReport("Pendencia", "Relação de Compras - Analítico"),
    StreamlitReport("Estoque Hoje", "Valor do estoque analítico"),
    StreamlitReport("MediaVendas", "Sugestão de compra - modelo 7 (Média de vendas)"),
    StreamlitReport("Produtos", "Relacao_produtos_analitico"),
)


def streamlit_purchase_period(
    configuration: dict[str, Any] | None, run_date: date
) -> tuple[date, date]:
    return resolve_date_range(
        configuration if configuration is not None else {"mode": MAY_TO_DATE_MODE},
        today=run_date,
    )

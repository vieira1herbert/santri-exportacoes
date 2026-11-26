"""Inventory and remove selected, application-owned local artifacts."""

from __future__ import annotations

import hashlib
import re
from dataclasses import dataclass
from os import stat_result
from pathlib import Path
from stat import S_ISREG
from typing import Any

_CATEGORIES = {
    "backups": (Path("backups"), r"export_catalog-\d{8}-\d{6}-\d{6}\.json"),
    "prints": (Path("reliability/evidence"), r"[\w-]+-falha\.png"),
    "errors": (Path(), r"app-errors\.log"),
    "reports": (Path("reliability/reports"), r"\d{8}-\d{6}-[a-f0-9]{8}\.(json|html)"),
    "support": (Path("reliability/support"), r"Santri-Diagnostico-\d{8}-\d{6}\.zip"),
}


@dataclass(frozen=True)
class _Artifact:
    category: str
    path: Path
    size: int
    identity: tuple[int, int, int, int, int]


def _identity(info: stat_result) -> tuple[int, int, int, int, int]:
    return (
        info.st_dev,
        info.st_ino,
        info.st_size,
        info.st_mtime_ns,
        info.st_ctime_ns,
    )


def _inventory(root: Path) -> tuple[list[_Artifact], dict[str, dict[str, int]]]:
    artifacts: list[_Artifact] = []
    groups = {}
    for category, (relative, pattern) in _CATEGORIES.items():
        folder = root / relative
        candidates: list[_Artifact] = []
        if folder.is_dir():
            if folder.resolve() != folder:
                raise OSError(f"A pasta {folder} está redirecionada.")
            for path in folder.iterdir():
                if not re.fullmatch(pattern, path.name, flags=re.IGNORECASE):
                    continue
                try:
                    info = path.lstat()
                except FileNotFoundError:
                    continue
                if S_ISREG(info.st_mode):
                    candidates.append(
                        _Artifact(category, path, info.st_size, _identity(info))
                    )
        candidates.sort(key=lambda item: item.path.name, reverse=True)
        if category == "backups":
            candidates = candidates[1:]
        groups[category] = {
            "files": len(candidates),
            "bytes": sum(item.size for item in candidates),
        }
        artifacts.extend(candidates)
    return artifacts, groups


def clean_local_files(
    root: Path, confirmation: str = "", categories: list[str] | None = None
) -> dict[str, Any]:
    if confirmation and (
        not isinstance(categories, list)
        or not categories
        or any(not isinstance(key, str) or key not in _CATEGORIES for key in categories)
    ):
        return {"ok": False, "error": "Selecione categorias válidas para limpar."}
    artifacts, groups = _inventory(root.resolve())
    token = hashlib.sha256(repr(artifacts).encode()).hexdigest()
    if not confirmation:
        return {"ok": True, "groups": groups, "token": token}
    if confirmation != token:
        return {
            "ok": False,
            "error": "Os arquivos mudaram desde a consulta. Revise a seleção novamente.",
            "stale": True,
        }

    removed = freed = failed = 0
    for item in artifacts:
        if item.category not in categories:
            continue
        try:
            if item.path.parent.resolve(strict=True) != item.path.parent:
                failed += 1
                continue
            info = item.path.lstat()
            if not S_ISREG(info.st_mode) or _identity(info) != item.identity:
                failed += 1
                continue
            item.path.unlink()
            removed += 1
            freed += item.size
            item.path.with_name(item.path.name + ".integrity").unlink(missing_ok=True)
        except OSError:
            failed += 1
    return {"ok": True, "removed": removed, "bytes": freed, "failed": failed}

"""Optional UI regression: python tests/ui_workspace_smoke.py [--screenshots PATH]."""

from __future__ import annotations

import argparse
import json
from contextlib import contextmanager
from functools import partial
from http.server import SimpleHTTPRequestHandler, ThreadingHTTPServer
from pathlib import Path
from threading import Thread

from playwright.sync_api import Page, expect, sync_playwright

RESOURCES = (
    Path(__file__).resolve().parents[1] / "src" / "santri_automation" / "resources"
)


class QuietHandler(SimpleHTTPRequestHandler):
    def log_message(self, _format: str, *args: object) -> None:
        pass


@contextmanager
def serve_dashboard():
    handler = partial(QuietHandler, directory=RESOURCES / "ui")
    with ThreadingHTTPServer(("127.0.0.1", 0), handler) as server:
        thread = Thread(target=server.serve_forever, daemon=True)
        thread.start()
        try:
            yield f"http://127.0.0.1:{server.server_port}/dashboard.html"
        finally:
            server.shutdown()
            thread.join()


def install_fixture(page: Page) -> None:
    catalog = json.loads(
        (RESOURCES / "config" / "export_catalog.json").read_text(encoding="utf-8")
    )
    page.add_init_script(script="const state = " + json.dumps(catalog) + r""";
        const timestamp = '2026-11-26T14:10:00-03:00';
        const lengthy = 'Rota_ou_nome_muito_longo_'.repeat(35);
        state.history = Array.from({length: 41}, (_, index) => ({
          id: String(index),
          company: index % 2 ? 'horus' : 'sol',
          status: index % 3 ? 'success' : 'error',
          workflow_name: index ? 'Transferências' : 'Comércio',
          source: 'manual', category: 'execution', timestamp, action: 'export',
          message: index ? 'Exportação registrada no histórico.' : 'Arquivo em uso. ' + lengthy,
          details: {paths: ['C:\\Temp\\' + lengthy + '.xlsx']}
        }));
        state.application = {
          version: '3.0.0', health: {ready: true, companies: {}},
          security: {ready: true, release: {manifest_status: 'verified'}},
          monitoring: {overview: {executions_30d: 7}, companies: Object.fromEntries(['sol', 'horus'].map(key => [key, {
            ready: true, workflows: [{name: 'Dashboard Streamlit', last_status: 'failed'}]
          }]))},
          release: {
            current_version: '3.0.0', environment: 'production', channel: 'stable',
            release_notes: [{title: '3.0.0 - Interface e operação', body: 'Configurações em uma página contínua.\nHistórico paginado e notificações por data.'}]
          },
          notifications: [
            {id: 'n1', timestamp, level: 'error', title: 'Falha na execução', message: lengthy, details: {execution_id: 'e1'}, read: false},
            {id: 'n2', timestamp, level: 'success', title: 'Execução concluída', message: 'Planilha salva.', read: true}
          ],
          unread_notifications: 1
        };
        const groups = {backups: {files: 3, bytes: 700},
          prints: {files: 2, bytes: 204800}, errors: {files: 1, bytes: 42},
          reports: {files: 2, bytes: 3100}, support: {files: 0, bytes: 0}};
        const pending = ['run-3', 'run-2', 'run-1'];
        const checkpointState = () => ({
          pending_checkpoint: pending.length ? {id: pending[0], company: 'sol', action: 'all'} : null,
          pending_checkpoint_ids: [...pending]
        });
        Object.assign(state.application, checkpointState());
        window.smoke = {removals: [], repository: 0, exports: 0, dismissed: []};
        window.pywebview = {api: {
          get_state: async () => structuredClone(state),
          dismiss_checkpoints: async ids => {
            window.smoke.dismissed.push(ids);
            for (const id of ids) pending.splice(pending.indexOf(id), 1);
            Object.assign(state.application, checkpointState());
            return {ok: true, removed: ids.length, failed: 0, ...checkpointState()};
          },
          save_settings: async settings => (state.settings = settings),
          clean_local_storage: async (token, categories) => {
            if (!token) return {ok: true, token: 'fixture', groups: structuredClone(groups)};
            window.smoke.removals.push(categories);
            let removed = 0, bytes = 0;
            for (const key of categories) {
              removed += groups[key].files;
              bytes += groups[key].bytes;
              groups[key] = {files: 0, bytes: 0};
              if (key === 'reports') {
                state.application.monitoring.overview.executions_30d = 0;
                state.application.reports = [];
              }
            }
            return {ok: true, removed, bytes, failed: 0};
          },
          get_local_backups: async () => [],
          mark_notifications_read: async () => {
            state.application.notifications.forEach(item => { item.read = true; });
            state.application.unread_notifications = 0;
            return {ok: true, changed: 1, notifications: state.application.notifications, unread_notifications: 0};
          },
          open_repository: async () => { window.smoke.repository++; return {ok: true}; },
          export_history_csv: async () => { window.smoke.exports++; return {ok: true, path: 'historico.csv'}; }
        }};""")


def verify_width(page: Page, name: str, width: int) -> None:
    actual = page.evaluate("document.documentElement.scrollWidth")
    assert actual <= width + 1, f"{name}: largura de {actual}px em janela de {width}px"


def verify_layout(page: Page) -> None:
    pages = {
        "history": ".history-view",
        "reliability": ".notifications-view",
        "settings": ".settings-view",
        "about": ".about-view",
    }
    for width in (1480, 1180, 950, 720, 460):
        page.set_viewport_size({"width": width, "height": 780})
        for name, selector in pages.items():
            page.locator(f"#{name}-button").click()
            expect(page.locator(selector)).to_be_visible()
            verify_width(page, name, width)
            for button in page.locator(f"{selector} .btn:visible").all():
                box = button.bounding_box()
                assert box is not None and 0 <= box["x"] < width
                assert box["x"] + box["width"] <= width + 1, (name, width, box)
            if name == "settings":
                for row in page.locator(".workflow-performance").all():
                    assert row.evaluate(
                        "(row) => row.scrollWidth <= row.clientWidth + 1"
                    )


def take_shot(page: Page, directory: Path | None, filename: str) -> None:
    if directory is not None:
        directory.mkdir(parents=True, exist_ok=True)
        page.screenshot(
            path=directory / filename,
            animations="disabled",
            style="#toast { visibility: hidden !important; }",
        )


def verify_actions(page: Page, screenshots: Path | None) -> None:
    page.set_viewport_size({"width": 1180, "height": 820})
    page.locator("#history-button").click()
    expect(page.locator(".history-record")).to_have_count(15)
    take_shot(page, screenshots, "historico.png")
    message = page.locator(".activity-message").first
    expect(message.locator("p")).to_be_hidden()
    message.locator("summary").click()
    expect(message.locator("p")).to_be_visible()
    verify_width(page, "history expanded message", 1180)
    message.locator("summary").click()
    page.get_by_role("button", name="Próxima", exact=True).click()
    expect(page.locator(".activity-pagination")).to_contain_text("2 de 3")
    page.locator("#history-search").fill("comercio")
    expect(page.locator(".history-record")).to_have_count(1)
    page.get_by_role("button", name="Abrir resultado").click()
    expect(page.locator("#confirmation-title")).to_have_text("Comércio")
    page.locator("#confirmation-confirm").click()
    page.locator("#history-reset").click()
    page.locator("#export-history").click()
    page.wait_for_function("window.smoke.exports === 1")

    page.locator("#reliability-button").click()
    take_shot(page, screenshots, "notificacoes.png")
    page.locator('[data-filter="unread"]').click()
    expect(page.locator(".inbox-record")).to_have_count(1)
    page.locator("#mark-notifications-read").click()
    expect(page.locator(".activity-empty")).to_contain_text("Você está em dia")
    page.locator('[data-filter="error"]').click()
    page.get_by_role("button", name="Ver monitoramento").click()
    expect(page.locator("#settings-title-monitoring")).to_be_in_viewport()
    page.locator("#dismiss-checkpoint").click()
    scroll_before = page.evaluate("window.scrollY")
    page.locator("#confirmation-confirm").click()
    expect(page.locator("#settings-checkpoints")).to_contain_text(
        "2 retomadas pendentes"
    )
    assert abs(page.evaluate("window.scrollY") - scroll_before) <= 2
    page.locator("#dismiss-all-checkpoints").click()
    page.locator("#confirmation-cancel").click()
    assert page.evaluate("window.smoke.dismissed") == [["run-3"]]
    page.locator("#dismiss-all-checkpoints").click()
    page.locator("#confirmation-confirm").click()
    expect(page.locator("#settings-checkpoints")).to_contain_text(
        "Nenhuma execução disponível"
    )
    assert page.evaluate("window.smoke.dismissed") == [["run-3"], ["run-2", "run-1"]]
    expect(page.locator("[data-settings-module]")).to_have_count(7)
    page.locator('[data-settings-section="general"]').click()
    take_shot(page, screenshots, "configuracoes.png")
    page.locator("#setting-timeout").fill("17")
    page.evaluate(
        "window.scrollTo(0, document.querySelector('#settings-module-files').offsetTop - 40)"
    )
    expect(page.locator('[data-settings-section="files"]')).to_have_attribute(
        "aria-current", "location"
    )
    page.locator('[data-settings-section="cleanup"]').click()
    expect(page.locator("#settings-title-cleanup")).to_be_in_viewport()
    expect(page.locator("#setting-timeout")).to_have_value("17")
    expect(page.locator("#cleanup-remove")).to_be_disabled()
    take_shot(page, screenshots, "limpeza.png")
    page.locator('.cleanup-option input[value="prints"]').check()
    expect(page.locator("#cleanup-total")).to_contain_text("200 KB")
    page.locator("#cleanup-remove").click()
    expect(page.locator("#confirmation-review")).to_contain_text("Capturas de falhas")
    page.locator("#confirmation-cancel").click()
    assert page.evaluate("window.smoke.removals") == []
    page.locator("#cleanup-remove").click()
    page.locator("#confirmation-confirm").click()
    expect(page.locator("#cleanup-status")).to_contain_text("2 arquivo(s) removido(s)")
    assert page.evaluate("window.smoke.removals") == [["prints"]]
    expect(page.locator('[data-cleanup-size="backups"]')).to_contain_text(
        "3 arquivo(s)"
    )
    page.locator('.cleanup-option input[value="reports"]').check()
    page.locator("#cleanup-remove").click()
    page.locator("#confirmation-confirm").click()
    expect(page.locator("#cleanup-status")).to_contain_text("2 arquivo(s) removido(s)")
    expect(
        page.locator("#settings-monitoring-metrics .monitoring-kpis strong").first
    ).to_have_text("0")
    assert page.evaluate("window.smoke.removals") == [["prints"], ["reports"]]
    page.locator("#cancel-settings").click()
    page.locator("#about-button").click()
    expect(page.locator(".about-build-version")).to_have_text("v3.0.0")
    expect(page.locator(".about-integrity")).to_have_text("Conferida pelo manifesto")
    assert page.locator(".about-brand-pair img").evaluate_all(
        "images => images.every(image => image.complete && image.naturalWidth > 0)"
    )
    verify_width(page, "about", 1180)
    take_shot(page, screenshots, "sobre-claro.png")
    page.locator("#open-repository").click()
    page.wait_for_function("window.smoke.repository === 1")
    page.locator("#about-release-notes").click()
    expect(page.locator("#settings-title-versions")).to_be_in_viewport()
    page.locator("#setting-theme-toggle").click()
    page.locator("#save-settings").click()
    page.locator("#about-button").click()
    expect(page.locator("html")).to_have_attribute("data-theme", "dark")
    take_shot(page, screenshots, "sobre-escuro.png")
    page.emulate_media(reduced_motion="no-preference")
    toggle = page.locator("#sidebar-toggle")
    toggle.click()
    expect(toggle).to_have_attribute("aria-expanded", "false")
    expect(page.locator("#agent-status")).to_be_hidden()
    expect(page.locator("#about-button .app-nav-text")).to_be_hidden()
    toggle.click()
    expect(toggle).to_have_attribute("aria-expanded", "true")
    expect(page.locator("#about-button .app-nav-text")).to_be_visible()


def main() -> None:
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--screenshots", type=Path)
    parser.add_argument("--channel", default="msedge")
    args = parser.parse_args()
    with serve_dashboard() as url, sync_playwright() as playwright:
        browser = playwright.chromium.launch(channel=args.channel)
        page = browser.new_page(reduced_motion="reduce")
        errors = []
        page.on("pageerror", lambda error: errors.append(str(error)))
        install_fixture(page)
        page.goto(url)
        expect(page.locator("#startup-splash")).to_be_hidden(timeout=12_000)
        verify_layout(page)
        verify_actions(page, args.screenshots)
        assert not errors, errors
        browser.close()
    print("Layout and interactions passed: 1480, 1180, 950, 720 and 460 pixels.")


if __name__ == "__main__":
    main()

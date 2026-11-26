import { activityGroups, activityMessage, activityTime, searchText } from '../../shared/activity-timeline.js';

const PAGE_SIZE = 15;
const CATEGORIES = {
  execution: 'Execuções',
  configuration: 'Configurações',
  release: 'Versões',
  system: 'Sistema',
  audit: 'Auditoria',
  diagnostic: 'Diagnóstico',
  scheduler: 'Agendador',
  homologation: 'Homologação'
};
const STATUSES = {
  success: 'Sucesso',
  error: 'Erro',
  started: 'Iniciado',
  blocked: 'Bloqueado',
  info: 'Informação'
};

export class HistoryPresenter {
  constructor(htmlEscaper) {
    this.escape = value => htmlEscaper.escape(value);
  }

  render(session) {
    const categories = [...new Set((session.data.history || []).map(entry => entry.category).filter(Boolean))];
    return `<section class="operations-view history-view" aria-labelledby="history-title">
      <header class="operations-heading">
        <div><h2 id="history-title">Histórico de atividades</h2>
        <p>Consulte execuções, resultados e alterações registradas no aplicativo.</p></div>
        <div class="actions"><button class="btn" id="export-history" type="button">Exportar histórico (CSV)</button></div>
      </header>
      <section class="card activity-toolbar" aria-label="Filtros do histórico">
        <div class="history-filters">
          <label class="form-label history-search-field">Pesquisar
            <input id="history-search" class="form-control" type="search" value="${this.escape(session.historySearch)}" placeholder="Exportação, operação ou mensagem">
          </label>
          ${this.filter('history-company', 'Empresa', [['all', 'Todas'], ['sol', 'SOL'], ['horus', 'HORUS'], ['system', 'Aplicativo']], session.historyCompany)}
          ${this.filter('history-category', 'Tipo', [['all', 'Todos'], ...categories.map(key => [key, CATEGORIES[key] || key])], session.historyCategory)}
          ${this.filter('history-status-filter', 'Resultado', [['all', 'Todos'], ...Object.entries(STATUSES)], session.historyStatus)}
        </div>
        <div class="activity-toolbar-foot">
          <p id="history-summary" class="activity-stats" aria-live="polite"></p>
          <button class="btn btn-ghost btn-small" id="history-reset" type="button">Limpar filtros</button>
        </div>
      </section>
      <section class="card activity-feed" id="history-results" aria-label="Atividades encontradas"></section>
    </section>`;
  }

  filter(id, label, options, value) {
    return `<label class="form-label">${label}<select id="${id}" class="form-select">
      ${options.map(([key, text]) => `<option value="${this.escape(key)}" ${key === value ? 'selected' : ''}>${this.escape(text)}</option>`).join('')}
    </select></label>`;
  }

  page(entries, filters) {
    const query = searchText(filters.historySearch);
    const matches = entries.filter(entry => {
      if (filters.historyCompany !== 'all' && entry.company !== filters.historyCompany) return false;
      if (filters.historyCategory !== 'all' && entry.category !== filters.historyCategory) return false;
      if (filters.historyStatus !== 'all' && entry.status !== filters.historyStatus) return false;
      return !query || searchText(`${entry.workflow_name || ''} ${entry.message || ''} ${this.action(entry.action)}`).includes(query);
    });
    const lastPage = Math.max(1, Math.ceil(matches.length / PAGE_SIZE));
    const page = Math.min(lastPage, Math.max(1, filters.historyPage));
    const offset = (page - 1) * PAGE_SIZE;
    return {
      page, lastPage, offset, total: matches.length,
      successes: matches.filter(entry => entry.status === 'success').length,
      issues: matches.filter(entry => ['error', 'blocked'].includes(entry.status)).length,
      visible: matches.slice(offset, offset + PAGE_SIZE)
    };
  }

  results(model) {
    if (!model.total) return '<div class="activity-empty"><strong>Nenhuma atividade encontrada</strong><p>Altere os filtros ou tente outro termo de busca.</p></div>';
    const groups = [...activityGroups(model.visible)].map(([day, entries]) => `<section class="activity-day">
      <h3>${this.escape(day)}</h3>
      <ul class="activity-list">${entries.map(entry => this.record(entry)).join('')}</ul>
    </section>`).join('');
    const pager = model.lastPage > 1 ? `<div class="activity-pagination">
      <button class="btn btn-small" type="button" data-history-page="${model.page - 1}" ${model.page <= 1 ? 'disabled' : ''}>Anterior</button>
      <span>${model.page} de ${model.lastPage}</span>
      <button class="btn btn-small" type="button" data-history-page="${model.page + 1}" ${model.page >= model.lastPage ? 'disabled' : ''}>Próxima</button>
    </div>` : '';
    return `<header class="activity-feed-head"><div><h3 tabindex="-1">Registros</h3><p>${model.offset + 1}–${model.offset + model.visible.length} de ${model.total.toLocaleString('pt-BR')}</p></div>${pager}</header>${groups}`;
  }

  record(entry) {
    const action = this.action(entry.action);
    const workflow = entry.workflow_name;
    const inspect = entry.category === 'execution' && ['success', 'error', 'blocked'].includes(entry.status)
      ? `<button class="btn btn-small inspect-history-result" type="button" data-execution-event="${this.escape(entry.id)}">Abrir resultado</button>`
      : '';
    const details = entry.details && Object.keys(entry.details).length
      ? `<details class="history-details"><summary>Detalhes do registro</summary><pre>${this.escape(JSON.stringify(entry.details, null, 2))}</pre></details>`
      : '';
    return `<li class="history-record">
      <div class="history-record-meta"><time>${this.escape(activityTime(entry.timestamp) || 'Sem horário')}</time><span>${this.escape(this.company(entry.company))}</span></div>
      <div class="history-record-copy">
        <strong>${this.escape(workflow || action)}</strong>
        <span>${this.escape(workflow ? `${action} · ${this.source(entry.source)}` : this.source(entry.source))}</span>
        ${activityMessage(entry.message, this.escape)}${details}
      </div>
      <div class="history-record-actions"><span class="history-status ${this.escape(entry.status)}">${this.escape(this.status(entry.status))}</span>${inspect}</div>
    </li>`;
  }

  time(value) {
    const parsed = new Date(value);
    return Number.isNaN(parsed.getTime()) ? String(value || '') : parsed.toLocaleString('pt-BR');
  }

  company(value) {
    return ({sol: 'SOL', horus: 'HORUS', system: 'Aplicativo'})[value] || value;
  }

  source(value) {
    return ({schedule: 'Agendado', system: 'Sistema', queue: 'Fila', resume: 'Retomada', manual: 'Manual'})[value] || value || 'Não registrada';
  }

  action(value) {
    return ({
      all: 'Executar tudo', export: 'Exportar', redirect: 'Redirecionar', update: 'Atualizar base',
      workflow_created: 'Criar exportação', workflow_updated: 'Editar exportação', workflow_deleted: 'Excluir exportação',
      workflow_replicated: 'Replicar exportação', settings_updated: 'Configurações gerais',
      application_started: 'Abrir aplicativo', scheduler_error: 'Erro do agendador', history_exported: 'Exportar histórico',
      update_check: 'Verificar atualização', release_preferences: 'Salvar política de atualização',
      backup_restored: 'Restaurar backup'
    })[value] || String(value || 'Atividade').replaceAll('_', ' ');
  }

  status(value) {
    return STATUSES[value] || value;
  }
}

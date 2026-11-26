import { activityGroups, activityMessage, activityTime } from '../../shared/activity-timeline.js';

const LEVELS = {
  error: {label: 'Falha', icon: '!'},
  warning: {label: 'Aviso', icon: '!'},
  success: {label: 'Sucesso', icon: '✓'},
  info: {label: 'Informação', icon: 'i'}
};

export class NotificationPresenter {
  constructor(html) {
    this.escape = value => html.escape(value);
  }

  render(application, filter, busy, limit) {
    const notifications = application.notifications || [];
    const unread = notifications.filter(item => !item.read).length;
    const filters = [
      ['all', 'Todas', notifications.length],
      ['unread', 'Não lidas', unread],
      ...Object.entries(LEVELS).map(([key, level]) => [key, level.label, notifications.filter(item => item.level === key).length])
    ];
    const filtered = notifications.filter(item => filter === 'all' || (filter === 'unread' ? !item.read : item.level === filter));
    const visible = filtered.slice(0, limit);
    const groups = [...activityGroups(visible)].map(([day, items]) => `<section class="activity-day">
      <h3>${this.escape(day)}</h3>
      <ul class="activity-list">${items.map(item => this.item(item)).join('')}</ul>
    </section>`).join('');
    const empty = filter === 'unread'
      ? 'Você está em dia com as notificações.'
      : 'Nenhuma notificação corresponde a este filtro.';
    return `<section class="operations-view notifications-view" aria-labelledby="notifications-title">
      <header class="operations-heading">
        <div><h2 id="notifications-title">Central de notificações</h2><p>Acompanhe as ocorrências e acesse o detalhe quando precisar agir.</p></div>
        <div class="actions">
          <button class="btn" id="mark-notifications-read" type="button" ${unread && !busy ? '' : 'disabled'}>Marcar como lidas</button>
          <button class="btn btn-ghost" id="clear-notifications" type="button" ${notifications.length && !busy ? '' : 'disabled'}>Limpar notificações</button>
        </div>
      </header>
      <section class="card inbox-toolbar" aria-label="Filtros de notificação">
        <div class="inbox-summary">
          <strong>${unread === 1 ? '1 não lida' : unread ? `${unread} não lidas` : 'Nenhuma atualização pendente'}</strong>
          <span>${notifications.length ? `${visible.length} de ${filtered.length} neste filtro` : 'Novos avisos aparecerão aqui.'}</span>
        </div>
        <div class="notification-filters" role="group" aria-label="Filtrar notificações">
          ${filters.map(([key, label, total]) => `<button class="notification-filter" type="button" aria-pressed="${filter === key}" data-filter="${key}">${label}<span>${total}</span></button>`).join('')}
        </div>
      </section>
      <section class="card activity-feed" aria-label="Notificações recebidas">
        ${groups || `<div class="activity-empty"><strong>${notifications.length ? 'Nada neste filtro' : 'Nenhuma notificação'}</strong><p>${notifications.length ? empty : 'As próximas ocorrências do aplicativo aparecerão aqui.'}</p></div>`}
        ${visible.length < filtered.length ? '<div class="inbox-more"><button class="btn" id="show-more-notifications" type="button">Mostrar mais</button></div>' : ''}
      </section>
    </section>`;
  }

  item(item) {
    const [page, section, action] = this.context(item);
    const key = Object.hasOwn(LEVELS, item.level) ? item.level : 'info';
    const level = LEVELS[key];
    return `<li class="inbox-record ${item.read ? '' : 'is-unread'}" data-level="${key}">
      <span class="inbox-icon" aria-hidden="true">${level.icon}</span>
      <div class="inbox-copy">
        <div class="inbox-record-title"><strong>${this.escape(item.title)}</strong>${item.read ? '' : '<span class="inbox-unread">Não lida</span>'}</div>
        ${activityMessage(item.message, this.escape)}
      </div>
      <div class="inbox-record-actions">
        <span>${level.label}${activityTime(item.timestamp) ? ` · ${this.escape(activityTime(item.timestamp))}` : ''}</span>
        <button class="btn btn-small notification-context" type="button" data-page="${page}" data-section="${section}">${action}</button>
      </div>
    </li>`;
  }

  context(item) {
    const title = String(item.title || '').toLocaleLowerCase('pt-BR');
    if (item.details?.execution_id || /execução|falha inesperada/.test(title)) {
      return item.level === 'success' ? ['history', '', 'Ver histórico'] : ['settings', 'monitoring', 'Ver monitoramento'];
    }
    if (/versão|release|atualização/.test(title)) return ['settings', 'versions', 'Abrir versões'];
    if (/segurança|integridade|assinatura/.test(title)) return ['settings', 'security', 'Ver segurança'];
    if (/backup|arquivo|suporte/.test(title)) return ['settings', 'files', 'Abrir arquivos'];
    if (/diagnóstico|ambiente|atalho|destino/.test(title)) return ['settings', 'environment', 'Ver ambiente'];
    if (/agenda|agend|calendário/.test(title)) return ['schedule', '', 'Abrir agenda'];
    return ['history', '', 'Ver histórico'];
  }
}

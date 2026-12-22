import { AppearanceService } from './core/appearance-service.js';
import { BridgeClient } from './core/bridge-client.js';
import { DashboardSession } from './core/dashboard-session.js';
import { DomRegistry } from './core/dom-registry.js';
import { PageRouter } from './core/page-router.js';
import { AboutPresenter } from './features/about/about-presenter.js';
import { HistoryPresenter } from './features/history/history-presenter.js';
import { MonitoringPresenter } from './features/monitoring/monitoring-presenter.js';
import { NotificationPresenter } from './features/notifications/notification-presenter.js';
import { SchedulePresenter } from './features/scheduling/schedule-presenter.js';
import { ExceptionDateEditor } from './features/scheduling/exception-date-editor.js';
import { ReleasePresenter } from './features/releases/release-presenter.js';
import { SettingsAdministrationPresenter } from './features/settings/settings-administration-presenter.js';
import { LocalCleanupPanel } from './features/settings/local-cleanup-panel.js';
import { PlatformPresenter } from './features/platform/platform-presenter.js';
import { WorkflowRules } from './features/workflows/workflow-rules.js';
import { HtmlEscaper } from './shared/html-escaper.js';
import { CustomSelectService } from './shared/custom-select-service.js';

(() => {
  const icons = {
    building: '<svg viewBox="0 0 24 24"><path d="M3 21h18"></path><path d="M6 21V4h12v17"></path><path d="M9 8h2"></path><path d="M13 8h2"></path><path d="M9 12h2"></path><path d="M13 12h2"></path><path d="M9 16h2"></path><path d="M13 16h2"></path></svg>',
    warehouse: '<svg viewBox="0 0 24 24"><path d="M3 21V8l9-5 9 5v13"></path><path d="M6 12h12"></path><path d="M6 16h12"></path><path d="M9 21v-5"></path><path d="M15 21v-5"></path></svg>',
    plus: '<svg viewBox="0 0 24 24"><path d="M12 5v14"></path><path d="M5 12h14"></path></svg>',
    play: '<svg viewBox="0 0 24 24"><path d="m8 5 11 7-11 7z"></path></svg>',
    arrow: '<svg viewBox="0 0 24 24"><path d="M5 12h14"></path><path d="m13 6 6 6-6 6"></path></svg>',
    refresh: '<svg viewBox="0 0 24 24"><path d="M20 7V3h-4"></path><path d="m20 3-5 5a7 7 0 0 0-12 4"></path><path d="M4 17v4h4"></path><path d="m4 21 5-5a7 7 0 0 0 12-4"></path></svg>',
    pencil: '<svg viewBox="0 0 24 24"><path d="M12 20h9"></path><path d="M16.5 3.5a2.1 2.1 0 0 1 3 3L8 18l-4 1 1-4z"></path></svg>',
    copy: '<svg viewBox="0 0 24 24"><rect x="9" y="9" width="11" height="11" rx="2"></rect><path d="M15 9V6a2 2 0 0 0-2-2H6a2 2 0 0 0-2 2v7a2 2 0 0 0 2 2h3"></path></svg>',
    trash: '<svg viewBox="0 0 24 24"><path d="M3 6h18"></path><path d="M8 6V4h8v2"></path><path d="M19 6l-1 15H6L5 6"></path><path d="M10 11v6"></path><path d="M14 11v6"></path></svg>'
  };

  const streamlitSubreports = [
    {folder: 'Pendencia', label: 'Pendência', output: 'Relação de Compras · Analítico'},
    {folder: 'Estoque Hoje', label: 'Estoque Hoje', output: 'Valor do estoque analítico'},
    {folder: 'MediaVendas', label: 'Média de Vendas', output: 'Sugestão de compra · Modelo 7'},
    {folder: 'Produtos', label: 'Produtos', output: 'Relação de produtos · Analítico'}
  ];

  const fallbackState = {
    settings: {startup_company: 'sol', downloads_folder: '%USERPROFILE%\\\\Downloads', existing_file_policy: 'block', timeout_minutes: 10, keep_activity_log: true, show_success_notification: true, start_with_windows: true, theme: 'light', history_retention_days: 365, artifact_retention_days: 90},
    companies: {
      sol: {name: 'SOL ATACADISTA', environment: 'Santri ADM · CD SIA', login: '1045', unit: '9 · CD - DF', folder: 'S:\\\\00. Procurement\\\\SOL', workflows: []},
      horus: {name: 'HORUS DISTRIBUIDORA', environment: 'Santri ADM · Brasília', login: '753', unit: '1 · BRASILIA', folder: 'S:\\\\00. Procurement\\\\HORUS', workflows: []}
    }
  };

  const session = new DashboardSession(fallbackState);
  const bridge = new BridgeClient(globalThis);
  const dom = new DomRegistry(document);
  const appearance = new AppearanceService(document.documentElement);
  const htmlEscaper = new HtmlEscaper();
  const aboutPresenter = new AboutPresenter(htmlEscaper);
  const historyPresenter = new HistoryPresenter(htmlEscaper);
  const monitoringPresenter = new MonitoringPresenter(htmlEscaper);
  const notificationPresenter = new NotificationPresenter(htmlEscaper);
  const schedulePresenter = new SchedulePresenter(htmlEscaper);
  const releasePresenter = new ReleasePresenter(htmlEscaper);
  const settingsAdministrationPresenter = new SettingsAdministrationPresenter(htmlEscaper);
  const platformPresenter = new PlatformPresenter(htmlEscaper);
  const workflowRules = new WorkflowRules();
  const router = new PageRouter();
  const customSelects = new CustomSelectService(document);
  customSelects.start();
  const exceptionDateEditor = new ExceptionDateEditor({
    trigger: dom.byId('schedule-exception-date'),
    valueLabel: dom.byId('schedule-exception-value'),
    addButton: dom.byId('schedule-exception-add'),
    calendar: dom.byId('schedule-exception-calendar'),
    monthLabel: dom.byId('schedule-exception-month'),
    previousButton: dom.byId('schedule-exception-previous'),
    nextButton: dom.byId('schedule-exception-next'),
    todayButton: dom.byId('schedule-exception-today'),
    clearButton: dom.byId('schedule-exception-clear'),
    grid: dom.byId('schedule-exception-grid'),
    list: dom.byId('schedule-exception-list'),
    emptyState: dom.byId('schedule-exception-empty')
  },
    () => { session.editorDirty = true; }
  );
  let toastTimer;
  let confirmationResolver;
  let confirmationReturnFocus;
  let releaseCheck;
  let platformSimulation;
  let settingsSection = 'general';
  let notificationFilter = 'all';
  let notificationLimit = 30;
  let notificationBusy = false;
  let batchReviewing = false;
  let renderedPage;
  let settingsScrollFrame = 0;

  const tabsRoot = dom.byId('company-tabs');
  const viewRoot = dom.byId('company-view');
  const editor = dom.byId('editor-company');
  const editorOverlay = dom.byId('editor-overlay');
  const progressCard = dom.byId('progress-company');
  const progressTitle = dom.byId('progress-title');
  const progressDetail = dom.byId('progress-detail');
  const progressValue = dom.byId('progress-value');
  const progressBar = dom.byId('progress-bar');
  const progressLog = dom.byId('progress-log');
  const toast = dom.byId('toast');
  const confirmationOverlay = dom.byId('confirmation-overlay');
  const confirmationModal = dom.byId('confirmation-modal');
  const confirmationEyebrow = dom.byId('confirmation-eyebrow');
  const confirmationTitle = dom.byId('confirmation-title');
  const confirmationMessage = dom.byId('confirmation-message');
  const confirmationContext = dom.byId('confirmation-context');
  const confirmationReview = dom.byId('confirmation-review');
  const confirmationCancel = dom.byId('confirmation-cancel');
  const confirmationConfirm = dom.byId('confirmation-confirm');
  const startupSplash = dom.byId('startup-splash');
  const startupStatus = dom.byId('startup-status');
  const startupStartedAt = performance.now();
  const appScrollRail = dom.byId('app-scroll-rail');
  const appScrollProgress = dom.byId('app-scroll-progress');

  function wait(milliseconds) {
    return new Promise(resolve => setTimeout(resolve, milliseconds));
  }

  function setStartupStep(step, state, label) {
    const element = dom.byId(`startup-${step}`);
    element.textContent = label;
    element.dataset.state = state;
  }

  function applyAppearance(settings = {}) {
    appearance.apply(settings);
  }

  function updateStartupProgress(completed) {
    const progress = dom.byId('startup-progress');
    const total = progress.closest('.startup-status-panel').querySelectorAll('.startup-step').length;
    setStartupPercent(Math.round(completed * 100 / total));
  }

  function setStartupPercent(percent) {
    const progress = dom.byId('startup-progress');
    progress.setAttribute('aria-valuenow', String(percent));
    progress.style.setProperty('--startup-progress', String(percent / 100));
    dom.byId('startup-percent').textContent = `${percent}%`;
  }

  function updateScrollIndicator() {
    const editorIsOpen = editor.classList.contains('open');
    const root = editorIsOpen ? editor : document.documentElement;
    const viewport = editorIsOpen ? editor.clientHeight : globalThis.innerHeight;
    const position = editorIsOpen ? editor.scrollTop : globalThis.scrollY;
    const maximum = Math.max(0, root.scrollHeight - viewport);
    appScrollRail.hidden = maximum < 2 || document.body.classList.contains('starting');
    if (appScrollRail.hidden) return;
    const progress = Math.max(0, Math.min(1, position / maximum));
    appScrollProgress.style.height = `${Math.max(4, progress * 100)}%`;
    appScrollRail.classList.toggle('is-idle', progress === 0);
  }

  function finishStartup(message) {
    if (session.startupFinished) return;
    session.startupFinished = true;
    startupStatus.textContent = message;
    document.body.classList.remove('starting');
    startupSplash.hidden = true;
    updateScrollIndicator();
  }

  async function holdStartup(animate = false) {
    const remaining = 5000 - (performance.now() - startupStartedAt);
    if (remaining <= 0) return;
    if (!animate || matchMedia('(prefers-reduced-motion: reduce)').matches) {
      await wait(remaining);
      return;
    }
    const progress = dom.byId('startup-progress');
    const initial = Number(progress.getAttribute('aria-valuenow'));
    const started = performance.now();
    let frame;
    const advance = (now) => {
      const fraction = Math.max(0, Math.min(1, (now - started) / remaining));
      setStartupPercent(Math.floor(initial + (99 - initial) * fraction));
      if (fraction < 1) frame = requestAnimationFrame(advance);
    };
    progress.classList.add('is-timed');
    frame = requestAnimationFrame(advance);
    await wait(remaining);
    cancelAnimationFrame(frame);
  }

  function api() {
    return bridge.api;
  }

  async function loadState(fetchState = () => bridge.getState()) {
    if (bridge.isReady()) {
      const state = await fetchState();
      if (!state?.companies?.sol || !state.companies.horus) throw new Error('O agente retornou um catálogo incompleto.');
      session.data = state;
    }
    if (!(session.activePage === 'settings' && session.settingsDirty)) applyAppearance(session.data.settings);
    if (!session.initialized) {
      session.activeCompany = session.data.settings?.startup_company || 'sol';
      session.initialized = true;
    }
    render();
  }

  router
    .register('dashboard', renderCompany)
    .register('history', renderHistory)
    .register('settings', renderSettings)
    .register('reliability', renderReliability)
    .register('schedule', renderSchedule)
    .register('platform', renderPlatform)
    .register('about', renderAbout);

  function render() {
    if (renderedPage !== session.activePage) {
      renderedPage = session.activePage;
      globalThis.scrollTo(0, 0);
    }
    document.body.dataset.company = session.activeCompany;
    const navigation = { dashboard: 'home', history: 'history', reliability: 'reliability', schedule: 'schedule', platform: 'platform', settings: 'settings', about: 'about' };
    for (const [page, id] of Object.entries(navigation)) {
      const button = dom.byId(`${id}-button`);
      const active = session.activePage === page;
      button.classList.toggle('top-nav-active', active);
      if (active) button.setAttribute('aria-current', 'page');
      else button.removeAttribute('aria-current');
    }
    dom.byId('app-page-title').textContent = ({dashboard:'Início', history:'Histórico', reliability:'Notificações', schedule:'Agenda', platform:'Plataforma', settings:'Configurações', about:'Sobre'})[session.activePage];
    updateTopbarStatus();
    dom.byId('workspace-company-switch').hidden = session.activePage !== 'dashboard';
    renderTabs();
    router.render(session.activePage);
    requestAnimationFrame(updateScrollIndicator);
  }

  function updateTopbarStatus() {
    const status = dom.byId('agent-indicator');
    const health = session.data.application?.health;
    const ready = health?.ready === true;
    const statusLabel = session.agentUnavailable
      ? 'Agente Windows indisponível'
      : ready ? 'Agente Windows pronto' : 'Ambiente requer atenção';
    dom.byId('agent-status').textContent = statusLabel;
    status.title = statusLabel;
    status.classList.toggle('warning', !ready);
    const notificationCount = document.getElementById('notification-count');
    const unread = Number(session.data.application?.unread_notifications || 0);
    notificationCount.textContent = String(unread);
    notificationCount.hidden = unread === 0;
    dom.byId('reliability-button').setAttribute('aria-label', unread ? `Notificações (${unread} não lidas)` : 'Notificações');
  }

  function environmentHealthIssues(health) {
    if (health?.error) return [health.error];
    const issues = [];
    for (const [companyKey, companyHealth] of Object.entries(health?.companies || {})) {
      const companyName = session.data.companies?.[companyKey]?.name || companyKey.toUpperCase();
      if (companyHealth.shortcut !== true) {
        const detail = companyHealth.shortcut_path ? ` (${companyHealth.shortcut_path})` : '';
        issues.push(`${companyName} · atalho do Santri indisponível${detail}`);
      }
      for (const destination of companyHealth.destinations || []) {
        if (destination.available === true) continue;
        const status = destination.available === null ? 'acesso não confirmado' : 'destino não encontrado';
        const detail = destination.path ? ` (${destination.path})` : '';
        issues.push(`${companyName} · ${destination.name}: ${status}${detail}`);
      }
    }
    if (health?.runtime?.session_unlocked !== true) {
      issues.push('Sessão do Windows bloqueada ou indisponível para automação visual.');
    }
    if (issues.length) return issues;
    return health?.ready === true ? [] : ['A validação do ambiente identificou uma pendência. Abra o diagnóstico para ver os detalhes.'];
  }

  function environmentNoticeMarkup() {
    if (session.agentUnavailable) {
      const detail = session.startupError || 'O agente Windows não respondeu durante a inicialização.';
      return `<section class="environment-notice" role="alert">
        <div class="environment-notice-icon" aria-hidden="true">!</div>
        <div class="environment-notice-copy"><strong>Agente Windows indisponível</strong><span>O painel foi aberto em modo de consulta. As ações de automação ficarão indisponíveis até a conexão ser restabelecida.</span><ul><li>${escapeHtml(detail)}</li></ul></div>
        <div class="environment-notice-actions"><button class="btn" id="retry-agent" type="button">Tentar novamente</button></div>
      </section>`;
    }
    const health = session.data.application?.health;
    if (!health || health.ready === true) return '';
    const issues = environmentHealthIssues(health);
    const visibleIssues = issues.slice(0, 4);
    const remainingCount = issues.length - visibleIssues.length;
    return `<section class="environment-notice" role="alert">
      <div class="environment-notice-icon" aria-hidden="true">!</div>
      <div class="environment-notice-copy"><strong>Aplicativo iniciado com pendências</strong><span>O painel está disponível. A validação de cada execução continuará informando e protegendo os fluxos que não atenderem aos requisitos.</span><ul>${visibleIssues.map(issue => `<li>${escapeHtml(issue)}</li>`).join('')}${remainingCount > 0 ? `<li>Mais ${remainingCount} item(ns) com atenção.</li>` : ''}</ul></div>
      <div class="environment-notice-actions"><button class="btn" id="open-environment-diagnostic" type="button">Ver diagnóstico</button></div>
    </section>`;
  }

  function renderTabs() {
    tabsRoot.hidden = session.activePage !== 'dashboard';
    if (session.activePage !== 'dashboard') {
      tabsRoot.innerHTML = '';
      return;
    }
    tabsRoot.innerHTML = Object.entries(session.data.companies).map(([key, company]) => {
      const safeKey = escapeHtml(key);
      return `
      <button class="btn company-tab company-tab-${safeKey} ${key === session.activeCompany ? 'is-selected' : ''}" type="button" aria-label="${escapeHtml(company.name)}" aria-pressed="${key === session.activeCompany}" data-company="${safeKey}" ${session.busy ? 'disabled' : ''}>
        <span class="company-tab-label"><strong>${escapeHtml(key.toUpperCase())}</strong><small>${key === 'sol' ? 'Atacadista' : 'Distribuidora'}</small></span>
      </button>
    `;
    }).join('');
    tabsRoot.querySelectorAll('.company-tab').forEach(button => {
      button.addEventListener('click', async () => {
        if (button.dataset.company === session.activeCompany) return;
        if (!await confirmPendingChanges()) return;
        session.activeCompany = button.dataset.company;
        closeEditor();
        progressCard.classList.remove('visible');
        render();
        tabsRoot.querySelector('.company-tab.is-selected')?.focus();
      });
    });
  }

  function renderCompany() {
    if (session.activePage === 'settings') {
      renderSettings();
      return;
    }
    if (session.activePage === 'history') {
      renderHistory();
      return;
    }
    if (session.activePage === 'about') {
      renderAbout();
      return;
    }
    if (session.activePage === 'reliability') {
      renderReliability();
      return;
    }
    const company = session.data.companies[session.activeCompany];
    const workflows = orderedWorkflows(company.workflows || []);
    const scheduledIds = new Set(workflows.filter(item => item.enabled && item.implemented && normalizeSchedule(item.schedule).enabled).map(item => item.id));
    const scheduled = (session.data.application?.scheduling?.queue || []).find(item =>
      item.company === session.activeCompany && item.next_run && scheduledIds.has(item.workflow_id));
    const completedHistory = (session.data.history || []).filter(item => item.company === session.activeCompany && item.category === 'execution' && ['success', 'error', 'blocked'].includes(item.status));
    const lastExecution = completedHistory[0];
    const latestByWorkflow = new Map();
    const latestByOutput = new Map();
    for (const entry of completedHistory) {
      if (!latestByWorkflow.has(entry.workflow_id)) latestByWorkflow.set(entry.workflow_id, entry);
      const key = JSON.stringify([entry.workflow_id, entry.details?.streamlit_report || '']);
      if (!latestByOutput.has(key)) latestByOutput.set(key, entry);
    }
    const failure = [...latestByOutput.values()].find(entry => ['error', 'blocked'].includes(entry.status));
    const hasFailure = Boolean(failure) || workflows.some(item => isFailureResult(item.last_result));
    const companyReady = session.data.application?.health?.companies?.[session.activeCompany]?.ready === true;
    const securityReady = session.data.application?.security?.ready === true;
    const operationReady = companyReady && securityReady && !hasFailure;
    const healthLabel = session.busy ? 'Executando agora' : operationReady ? 'Operação normal' : 'Requer atenção';
    const healthClass = session.busy ? 'running' : operationReady ? 'ok' : 'warn';
    const lastExecutionFailed = lastExecution && lastExecution.status !== 'success';
    viewRoot.innerHTML = `
      <section class="company-view company-view-${escapeHtml(session.activeCompany)}">
        <div class="workspace-heading">
          <h1>Central de exportações</h1>
          <p>Execute e acompanhe os relatórios da empresa selecionada.</p>
        </div>
        ${environmentNoticeMarkup()}

        <div class="workspace-summary">
          <div class="workspace-company">
            <strong>${escapeHtml(company.name)}</strong>
            <small>${escapeHtml(company.environment)}, empresa ${escapeHtml(company.unit)}</small>
            ${!session.busy && !operationReady
              ? `<button type="button" id="workspace-attention" class="health-badge warn workspace-attention" title="Ver o que requer atenção">${healthLabel}${icons.arrow}</button>`
              : `<span class="health-badge ${healthClass}">${healthLabel}</span>`}
          </div>
          <button id="workspace-open-agenda" type="button">
            <small>Próximo agendamento</small><strong>${escapeHtml(scheduled ? schedulePresenter.dateTime(scheduled.next_run) : session.agentUnavailable ? 'Não consultado' : 'Sem agendamento')}</strong>
            ${scheduled ? `<small>${escapeHtml(scheduled.workflow_name)}</small>` : ''}
          </button>
          <button id="workspace-last-execution" type="button" ${lastExecution ? '' : 'disabled'}>
            <small>Último resultado</small>
            <strong>${escapeHtml(lastExecution ? formatHistoryTime(lastExecution.timestamp) : 'Sem execução')}</strong>
            <span class="status-line ${lastExecutionFailed ? 'warn' : ''} text-small">${escapeHtml(lastExecution ? `${lastExecution.workflow_name || actionLabel(lastExecution.action)} (${lastExecution.status === 'success' ? 'sucesso' : 'com atenção'})` : 'Nenhum resultado registrado')}</span>
          </button>
        </div>

        <div class="workspace-grid">
        <section class="workspace-exports" aria-label="Exportações">
        <div class="section-head">
          <h3>Exportações da ${session.activeCompany === 'sol' ? 'SOL' : 'HORUS'}</h3>
          <div class="actions">
            <button class="btn" id="new-report" type="button" title="Cadastrar uma nova exportação nesta empresa" ${session.busy ? 'disabled' : ''}>${icons.plus} Nova exportação</button>
            <button class="btn btn-primary" id="execute-batch" type="button" disabled>${icons.play} Revisar lote</button>
          </div>
        </div>

        <div class="table-responsive">
          <table class="table" id="workflow-table">
            <thead>
              <tr><th class="selection-column"><label class="workflow-selector workflow-selector-all" title="Selecionar ou desmarcar todas as exportações prontas"><input id="select-all-workflows" type="checkbox" ${session.busy ? 'disabled' : ''} aria-label="Selecionar todas as exportações prontas"><span class="workflow-selector-box" aria-hidden="true"></span></label></th><th>Exportação</th><th>Composição</th><th>Último resultado</th><th class="text-end">Ações</th></tr>
            </thead>
            <tbody>
              ${workflows.length ? workflows.map(item => workflowRow(item, latestByWorkflow.get(item.id))).join('') : '<tr><td colspan="5" class="empty">Nenhuma exportação cadastrada nesta empresa.</td></tr>'}
            </tbody>
          </table>
        </div>
        <div class="footer-note">
          <span>A execução em lote roda os fluxos completos.</span>
          <code>${escapeHtml(company.folder)}</code>
        </div>
        </section>
        <aside class="workspace-desk" aria-label="Prioridades da operação">
          ${failure ? `<section class="card workspace-issue">
            <span class="health-badge warn">Requer atenção</span>
            <h3>${escapeHtml(failure.workflow_name || 'Última execução com problema')}</h3>
            <p>${escapeHtml(failure.message || 'Consulte o resultado registrado.')}</p>
            <button id="workspace-review-failure" class="btn btn-small" type="button">Revisar falha</button>
          </section>` : ''}
          <section class="card workspace-batch">
            <h3>Montar um lote</h3>
            <p id="workspace-batch-hint" aria-live="polite">Marque as exportações que você quer executar.</p>
            <ol id="workspace-batch-list" hidden></ol>
            <button id="workspace-open-queue" class="btn btn-small" type="button">Abrir Plataforma</button>
          </section>
        </aside>
        </div>
      </section>
    `;

    document.getElementById('new-report')?.addEventListener('click', () => openEditor());
    document.getElementById('execute-batch')?.addEventListener('click', () => runSelected('all'));
    dom.byId('workspace-open-agenda').addEventListener('click', () => dom.byId('schedule-button').click());
    dom.byId('workspace-open-queue').addEventListener('click', () => dom.byId('platform-button').click());
    dom.byId('workspace-last-execution').addEventListener('click', () => lastExecution && inspectExecution(lastExecution));
    document.getElementById('workspace-review-failure')?.addEventListener('click', () => failure && inspectExecution(failure));
    document.getElementById('workspace-attention')?.addEventListener('click', () => {
      if (session.agentUnavailable) {
        const retry = document.getElementById('retry-agent');
        retry?.scrollIntoView({block: 'center'});
        retry?.focus();
      } else if (!companyReady || !securityReady) {
        settingsSection = !companyReady ? 'environment' : 'security';
        session.activePage = 'settings';
        render();
        jumpToSettingsSection(settingsSection, true);
      } else if (failure) {
        inspectExecution(failure);
      } else {
        session.historyCompany = session.activeCompany;
        session.historyCategory = 'execution';
        session.historyStatus = 'all';
        session.historySearch = '';
        session.activePage = 'history';
        render();
        dom.byId('history-button').focus();
      }
    });
    document.getElementById('open-environment-diagnostic')?.addEventListener('click', runDetailedDiagnostic);
    document.getElementById('retry-agent')?.addEventListener('click', () => globalThis.location.reload());
    configureWorkflowSelection();
    viewRoot.querySelectorAll('.streamlit-toggle').forEach(toggle => {
      toggle.addEventListener('click', () => {
        const branch = document.getElementById(toggle.getAttribute('aria-controls'));
        branch.hidden = !branch.hidden;
        toggle.setAttribute('aria-expanded', String(!branch.hidden));
      });
    });
    viewRoot.querySelectorAll('.workflow-actions-toggle').forEach(button => {
      const menu = document.getElementById(button.getAttribute('popovertarget'));
      menu.addEventListener('beforetoggle', event => {
        if (event.newState !== 'open') return;
        const anchor = button.getBoundingClientRect();
        const width = Math.min(190, innerWidth - 16);
        menu.style.right = `${Math.max(8, Math.min(innerWidth - width - 8, innerWidth - anchor.right))}px`;
        const above = innerHeight - anchor.bottom < 164 && anchor.top > 164;
        menu.style.top = above ? 'auto' : `${anchor.bottom + 5}px`;
        menu.style.bottom = above ? `${innerHeight - anchor.top + 5}px` : 'auto';
      });
    });
    viewRoot.querySelectorAll('.edit-report').forEach(button => button.addEventListener('click', () => openEditor(button.dataset.id)));
    viewRoot.querySelectorAll('.replicate-report').forEach(button => button.addEventListener('click', () => replicateWorkflow(button.dataset.id, button.dataset.name)));
    viewRoot.querySelectorAll('.delete-report').forEach(button => button.addEventListener('click', () => deleteWorkflow(button.dataset.id, button.dataset.name)));
    viewRoot.querySelectorAll('.run-one').forEach(button => button.addEventListener('click', () => run([button.dataset.id], button.dataset.action)));
    viewRoot.querySelectorAll('.run-streamlit-report').forEach(button => button.addEventListener('click', () => run(
      [button.dataset.id],
      button.dataset.action,
      'manual',
      {streamlit_report: button.dataset.streamlitReport}
    )));
  }

  async function deleteWorkflow(id, name) {
    const company = session.data.companies[session.activeCompany];
    const confirmed = await requestConfirmation({
      eyebrow: 'Ação irreversível',
      title: 'Excluir exportação?',
      message: `A exportação “${name}” será removida de ${company.name}. Os arquivos já exportados não serão apagados.`,
      context: `${company.name} · Exportação em construção`,
      confirmLabel: 'Excluir exportação',
      tone: 'danger'
    });
    if (!confirmed) return;
    try {
      if (!api()?.delete_workflow) throw new Error('A ponte com o agente Windows não está disponível.');
      const result = await api().delete_workflow(session.activeCompany, id);
      if (!result.ok) throw new Error(result.error || 'Não foi possível excluir.');
      closeEditor();
      await loadState();
      showToast('Exportação excluída', result.message, false);
    } catch (error) {
      showToast('Não foi possível excluir', String(error.message || error), true);
    }
  }

  async function replicateWorkflow(id, name) {
    const targetCompany = session.activeCompany === 'sol' ? 'horus' : 'sol';
    const sourceName = session.data.companies[session.activeCompany].name;
    const targetName = session.data.companies[targetCompany].name;
    const confirmed = await requestConfirmation({
      eyebrow: 'Replicação entre empresas',
      title: 'Replicar exportação?',
      message: `Será criada uma cópia de “${name}” em ${targetName}. Destino, prefixo e agendamento poderão ser configurados separadamente.`,
      context: `${sourceName} → ${targetName}`,
      confirmLabel: `Replicar para ${targetCompany === 'sol' ? 'SOL' : 'HORUS'}`,
      tone: 'primary'
    });
    if (!confirmed) return;
    try {
      if (!api()?.replicate_workflow) throw new Error('A ponte com o agente Windows não está disponível.');
      const result = await api().replicate_workflow(session.activeCompany, targetCompany, id);
      if (!result.ok) throw new Error(result.error || 'Não foi possível replicar.');
      await loadState();
      showToast('Exportação replicada', result.message, false);
    } catch (error) {
      showToast('Não foi possível replicar', String(error.message || error), true);
    }
  }

  function renderHistory() {
    viewRoot.innerHTML = historyPresenter.render(session);
    const results = dom.byId('history-results');
    const summary = dom.byId('history-summary');
    const reset = dom.byId('history-reset');
    const fields = {
      'history-company': 'historyCompany',
      'history-category': 'historyCategory',
      'history-status-filter': 'historyStatus',
      'history-search': 'historySearch'
    };
    const renderResults = () => {
      const model = historyPresenter.page(session.data.history || [], session);
      session.historyPage = model.page;
      results.innerHTML = historyPresenter.results(model);
      summary.textContent = `${model.total.toLocaleString('pt-BR')} registro(s) · ${model.successes} sucesso(s) · ${model.issues} erro(s) ou bloqueio(s)`;
      reset.disabled = !session.historySearch && Object.entries(fields)
        .filter(([id]) => id !== 'history-search').every(([, key]) => session[key] === 'all');
    };
    for (const [id, key] of Object.entries(fields)) {
      dom.byId(id).addEventListener(id === 'history-search' ? 'input' : 'change', event => {
        session[key] = event.target.value;
        session.historyPage = 1;
        renderResults();
      });
    }
    reset.addEventListener('click', () => {
      for (const [id, key] of Object.entries(fields)) {
        session[key] = id === 'history-search' ? '' : 'all';
        dom.byId(id).value = session[key];
      }
      session.historyPage = 1;
      customSelects.refresh(viewRoot);
      renderResults();
      dom.byId('history-search').focus();
    });
    results.addEventListener('click', event => {
      const page = event.target.closest('[data-history-page]');
      if (page) {
        session.historyPage = Number(page.dataset.historyPage);
        renderResults();
        results.querySelector('.activity-feed-head h3')?.focus({preventScroll: true});
        return;
      }
      const button = event.target.closest('.inspect-history-result');
      if (!button) return;
      const entry = (session.data.history || []).find(item => item.id === button.dataset.executionEvent);
      if (entry) inspectExecution(entry);
    });
    dom.byId('export-history').addEventListener('click', exportHistory);
    renderResults();
  }

  async function exportHistory(event) {
    const button = event.currentTarget;
    button.disabled = true;
    try {
      if (!api()?.export_history_csv) throw new Error('A ponte com o agente Windows não está disponível.');
      const result = await api().export_history_csv();
      if (!result.ok) throw new Error(result.error || 'Não foi possível exportar.');
      await loadState();
      showToast('Histórico exportado', `Arquivo salvo em ${result.path}`, false);
    } catch (error) {
      showToast('Não foi possível exportar', String(error.message || error), true);
    } finally {
      button.disabled = false;
    }
  }

  function formatHistoryTime(value) {
    return historyPresenter.time(value);
  }

  function isFailureResult(value) {
    return workflowRules.hasFailure(value);
  }

  function bindSettingsAdministration() {
    document.getElementById('run-diagnostic')?.addEventListener('click', runDetailedDiagnostic);
    document.getElementById('copy-operational-summary')?.addEventListener('click', copyOperationalSummary);
    document.getElementById('create-support-package')?.addEventListener('click', createSupportPackage);
    bindBackupActions(document.getElementById('settings-backup-list'));
    dom.byId('settings-checkpoints').addEventListener('click', event => {
      const button = event.target.closest('button');
      if (button?.id === 'resume-checkpoint') resumeCheckpoint(button.dataset.executionId);
      if (button?.id === 'dismiss-checkpoint') dismissCheckpoints([button.dataset.executionId]);
      if (button?.id === 'dismiss-all-checkpoints') dismissCheckpoints(session.data.application.pending_checkpoint_ids);
    });
    document.getElementById('check-release')?.addEventListener('click', checkRelease);
    document.getElementById('save-release-preferences')?.addEventListener('click', saveReleasePreferences);
    document.getElementById('prepare-release')?.addEventListener('click', prepareRelease);
    document.getElementById('rollback-release')?.addEventListener('click', prepareRollback);
    document.getElementById('activate-release')?.addEventListener('click', event => activateRelease(event.currentTarget.dataset.version));
  }

  function bindBackupActions(panel) {
    panel?.querySelector('#create-catalog-backup')?.addEventListener('click', createCatalogBackup);
    panel?.querySelectorAll('.restore-backup').forEach(button => button.addEventListener('click', () => restoreCatalogBackup(button.dataset.name)));
  }

  async function refreshSettingsBackups() {
    const backups = await api().get_local_backups();
    if (!Array.isArray(backups)) throw new Error('Não foi possível consultar os backups locais.');
    session.data.application.backups = backups;
    const panel = document.getElementById('settings-backup-list');
    if (!panel) return;
    panel.innerHTML = settingsAdministrationPresenter.backups(backups, formatHistoryTime, formatFileSize);
    bindBackupActions(panel);
  }

  async function refreshMonitoringReports() {
    const state = await bridge.getState();
    if (!state?.application?.monitoring || !Array.isArray(state.application.reports)) {
      throw new Error('Não foi possível atualizar o Monitoramento.');
    }
    const {monitoring, reports, scheduling} = state.application;
    Object.assign(session.data.application, {monitoring, reports, scheduling});
    const metrics = document.getElementById('settings-monitoring-metrics');
    const reportList = document.getElementById('settings-monitoring-reports');
    if (metrics) metrics.innerHTML = monitoringPresenter.render(monitoring);
    if (reportList) reportList.innerHTML = settingsAdministrationPresenter.reports(
      reports, session.data.companies, actionLabel, formatHistoryTime
    );
  }

  function renderSettings() {
    const draft = session.settingsDirty && document.getElementById('setting-startup-company') ? readSettingsForm() : null;
    const settings = draft || session.data.settings || fallbackState.settings;
    const application = session.data.application || {};
    const health = application.health || {ready: false, companies: {}};
    const security = application.security || {ready: false, identity: {}};
    const companyHealth = Object.entries(health.companies || {});
    const readyCompanies = companyHealth.filter(([, item]) => item.ready).length;
    const configuredCompanies = Object.keys(session.data.companies || {}).length;
    session.settingsDirty = Boolean(draft);
    viewRoot.innerHTML = `
      <section class="operations-view settings-view" aria-labelledby="settings-title">
        <header class="operations-heading">
          <div><h2 id="settings-title">Configurações</h2><p>Preferências, diagnóstico e manutenção do Santri Exportações.</p></div>
        </header>
        <div class="settings-layout">
          <nav class="card settings-navigation" aria-label="Ir para uma seção">
            <span class="settings-navigation-title">Nesta página</span>
            <a class="settings-navigation-item" href="#settings-module-general" data-settings-section="general"><span class="settings-nav-index" aria-hidden="true">01</span><span class="settings-nav-copy"><strong>Preferências</strong><small>Inicialização e avisos</small></span></a>
            <a class="settings-navigation-item" href="#settings-module-environment" data-settings-section="environment"><span class="settings-nav-index" aria-hidden="true">02</span><span class="settings-nav-copy"><strong>Ambiente</strong><small>Atalhos e destinos</small></span></a>
            <a class="settings-navigation-item" href="#settings-module-monitoring" data-settings-section="monitoring"><span class="settings-nav-index" aria-hidden="true">03</span><span class="settings-nav-copy"><strong>Monitoramento</strong><small>Relatórios e retomadas</small></span></a>
            <a class="settings-navigation-item" href="#settings-module-files" data-settings-section="files"><span class="settings-nav-index" aria-hidden="true">04</span><span class="settings-nav-copy"><strong>Arquivos e retenção</strong><small>Prazos e recuperação</small></span></a>
            <a class="settings-navigation-item" href="#settings-module-cleanup" data-settings-section="cleanup"><span class="settings-nav-index" aria-hidden="true">05</span><span class="settings-nav-copy"><strong>Limpeza local</strong><small>Backups, capturas e logs</small></span></a>
            <a class="settings-navigation-item" href="#settings-module-security" data-settings-section="security"><span class="settings-nav-index" aria-hidden="true">06</span><span class="settings-nav-copy"><strong>Segurança</strong><small>Integridade e auditoria</small></span></a>
            <a class="settings-navigation-item" href="#settings-module-versions" data-settings-section="versions"><span class="settings-nav-index" aria-hidden="true">07</span><span class="settings-nav-copy"><strong>Versões</strong><small>Atualizações e notas</small></span></a>
          </nav>
          <div class="settings-content">
            <section class="settings-module" id="settings-module-general" data-settings-module="general" aria-labelledby="settings-title-general">
              <header class="settings-module-heading preferences-heading">
                <div><h3 id="settings-title-general" tabindex="-1">Preferências</h3><p>Aparência, inicialização e notificações do aplicativo.</p></div>
                <button class="theme-switch ${settings.theme === 'dark' ? 'is-dark' : ''}" id="setting-theme-toggle" type="button" aria-label="Tema escuro" aria-pressed="${settings.theme === 'dark'}">
                  <span class="theme-label-light ${settings.theme !== 'dark' ? 'theme-label-active' : ''}">Claro</span>
                  <span class="theme-switch-track" aria-hidden="true"><span class="theme-switch-knob"></span></span>
                  <span class="theme-label-dark ${settings.theme === 'dark' ? 'theme-label-active' : ''}">Escuro</span>
                </button>
              </header>
              <section class="card settings-card" id="settings-startup">
                <div class="settings-section-head section-copy-head"><div><h3>Inicialização e execução</h3><p>Comportamento do painel e limites das etapas automatizadas.</p></div></div>
                <div class="settings-grid">
                  <label class="form-label">Empresa exibida ao abrir
                    <select id="setting-startup-company" class="form-select">
                      <option value="sol" ${settings.startup_company === 'sol' ? 'selected' : ''}>SOL ATACADISTA</option>
                      <option value="horus" ${settings.startup_company === 'horus' ? 'selected' : ''}>HORUS DISTRIBUIDORA</option>
                    </select>
                  </label>
                  <label class="form-label">Tempo limite por etapa (minutos)
                    <input id="setting-timeout" class="form-control" type="number" min="1" max="60" value="${escapeHtml(settings.timeout_minutes)}">
                  </label>
                </div>
                <div class="setting-toggle">
                  <span><strong>Iniciar com o Windows</strong><small class="text-muted">Mantém o agente disponível para executar os horários configurados.</small></span>
                  <label class="settings-toggle-control"><input id="setting-start-with-windows" aria-label="Iniciar com o Windows" type="checkbox" ${settings.start_with_windows !== false ? 'checked' : ''}><span aria-hidden="true"></span></label>
                </div>
                <div class="settings-information">A automação visual requer o computador ligado e a sessão do Windows aberta e desbloqueada.</div>
              </section>
              <section class="card settings-card" id="settings-notifications">
                <div class="settings-section-head section-copy-head"><div><h3>Registros e notificações</h3><p>Visibilidade operacional durante e depois das execuções.</p></div></div>
                <div class="setting-toggle">
                  <span><strong>Exibir log detalhado durante a execução</strong><small class="text-muted">O histórico corporativo permanece ativo; esta opção controla somente o painel de progresso.</small></span>
                  <label class="settings-toggle-control"><input id="setting-log" aria-label="Exibir log detalhado durante a execução" type="checkbox" ${settings.keep_activity_log ? 'checked' : ''}><span aria-hidden="true"></span></label>
                </div>
                <div class="setting-toggle">
                  <span><strong>Exibir confirmação ao concluir</strong><small class="text-muted">Mostra uma notificação quando todos os arquivos forem finalizados.</small></span>
                  <label class="settings-toggle-control"><input id="setting-notification" aria-label="Enviar notificação ao concluir" type="checkbox" ${settings.show_success_notification ? 'checked' : ''}><span aria-hidden="true"></span></label>
                </div>
              </section>
            </section>

            <section class="settings-module" id="settings-module-environment" data-settings-module="environment" aria-labelledby="settings-title-environment">
              <header class="settings-module-heading"><h3 id="settings-title-environment" tabindex="-1">Ambiente</h3><p>Disponibilidade dos componentes e das empresas.</p></header>
              <div class="settings-overview">
                <div><span>Ambiente local</span><strong>${health.ready ? 'Operacional' : 'Requer atenção'}</strong></div>
                <div><span>Empresas prontas</span><strong>${readyCompanies} de ${configuredCompanies}</strong></div>
              </div>
              <section class="card settings-card" id="settings-environment">
                <div class="settings-section-head section-copy-head">
                  <div><h3>Diagnóstico operacional</h3><p>Atalhos, destinos implementados e acesso ao ambiente local.</p></div>
                  <span class="health-badge ${health.ready ? 'ok' : 'warn'}">${health.ready ? 'Pronto' : 'Atenção'}</span>
                </div>
                <div class="settings-company-grid">
                  ${companyHealth.map(([key, item]) => {
                    const destinations = item.destinations || [];
                    const availableDestinations = destinations.filter(destination => destination.available === true).length;
                    const isSol = key === 'sol';
                    return `<article class="settings-company-status ${isSol ? 'sol' : 'horus'}">
                      <div class="settings-company-brand"><img src="./assets/logo-${isSol ? 'sol.webp' : 'horus.png'}" alt="${isSol ? 'SOL ATACADISTA' : 'HORUS DISTRIBUIDORA'}"><span class="history-status ${item.ready ? 'success' : 'error'}">${item.ready ? 'Disponível' : 'Verificar'}</span></div>
                      <div class="settings-company-metrics"><span><small>Atalho Santri</small><strong>${item.shortcut === true ? 'Localizado' : item.shortcut === null ? 'Tempo excedido' : 'Não encontrado'}</strong></span><span><small>Destinos</small><strong>${availableDestinations}/${destinations.length}</strong></span></div>
                      ${item.ready ? '' : `<ul class="settings-company-issues">
                        ${item.shortcut !== true ? `<li>Atalho não confirmado${item.shortcut_path ? `: <code>${escapeHtml(item.shortcut_path)}</code>` : ''}.</li>` : ''}
                        ${destinations.filter(destination => destination.available !== true).map(destination => `<li><strong>${escapeHtml(destination.name)}</strong>: ${destination.available === null ? 'acesso não confirmado' : 'destino não encontrado'}${destination.path ? `<br><code>${escapeHtml(destination.path)}</code>` : ''}</li>`).join('')}
                      </ul>`}
                    </article>`;
                  }).join('')}
                </div>
                <div class="settings-admin-actions">
                  <button class="btn" id="run-diagnostic" type="button">Verificar ambiente</button>
                  <button class="btn" id="copy-operational-summary" type="button">Copiar resumo técnico</button>
                  <button class="btn" id="create-support-package" type="button">Gerar pacote de suporte</button>
                </div>
                <div class="diagnostic-list">
                  ${settingsAdministrationPresenter.diagnostic(session.latestDiagnostic)}
                </div>
              </section>
            </section>

            <section class="settings-module" id="settings-module-monitoring" data-settings-module="monitoring" aria-labelledby="settings-title-monitoring">
              <header class="settings-module-heading"><h3 id="settings-title-monitoring" tabindex="-1">Monitoramento</h3><p>Execuções recentes, relatórios técnicos e retomadas.</p></header>
              <section class="settings-admin-panel" id="settings-monitoring">
                <div class="settings-admin-panel" id="settings-monitoring-metrics">${monitoringPresenter.render(application.monitoring || {})}</div>
                <div id="settings-checkpoints">${renderCheckpointCard(application)}</div>
                <div id="settings-monitoring-reports">${settingsAdministrationPresenter.reports(application.reports || [], session.data.companies, actionLabel, formatHistoryTime)}</div>
              </section>
            </section>

            <section class="settings-module" id="settings-module-files" data-settings-module="files" aria-labelledby="settings-title-files">
              <header class="settings-module-heading"><h3 id="settings-title-files" tabindex="-1">Arquivos e retenção</h3><p>Destino temporário, prazos e recuperação do catálogo.</p></header>
              <section class="card settings-card" id="settings-files">
                <div class="settings-section-head section-copy-head"><div><h3>Arquivos temporários</h3><p>Preparação dos arquivos antes do redirecionamento definitivo.</p></div></div>
                <div class="settings-grid">
                  <label class="form-label">Pasta local de exportação
                    <input id="setting-downloads" class="form-control" value="${escapeHtml(settings.downloads_folder)}">
                  </label>
                  <label class="form-label">Quando o arquivo já existir
                    <select id="setting-file-policy" class="form-select">
                      <option value="block" ${settings.existing_file_policy === 'block' ? 'selected' : ''}>Bloquear e solicitar conferência</option>
                      <option value="replace" ${settings.existing_file_policy === 'replace' ? 'selected' : ''}>Apagar o arquivo anterior e salvar</option>
                    </select>
                  </label>
                </div>
              </section>
              <section class="card settings-card" id="settings-retention">
                <div class="settings-section-head section-copy-head"><div><h3>Retenção e recuperação</h3><p>Prazos de conservação, backups e restauração do catálogo.</p></div></div>
                <div class="settings-grid settings-retention-grid">
                  <label class="form-label">Retenção do histórico (dias)
                    <input id="setting-history-retention" class="form-control" type="number" min="30" max="730" value="${escapeHtml(settings.history_retention_days || 365)}">
                  </label>
                  <label class="form-label">Retenção de relatórios e evidências (dias)
                    <input id="setting-artifact-retention" class="form-control" type="number" min="15" max="365" value="${escapeHtml(settings.artifact_retention_days || 90)}">
                  </label>
                </div>
                <div class="settings-information">A retenção automática usa os prazos salvos. A remoção imediata e seletiva fica em Limpeza local.</div>
                <div id="settings-backup-list">${settingsAdministrationPresenter.backups(application.backups || [], formatHistoryTime, formatFileSize)}</div>
              </section>
            </section>

            <section class="settings-module" id="settings-module-cleanup" data-settings-module="cleanup" aria-labelledby="settings-title-cleanup">
              <header class="settings-module-heading"><h3 id="settings-title-cleanup" tabindex="-1">Limpeza local</h3><p>Gerencie o espaço ocupado pelos arquivos técnicos deste computador.</p></header>
              ${LocalCleanupPanel.markup()}
            </section>

            <section class="settings-module" id="settings-module-security" data-settings-module="security" aria-labelledby="settings-title-security">
              <header class="settings-module-heading"><h3 id="settings-title-security" tabindex="-1">Segurança</h3><p>Status dos controles corporativos.</p></header>
              <section class="card settings-card" id="settings-security">
                <div class="settings-section-head section-copy-head"><div><h3>Segurança corporativa</h3><p>Integridade das configurações, da auditoria e do pacote instalado.</p></div><span class="health-badge ${security.ready ? 'ok' : 'warn'}">${security.ready ? 'Verificada' : 'Atenção'}</span></div>
                <div class="security-control-grid">
                  <article><small>Configurações</small><strong>${security.configuration_integrity === 'verified' ? 'Integridade verificada' : 'Aguardando validação'}</strong><span>HMAC-SHA256 com chave protegida pelo Windows</span></article>
                  <article><small>Trilha de auditoria</small><strong>${security.audit_integrity === 'verified' ? 'Cadeia íntegra' : 'Falha detectada'}</strong><span>Eventos encadeados contra alteração retroativa</span></article>
                  <article><small>Armazenamento local</small><strong>${security.local_storage === 'restricted_acl' ? 'Acesso restrito' : 'Permissões padrão'}</strong><span>Usuário atual, SYSTEM e Administradores autorizados</span></article>
                  <article><small>Atualizadores</small><strong>${security.update_policy === 'restricted_path_and_name' ? 'Execução restrita' : 'Política não verificada'}</strong><span>Caminho e nomes autorizados, sem desvio de política</span></article>
                  <article><small>Identidade Windows</small><strong>${escapeHtml(security.identity?.domain ? security.identity.domain + '\\' + security.identity.user : security.identity?.user || 'Não identificada')}</strong><span>${escapeHtml(security.identity?.computer || '')} · ${security.elevated ? 'Processo elevado' : 'Privilégio padrão'}</span></article>
                  <article><small>Release instalada</small><strong>${security.release?.mode === 'development' ? 'Ambiente de desenvolvimento' : security.release?.manifest_status === 'missing' ? 'Compilação local' : security.release?.signed ? 'Assinatura verificada' : 'Release sem assinatura'}</strong><span>${security.release?.manifest_status === 'missing' ? 'Manifesto ausente. Assinatura corporativa ainda não exigida.' : security.release?.manifest_status === 'mismatch' ? 'O hash do executável não confere com o manifesto.' : security.release?.manifest_status === 'invalid' ? 'Manifesto presente, mas não pôde ser verificado.' : security.release?.verified ? 'Verificação concluída' : 'Verificação indisponível'}</span></article>
                </div>
                <div class="settings-information">Estes controles são permanentes e não podem ser desativados pela interface do aplicativo.</div>
              </section>
            </section>

            <section class="settings-module" id="settings-module-versions" data-settings-module="versions" aria-labelledby="settings-title-versions">
              <header class="settings-module-heading"><h3 id="settings-title-versions" tabindex="-1">Versões</h3><p>Distribuição e notas do aplicativo.</p></header>
              <section class="settings-admin-panel" id="settings-versions">
                ${releasePresenter.render(application.release || {}, releaseCheck, true)}
              </section>
            </section>
          </div>
        </div>
        <div class="settings-actions" id="settings-save-bar" hidden>
          <span class="settings-save-state is-dirty" id="settings-save-state" role="status"><span></span>Alterações não salvas</span>
          <button class="btn" id="cancel-settings" type="button">Descartar alterações</button>
          <button class="btn btn-primary" id="save-settings" type="button">Salvar configurações</button>
        </div>
      </section>`;

    const saveBar = dom.byId('settings-save-bar');
    saveBar.hidden = !session.settingsDirty;
    const markSettingsDirty = () => {
      session.settingsDirty = true;
      saveBar.hidden = false;
    };
    const themeToggle = dom.byId('setting-theme-toggle');
    themeToggle.addEventListener('click', () => {
      const dark = document.documentElement.dataset.theme !== 'dark';
      applyAppearance({theme: dark ? 'dark' : 'light'});
      markSettingsDirty();
      themeToggle.classList.toggle('is-dark', dark);
      themeToggle.setAttribute('aria-pressed', String(dark));
      themeToggle.querySelector('.theme-label-light').classList.toggle('theme-label-active', !dark);
      themeToggle.querySelector('.theme-label-dark').classList.toggle('theme-label-active', dark);
    });
    viewRoot.querySelectorAll('.settings-view [id^="setting-"]').forEach(control => {
      control.addEventListener('input', markSettingsDirty);
      control.addEventListener('change', markSettingsDirty);
    });
    viewRoot.querySelector('.settings-navigation').addEventListener('click', event => {
      const link = event.target.closest('[data-settings-section]');
      if (!link) return;
      event.preventDefault();
      jumpToSettingsSection(link.dataset.settingsSection, true);
    });
    bindSettingsAdministration();
    const cleanup = new LocalCleanupPanel(dom.byId('local-cleanup'), {
      clean: (token = '', categories = null) => {
        if (!api()?.clean_local_storage) throw new Error('O agente Windows está indisponível.');
        return api().clean_local_storage(token, categories);
      },
      review: requestConfirmation,
      size: formatFileSize,
      onCleanup: categories => Promise.all([
        categories.includes('backups') ? refreshSettingsBackups() : null,
        categories.includes('reports') ? refreshMonitoringReports() : null
      ])
    });
    cleanup.scan();
    dom.byId('cancel-settings').addEventListener('click', () => {
      applyAppearance(session.data.settings);
      session.settingsDirty = false;
      renderSettings();
    });
    dom.byId('save-settings').addEventListener('click', async event => {
      const button = event.currentTarget;
      button.disabled = true;
      try { await saveSettings(); }
      finally { button.disabled = false; }
    });
    if (settingsSection !== 'general') jumpToSettingsSection(settingsSection);
    else updateSettingsLocation();
  }

  function markSettingsLocation(section) {
    settingsSection = section;
    for (const link of viewRoot.querySelectorAll('[data-settings-section]')) {
      const active = link.dataset.settingsSection === section;
      link.classList.toggle('is-active', active);
      if (active) link.setAttribute('aria-current', 'location');
      else link.removeAttribute('aria-current');
    }
  }

  function jumpToSettingsSection(section, fromNavigation = false) {
    const target = document.getElementById(`settings-module-${section}`);
    if (!target) return;
    markSettingsLocation(section);
    target.scrollIntoView({block: 'start', behavior: fromNavigation && !matchMedia('(prefers-reduced-motion: reduce)').matches ? 'smooth' : 'auto'});
    if (fromNavigation) target.querySelector('.settings-module-heading h3').focus({preventScroll: true});
  }

  function updateSettingsLocation() {
    if (session.activePage !== 'settings') return;
    const modules = [...viewRoot.querySelectorAll('[data-settings-module]')];
    if (!modules.length) return;
    const active = modules.filter(panel => panel.getBoundingClientRect().top <= 84).at(-1) || modules[0];
    markSettingsLocation(active.dataset.settingsModule);
  }

  function renderReliability() {
    const application = session.data.application || {};
    viewRoot.innerHTML = notificationPresenter.render(application, notificationFilter, notificationBusy, notificationLimit);
    document.getElementById('mark-notifications-read').addEventListener('click', markNotificationsRead);
    document.getElementById('clear-notifications').addEventListener('click', clearNotifications);
    viewRoot.querySelectorAll('.notification-filter').forEach(button => button.addEventListener('click', () => {
      notificationFilter = button.dataset.filter;
      notificationLimit = 30;
      renderReliability();
      viewRoot.querySelector('.notification-filter[aria-pressed="true"]')?.focus();
    }));
    document.getElementById('show-more-notifications')?.addEventListener('click', () => {
      const previousCount = viewRoot.querySelectorAll('.inbox-record').length;
      notificationLimit += 30;
      renderReliability();
      viewRoot.querySelectorAll('.notification-context')[previousCount]?.focus();
    });
    viewRoot.querySelectorAll('.notification-context').forEach(button => button.addEventListener('click', () => openNotificationContext(button.dataset.page, button.dataset.section)));
  }

  function openNotificationContext(page, section) {
    if (page === 'settings') settingsSection = section || 'general';
    session.activePage = page;
    render();
  }

  function actionLabel(action) {
    return ({all: 'Fluxo completo', export: 'Exportação', redirect: 'Redirecionamento', update: 'Atualização da base'})[action] || action;
  }

  function formatFileSize(value) {
    let amount = Math.max(0, Number(value) || 0);
    const units = ['B', 'KB', 'MB', 'GB', 'TB'];
    let unit = 0;
    while (amount >= 1024 && unit < units.length - 1) {
      amount /= 1024;
      unit += 1;
    }
    return `${amount.toLocaleString('pt-BR', {maximumFractionDigits: unit ? 1 : 0})} ${units[unit]}`;
  }

  async function runDetailedDiagnostic() {
    try {
      if (!api()?.run_diagnostics) throw new Error('O agente Windows não disponibilizou o diagnóstico.');
      showToast('Diagnóstico iniciado', 'Verificando todos os componentes do ambiente...', false);
      const result = await api().run_diagnostics();
      if (!result.ok) throw new Error(result.error || 'Não foi possível diagnosticar.');
      session.latestDiagnostic = result.diagnostic;
      await loadState();
      session.activePage = 'settings';
      settingsSection = 'environment';
      render();
      showToast(result.diagnostic.ready ? 'Ambiente pronto' : 'Diagnóstico concluído', result.diagnostic.ready ? 'Todos os componentes obrigatórios estão disponíveis.' : `${result.diagnostic.failed} item(ns) requerem atenção.`, !result.diagnostic.ready);
    } catch (error) {
      showToast('Falha no diagnóstico', String(error.message || error), true);
    }
  }

  function renderSchedule() {
    viewRoot.innerHTML = schedulePresenter.render(session.data.application?.scheduling || {});
  }

  function renderPlatform() {
    const platform = session.data.application?.platform || {};
    viewRoot.innerHTML = platformPresenter.render(platform, session.data.companies, platformSimulation);
    document.getElementById('platform-queue-toggle').addEventListener('click', toggleExecutionQueue);
    document.querySelectorAll('.platform-simulate').forEach(button => button.addEventListener('click', simulatePlatformWorkflow));
    document.querySelectorAll('.platform-enqueue').forEach(button => button.addEventListener('click', enqueuePlatformWorkflow));
    document.querySelectorAll('.platform-cancel').forEach(button => button.addEventListener('click', cancelPlatformJob));
    document.querySelectorAll('.platform-remove').forEach(button => button.addEventListener('click', removePlatformJob));
  }

  async function simulatePlatformWorkflow(event) {
    try {
      const {company, workflow} = event.currentTarget.dataset;
      platformSimulation = await api().simulate_workflow(company, workflow, 'all');
      renderPlatform();
      showToast(platformSimulation.ready ? 'Simulação aprovada' : 'Simulação bloqueada', platformSimulation.message, !platformSimulation.ready);
    } catch (error) {
      showToast('Falha na simulação', String(error.message || error), true);
    }
  }

  async function enqueuePlatformWorkflow(event) {
    const {company, workflow} = event.currentTarget.dataset;
    const confirmed = await requestConfirmation({title: 'Adicionar à fila operacional?', message: 'A simulação preventiva será executada antes do enfileiramento. O fluxo completo iniciará quando o agente estiver livre.', confirmLabel: 'Adicionar à fila'});
    if (!confirmed) return;
    try {
      const result = await api().enqueue_workflows(company, [workflow], 'all');
      if (!result.ok) return showToast('Fila bloqueada', result.error, true);
      await loadState();
      session.activePage = 'platform';
      render();
      showToast('Fluxo enfileirado', 'A execução foi adicionada à fila persistente.', false);
    } catch (error) {
      showToast('Falha ao enfileirar', String(error.message || error), true);
    }
  }

  async function toggleExecutionQueue() {
    try {
      const paused = Boolean(session.data.application?.platform?.queue?.paused);
      if (paused) await api().resume_execution_queue();
      else await api().pause_execution_queue();
      await loadState();
      session.activePage = 'platform';
      render();
      showToast(paused ? 'Fila retomada' : 'Fila pausada', paused ? 'Novos itens podem ser processados.' : 'O item atual termina no ponto seguro; novos itens aguardarão.', false);
    } catch (error) {
      showToast('Falha ao alterar fila', String(error.message || error), true);
    }
  }

  async function cancelPlatformJob(event) {
    const jobId = event.currentTarget.dataset.job;
    const confirmed = await requestConfirmation({title: 'Cancelar item da fila?', message: 'Itens aguardando serão cancelados imediatamente. Uma execução ativa será interrompida no próximo ponto seguro entre etapas.', confirmLabel: 'Cancelar item', tone: 'danger'});
    if (!confirmed) return;
    try {
      await api().cancel_queue_item(jobId);
      await loadState();
      session.activePage = 'platform';
      render();
    } catch (error) {
      showToast('Falha ao cancelar', String(error.message || error), true);
    }
  }

  async function removePlatformJob(event) {
    const jobId = event.currentTarget.dataset.job;
    const confirmed = await requestConfirmation({title: 'Remover item da fila?', message: 'O item será retirado da fila persistente. O histórico de auditoria da remoção continuará disponível.', confirmLabel: 'Remover item', tone: 'danger'});
    if (!confirmed) return;
    try {
      await api().remove_queue_item(jobId);
      await loadState();
      session.activePage = 'platform';
      render();
      showToast('Item removido', 'O registro foi retirado da fila persistente.', false);
    } catch (error) {
      showToast('Falha ao remover', String(error.message || error), true);
    }
  }

  async function checkRelease() {
    const button = document.getElementById('check-release');
    try {
      if (!api()?.check_for_updates) throw new Error('O agente Windows não disponibilizou a consulta de atualizações.');
      button.disabled = true;
      button.textContent = 'Consultando...';
      showToast('Consultando versões', 'Acessando o repositório oficial...', false);
      releaseCheck = await api().check_for_updates(document.getElementById('release-channel').value);
      renderSettings();
    } catch (error) {
      releaseCheck = {ok: false, error: String(error.message || error)};
      renderSettings();
      showToast('Consulta indisponível', String(error.message || error), true);
    }
  }

  async function saveReleasePreferences() {
    const environment = document.getElementById('release-environment').value;
    const confirmed = await requestConfirmation({title: 'Salvar política de distribuição?', message: environment === 'homologation' ? 'O catálogo de homologação é isolado da produção e será carregado na próxima inicialização.' : 'O catálogo de produção será carregado na próxima inicialização.', confirmLabel: 'Salvar política'});
    if (!confirmed) return;
    const result = await api().save_release_preferences({environment, channel: document.getElementById('release-channel').value, automatic_check: document.getElementById('release-auto-check').checked});
    await loadState();
    session.activePage = 'settings';
    settingsSection = 'versions';
    render();
    showToast('Política salva', result.restart_required ? 'Reinicie o aplicativo para trocar o ambiente ativo.' : 'Preferências atualizadas.', false);
  }

  async function prepareRelease() {
    if (!releaseCheck?.available) return;
    const confirmed = await requestConfirmation({title: `Preparar versão ${releaseCheck.latest_version}?`, message: 'O catálogo atual será copiado antes do download. O executável só será aceito se corresponder ao SHA-256 do manifesto oficial.', confirmLabel: 'Fazer backup e preparar'});
    if (!confirmed) return;
    const result = await api().prepare_update(releaseCheck);
    if (!result.ok) return showToast('Atualização bloqueada', result.error, true);
    await loadState();
    session.activePage = 'settings';
    settingsSection = 'versions';
    render();
    showToast('Release preparada', `Versão ${result.version} verificada. A ativação exige reinicialização controlada.`, false);
  }

  async function prepareRollback() {
    const confirmed = await requestConfirmation({title: 'Preparar reversão?', message: 'O aplicativo localizará a release anterior verificada e o backup associado. Nenhum arquivo será substituído durante esta etapa.', confirmLabel: 'Preparar reversão', tone: 'danger'});
    if (!confirmed) return;
    const result = await api().rollback_release();
    showToast(result.ok ? 'Reversão disponível' : 'Reversão indisponível', result.ok ? `Versão ${result.version} pronta para ativação após reiniciar.` : result.error, !result.ok);
  }

  async function activateRelease(version) {
    const confirmed = await requestConfirmation({title: `Ativar versão ${version}?`, message: 'O atalho corporativo passará a iniciar esta release verificada. Reinicie o aplicativo para concluir a troca.', confirmLabel: 'Ativar release'});
    if (!confirmed) return;
    const result = await api().activate_release(version);
    showToast(result.ok ? 'Release ativada' : 'Ativação bloqueada', result.ok ? 'Feche e abra o aplicativo pelo atalho para concluir.' : result.error, !result.ok);
  }

  async function copyOperationalSummary() {
    try {
      if (!api()?.copy_operational_summary) throw new Error('O agente Windows não disponibilizou o resumo operacional.');
      const result = await api().copy_operational_summary();
      if (!result.ok) throw new Error(result.error || 'Não foi possível copiar o resumo.');
      showToast('Resumo copiado', 'O diagnóstico operacional está pronto para ser enviado ao suporte.', false);
    } catch (error) {
      showToast('Falha ao copiar', String(error.message || error), true);
    }
  }

  async function createSupportPackage() {
    try {
      const result = await api().create_support_package();
      if (!result.ok) throw new Error(result.error || 'Não foi possível gerar o pacote.');
      await loadState();
      session.activePage = 'settings';
      settingsSection = 'environment';
      render();
      showToast('Pacote de suporte criado', result.path, false);
    } catch (error) {
      showToast('Não foi possível gerar o pacote', String(error.message || error), true);
    }
  }

  async function markNotificationsRead() {
    await changeNotifications('mark_notifications_read');
  }

  async function clearNotifications() {
    const confirmed = await requestConfirmation({title: 'Limpar notificações?', message: 'Os relatórios e o histórico permanecerão armazenados.', confirmLabel: 'Limpar', tone: 'danger'});
    if (!confirmed) return;
    await changeNotifications('clear_notifications');
  }

  async function changeNotifications(method) {
    if (notificationBusy) return;
    notificationBusy = true;
    renderReliability();
    try {
      if (!api()?.[method]) throw new Error('O agente Windows está indisponível.');
      const result = await api()[method]();
      if (!result?.ok) throw new Error(result?.error || 'A alteração não foi confirmada.');
      session.data.application = {
        ...session.data.application,
        notifications: result.notifications,
        unread_notifications: result.unread_notifications
      };
      updateTopbarStatus();
      const cleared = method === 'clear_notifications';
      showToast(cleared ? 'Notificações limpas' : 'Leitura registrada',
        `${cleared ? result.removed : result.changed} notificação(ões) atualizada(s).`);
    } catch (error) {
      showToast('Não foi possível atualizar as notificações', String(error.message || error), true);
    } finally {
      notificationBusy = false;
      if (session.activePage === 'reliability') renderReliability();
    }
  }

  async function createCatalogBackup() {
    try {
      const result = await api().create_catalog_backup();
      if (!result.ok) throw new Error(result.error || 'Falha ao criar backup.');
      await loadState();
      session.activePage = 'settings';
      settingsSection = 'files';
      render();
      showToast('Backup criado', 'As configurações atuais foram protegidas.', false);
    } catch (error) {
      showToast('Falha no backup', String(error.message || error), true);
    }
  }

  async function restoreCatalogBackup(name) {
    const confirmed = await requestConfirmation({title: 'Restaurar configurações?', message: 'As configurações atuais serão protegidas em um novo backup antes da restauração.', context: name, confirmLabel: 'Restaurar', tone: 'danger'});
    if (!confirmed) return;
    try {
      const result = await api().restore_catalog_backup(name);
      if (!result.ok) throw new Error(result.error || 'Falha ao restaurar backup.');
      await loadState();
      session.activePage = 'settings';
      settingsSection = 'files';
      render();
      showToast('Backup restaurado', 'As configurações foram recuperadas com sucesso.', false);
    } catch (error) {
      showToast('Falha na restauração', String(error.message || error), true);
    }
  }

  async function resumeCheckpoint(executionId) {
    if (session.busy) return;
    session.busy = true;
    progressLog.textContent = '';
    progressTitle.textContent = 'Retomando execução interrompida';
    progressDetail.textContent = 'Carregando o último checkpoint seguro...';
    setProgress(8);
    progressCard.classList.add('visible');
    try {
      const result = await api().resume_execution(executionId);
      if (!result.ok) throw new Error(result.error || 'Não foi possível retomar.');
      setProgress(100);
      progressTitle.textContent = 'Execução retomada e concluída';
      progressDetail.textContent = result.message;
      showToast('Retomada concluída', result.message, false);
    } catch (error) {
      progressTitle.textContent = 'A retomada encontrou um problema';
      progressDetail.textContent = String(error.message || error);
      showToast('Não foi possível retomar', String(error.message || error), true);
    } finally {
      session.busy = false;
      await loadState();
      session.activePage = 'settings';
      settingsSection = 'monitoring';
      render();
    }
  }

  function renderCheckpointCard(application) {
    const item = application.pending_checkpoint;
    return settingsAdministrationPresenter.checkpoint(item,
      session.data.companies?.[item?.company]?.name || item?.company,
      actionLabel(item?.action), application.pending_checkpoint_ids?.length || 0);
  }

  async function dismissCheckpoints(executionIds) {
    const panel = dom.byId('settings-checkpoints');
    const confirmed = await requestConfirmation({
      title: executionIds.length === 1 ? 'Descartar esta retomada?' : `Descartar as ${executionIds.length} retomadas pendentes?`,
      message: 'As execuções selecionadas não poderão mais ser retomadas. Os relatórios, o histórico e as evidências serão preservados.',
      confirmLabel: 'Descartar', tone: 'danger'
    });
    if (!confirmed) return;
    const buttons = [...panel.querySelectorAll('button:enabled')];
    buttons.forEach(button => { button.disabled = true; });
    try {
      const result = await api().dismiss_checkpoints(executionIds);
      if (!result?.ok) throw new Error(result?.error || 'O descarte não foi confirmado.');
      Object.assign(session.data.application, {
        pending_checkpoint: result.pending_checkpoint,
        pending_checkpoint_ids: result.pending_checkpoint_ids
      });
      if (panel.isConnected) {
        const scrollTop = window.scrollY;
        panel.innerHTML = renderCheckpointCard(session.data.application);
        window.scrollTo({top: scrollTop, behavior: 'instant'});
        panel.querySelector('h3')?.focus({preventScroll: true});
      }
      showToast(result.failed ? 'Descarte incompleto' : 'Retomadas descartadas',
        `${result.removed} retomada(s) descartada(s).${result.failed ? ` ${result.failed} não puderam ser descartadas.` : ''}`, Boolean(result.failed));
    } catch (error) {
      showToast('Não foi possível descartar', String(error.message || error), true);
    } finally {
      buttons.forEach(button => { button.disabled = false; });
    }
  }

  function renderAbout() {
    viewRoot.innerHTML = aboutPresenter.render(session.data.application || {});
    dom.byId('about-release-notes').addEventListener('click', () => openNotificationContext('settings', 'versions'));
    dom.byId('about-diagnostics').addEventListener('click', () => openNotificationContext('settings', 'environment'));
    dom.byId('open-repository').addEventListener('click', async event => {
      const button = event.currentTarget;
      button.disabled = true;
      try {
        if (!api()?.open_repository) throw new Error('O agente Windows está indisponível.');
        const result = await api().open_repository();
        if (!result?.ok) throw new Error('O navegador não confirmou a abertura.');
      } catch (error) {
        showToast('Não foi possível abrir o GitHub', String(error.message || error), true);
      } finally {
        button.disabled = false;
      }
    });
  }

  function showDashboard() {
    session.activePage = 'dashboard';
    render();
  }

  async function confirmSettingsExit() {
    if (session.activePage !== 'settings' || !session.settingsDirty) return true;
    const shouldSave = await requestConfirmation({
      eyebrow: 'Alterações não salvas',
      title: 'Deseja salvar as alterações?',
      message: 'As preferências modificadas serão aplicadas nas próximas inicializações do aplicativo.',
      context: 'Configurações gerais · Tema e preferências do aplicativo',
      confirmLabel: 'Salvar alterações',
      cancelLabel: 'Continuar sem salvar'
    });
    if (shouldSave) return saveSettings();
    applyAppearance(session.data.settings);
    session.settingsDirty = false;
    return true;
  }

  async function confirmEditorExit() {
    if (!editor.classList.contains('open') || !session.editorDirty) return true;
    const shouldSave = await requestConfirmation({
      eyebrow: 'Alterações não salvas',
      title: 'Deseja salvar a exportação?',
      message: 'As modificações feitas nesta configuração serão perdidas se você continuar sem salvar.',
      context: `${session.data.companies[session.activeCompany].name} · ${document.getElementById('report-name').value || 'Nova exportação'}`,
      confirmLabel: 'Salvar alterações',
      cancelLabel: 'Continuar sem salvar'
    });
    if (shouldSave) return saveWorkflowEditor();
    session.editorDirty = false;
    return true;
  }

  async function confirmPendingChanges() {
    if (!await confirmSettingsExit()) return false;
    return confirmEditorExit();
  }

  function readSettingsForm() {
    return {
      startup_company: document.getElementById('setting-startup-company').value,
      timeout_minutes: Number(document.getElementById('setting-timeout').value),
      downloads_folder: document.getElementById('setting-downloads').value,
      existing_file_policy: document.getElementById('setting-file-policy').value,
      keep_activity_log: document.getElementById('setting-log').checked,
      show_success_notification: document.getElementById('setting-notification').checked,
      start_with_windows: document.getElementById('setting-start-with-windows').checked,
      history_retention_days: Number(document.getElementById('setting-history-retention').value),
      artifact_retention_days: Number(document.getElementById('setting-artifact-retention').value),
      theme: document.documentElement.dataset.theme === 'dark' ? 'dark' : 'light'
    };
  }

  async function saveSettings() {
    const payload = readSettingsForm();
    try {
      if (!api()?.save_settings) throw new Error('A ponte com o agente Windows não está disponível.');
      session.data.settings = await api().save_settings(payload);
      applyAppearance(session.data.settings);
      session.settingsDirty = false;
      session.activeCompany = session.data.settings.startup_company;
      showToast('Configurações salvas', 'As preferências gerais foram atualizadas.', false);
      const saveBar = document.getElementById('settings-save-bar');
      if (saveBar) saveBar.hidden = true;
      return true;
    } catch (error) {
      showToast('Não foi possível salvar', String(error.message || error), true);
      return false;
    }
  }

  function workflowRow(item, latest) {
    const streamlit = item.id === 'dashboard_streamlit';
    const optionsId = `workflow-actions-${escapeHtml(item.id)}`;
    const statusClass = latest ? latest.status === 'success' ? 'ok' : 'warn' : '';
    const statusLabel = latest ? ({success:'Concluído', error:'Falha', blocked:'Bloqueado'})[latest.status] : item.implemented ? 'Sem execução registrada' : 'Em configuração';
    const lastReport = latest?.details?.streamlit_report;
    const streamlitBranch = streamlit ? `
      <tr id="streamlit-reports" class="streamlit-branch-row" hidden>
        <td colspan="5">
            <div class="streamlit-branch-list">
              ${streamlitSubreports.map(report => `
                <article class="streamlit-branch-item">
                  <span><strong>${escapeHtml(report.label)}</strong><small>${escapeHtml(report.output)}</small></span>
                  <div class="streamlit-stage-actions">
                    ${[['export','Exportar ODS'], ['update','Converter'], ['redirect','Direcionar'], ['all','Executar tudo']].map(([action,label]) => `<button class="btn btn-small run-streamlit-report ${action === 'all' ? 'btn-primary' : ''}" type="button" data-id="${escapeHtml(item.id)}" data-action="${action}" data-streamlit-report="${escapeHtml(report.folder)}" ${session.busy ? 'disabled' : ''}>${label}</button>`).join('')}
                  </div>
                </article>
              `).join('')}
            </div>
        </td>
      </tr>
    ` : '';
    const individualActions = item.implemented ? `
        <div id="${optionsId}" class="workflow-actions-panel" popover role="group" aria-label="Etapas de ${escapeHtml(item.name)}">
          <button class="btn btn-small run-one" type="button" autofocus data-action="export" data-id="${escapeHtml(item.id)}" ${session.busy ? 'disabled' : ''}>${streamlit ? 'Exportar ODS' : 'Exportar'}</button>
          ${streamlit ? `<button class="btn btn-small run-one" type="button" data-action="update" data-id="${escapeHtml(item.id)}" ${session.busy ? 'disabled' : ''}>Converter</button>` : ''}
          <button class="btn btn-small run-one" type="button" data-action="redirect" data-id="${escapeHtml(item.id)}" ${session.busy ? 'disabled' : ''}>Redirecionar</button>
          ${streamlit ? '' : `<button class="btn btn-small run-one" type="button" data-action="update" data-id="${escapeHtml(item.id)}" ${session.busy ? 'disabled' : ''}>Atualizar base</button>`}
        </div>
    ` : '';
    return `
      <tr>
        <td class="selection-cell"><label class="workflow-selector" title="${item.implemented ? `Incluir ${escapeHtml(item.name)} nas ações em lote` : 'Disponível quando a exportação estiver pronta'}"><input class="workflow-check" type="checkbox" value="${escapeHtml(item.id)}" ${!item.enabled || !item.implemented || session.busy ? 'disabled' : ''} aria-label="Selecionar ${escapeHtml(item.name)}"><span class="workflow-selector-box" aria-hidden="true"></span></label></td>
        <td><span class="report"><strong>${escapeHtml(item.name)}</strong><span class="text-small text-muted">${escapeHtml(item.description)}</span>${normalizeSchedule(item.schedule).enabled ? `<span class="text-small text-muted">${escapeHtml(formatSchedule(item.schedule))}</span>` : ''}</span></td>
        <td class="composition">${streamlit
          ? '<button class="btn btn-ghost btn-small streamlit-toggle" type="button" aria-expanded="false" aria-controls="streamlit-reports">4 exportações</button>'
          : `<span class="text-small">${item.outputs.length} saída(s) obrigatória(s)</span><span class="composition-list">${item.outputs.map(output => `<span class="chip">${escapeHtml(output)}</span>`).join('')}</span>`}</td>
        <td><span class="run-state ${statusClass}">${escapeHtml(lastReport ? `${statusLabel}: ${lastReport}` : statusLabel)}</span>${latest ? `<br><span class="text-small text-muted">${escapeHtml(schedulePresenter.dateTime(latest.timestamp))}</span>` : ''}</td>
        <td><span class="row-actions">
          <button class="btn btn-ghost btn-icon edit-report" type="button" data-id="${escapeHtml(item.id)}" title="Editar exportação" ${session.busy ? 'disabled' : ''}>${icons.pencil}</button>
          ${!item.implemented ? `<button class="btn btn-ghost btn-icon replicate-report" type="button" data-id="${escapeHtml(item.id)}" data-name="${escapeHtml(item.name)}" title="Replicar para ${session.activeCompany === 'sol' ? 'HORUS' : 'SOL'}" ${session.busy ? 'disabled' : ''}>${icons.copy}</button>` : ''}
          ${!item.implemented ? `<button class="btn btn-ghost btn-icon delete-report" type="button" data-id="${escapeHtml(item.id)}" data-name="${escapeHtml(item.name)}" title="Excluir exportação em construção" ${session.busy ? 'disabled' : ''}>${icons.trash}</button>` : ''}
          ${item.implemented ? `
            <button class="btn btn-primary btn-small run-one" type="button" data-action="all" data-id="${escapeHtml(item.id)}" ${session.busy ? 'disabled' : ''}>Executar tudo</button>
            <button class="btn btn-ghost btn-icon workflow-actions-toggle" type="button" popovertarget="${optionsId}" aria-label="Etapas de ${escapeHtml(item.name)}" title="Etapas da exportação" ${session.busy ? 'disabled' : ''}><svg viewBox="0 0 24 24" aria-hidden="true"><circle cx="5" cy="12" r="1"></circle><circle cx="12" cy="12" r="1"></circle><circle cx="19" cy="12" r="1"></circle></svg></button>
          ` : '<span class="draft-status">Em construção</span>'}
        </span>${individualActions}</td>
      </tr>
      ${streamlitBranch}
    `;
  }

  function configureWorkflowSelection() {
    const selectAll = document.getElementById('select-all-workflows');
    if (!selectAll) return;
    const checkboxes = [...viewRoot.querySelectorAll('.workflow-check:not(:disabled)')];
    const synchronize = () => {
      const selected = checkboxes.filter(input => input.checked).length;
      selectAll.checked = checkboxes.length > 0 && selected === checkboxes.length;
      selectAll.indeterminate = selected > 0 && selected < checkboxes.length;
      selectAll.disabled = session.busy || checkboxes.length === 0;
      const batch = dom.byId('execute-batch');
      const list = dom.byId('workspace-batch-list');
      const hint = dom.byId('workspace-batch-hint');
      batch.disabled = session.busy || selected === 0;
      hint.textContent = selected ? `${selected} ${selected === 1 ? 'exportação selecionada' : 'exportações selecionadas'}` : 'Marque as exportações que você quer executar.';
      const ids = new Set(selectedIds());
      list.hidden = selected === 0;
      list.innerHTML = orderedWorkflows(session.data.companies[session.activeCompany]?.workflows || [])
        .filter(workflow => ids.has(workflow.id))
        .map(workflow => `<li>${escapeHtml(workflow.name)}</li>`).join('');
    };
    selectAll.addEventListener('change', () => {
      checkboxes.forEach(input => { input.checked = selectAll.checked; });
      synchronize();
    });
    checkboxes.forEach(input => input.addEventListener('change', synchronize));
    synchronize();
  }

  function selectedIds() {
    return [...document.querySelectorAll('.workflow-check:checked')].map(input => input.value);
  }
  function orderedWorkflows(workflows) {
    const order = session.data.application?.workflow_sequence || {};
    return [...workflows].sort((a, b) => (order[a.id] ?? 3) - (order[b.id] ?? 3));
  }

  async function runSelected(action) {
    const ids = selectedIds();
    if (!ids.length) {
      showToast('Seleção necessária', 'Selecione ao menos uma exportação pronta.', true);
      return;
    }
    const company = session.activeCompany;
    const button = dom.byId('execute-batch');
    if (session.busy || button.disabled || batchReviewing) return;
    batchReviewing = true;
    button.disabled = true;
    try {
      if (!api()?.review_batch) throw new Error('O agente Windows não disponibilizou a revisão do lote.');
      const review = await api().review_batch(company, ids);
      if (session.activeCompany !== company || session.activePage !== 'dashboard') return;
      const confirmed = await requestConfirmation({
        title: 'Revisar execução do lote',
        message: 'Confira a ordem de execução e os destinos configurados.',
        context: review.company_name,
        items: review.items.map(item => ({ label: item.name, lines: item.destinations.length ? item.destinations : ['Sem destino configurado'] })),
        confirmLabel: 'Executar selecionadas'
      });
      if (confirmed && session.activeCompany === company && session.activePage === 'dashboard') await run(ids, action);
    } catch (error) {
      showToast('Não foi possível revisar o lote', String(error.message || error), true);
    } finally {
      batchReviewing = false;
      if (button.isConnected) button.disabled = session.busy || !selectedIds().length;
    }
  }

  function inspectExecution(entry) {
    const details = entry.details || {};
    const paths = Array.isArray(details.paths) ? details.paths.filter(path => typeof path === 'string') : [];
    const canOpenMonitor = Boolean(session.data.application?.pending_checkpoint?.id &&
      session.data.application.pending_checkpoint.id === details.execution_id &&
      session.data.application.pending_checkpoint.company === entry.company);
    return requestConfirmation({
      title: entry.workflow_name || actionLabel(entry.action),
      message: entry.message || 'Nenhuma descrição foi registrada.',
      context: formatHistoryTime(entry.timestamp),
      items: paths.map(path => ({ label: 'Arquivo registrado', lines: [path] })),
      noticeOnly: !canOpenMonitor,
      confirmLabel: canOpenMonitor ? 'Abrir monitoramento' : 'Fechar',
      cancelLabel: 'Voltar'
    }).then(openMonitor => {
      if (!openMonitor || !canOpenMonitor) return;
      settingsSection = 'monitoring';
      session.activePage = 'settings';
      render();
    });
  }

  async function run(ids, action, source = 'manual', temporaryOptions = null) {
    if (session.busy || session.agentUnavailable) return;
    session.busy = true;
    session.progressStep = 0;
    progressLog.textContent = '';
    progressLog.hidden = session.data.settings?.keep_activity_log === false;
    const actionTitle = {
      all: 'Executando todas as etapas',
      export: 'Exportando',
      redirect: 'Redirecionando',
      update: 'Atualizando a base'
    }[action] || 'Executando';
    progressTitle.textContent = `${actionTitle} pela ${session.data.companies[session.activeCompany].name}`;
    progressDetail.textContent = 'Preparando a execução...';
    setProgress(5);
    progressCard.classList.add('visible');
    render();
    try {
      if (!api()?.run_workflows) throw new Error('A ponte com o agente Windows não está disponível.');
      const result = await api().run_workflows(session.activeCompany, ids, action, source, '', temporaryOptions || {});
      if (!result.ok) throw new Error(result.error || 'Não foi possível concluir.');
      setProgress(100);
      progressTitle.textContent = 'Execução concluída';
      progressDetail.textContent = result.message;
      if (session.data.settings?.show_success_notification !== false) {
        showToast('Operação concluída', result.message, false);
      }
      await loadState();
    } catch (error) {
      progressTitle.textContent = 'A execução encontrou um problema';
      progressDetail.textContent = String(error.message || error);
      showToast('Não foi possível concluir', String(error.message || error), true);
    } finally {
      session.busy = false;
      render();
    }
  }

  globalThis.santriUi = {
    onProgress(message) {
      session.progressStep = Math.min(92, session.progressStep + 13);
      setProgress(session.progressStep);
      progressDetail.textContent = message;
      progressLog.textContent += (progressLog.textContent ? '\n' : '') + message;
      progressLog.scrollTop = progressLog.scrollHeight;
    }
  };

  function setProgress(value) {
    const safe = Math.max(0, Math.min(100, value));
    progressValue.textContent = `${safe}%`;
    progressBar.style.width = `${safe}%`;
  }

  function normalizeSchedule(value) {
    if (value && typeof value === 'object' && Array.isArray(value.entries)) {
      return {
        enabled: Boolean(value.enabled),
        entries: value.entries.map(entry => ({weekday: Number(entry.weekday), time: String(entry.time || '')})),
        exceptions: Array.isArray(value.exceptions) ? value.exceptions : [],
        priority: Number(value.priority || 3),
        max_attempts: Number(value.max_attempts || 3),
        retry_failed_stage: value.retry_failed_stage !== false
      };
    }
    const text = String(value || '');
    const time = text.match(/\b(?:[01]\d|2[0-3]):[0-5]\d\b/)?.[0];
    if (!time || text.toLowerCase() === 'manual' || text.toLowerCase() === 'desligado') return {enabled: false, entries: [], exceptions: [], priority: 3, max_attempts: 3, retry_failed_stage: true};
    const weekdays = text.toLowerCase().includes('diariamente') ? [0, 1, 2, 3, 4, 5, 6] : [0, 1, 2, 3, 4];
    return {enabled: true, entries: weekdays.map(weekday => ({weekday, time})), exceptions: [], priority: 3, max_attempts: 3, retry_failed_stage: true};
  }

  function formatSchedule(value) {
    const schedule = normalizeSchedule(value);
    if (!schedule.enabled || !schedule.entries.length) return 'Desligado';
    const labels = ['Seg', 'Ter', 'Qua', 'Qui', 'Sex', 'Sáb', 'Dom'];
    const times = [...new Set(schedule.entries.map(entry => entry.time))];
    const weekdays = schedule.entries.map(entry => entry.weekday).sort();
    if (times.length === 1 && weekdays.join(',') === '0,1,2,3,4') return `Segunda a sexta · ${times[0]}`;
    if (times.length === 1 && weekdays.join(',') === '0,1,2,3,4,5,6') return `Todos os dias · ${times[0]}`;
    return schedule.entries
      .sort((left, right) => left.weekday - right.weekday)
      .map(entry => `${labels[entry.weekday]} ${entry.time}`)
      .join(' · ');
  }

  function loadScheduleEditor(value) {
    const schedule = normalizeSchedule(value);
    document.getElementById('schedule-mode').value = schedule.enabled ? 'scheduled' : 'off';
    document.querySelectorAll('.schedule-day-check').forEach(checkbox => {
      const weekday = Number(checkbox.dataset.weekday);
      const entry = schedule.entries.find(item => item.weekday === weekday);
      checkbox.checked = Boolean(entry);
      const time = document.querySelector(`.schedule-time[data-weekday="${weekday}"]`);
      time.value = entry?.time || '08:00';
    });
    document.getElementById('schedule-priority').value = String(schedule.priority || 3);
    document.getElementById('schedule-attempts').value = String(schedule.max_attempts || 3);
    document.getElementById('schedule-retry-stage').checked = schedule.retry_failed_stage !== false;
    exceptionDateEditor.load(schedule.exceptions || []);
    updateScheduleControls();
  }

  function updateScheduleControls() {
    const enabled = document.getElementById('schedule-mode').value === 'scheduled';
    document.querySelectorAll('.schedule-day-check').forEach(checkbox => {
      checkbox.disabled = !enabled;
      const time = document.querySelector(`.schedule-time[data-weekday="${checkbox.dataset.weekday}"]`);
      time.disabled = !enabled || !checkbox.checked;
    });
  }

  function collectSchedule() {
    const enabled = document.getElementById('schedule-mode').value === 'scheduled';
    const entries = [...document.querySelectorAll('.schedule-day-check:checked')].map(checkbox => ({
      weekday: Number(checkbox.dataset.weekday),
      time: document.querySelector(`.schedule-time[data-weekday="${checkbox.dataset.weekday}"]`).value
    }));
    const exceptions = exceptionDateEditor.value();
    return {enabled, entries, exceptions, priority: Number(document.getElementById('schedule-priority').value), max_attempts: Number(document.getElementById('schedule-attempts').value), retry_failed_stage: document.getElementById('schedule-retry-stage').checked};
  }

  function isTransferWorkflow(id, name) {
    return workflowRules.isTransfer(id, name);
  }

  function isStockWorkflow(id, name) {
    return workflowRules.isStock(id, name);
  }

  function isPurchaseWorkflow(id, name) {
    return workflowRules.isPurchase(id, name);
  }

  function loadStockFilterEditor(item) {
    const container = document.getElementById('stock-filter-editor');
    const visible = isStockWorkflow(item?.id, item?.name);
    container.hidden = !visible;
    if (visible) {
      document.getElementById('stock-asset-consumption-mode').value = item?.include_asset_consumption === false ? 'skip' : 'apply';
    }
  }

  function loadReportConfigTab(item) {
    const streamlit = item?.id === 'dashboard_streamlit';
    const purchase = streamlit || isPurchaseWorkflow(item?.id, item?.name);
    const stock = isStockWorkflow(item?.id, item?.name);
    const transfer = isTransferWorkflow(item?.id, item?.name);
    const hasParameters = purchase || stock || transfer;
    const label = streamlit
      ? 'Dashboard Streamlit'
      : purchase
      ? 'Compras'
      : stock
      ? 'Estoque Disponível'
      : transfer
      ? 'Transferências'
      : 'Parâmetros';
    const tab = document.getElementById('report-config-tab');
    tab.textContent = label;
    tab.setAttribute('aria-label', `Configuração de ${label}`);
    document.getElementById('report-config-title').textContent = hasParameters
      ? `Parâmetros · ${label}`
      : 'Parâmetros do relatório';
    document.getElementById('report-config-description').textContent = streamlit
      ? 'Defina o período de análise usado na saída Pendencia.'
      : purchase
      ? 'Defina o período de cadastro usado na Relação de Compras.'
      : stock
      ? 'Configure os filtros aplicados ao relatório de Estoque Disponível.'
      : transfer
      ? 'Defina o período de análise da Relação de Transferências.'
      : 'Preferências aplicadas somente a esta exportação.';
    document.getElementById('report-config-empty').hidden = hasParameters;
    return hasParameters;
  }

  function collectStockFilter() {
    if (document.getElementById('stock-filter-editor').hidden) return null;
    return document.getElementById('stock-asset-consumption-mode').value === 'apply';
  }

  function localDateValue(value) {
    const year = value.getFullYear();
    const month = String(value.getMonth() + 1).padStart(2, '0');
    const day = String(value.getDate()).padStart(2, '0');
    return `${year}-${month}-${day}`;
  }

  function automaticTransferDateRange() {
    const today = new Date();
    return {
      start: localDateValue(new Date(today.getFullYear(), today.getMonth() - 1, 1)),
      end: localDateValue(today)
    };
  }

  function automaticYearDateRange() {
    const today = new Date();
    return {
      start: localDateValue(new Date(today.getFullYear(), 0, 1)),
      end: localDateValue(today)
    };
  }

  function formatDateLabel(value) {
    const [year, month, day] = String(value || '').split('-');
    return year && month && day ? `${day}/${month}/${year}` : '—';
  }

  function updateDateRangeControls() {
    const mode = document.getElementById('date-range-mode').value;
    const start = document.getElementById('date-range-start');
    const end = document.getElementById('date-range-end');
    if (mode !== 'custom') {
      const today = new Date();
      const mayYear = today.getFullYear() - (today.getMonth() < 4 ? 1 : 0);
      const automatic = mode === 'may_start_to_today'
        ? { ...automaticYearDateRange(), start: `${mayYear}-05-01` }
        : mode === 'year_start_to_today'
        ? automaticYearDateRange()
        : automaticTransferDateRange();
      start.value = automatic.start;
      end.value = automatic.end;
    }
    start.disabled = mode !== 'custom';
    end.disabled = mode !== 'custom';
    const prefix = mode === 'custom' ? 'Período personalizado' : 'Período automático atual';
    document.getElementById('date-range-summary').textContent = `${prefix}: ${formatDateLabel(start.value)} até ${formatDateLabel(end.value)}`;
  }

  function loadDateRangeEditor(item) {
    const container = document.getElementById('report-date-editor');
    const streamlit = item?.id === 'dashboard_streamlit';
    const purchase = streamlit || isPurchaseWorkflow(item?.id, item?.name);
    const visible = isTransferWorkflow(item?.id, item?.name) || purchase;
    container.hidden = !visible;
    if (!visible) return;
    document.getElementById('date-range-note').textContent = streamlit
      ? 'Define o período de análise usado na saída Pendencia do Dashboard Streamlit.'
      : purchase
      ? 'Define o período de cadastro preenchido na Relação de Compras.'
      : 'Define as datas inicial e final preenchidas no relatório de Transferências.';
    const defaultMode = streamlit ? 'may_start_to_today' : purchase ? 'year_start_to_today' : 'previous_month_to_today';
    const configured = item?.date_range || {mode: defaultMode};
    const supportedMode = ['custom', defaultMode].includes(configured.mode)
      ? configured.mode
      : defaultMode;
    const modeSelect = document.getElementById('date-range-mode');
    [...modeSelect.options].forEach(option => {
      const relevant = option.value === 'custom' || option.value === defaultMode;
      option.hidden = !relevant;
      option.disabled = !relevant;
    });
    const mode = supportedMode;
    modeSelect.value = mode;
    if (mode === 'custom') {
      document.getElementById('date-range-start').value = configured.start || '';
      document.getElementById('date-range-end').value = configured.end || '';
    }
    updateDateRangeControls();
  }

  function collectDateRange() {
    if (document.getElementById('report-date-editor').hidden) return null;
    const mode = document.getElementById('date-range-mode').value;
    if (mode !== 'custom') return {mode};
    return {
      mode: 'custom',
      start: document.getElementById('date-range-start').value,
      end: document.getElementById('date-range-end').value
    };
  }

  function openEditor(id = '') {
    const company = session.data.companies[session.activeCompany];
    const item = company.workflows.find(workflow => workflow.id === id);
    document.getElementById('editor-title').textContent = `${item ? 'Editar exportação' : 'Nova exportação'} — ${company.name}`;
    document.getElementById('workflow-id').value = item?.id || '';
    document.getElementById('run-temporary-company').hidden = !item?.implemented;
    document.getElementById('report-name').value = item?.name || '';
    document.getElementById('report-name').disabled = Boolean(item?.implemented);
    document.getElementById('report-description').value = item?.description || '';
    const lifecycle = document.getElementById('workflow-lifecycle');
    lifecycle.value = item?.lifecycle || (item?.implemented ? 'production' : 'draft');
    lifecycle.querySelector('option[value="draft"]').disabled = Boolean(item?.implemented);
    document.getElementById('workflow-version-button').hidden = !item?.id;
    document.getElementById('workflow-version-list').hidden = true;
    document.getElementById('workflow-version-list').innerHTML = '';
    const hasReportParameters = loadReportConfigTab(item);
    loadDateRangeEditor(item);
    loadStockFilterEditor(item);
    loadScheduleEditor(item?.schedule);
    document.getElementById('report-path').value = item?.path || '';
    document.getElementById('report-path').disabled = Boolean(item?.implemented);
    document.getElementById('destination-path').value = item?.destination || `${company.folder}\\{relatorio}\\{data}.xlsx`;
    document.getElementById('destination-path').readOnly = item?.id === 'dashboard_streamlit';
    document.getElementById('destination-help').textContent = isStockWorkflow(item?.id, item?.name)
      ? 'Selecione a pasta do mês atual. A planilha será enviada para a subpasta PASTA LEITURA - Arquivo ODS para XLXS.'
      : 'Pasta utilizada para redirecionar os arquivos e atualizar a base.';
    document.getElementById('filename-prefix').value = item?.filename_prefix || (session.activeCompany === 'sol' ? 'Sol' : 'Horus');
    const lockedNote = document.getElementById('locked-note');
    lockedNote.textContent = item?.id === 'cadastro_produtos'
      ? 'Cadastro de Produtos possui composição fixa: Sob encomenda + Completa. As duas saídas sempre serão executadas juntas.'
      : item?.id === 'compras_imputadas'
      ? 'Compras utiliza todas as empresas, aplica o período configurado e gera a Relação de Compras analítica.'
      : item?.id === 'estoque_disponivel'
      ? 'Estoque Disponível seleciona todas as empresas, gera Dados por empresa - modelo 2 e usa o destino mensal configurado.'
      : 'Esta exportação possui um fluxo Windows validado; caminho e nome permanecem protegidos.';
    lockedNote.classList.toggle('visible', Boolean(item?.implemented));
    selectConfigTab(hasReportParameters ? 'report' : 'general');
    updateFilenamePreview();
    editor.classList.add('open');
    editorOverlay.hidden = false;
    document.body.classList.add('editor-open');
    session.editorDirty = false;
    editor.scrollTop = 0;
    customSelects.refresh(editor);
    requestAnimationFrame(updateScrollIndicator);
  }

  function closeEditor() {
    editor.classList.remove('open');
    editorOverlay.hidden = true;
    document.body.classList.remove('editor-open');
    session.editorDirty = false;
    requestAnimationFrame(updateScrollIndicator);
  }

  document.getElementById('cancel-editor-company').addEventListener('click', async () => {
    if (await confirmEditorExit()) closeEditor();
  });
  editorOverlay.addEventListener('click', async () => {
    if (await confirmEditorExit()) closeEditor();
  });
  editor.querySelectorAll('input, select, textarea').forEach(control => {
    control.addEventListener('input', () => { session.editorDirty = true; });
    control.addEventListener('change', () => { session.editorDirty = true; });
  });
  document.querySelectorAll('.config-tab').forEach(button => {
    button.addEventListener('click', () => selectConfigTab(button.dataset.configTab));
  });
  document.getElementById('filename-prefix').addEventListener('input', updateFilenamePreview);
  document.getElementById('workflow-version-button').addEventListener('click', loadWorkflowVersions);
  document.getElementById('report-name').addEventListener('input', event => {
    if (!document.getElementById('workflow-id').value) {
      loadReportConfigTab({name: event.target.value});
      loadDateRangeEditor({name: event.target.value});
      loadStockFilterEditor({name: event.target.value});
    }
  });
  document.getElementById('schedule-mode').addEventListener('change', updateScheduleControls);
  document.getElementById('date-range-mode').addEventListener('change', updateDateRangeControls);
  document.getElementById('date-range-start').addEventListener('change', updateDateRangeControls);
  document.getElementById('date-range-end').addEventListener('change', updateDateRangeControls);
  document.querySelectorAll('.schedule-day-check').forEach(checkbox => checkbox.addEventListener('change', updateScheduleControls));

  function selectConfigTab(tab) {
    document.querySelectorAll('.config-tab').forEach(button => button.classList.toggle('is-selected', button.dataset.configTab === tab));
    document.querySelectorAll('.config-panel').forEach(panel => panel.classList.toggle('is-selected', panel.id === `config-${tab}`));
  }

  function updateFilenamePreview() {
    const prefix = document.getElementById('filename-prefix').value.trim() || 'prefixo';
    const workflowId = document.getElementById('workflow-id').value;
    if (workflowId === 'dashboard_streamlit') {
      document.getElementById('filename-preview').textContent = 'Quatro arquivos XLSX, com nome do relatório e data da execução.';
      return;
    }
    const stockWorkflow = isStockWorkflow(workflowId, document.getElementById('report-name').value);
    const purchaseWorkflow = isPurchaseWorkflow(workflowId, document.getElementById('report-name').value);
    const original = workflowId === 'cadastro_produtos'
      ? 'SOBENCOMENDA_relacao_produtos_analitico - data.ods  +  ' + prefix + '_COMPLETO_relacao_produtos_analitico - data.ods'
      : purchaseWorkflow
      ? 'Relação de Compras - Analítico - data.ods'
      : stockWorkflow
      ? 'Valor do estoque analítico - data.ods'
      : 'nome_original_do_santri.xlsx';
    document.getElementById('filename-preview').textContent = `${prefix}_${original}`;
  }

  async function loadWorkflowVersions() {
    const workflowId = document.getElementById('workflow-id').value;
    if (!workflowId) return;
    const container = document.getElementById('workflow-version-list');
    try {
      const versions = await api().list_workflow_versions(session.activeCompany, workflowId);
      container.hidden = false;
      container.innerHTML = versions.length ? versions.map(version => `<article><span><strong>${escapeHtml(version.reason || 'Configuração salva')}</strong><small>${escapeHtml(new Date(version.timestamp).toLocaleString('pt-BR'))} · ${escapeHtml(String(version.sha256 || '').slice(0, 12))}</small></span><button class="btn restore-workflow-version" data-version="${escapeHtml(version.id)}" type="button">Restaurar</button></article>`).join('') : '<div class="empty">A primeira versão será criada ao salvar esta configuração.</div>';
      container.querySelectorAll('.restore-workflow-version').forEach(button => button.addEventListener('click', restoreWorkflowVersion));
    } catch (error) {
      showToast('Histórico indisponível', String(error.message || error), true);
    }
  }

  async function restoreWorkflowVersion(event) {
    const workflowId = document.getElementById('workflow-id').value;
    const confirmed = await requestConfirmation({title: 'Restaurar esta configuração?', message: 'O estado atual será versionado antes da restauração. A operação ficará registrada no histórico.', confirmLabel: 'Restaurar versão'});
    if (!confirmed) return;
    try {
      await api().restore_workflow_version(session.activeCompany, workflowId, event.currentTarget.dataset.version);
      await loadState();
      openEditor(workflowId);
      showToast('Versão restaurada', 'A configuração anterior foi restaurada com integridade verificada.', false);
    } catch (error) {
      showToast('Restauração bloqueada', String(error.message || error), true);
    }
  }

  async function saveWorkflowEditor() {
    const dateRange = collectDateRange();
    const stockFilter = collectStockFilter();
    const payload = {
      id: document.getElementById('workflow-id').value,
      name: document.getElementById('report-name').value,
      description: document.getElementById('report-description').value,
      schedule: collectSchedule(),
      path: document.getElementById('report-path').value,
      destination: document.getElementById('destination-path').value,
      filename_prefix: document.getElementById('filename-prefix').value,
      outputs: ['Arquivo principal'],
      enabled: true,
      lifecycle: document.getElementById('workflow-lifecycle').value
    };
    if (dateRange) payload.date_range = dateRange;
    if (stockFilter !== null) payload.include_asset_consumption = stockFilter;
    if (!payload.name.trim()) {
      showToast('Nome necessário', 'Informe o nome da exportação.', true);
      return false;
    }
    if (payload.schedule.enabled && (!payload.schedule.entries.length || payload.schedule.entries.some(entry => !entry.time))) {
      showToast('Agendamento incompleto', 'Selecione ao menos um dia e informe o horário.', true);
      return false;
    }
    if (dateRange?.mode === 'custom' && (!dateRange.start || !dateRange.end)) {
      showToast('Período incompleto', 'Informe as datas inicial e final do relatório.', true);
      return false;
    }
    if (dateRange?.mode === 'custom' && dateRange.start > dateRange.end) {
      showToast('Período inválido', 'A data inicial não pode ser posterior à data final.', true);
      return false;
    }
    try {
      if (!api()?.save_workflow) throw new Error('A ponte com o agente Windows não está disponível.');
      await api().save_workflow(session.activeCompany, payload);
      session.editorDirty = false;
      closeEditor();
      await loadState();
      showToast('Exportação salva', 'Descrição, período, arquivos e agendamento foram atualizados.', false);
      return true;
    } catch (error) {
      showToast('Não foi possível salvar', String(error.message || error), true);
      return false;
    }
  }

  document.getElementById('save-editor-company').addEventListener('click', saveWorkflowEditor);
  document.getElementById('run-temporary-company').addEventListener('click', async () => {
    const workflowId = document.getElementById('workflow-id').value;
    if (!workflowId) return;
    const confirmed = await requestConfirmation({title: 'Executar com parâmetros temporários?', message: 'Destino, prefixo, período, filtros e tentativas serão usados somente nesta execução e não serão salvos no catálogo.', confirmLabel: 'Executar sem salvar'});
    if (!confirmed) return;
    const dateRange = collectDateRange();
    const stockFilter = collectStockFilter();
    const temporaryOptions = {
      destination: document.getElementById('destination-path').value,
      filename_prefix: document.getElementById('filename-prefix').value,
      max_attempts: Number(document.getElementById('schedule-attempts').value),
      timeout_minutes: Number(session.data.settings?.timeout_minutes || 10)
    };
    if (dateRange) temporaryOptions.date_range = dateRange;
    if (stockFilter !== null) temporaryOptions.include_asset_consumption = stockFilter;
    session.editorDirty = false;
    closeEditor();
    await run([workflowId], 'all', 'manual_temporary', temporaryOptions);
  });

  function showToast(title, message, error) {
    clearTimeout(toastTimer);
    toast.className = `toast${error ? ' error' : ''}`;
    toast.innerHTML = `<strong>${escapeHtml(title)}</strong><span class="text-small text-muted">${escapeHtml(message)}</span>`;
    toast.hidden = false;
    toastTimer = setTimeout(() => { toast.hidden = true; }, 6000);
  }

  function requestConfirmation(options) {
    if (confirmationResolver) closeConfirmation(false);
    confirmationReturnFocus = document.activeElement;
    confirmationEyebrow.textContent = options.eyebrow || 'Confirmação';
    confirmationTitle.textContent = options.title || 'Confirmar ação';
    confirmationMessage.textContent = options.message || '';
    confirmationContext.textContent = options.context || '';
    confirmationContext.hidden = !options.context;
    const items = options.items || [];
    confirmationReview.hidden = items.length === 0;
    confirmationReview.innerHTML = items.map(item => `<li><strong>${escapeHtml(item.label)}</strong>${item.lines.map(line => `<span>${escapeHtml(line)}</span>`).join('')}</li>`).join('');
    confirmationConfirm.textContent = options.confirmLabel || 'Confirmar';
    confirmationCancel.textContent = options.cancelLabel || 'Cancelar';
    confirmationCancel.hidden = Boolean(options.noticeOnly);
    confirmationConfirm.className = `btn ${options.tone === 'danger' ? 'btn-danger' : 'btn-primary'}`;
    confirmationModal.className = `confirmation-modal company-${session.activeCompany}${options.tone === 'danger' ? ' tone-danger' : ''}`;
    confirmationOverlay.hidden = false;
    (options.noticeOnly ? confirmationConfirm : confirmationCancel).focus();
    return new Promise(resolve => { confirmationResolver = resolve; });
  }

  function closeConfirmation(result) {
    if (!confirmationResolver) return;
    const resolve = confirmationResolver;
    confirmationResolver = undefined;
    confirmationOverlay.hidden = true;
    if (confirmationReturnFocus instanceof HTMLElement) confirmationReturnFocus.focus();
    confirmationReturnFocus = undefined;
    resolve(result);
  }

  function escapeHtml(value) {
    return htmlEscaper.escape(value);
  }

  confirmationCancel.addEventListener('click', () => closeConfirmation(false));
  confirmationConfirm.addEventListener('click', () => closeConfirmation(true));
  confirmationOverlay.addEventListener('click', event => {
    if (event.target === confirmationOverlay) closeConfirmation(false);
  });
  document.addEventListener('keydown', async event => {
    if (event.key !== 'Escape') return;
    if (!confirmationOverlay.hidden) {
      closeConfirmation(false);
      return;
    }
    if (editor.classList.contains('open') && await confirmEditorExit()) closeEditor();
  });

  document.getElementById('home-button').addEventListener('click', async () => {
    if (session.activePage === 'dashboard') return;
    if (!await confirmPendingChanges()) return;
    showDashboard();
    closeEditor();
    progressCard.classList.remove('visible');
  });
  document.getElementById('history-button').addEventListener('click', async () => {
    if (!await confirmPendingChanges()) return;
    session.activePage = 'history';
    closeEditor();
    progressCard.classList.remove('visible');
    render();
  });
  document.getElementById('platform-button').addEventListener('click', async () => {
    if (!await confirmPendingChanges()) return;
    session.activePage = 'platform';
    platformSimulation = null;
    closeEditor();
    progressCard.classList.remove('visible');
    await loadState();
    session.activePage = 'platform';
    render();
  });
  document.getElementById('schedule-button').addEventListener('click', async () => {
    if (!await confirmPendingChanges()) return;
    session.activePage = 'schedule';
    closeEditor();
    progressCard.classList.remove('visible');
    render();
  });
  document.getElementById('reliability-button').addEventListener('click', async () => {
    if (!await confirmPendingChanges()) return;
    session.activePage = 'reliability';
    closeEditor();
    progressCard.classList.remove('visible');
    render();
  });
  document.getElementById('settings-button').addEventListener('click', async () => {
    if (session.activePage === 'settings') return;
    if (!await confirmPendingChanges()) return;
    session.activePage = 'settings';
    settingsSection = 'general';
    closeEditor();
    progressCard.classList.remove('visible');
    render();
  });
  document.getElementById('about-button').addEventListener('click', async () => {
    if (!await confirmPendingChanges()) return;
    session.activePage = 'about';
    closeEditor();
    progressCard.classList.remove('visible');
    render();
  });
  const handleSettingsScroll = () => {
    if (settingsScrollFrame || session.activePage !== 'settings') return;
    settingsScrollFrame = requestAnimationFrame(() => {
      settingsScrollFrame = 0;
      updateSettingsLocation();
    });
  };
  globalThis.addEventListener('scroll', () => {
    updateScrollIndicator();
    handleSettingsScroll();
  }, {passive: true});
  globalThis.addEventListener('resize', handleSettingsScroll, {passive: true});
  const sidebarToggle = dom.byId('sidebar-toggle');
  const setSidebarCollapsed = collapsed => {
    document.body.classList.toggle('sidebar-collapsed', collapsed);
    const label = collapsed ? 'Expandir menu' : 'Recolher menu';
    sidebarToggle.setAttribute('aria-expanded', String(!collapsed));
    sidebarToggle.setAttribute('aria-label', label);
    sidebarToggle.title = label;
    sidebarToggle.querySelector('.app-nav-text').textContent = label;
    requestAnimationFrame(updateScrollIndicator);
  };
  try {
    setSidebarCollapsed(globalThis.localStorage.getItem('santri.sidebar.collapsed') === 'true');
  } catch {
    setSidebarCollapsed(false);
  }
  sidebarToggle.addEventListener('click', () => {
    const collapsed = !document.body.classList.contains('sidebar-collapsed');
    setSidebarCollapsed(collapsed);
    try { globalThis.localStorage.setItem('santri.sidebar.collapsed', String(collapsed)); } catch { /* Keep the current window preference. */ }
  });
  globalThis.addEventListener('resize', updateScrollIndicator);
  editor.addEventListener('scroll', updateScrollIndicator, {passive: true});
  new ResizeObserver(() => requestAnimationFrame(updateScrollIndicator)).observe(document.body);
  setInterval(async () => {
    if (session.activePage !== 'platform' || !api()?.get_execution_queue) return;
    try {
      const queue = await api().get_execution_queue();
      if (session.data.application?.platform) session.data.application.platform.queue = queue;
      renderPlatform();
    } catch (_error) {
      return;
    }
  }, 2000);

  async function initializeBridge() {
    if (session.bridgeInitializing || session.startupFinished) return;
    session.bridgeInitializing = true;
    let timeout;
    try {
      const deadline = performance.now() + 15000;
      while (!bridge.isReady() && performance.now() < deadline) await wait(100);
      if (!bridge.isReady()) throw new Error('O agente Windows não respondeu durante a inicialização.');
      setStartupStep('agent', 'success', 'Conectado');
      updateStartupProgress(1);
      setStartupStep('config', 'active', 'Carregando');
      setStartupStep('health', 'active', 'Verificando');
      await loadState(() => Promise.race([
        bridge.getState(),
        new Promise((_, reject) => {
          timeout = setTimeout(() => reject(new Error('O agente não concluiu a verificação do ambiente a tempo.')), Math.max(1, deadline - performance.now()));
        })
      ]));
      const health = session.data.application?.health;
      const environmentReady = health?.ready === true;
      setStartupStep('config', 'success', 'Carregadas');
      setStartupStep('health', environmentReady ? 'success' : 'warning', environmentReady ? 'Disponível' : 'Requer atenção');
      if (!environmentReady) updateStartupProgress(2);
      startupStatus.textContent = environmentReady ? 'SOL e HORUS prontas para operar' : 'Painel iniciado com pendências.';
      await holdStartup(environmentReady);
      if (environmentReady) setStartupPercent(100);
      finishStartup(startupStatus.textContent);
      if (session.data.application?.release?.automatic_check) {
        setTimeout(async () => {
          try {
            releaseCheck = await api().check_for_updates(session.data.application.release.channel);
            if (releaseCheck?.available) showToast('Atualização disponível', `A versão ${releaseCheck.latest_version} está disponível no canal configurado.`, false);
          } catch (error) {
            releaseCheck = {ok: false, error: String(error.message || error)};
          }
        }, 1200);
      }
    } catch (error) {
      session.agentUnavailable = true;
      session.startupError = String(error.message || error);
      setStartupStep('agent', 'warning', 'Sem resposta');
      setStartupStep('config', 'warning', 'Não confirmadas');
      setStartupStep('health', 'warning', 'Não confirmado');
      render();
      startupStatus.textContent = 'Painel aberto em modo de consulta.';
      await holdStartup();
      finishStartup(startupStatus.textContent);
    } finally {
      clearTimeout(timeout);
      session.bridgeInitializing = false;
    }
  }
  window.addEventListener('pywebviewready', initializeBridge);
  initializeBridge();
})();

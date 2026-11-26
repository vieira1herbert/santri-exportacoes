const CATEGORIES = [
  {key: 'backups', icon: 'archive', title: 'Backups antigos do catálogo', detail: 'O backup automático mais recente e todos os manuais ficam guardados.'},
  {key: 'prints', icon: 'image', title: 'Capturas de falhas', detail: 'Imagens gravadas pelo aplicativo quando uma execução falha.'},
  {key: 'errors', icon: 'log', title: 'Log local de erros', detail: 'Arquivo técnico de diagnóstico. O Histórico não é apagado.'},
  {key: 'reports', icon: 'log', title: 'Histórico do Monitoramento', detail: 'Remove os relatórios técnicos de execução e reinicia os indicadores e gráficos. O Histórico geral e a auditoria permanecem.'},
  {key: 'support', icon: 'box', title: 'Pacotes de suporte', detail: 'Arquivos ZIP de diagnóstico já gerados neste computador.'}
];

const ICONS = {
  archive: '<path d="M4 5h16v4H4zM5 9v10h14V9m-9 4h4"/>',
  image: '<rect x="3" y="4" width="18" height="16" rx="2"/><circle cx="9" cy="9" r="1.5"/><path d="m3 17 5-5 4 4 3-3 6 5"/>',
  log: '<path d="M6 3h9l3 3v15H6zM14 3v4h4M9 11h6m-6 4h6"/>',
  box: '<path d="m3 7 9-4 9 4v10l-9 4-9-4zM3 7l9 4 9-4m-9 4v10M8 5l9 4"/>'
};

export class LocalCleanupPanel {
  static markup() {
    return `<section class="card cleanup-card" id="local-cleanup" aria-labelledby="local-cleanup-title">
      <header class="cleanup-intro">
        <div><h4 id="local-cleanup-title">Arquivos que podem ser removidos</h4><p>Selecione as categorias que deseja limpar. A consulta de espaço não apaga arquivos.</p></div>
        <button class="btn" id="cleanup-scan" type="button">Verificar espaço</button>
      </header>
      <div class="cleanup-toolbar">
        <strong>Conteúdo local</strong>
        <button class="btn btn-ghost btn-small" id="cleanup-select-all" type="button" disabled>Selecionar disponíveis</button>
      </div>
      <fieldset class="cleanup-list">
        <legend class="sr-only">Categorias para limpeza</legend>
        ${CATEGORIES.map(({key, icon, title, detail}) => `<label class="cleanup-option">
          <input type="checkbox" value="${key}" disabled>
          <span class="cleanup-icon" aria-hidden="true"><svg viewBox="0 0 24 24">${ICONS[icon]}</svg></span>
          <span class="cleanup-option-copy"><strong>${title}</strong><small>${detail}</small></span>
          <span class="cleanup-option-size" data-cleanup-size="${key}">A consultar</span>
        </label>`).join('')}
      </fieldset>
      <div class="cleanup-footer">
        <div class="cleanup-total"><strong id="cleanup-total">Nenhuma categoria selecionada</strong><span id="cleanup-selection">O que não for selecionado permanece no computador.</span></div>
        <button class="btn btn-danger" id="cleanup-remove" type="button" disabled>Limpar selecionados</button>
      </div>
      <p class="cleanup-status" id="cleanup-status" role="status" hidden></p>
      <p class="cleanup-protected"><strong>Preservados:</strong> configurações, Histórico geral, auditoria, arquivos exportados e dados de retomada.</p>
    </section>`;
  }

  constructor(root, services) {
    this.root = root;
    this.services = services;
    this.inventory = null;
    this.busy = false;
    this.controls = [...root.querySelectorAll('input[type="checkbox"]')];
    this.button = root.querySelector('#cleanup-remove');
    this.scanButton = root.querySelector('#cleanup-scan');
    this.selectAll = root.querySelector('#cleanup-select-all');
    this.scanButton.addEventListener('click', () => this.scan());
    this.button.addEventListener('click', () => this.remove());
    this.selectAll.addEventListener('click', () => {
      const allSelected = this.selected.length === this.available.length;
      for (const control of this.available) control.checked = !allSelected;
      this.update();
    });
    this.controls.forEach(control => control.addEventListener('change', () => this.update()));
  }

  get available() {
    return this.controls.filter(control => (this.inventory?.groups?.[control.value]?.files || 0) > 0);
  }

  get selected() {
    return this.available.filter(control => control.checked).map(control => control.value);
  }

  get total() {
    return this.selected.reduce((total, key) => {
      const group = this.inventory.groups[key];
      return {files: total.files + group.files, bytes: total.bytes + group.bytes};
    }, {files: 0, bytes: 0});
  }

  update() {
    for (const control of this.controls) {
      const group = this.inventory?.groups?.[control.value];
      control.disabled = this.busy || !group?.files;
      this.root.querySelector(`[data-cleanup-size="${control.value}"]`).textContent = group
        ? (group.files ? `${group.files} arquivo(s) · ${this.services.size(group.bytes)}` : 'Nenhum arquivo')
        : 'A consultar';
    }
    const total = this.total;
    this.button.disabled = this.busy || !total.files;
    this.scanButton.disabled = this.busy;
    this.selectAll.disabled = this.busy || !this.available.length;
    this.selectAll.textContent = this.available.length && this.selected.length === this.available.length
      ? 'Desmarcar todas'
      : 'Selecionar disponíveis';
    this.root.querySelector('#cleanup-total').textContent = total.files
      ? `${this.services.size(total.bytes)} selecionados`
      : 'Nenhuma categoria selecionada';
    this.root.querySelector('#cleanup-selection').textContent = total.files
      ? `${total.files} arquivo(s) preparado(s) para revisão.`
      : 'O que não for selecionado permanece no computador.';
    this.root.setAttribute('aria-busy', String(this.busy));
  }

  status(message, tone = '') {
    const status = this.root.querySelector('#cleanup-status');
    status.hidden = !message;
    status.dataset.tone = tone;
    status.textContent = message;
  }

  async scan() {
    if (this.busy) return;
    this.busy = true;
    this.inventory = null;
    this.controls.forEach(control => { control.checked = false; });
    this.update();
    this.status('Calculando espaço recuperável…');
    try {
      await this.readInventory();
      this.status(this.available.length ? '' : 'Nenhum arquivo descartável foi encontrado.');
    } catch (error) {
      this.status(error.message || String(error), 'error');
    } finally {
      this.busy = false;
      this.update();
    }
  }

  async readInventory() {
    const result = await this.services.clean();
    if (!result?.ok) throw new Error(result?.error || 'Não foi possível consultar o armazenamento local.');
    this.inventory = result;
  }

  async remove() {
    const categories = this.selected;
    if (this.busy || !categories.length) return;
    const {files, bytes} = this.total;
    const {token, groups} = this.inventory;
    const confirmed = await this.services.review({
      eyebrow: 'Armazenamento local',
      title: 'Remover os arquivos selecionados?',
      message: 'A remoção é definitiva. Itens não selecionados permanecerão no computador.',
      context: `${files} arquivo(s) · ${this.services.size(bytes)} selecionados`,
      items: CATEGORIES.filter(({key}) => categories.includes(key)).map(({key, title}) => ({
        label: title, lines: [`${groups[key].files} arquivo(s) · ${this.services.size(groups[key].bytes)}`]
      })),
      confirmLabel: 'Remover arquivos',
      tone: 'danger'
    });
    if (!confirmed || !this.root.isConnected) return;
    this.busy = true;
    this.update();
    this.status('Removendo os arquivos selecionados…');
    try {
      const result = await this.services.clean(token, categories);
      if (result?.stale) {
        this.inventory = null;
        this.controls.forEach(control => { control.checked = false; });
        await this.readInventory();
        this.status(result.error, 'error');
      } else if (!result?.ok) {
        throw new Error(result?.error || 'A remoção não foi confirmada.');
      } else {
        this.inventory = null;
        this.controls.forEach(control => { control.checked = false; });
        const message = `${result.removed} arquivo(s) removido(s) · ${this.services.size(result.bytes)} recuperados.`;
        const detail = result.failed ? ` ${result.failed} operação(ões) não concluída(s); feche arquivos em uso e tente novamente.` : '';
        const refreshed = await Promise.allSettled([this.readInventory(), this.services.onCleanup(categories)]);
        this.status(message + detail + (refreshed.some(item => item.status === 'rejected') ? ' Atualize a consulta para revisar o estado local.' : ''), result.failed ? 'error' : 'success');
      }
    } catch (error) {
      this.status(error.message || String(error), 'error');
    } finally {
      this.busy = false;
      this.update();
      if (this.root.isConnected && !document.activeElement?.closest('#local-cleanup')) this.scanButton.focus({preventScroll: true});
    }
  }
}

export class AboutPresenter {
  constructor(html) {
    this.escape = value => html.escape(value);
  }

  render(application) {
    const {release = {}, security = {}} = application;
    const version = application.version || release.current_version;
    const environment = {production: 'Produção', homologation: 'Homologação'}[release.environment];
    const channel = {stable: 'Estável', test: 'Testes'}[release.channel];
    const integrity = this.integrity(security.release);
    const note = version && (release.release_notes || []).find(item => item.title.split(/\s/)[0] === version);
    const highlights = note?.body?.split('\n').filter(Boolean).slice(0, 3) || [];
    return `<section class="operations-view about-view" aria-labelledby="about-title">
      <header class="about-identity">
        <div class="about-intro">
          <div class="about-brand">
            <img src="./assets/sh-app-icon.png" alt="" width="44" height="44">
            <div><strong>Grupo SH</strong><span>Software de uso interno</span></div>
          </div>
          <h2 id="about-title">Santri Exportações</h2>
          <p>Automação de relatórios do Santri ERP para as operações da SOL e da HORUS.</p>
          <p class="about-purpose">Da geração da planilha à entrega no destino, com agendamento e histórico de execução.</p>
        </div>
        <section class="about-installation" aria-labelledby="about-installation-title">
          <h3 id="about-installation-title">Instalação local</h3>
          <strong class="about-build-version">${version ? `v${this.escape(version)}` : 'Não identificada'}</strong>
          <dl>
            <div><dt>Ambiente</dt><dd>${environment || 'Não identificado'}</dd></div>
            <div><dt>Canal de atualização</dt><dd>${channel || 'Não identificado'}</dd></div>
            <div><dt>Integridade do pacote</dt><dd class="about-integrity ${integrity.tone}">${integrity.label}</dd></div>
          </dl>
        </section>
      </header>

      <section class="about-company-band" aria-labelledby="about-companies-title">
        <div><h3 id="about-companies-title">Operações atendidas</h3><p>Cada empresa mantém suas próprias configurações e pastas de destino.</p></div>
        <div class="about-brand-pair">
          <figure class="about-operation sol"><img src="./assets/logo-sol.webp" alt="" width="148" height="39"><figcaption>SOL Atacadista</figcaption></figure>
          <figure class="about-operation horus"><img src="./assets/logo-horus.png" alt="" width="148" height="39"><figcaption>HORUS Distribuidora</figcaption></figure>
        </div>
      </section>

      <div class="about-lower">
        <section class="card about-panel about-notes" aria-labelledby="about-notes-title">
          <h3 id="about-notes-title">Nesta versão</h3>
          ${note ? `<p class="about-note-title">${this.escape(note.title)}</p>` : '<p>Consulte as notas e a política de atualização do aplicativo.</p>'}
          ${highlights.length ? `<ul>${highlights.map(line => `<li>${this.escape(line)}</li>`).join('')}</ul>` : ''}
          <button class="btn btn-primary" id="about-release-notes" type="button">Ver notas e atualizações</button>
        </section>
        <section class="card about-panel about-resources" aria-labelledby="about-resources-title">
          <h3 id="about-resources-title">Documentação e suporte</h3>
          <div class="about-resource">
            <div><strong>Repositório oficial</strong><p>Código, documentação e histórico de mudanças.</p></div>
            <button class="btn" id="open-repository" type="button">Abrir no GitHub</button>
          </div>
          <div class="about-resource">
            <div><strong>Diagnóstico do aplicativo</strong><p>Verifique o ambiente e gere um pacote de suporte.</p></div>
            <button class="btn" id="about-diagnostics" type="button">Abrir diagnóstico</button>
          </div>
        </section>
      </div>

      <footer class="about-credit"><img src="./assets/sh-app-icon.png" alt="" width="32" height="32"><div><strong>Idealizado e desenvolvido por Herbert Vieira</strong><span>Projeto interno do Grupo SH para Windows</span></div></footer>
    </section>`;
  }

  integrity(release) {
    if (release?.mode === 'development') return {tone: 'neutral', label: 'Ambiente de desenvolvimento'};
    if (release?.manifest_status === 'verified') return {tone: 'positive', label: 'Conferida pelo manifesto'};
    if (release?.manifest_status === 'mismatch') return {tone: 'negative', label: 'Hash divergente'};
    if (release?.manifest_status === 'invalid') return {tone: 'negative', label: 'Manifesto inválido'};
    if (release?.manifest_status === 'missing') return {tone: 'neutral', label: 'Sem manifesto local'};
    return {tone: 'neutral', label: 'Não verificada'};
  }
}

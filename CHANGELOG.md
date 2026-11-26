# Changelog

## 3.0.0 — 2026-11-25

- Redesenha Sobre, Histórico, Notificações e Configurações para acomodar ações e conteúdo em larguras diferentes. O Histórico ganha busca instantânea e paginação; Configurações passa a ter navegação por rolagem e atalhos.
- Adiciona limpeza local por categoria, com consulta de espaço, seleção e confirmação. Preserva o histórico, a auditoria, a retomada e os backups manuais e mantém o backup automático mais recente.
- Redesenha o aplicativo com menu lateral recolhível e seletor de empresas nas cores da SOL e da HORUS. A aparência é ajustada em Configurações.
- A tela inicial usa os resultados registrados pelo agente para destacar a próxima execução e pendências. A revisão de lotes exibe a ordem real e os destinos antes da confirmação.
- A abertura exibe a marca SH ao fundo, as etapas de validação e a barra de progresso. A barra chega a 100% somente quando o painel abre sem pendências. Se o agente não responder a tempo, o painel abre em modo de consulta.
- Adiciona o fluxo Dashboard Streamlit para SOL e HORUS, com quatro saídas XLSX locais e período de Compras configurável. Não atualiza nem publica o painel online.
- A exportação de Média de Vendas confirma os cinco meses mais recentes oferecidos pelo Modelo 7 antes de abrir o salvamento.
- O Dashboard Streamlit substitui os XLSX do dia sem criar backup e remove as exportações anteriores dos relatórios executados somente depois de entregar todos os novos arquivos.
- O editor de exportações passa a reunir períodos e filtros em uma aba própria para cada relatório, incluindo Compras e Estoque Disponível.
- O Dashboard Streamlit pode ser expandido para executar somente Pendência, Estoque Hoje, Média de Vendas ou Produtos; a lista permanece recolhida por padrão.

## 2.3.5 — 2026-11-03

- Atualiza Pillow para 13.0.0, corrigindo a auditoria de vulnerabilidades que bloqueou o CI.

## 2.3.4 — 2026-11-03

- A inicialização deixa de repetir a validação quando encontra pendências no ambiente.
- O painel abre normalmente e exibe o diagnóstico, incluindo empresa, exportação e caminho indisponível.
- Se o agente Windows não responder, o aplicativo abre em modo de consulta e oferece uma tentativa manual de reconexão, sem reiniciar em ciclo.

## 2.3.3 — 2026-10-07

- Remove o rótulo verde redundante `Grupo SH` acima do título na tela de inicialização, mantendo a identificação institucional no cabeçalho.

## 2.3.2 — 2026-10-07

- Compras confirma automaticamente a opção `Analítico` na janela `Selecionar` aberta pelo botão `Planilha`.
- O salvamento do arquivo só continua depois que o Santri fecha essa janela de formato.

## 2.3.1 — 2026-10-07

- Corrige a navegação para abrir diretamente `Relatórios > Entradas > Compras > Compras`, removendo o fallback que passava incorretamente por Estoque.
- Adiciona o período de Compras à configuração da exportação.
- Define como padrão o intervalo entre 1º de janeiro e a data da execução, preservando a opção de período personalizado.
- Usa a data final da análise no nome do arquivo gerado e mantém o mesmo intervalo nas execuções manuais, agendadas e temporárias.

## 2.3.0 — 2026-10-01

- Adiciona a exportação completa de Compras para SOL ATACADISTA e HORUS DISTRIBUIDORA.
- Automatiza `Relatórios > Entradas > Compras`, seleção de todas as empresas, data de cadastro do dia e filtros homologados de status e tipo de compra.
- Gera a Relação de Compras analítica em ODS, redireciona o arquivo com backup transacional e atualiza a base corporativa autorizada.
- Inclui Compras na ordem determinística dos lotes, no catálogo, na simulação, nos diagnósticos e nas validações de segurança.

## 2.2.11 — 2026-09-24

- Torna a apresentação inicial mais direta e alinhada ao uso corporativo do aplicativo.
- Remove o traço decorativo e substitui expressões genéricas por uma descrição objetiva da automação.
- Simplifica o título da janela sem usar travessão.

## 2.2.10 — 2026-09-21

- Corrige a abertura de `Valor do estoque` na HORUS após a alteração do menu do Santri.
- Separa os caminhos posicionais de Estoque Disponível entre SOL e HORUS, preservando identificadores estáveis como primeira opção.

## 2.2.9 — 2026-09-21

- Transferências passa a usar navegação específica por empresa no menu do Santri.
- Na HORUS, o caminho alternativo considera a ausência do submenu WMS e seleciona a segunda opção de Estoque.
- Na SOL, permanece homologada a terceira opção de Estoque.
- O identificador atual do relatório é utilizado como caminho preferencial nas duas empresas.

## 2.2.8 — 2026-09-18

- Ações gerais de Atualizar Base, Redirecionar selecionadas e Exportar selecionadas substituídas por `Executar Selecionadas`.
- O lote executa as três etapas completas de cada seleção na ordem Cadastro de Produtos, Transferências e Estoque Disponível.
- Ordenação determinística garantida pelo planejador sem modificar o catálogo nem incluir exportações não selecionadas.
- Ações individuais de cada linha mantidas.

## 2.2.7 — 2026-09-18

- Todas as exportações aguardam a liberação estável da interface após confirmar a geração da planilha, inclusive entre as duas bases do Cadastro de Produtos.
- A barreira de prontidão também verifica se a janela está habilitada e se o aviso de processamento do ADM permanece visível.
- Dois testes de regressão cobrem a confirmação seguida de espera e o bloqueio por processamento residual.

## 2.2.6 — 2026-09-15

- Encerramento dos relatórios passa a aguardar o Santri finalizar o processamento residual da planilha.
- Segundo comando de fechamento seguro adicionado quando o primeiro for ignorado pela interface.
- Arquivos gerados deixam de ser reportados como falha apenas porque o relatório ainda estava temporariamente ocupado.

## 2.2.5 — 2026-09-03

- Filtro de Estoque Disponível corrigido para selecionar `Ativo imobilizado`, sem alterar o campo vizinho `Ativo`.
- Filtro `Uso e consumo` consolidado na segunda coluna da grade atualizada do Santri.
- Teste estrutural adicionado para distinguir `Ativo` de `Ativo imobilizado` e `Revenda` de `Uso e consumo`.

## 2.2.4 — 2026-09-03

- Estoque Disponível passa a aguardar o Santri concluir o processamento antes de abrir a aba `Resultado`.
- Clique repetitivo na aba de resultado removido para evitar eventos enfileirados durante a indisponibilidade da interface.
- Tempo limite operacional agora é apresentado com o valor efetivamente configurado.

## 2.2.3 — 2026-09-03

- Estoque Disponível corrigido para abrir `Valor do estoque` no menu atualizado do Santri.
- Opção `Lista de contagem`, anteriormente associada ao identificador `1056`, removida do caminho operacional.
- Posição alternativa do relatório atualizada de 22 para 23.

## 2.2.2 — 2026-09-03

- Navegação dos relatórios adaptada aos novos identificadores internos do Santri ERP.
- Compatibilidade preservada com a estrutura anterior de Cadastro de Produtos.
- Caminhos alternativos por posição adicionados para menus internos sem texto acessível.
- Falhas de menu convertidas em mensagens operacionais claras, sem expor exceções internas da biblioteca.
- Estado maximizado da janela principal mantido como contrato do driver visual.

## 2.2.1 — 2026-08-17

- Execução dos três atualizadores PowerShell compatibilizada com arquivos mantidos em pastas corporativas de rede.
- Política do Windows preservada, sem `ExecutionPolicy Bypass` e sem alteração persistente na máquina ou no usuário.
- Origem do atualizador carregada somente depois da validação de pasta, nome, extensão, tamanho e arquivo regular.
- Contexto de `$PSScriptRoot` preservado para as automações de Excel e Access.
- Pausas dos scripts externos neutralizadas na execução não interativa, mantendo código de saída e marcadores de sucesso obrigatórios.

## 2.2.0 — 2026-08-13

- Observabilidade derivada dos relatórios persistidos, sem telemetria externa.
- Duração média, sucesso, falhas e novas tentativas consolidados por etapa.
- Falhas recorrentes agrupadas por causa, empresa, workflow e etapa.
- Arquivos recentes vinculados às execuções com tamanho e resumo do SHA-256.
- Resumo técnico ampliado com as principais causas recorrentes.
- Central simplificada para exibir exclusivamente notificações, com filtros por falhas, avisos e sucessos.
- Links contextuais nas notificações para abrir diretamente a área administrativa relacionada.
- Configurações reorganizadas nas áreas Geral, Ambiente, Monitoramento, Arquivos e retenção, Segurança e Versões.
- Diagnósticos, relatórios, checkpoints, backups e releases realocados sem alterar os serviços operacionais existentes.
- Consulta de versões incorporada a Configurações e removida da navegação principal.
- Navegação das Configurações reforçada com superfície, borda, seta, foco e estados interativos evidentes.
- Tema claro atualizado para a paleta cinza levemente azulada do Grupo SH, sem superfícies brancas absolutas.

## 2.1.0 — 2026-08-13

- Preparação das execuções extraída da fachada para um serviço coeso e testável.
- Validação centralizada de ações, workflows, destinos temporários, timeout e tentativas.
- Contratos e cliques homologados do driver Windows preservados.
- README reorganizado como apresentação executiva e técnica, sem duplicar o histórico de versões.
- Linha de base de qualidade mantida em Python 3.11 com testes de regressão dedicados.
- CI e pipeline de release agora bloqueiam código fora dos padrões Ruff e Black.

## 2.0.1 — 2026-08-13

- Rótulos completos para todos os cinco níveis de prioridade do agendamento.
- Calendário próprio para dias de exceção, integrado aos temas do aplicativo, com inclusão, remoção e datas em DD/MM/AAAA.
- Aba Início permanente e remoção dos botões redundantes de retorno nas telas internas.
- Seletores personalizados e temáticos em toda a aplicação, preservando valores e eventos nativos.
- Remoção auditada de itens concluídos, cancelados ou com falha da fila persistente.
- Correção da remoção assíncrona da fila, sem dependência do elemento após a confirmação.
- Paleta azul corporativa mais sóbria e consistente nos temas claro e escuro.
- Cabeçalho redundante de distribuição removido da central de versões.
- Linha de base de Clean Code com Ruff, Black, Radon e compatibilidade fixada em Python 3.11.

## 2.0.0 — 2026-08-13

- Nova Central de Automações com visão consolidada de SOL e HORUS.
- Registro modular de executores e etapas sem reescrever os cliques homologados da v1.7.
- Catálogo migrado automaticamente para o esquema 2 com ciclo Construção, Homologação e Produção.
- Simulação preventiva sem interagir com o Santri.
- Fila persistente com pausa, retomada, cancelamento e recuperação após reinicialização.
- Cancelamento cooperativo no ponto seguro entre etapas.
- Versionamento com SHA-256 das configurações e restauração auditada.
- Evidências dos arquivos gerados com caminho, tamanho e SHA-256.

## 1.7.0 — 2026-08-13

- Catálogos isolados para Produção e Homologação.
- Canais Estável e Testes com consulta ao repositório oficial.
- Verificação manual ou automática de novas releases.
- Backup do catálogo antes de preparar qualquer atualização.
- Download restrito a origens autorizadas e validação SHA-256 pelo manifesto.
- Releases verificadas mantidas em diretórios versionados.
- Ativação controlada pelo atalho corporativo e plano de reversão.
- Notas das versões apresentadas dentro do aplicativo.
- Instalador corporativo Inno Setup com desinstalação e atalhos.
- Workflow manual para testar, auditar, compilar e empacotar releases.
- Ponte da interface corrigida para disponibilizar consulta, preferências, preparação, ativação e reversão de releases.
- Consulta sem Release publicada agora apresenta um resultado conclusivo no aplicativo.
- Seleção manual entre os canais Estável e Testes respeitada imediatamente.
- Controles de consulta e retentativa reorganizados sem sobreposição de texto.
- Versão atual preservada e verificada antes da ativação de uma nova release.
- Reversão limitada a versões realmente anteriores; upgrades preparados não aparecem como rollback.

## 1.6.0 — 2026-08-13

- Central de agenda com calendário consolidado de SOL e HORUS.
- Fila ordenada por horário e prioridade operacional.
- Datas de exceção para feriados e interrupções planejadas.
- Limite de tentativas configurável por exportação.
- Retomada da etapa que falhou por checkpoint persistente.
- Previsão do próximo lote, duração e horário estimado de término.
- Dependência explícita Exportar → Redirecionar → Atualizar base.
- Execução manual com parâmetros temporários sem alterar o catálogo.
- Painel dedicado acessível pela navegação principal.

## 1.5.0 — 2026-08-13

- Nova visão operacional com saúde, volume, taxa de sucesso e duração média por empresa e exportação.
- Gráfico de evolução de sucessos e falhas nos últimos 14 dias.
- Alertas calculados para agendamentos não executados, indisponibilidade do ambiente e integridade corporativa.
- Detecção em tempo real da sessão Windows e das janelas SOL/HORUS do Santri.
- Diagnóstico preventivo antes de exportar, redirecionar ou atualizar uma base.
- Resumo operacional copiável para suporte com dados sanitizados.
- Retenção configurável do histórico, relatórios, checkpoints, evidências e pacotes de suporte.
- Indicadores visuais vinculados exclusivamente aos resultados reais do backend.

## 1.4.1 — 2026-08-13

- Marca SH das Configurações corrigida para preservar a cor institucional do Grupo.
- Logo branca da SOL convertida para verde no tema claro e preservada no tema escuro.
- Contraste da marca HORUS reforçado no tema escuro sem perder o laranja institucional.
- Cartões de diagnóstico separados por fundos suaves verde e laranja em ambos os temas.
- Indicador do agente vinculado ao resultado real da validação do ambiente após a inicialização.

## 1.4.0 — 2026-08-12

- Integridade HMAC-SHA256 do catálogo com chave protegida por DPAPI do Windows.
- ACL protegida na pasta local, restrita ao usuário atual, SYSTEM e Administradores.
- Quarentena automática e preservação de evidência ao detectar adulteração.
- Histórico corporativo transformado em cadeia de auditoria autenticada.
- Backups, notificações, checkpoints, relatórios e pacotes de suporte selados.
- Hash SHA-256 dos arquivos gerados registrado nas evidências de execução.
- Atualizadores limitados a caminho, nome e tipo autorizados, com bloqueio de links e reparse points.
- Remoção do bypass da política de execução e uso do PowerShell oficial por caminho absoluto.
- Sanitização do log de erros antes da geração do pacote de suporte.
- Nova categoria Segurança Corporativa nas Configurações.
- Build verificável com SBOM CycloneDX, manifesto de release e suporte a Authenticode corporativo.
- Operação sem certificado permitida temporariamente, mantendo o estado não assinado explícito no manifesto e na interface.
- Auditoria automática de dependências, CodeQL, Dependency Review e Dependabot.
- Política de segurança, modelo de ameaças e roteiro formal de homologação.

## 1.3.0 — 2026-08-12

- Automação completa de Estoque Disponível para SOL e HORUS.
- Seleção automática de todas as empresas autorizadas no relatório.
- Configuração para marcar Ativo imobilizado e Uso e consumo como Não ou preservar os filtros do Santri.
- Destino mensal editável separadamente em cada empresa.
- Exportação no formato Dados por empresa - modelo 2.
- Inicialização protegida contra painel vazio e ponte do agente restrita aos comandos autorizados.
- Execução dos arquivos PowerShell originais via `-File`, preservando `$PSScriptRoot` e respondendo automaticamente aos comandos pause.
- Janela principal do Santri preservada maximizada e relatórios mantidos no tamanho original.
- Limpeza transacional da pasta de leitura, com backup e restauração em falhas.
- Atualização da base por `ShellEstoqueDisp.ps1`.
- Confirmação semântica das mensagens de processamento e sucesso do Santri.
- Tela Sobre simplificada com autoria destacada e acesso seguro ao repositório oficial.
- Tela de inicialização redesenhada com identidade corporativa, status do agente e empresas configuradas.
- Janela com dimensão mínima operacional, tabela responsiva e barras de rolagem visuais removidas.
- Alternância persistente entre os temas claro e escuro, com superfícies e contrastes revisados em todo o aplicativo.
- Quebra responsiva de nomes, composições e resultados longos sem sobreposição entre colunas.
- Indicador de rolagem próprio do Grupo SH no lugar das barras nativas do navegador.
- Confirmação para salvar ou descartar alterações ao sair das Configurações.
- Autoria exibida uma única vez no encerramento da tela Sobre.
- Editor de exportações aberto em janela modal independente do painel principal.
- Proteção geral de alterações pendentes em Configurações e no editor de exportações.
- Interface separada em HTML semântico, módulos JavaScript e oito módulos de estilo por responsabilidade.
- Estado, roteamento, ponte Python, DOM, aparência, histórico e regras de workflows encapsulados em classes.
- Diagnóstico do ambiente extraído da fachada para um serviço Python independente.
- Política de conteúdo reforçada para carregar somente estilos e módulos locais.
- Testes arquiteturais adicionados para impedir retorno ao dashboard monolítico e detectar problemas de codificação.
- Mapa permanente de responsabilidades criado em docs/FILES.md.
- Empacotamento migrado para Python e remoção da pasta de build PowerShell do repositório.
- Artefatos regeneráveis removidos do ambiente local e classe de pós-processamento sem uso eliminada.
- Seletor SOL/HORUS restrito à Central de exportações e ocultado nas demais telas.
- Configurações redesenhadas como painel administrativo com resumo, categorias, diagnóstico por empresa e estado de alterações.

## 1.2.0 — 2026-08-03

- Central de Confiabilidade com notificações persistentes.
- Diagnóstico aprofundado de atalhos, destinos, scripts, disco e permissões.
- Captura automática da tela e relatório HTML/JSON em falhas.
- Retentativas automáticas para falhas temporárias.
- Checkpoints por etapa e retomada de execuções interrompidas.
- Linha do tempo detalhada e relatório final de cada execução.
- Criação e restauração segura de backups pelo painel.
- Pacote de suporte sanitizado com diagnósticos, relatórios e evidências.

## 1.1.1 — 2026-08-03

- Automação completa da exportação de Transferências para SOL e HORUS.
- Período automático de Transferências entre o primeiro dia do mês anterior e a data atual.
- Período personalizado editável nas configurações de cada exportação.
- Pesquisa de empresas pela chave com confirmação por Enter e seleção automática da unidade correta.
- Preenchimento confiável das datas a partir do primeiro caractere do campo no Santri.
- Retorno automático à tela inicial do Santri após cada relatório, preservando a janela maximizada.
- Redirecionamento e atualização das bases de Transferências validados nas duas empresas.
- Confirmações internas padronizadas com a identidade visual do aplicativo.
- Correções de alinhamento em indicadores, ícones de ação e status de exportações em construção.
- Seletores de exportações redesenhados com marcação geral no cabeçalho da tabela.
- Textos auxiliares nos comandos em lote para esclarecer exportação, redirecionamento e atualização.
- Revisão visual das telas de gestão, histórico e configurações gerais.

## 1.1.0 — 2026-08-03

- Histórico corporativo persistente com filtros e exportação CSV.
- Agendamentos por dia e horário, modo desligado e recuperação de horário perdido.
- Execução completa em um clique e inicialização automática com o Windows.
- Instância única, backups rotativos e gravação sincronizada do catálogo.
- Redirecionamento transacional com restauração dos arquivos anteriores.
- Motor registrável de executores para novas exportações.
- Replicação de exportações em construção entre SOL e HORUS.
- Diagnóstico operacional e painel executivo com taxa de sucesso.
- Sanitização de informações sensíveis na auditoria.
- Pipeline de testes e compilação versionada no GitHub Actions.

## 1.0.0 — 2026-07-30

- Aplicativo local separado integralmente do protótipo hospedado no Sites.
- Painéis independentes para SOL e HORUS.
- Fluxo completo do Cadastro de Produtos.
- Ações de exportar, redirecionar e atualizar a base.
- Configurações persistentes por exportação.
- Identidade visual SH e nome Santri Exportações.
- Estrutura de repositório, testes e integração contínua para GitHub.

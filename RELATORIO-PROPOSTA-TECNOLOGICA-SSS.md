# Relatório técnico e proposta tecnológica

## Solution Sunday School (SSS) — Gestão da Escola Bíblica Dominical

**Data da análise:** 3 de dezembro de 2026  
**Natureza:** diagnóstico do repositório e proposta de evolução tecnológica  
**Escopo institucional descrito no material do projeto:** gestão da Escola Bíblica Dominical da Assembleia de Deus em Apicum-Açu — MA

> **Nota de leitura:** este relatório diferencia o que foi encontrado no código e nos documentos do que é recomendado para uma próxima etapa. A análise estática do repositório não equivale a uma auditoria de infraestrutura, avaliação jurídica, teste de invasão ou confirmação de que o sistema esteja implantado e em operação.

## 1. Resumo executivo

O Solution Sunday School (SSS) é uma aplicação web administrativa concebida para substituir controles de frequência em papel e organizar informações de alunos, turmas e atividades da Escola Bíblica Dominical. O documento acadêmico associado descreve um cenário com boletins físicos, demora na consolidação entre congregações e dificuldade para identificar ausências prolongadas. Também aponta como objetivo conectar as unidades locais à Secretaria Geral e consolidar informações dos seis setores municipais.

O repositório contém um MVP funcional em termos de interface e fluxos principais: autenticação por contexto institucional, cadastro de alunos e usuários, gestão de turmas e professores, agenda, lançamento de frequência por turma, indicadores e relatórios exportáveis em PDF. A aplicação usa HTML, CSS e JavaScript no navegador, um servidor Node.js/Express escrito em TypeScript e PostgreSQL acessado pelo pacote `pg`; o código foi preparado para conexão com Supabase.

**Conclusão:** a base é adequada para demonstração e evolução do MVP, mas ainda não deve ser considerada pronta para uso institucional com dados reais sem uma etapa prioritária de segurança, isolamento de dados e estabilização operacional. Os principais bloqueios observados são:

1. As rotas de dados da API não validam o JWT emitido no login; o token é enviado pelo navegador, mas não há verificação correspondente no servidor.
2. O modelo e as consultas não implementam o isolamento prometido entre igrejas, setores e congregações. A chave institucional valida o login, mas a maioria das entidades e consultas é global.
3. Há configuração de credenciais inadequada para publicação: o arquivo de exemplo de ambiente versionado contém uma URL de banco com credencial aparente; o backend tem segredo JWT padrão e repõe senhas de contas legadas durante a inicialização.
4. A especificação acadêmica menciona MySQL 8, enquanto o código atual usa PostgreSQL; o arquivo `ebd.db` é SQLite e contém apenas uma tabela de alunos. Essas fontes não compõem um banco coerente nem uma migração documentada.
5. A funcionalidade descrita como alerta de evasão por ausências consecutivas não foi encontrada; o sistema calcula frequência e classifica situações por um limiar de 75%.
6. O projeto não tem testes automatizados configurados. A compilação TypeScript passa, mas o comando de teste apenas informa que não há testes.

A proposta recomenda manter PostgreSQL como banco de dados-alvo — por já ser a tecnologia usada no backend — e organizar a evolução em fases: contenção de riscos, especificação da hierarquia institucional, migrações e isolamento por escopo, validação funcional com usuários, testes, implantação-piloto e operação com backup e monitoramento.

## 2. Contexto, problema e justificativa

O material de proposta (`main.pdf`) relata que a frequência é registrada manualmente em cadernetas ou boletins impressos. A coleta física desses registros, originados em congregações distribuídas por seis setores, dificulta a entrega em tempo hábil à Secretaria Geral. O fluxo manual também favorece duplicidade, extravio de histórico, falhas de comunicação e apuração tardia de alunos com ausências recorrentes.

Nesse contexto, a solução tecnológica busca:

- centralizar informações acadêmicas e administrativas da EBD;
- simplificar a transcrição e consolidação dos boletins;
- apresentar uma visão local e uma visão geral conforme a responsabilidade de cada perfil;
- produzir indicadores e relatórios com filtros temporais;
- fornecer dados mais oportunos para acompanhamento de frequência e tomada de decisão.

O escopo está alinhado a uma aplicação web de apoio administrativo. O sistema não substitui decisões pedagógicas ou pastorais: deve oferecer informação rastreável para que os responsáveis avaliem e conduzam as ações adequadas.

## 3. Objetivos da proposta

### 3.1 Objetivo geral

Evoluir o SSS para uma plataforma web segura e confiável de gestão da EBD, permitindo registrar alunos, organizar turmas, lançar frequência por aula e consolidar relatórios segundo a hierarquia institucional autorizada.

### 3.2 Objetivos específicos

- digitalizar os registros essenciais atualmente tratados em papel;
- reduzir retrabalho na consolidação de boletins;
- impedir acesso ou alteração de dados fora da jurisdição do usuário;
- preservar histórico de frequência e alterações administrativas;
- disponibilizar indicadores consistentes por aluno, turma, período e unidade;
- identificar padrões de ausência segundo regra aprovada pela instituição;
- manter os dados protegidos, recuperáveis e sujeitos a práticas de privacidade adequadas;
- estabelecer um processo verificável de testes, publicação e suporte.

## 4. Diagnóstico do sistema encontrado

### 4.1 Arquitetura e tecnologias observadas

| Camada | Implementação observada | Observações |
|---|---|---|
| Interface | HTML, CSS, JavaScript modular no navegador e Bootstrap 5.3.3 | Aplicação de página única com navegação entre seções; os scripts e algumas bibliotecas são servidos ou carregados no navegador. |
| API | Node.js, Express 5 e TypeScript 5.9 | Servidor REST em `src/server.ts`; as rotas e regras de negócio estão concentradas em um arquivo. |
| Persistência pretendida pelo código | PostgreSQL, pacote `pg`, conexão configurada por `DATABASE_URL` | O código cria tabelas no início da execução e contém lógica específica para Supabase/PostgreSQL. |
| Autenticação | bcryptjs e JWT | O login compara hash de senha e emite token com duração de oito horas; não foi localizada validação do token nas rotas de API. |
| Relatórios | jsPDF carregado no navegador | Geração local de PDFs de dashboard e frequência; os dados são obtidos pela API. |
| Configuração | `.env`, `.env.example`, `tsconfig.json` | O arquivo `.env` está ignorado pelo Git; o arquivo de exemplo versionado precisa ser tratado como configuração pública. |
| Banco local incluído | `ebd.db`, SQLite | O esquema encontrado possui somente `alunos`, com estrutura incompatível com o modelo PostgreSQL usado pelo backend. |

O fluxo arquitetural existente é:

```text
Navegador (HTML/CSS/JavaScript)
        │ requisições HTTP/JSON
        ▼
Servidor Express + TypeScript
        │ consultas SQL parametrizadas
        ▼
PostgreSQL gerenciado (configuração Supabase)
```

O navegador não deve conectar diretamente ao banco. O backend é o ponto apropriado para autenticação, autorização, validação e aplicação das regras de negócio.

### 4.2 Funcionalidades presentes no MVP

**Autenticação e contexto institucional**

- validação de uma chave de contexto da igreja;
- login com usuário e senha;
- hash de senhas com bcryptjs;
- emissão de JWT de oito horas;
- armazenamento local do token, dos dados do usuário e do contexto institucional no navegador;
- apresentação de dois perfis: secretaria geral e auxiliar de secretaria.

**Cadastros e operação**

- cadastro, edição e exclusão de alunos, incluindo nome, idade, cargo e turma;
- cadastro e atualização de turmas;
- atribuição de um professor oficial e até dois auxiliares, selecionados entre alunos com cargo de professor;
- criação de perfis de usuário;
- cadastro, edição e exclusão de cargos;
- criação, edição, listagem e exclusão de eventos de agenda.

**Frequência**

- seleção de turma e data da aula;
- carregamento da relação de alunos matriculados;
- marcação individual de presença ou falta e ação para marcar todos como presentes;
- gravação em lote dentro de transação PostgreSQL;
- edição de registros da mesma turma/data por operação de *upsert*;
- validação de que o lote contém exatamente os alunos cadastrados naquela turma.

**Indicadores e relatórios**

- painel com total de alunos e turmas, registros de frequência e presença;
- indicadores por turma na semana mais recente com registros;
- relatório individual, por turma, geral e trimestral;
- filtros de ano, trimestre e busca textual;
- classificação visual baseada em 75% de presença;
- exportação de relatórios de frequência e do painel em PDF.

**Apresentação**

- interface em português brasileiro;
- identidade visual com logotipos locais;
- layout com menu lateral, painel, tabelas, formulários e modais;
- uso de componentes e bibliotecas externas carregadas por CDN.

### 4.3 Entidades e relacionamentos atuais no código PostgreSQL

O esquema criado por `src/database.ts` prevê:

- `igrejas`: instituição e chave de contexto;
- `congregacoes`: congregações associadas a uma igreja;
- `usuarios`: credenciais, perfil, igreja e campo de congregação;
- `classes`: turmas e três referências opcionais a professores;
- `cargos`: catálogo de cargos;
- `alunos`: nome, idade, cargo e turma;
- `frequencias`: data, aluno, turma e presença/falta;
- `agendas`: título, descrição, data, horário e local.

Há chaves estrangeiras e restrições úteis para integridade básica, além de unicidade para evitar duplicar uma frequência de aluno na mesma turma e data. Porém, a presença de `igrejas` e `congregacoes` no esquema não significa que o isolamento multiunidade esteja implementado de ponta a ponta.

### 4.4 Limites do diagnóstico

- A análise examinou os arquivos versionados e executou a compilação local do TypeScript.
- Não houve conexão ou consulta ao banco remoto, acesso ao painel Supabase, teste com usuários, análise do ambiente de hospedagem nem validação de backups.
- O conteúdo do `.env` local não foi inspecionado.
- A contagem observada no SQLite local é apenas uma característica desse arquivo; não representa o estado do PostgreSQL remoto nem deve ser interpretada como inventário institucional.

## 5. Lacunas e riscos prioritários

| Prioridade | Lacuna observada | Impacto potencial | Recomendação |
|---|---|---|---|
| **Crítica** | Não foi encontrada chamada a `jwt.verify` nem middleware de autenticação nas rotas de negócio. O frontend envia `Authorization: Bearer`, mas o servidor não o valida. | Endpoints de leitura e gravação podem ser acessados sem autenticação efetiva. Esconder uma seção da interface não constitui controle de acesso. | Proteger todas as rotas privadas com middleware de JWT, validar expiração e identidade, aplicar autorização por perfil e retornar `401/403` de forma consistente. |
| **Crítica** | A instituição é validada no login, mas consultas de alunos, frequências, turmas, agendas e relatórios não estão limitadas pelo contexto autenticado. Várias entidades não possuem `id_igreja` ou referência hierárquica equivalente. | Exposição ou alteração cruzada entre instituições, congregações e setores; a promessa de visão local versus visão geral não está garantida. | Definir o escopo organizacional oficial e propagar suas chaves ao modelo, às consultas, às restrições e aos testes de autorização. |
| **Crítica** | O arquivo `.env.example` versionado contém uma URL de banco com credencial aparente. O código também possui segredo JWT padrão e reposição de senhas de contas legadas durante a inicialização. | Credenciais publicadas podem permitir acesso indevido; valores padrão e redefinições automáticas invalidam uma política confiável de credenciais. | Tratar credenciais publicadas como comprometidas: rotacionar o segredo do banco no provedor, remover valores reais do repositório e avaliar o histórico Git; exigir `JWT_SECRET` forte por ambiente; remover contas/senhas de seed de produção e não redefinir senhas no boot. |
| **Alta** | Há três referências de banco divergentes: a proposta acadêmica cita MySQL 8; o backend usa PostgreSQL/Supabase; o arquivo incluído é SQLite e possui apenas uma tabela simples de alunos. | Ambiguidade sobre a fonte de verdade, risco de migração incompleta e inconsistência entre documentação, desenvolvimento e operação. | Aprovar PostgreSQL como padrão (recomendado por compatibilidade com o backend atual), atualizar documentação e definir migrações verificáveis do SQLite/legado. |
| **Alta** | `initializeDatabase()` cria tabelas e insere registros de exemplo ao iniciar o servidor; também altera senhas legadas em cada inicialização. | Dados demonstrativos podem misturar-se a dados reais; alterações de esquema tornam-se difíceis de auditar e repetir com segurança. | Substituir DDL e dados de demonstração em tempo de execução por migrações versionadas; manter seeds apenas em desenvolvimento e explicitamente opt-in. |
| **Alta** | A funcionalidade de ausências consecutivas descrita no documento acadêmico não aparece no backend. Os relatórios calculam percentual no período e aplicam 75% como regra. | O sistema não entrega o alerta precoce anunciado e pode rotular alunos sem contexto suficiente. | Definir com a instituição o conceito de falta consecutiva, exceções e destinatários; desenvolver alertas somente após a aprovação da regra e validar a qualidade dos dados. |
| **Alta** | Alunos podem ser menores de idade; o sistema guarda nome e idade e produz relatórios nominais. Não foi identificada política de retenção, consentimento/base legal, auditoria ou processo de atendimento ao titular. | Risco de tratamento inadequado de dados pessoais, especialmente em relatórios exportados e dados de menores. | Aplicar minimização, finalidade, controle de acesso, retenção e descarte; definir responsabilidades e base legal com a instituição e orientação jurídica/encarregado LGPD. |
| **Alta** | Renderização HTML dinâmica não é uniformemente escapada em tabelas, por exemplo em valores de aluno e agenda. | Conteúdo inserido por usuários pode ser interpretado como marcação HTML, com risco de execução de conteúdo no navegador. | Preferir `textContent`/DOM seguro; onde templates HTML forem mantidos, escapar todo conteúdo não confiável; adicionar testes de regressão. |
| **Média** | CORS aceita qualquer origem; há conexão SSL condicional com `rejectUnauthorized: false`; o corpo JSON tem limite, mas não foram localizados limites de taxa, cabeçalhos de segurança ou proteção contra tentativas repetidas de login. | Maior exposição de API e menor garantia de validação de transporte/configuração segura em produção. | Restringir origens, validar certificados TLS, aplicar cabeçalhos de segurança, limitação de requisições e política de login; configurar HTTPS no ambiente de hospedagem. |
| **Média** | O esquema prevê congregações, mas `id_congregacao` não possui chave estrangeira; as rotas aceitam `id_igreja` fornecido pelo cliente em listagem/criação de usuários e não derivam o escopo exclusivamente da identidade validada. | Referências órfãs e possibilidade de selecionar escopo de organização sem autorização. | Derivar o escopo do token verificado; validar relações com chaves estrangeiras e regras de autorização no servidor. |
| **Média** | O catálogo `cargos` é dinâmico, mas validações de aluno mantêm outra lista fixa no backend e no frontend. | Divergência entre cargos configurados e valores que podem ser efetivamente usados. | Adotar uma única fonte de verdade com validação no servidor e regras de compatibilidade para professor. |
| **Média** | Não há testes automatizados configurados; `npm test` termina com a mensagem “No tests configured”. | Alterações em frequência, relatórios e escopo institucional podem regredir sem detecção. | Criar testes unitários e de integração em camadas, especialmente para autenticação, isolamento e gravação em lote. |
| **Média** | O frontend carrega Bootstrap, jsPDF e fontes via serviços externos; não há política de CSP observada. | Dependência de conectividade externa e menor previsibilidade sobre disponibilidade e segurança dos ativos. | Fixar versões e avaliar empacotamento local, integridade e política de conteúdo compatível com a hospedagem. |

## 6. Proposta de solução tecnológica

### 6.1 Diretriz arquitetural

Manter a arquitetura web cliente-servidor, com separação explícita entre interface, API e banco. Recomenda-se continuar com PostgreSQL na primeira evolução, porque é o banco já suportado pelo backend e pelo desenho atual do Supabase. A escolha deve ser formalizada no documento acadêmico e no procedimento de implantação; migrar novamente para MySQL exigiria alteração e validação de consultas, DDL, transações e tipos.

```text
Usuários autorizados
        │ HTTPS
        ▼
Interface web responsiva
        │ API REST / JSON + token validado
        ▼
API Node.js / Express / TypeScript
  ├─ autenticação e autorização
  ├─ regras de negócio e validação
  ├─ relatórios e auditoria
  └─ camada de persistência / migrações
        │ conexão TLS validada
        ▼
PostgreSQL gerenciado + backup + monitoramento
```

### 6.2 Hierarquia organizacional e segregação

Antes de redesenhar tabelas, a instituição deve confirmar a nomenclatura oficial e o relacionamento real entre igreja sede, setores, congregações e classes. Como hipótese de modelagem para validação:

```text
Igreja
└── Setor
    └── Congregação
        └── Turma
            └── Matrículas / aulas / frequências
```

A Secretaria Geral teria acesso agregado às unidades autorizadas; a secretaria local ficaria limitada à sua congregação. Essa distinção deve ser aplicada no backend em toda consulta e mutação, não apenas no menu da interface.

Uma alternativa mais simples, caso os seis setores não sejam unidades administrativas com usuários próprios, é manter igreja → congregação → turma e representar setor como atributo da congregação. A decisão é institucional e deve preceder a migração.

### 6.3 Modelo de dados-alvo (conceitual)

O modelo final deve ser validado com os responsáveis, incluindo regras de retenção e histórico:

| Entidade proposta | Responsabilidade |
|---|---|
| `igrejas` | Instituição e configurações gerais. |
| `setores` | Divisão territorial/administrativa, caso confirmada pelo levantamento. |
| `congregacoes` | Unidade local pertencente à igreja e, quando aplicável, a um setor. |
| `usuarios` | Conta, senha em hash, estado, escopo institucional e dados mínimos de identificação. |
| `perfis` / `permissoes` | Papéis e permissões mantidos em uma matriz explícita, em vez de depender só de ocultação de interface. |
| `pessoas` ou `alunos` | Cadastro mínimo do participante, com controle de estado e dados pessoais necessários. |
| `turmas` | Turma vinculada à unidade responsável e período letivo. |
| `matriculas` | Vínculo de aluno e turma com datas de início/fim; preserva histórico quando o aluno troca de turma. |
| `aulas` ou `chamadas` | Uma sessão de frequência por turma e data, com estado (aberta/finalizada), autor e carimbo de tempo. |
| `frequencias` | Situação de cada aluno para uma chamada, com restrição de unicidade e referência ao autor/alteração quando necessário. |
| `cargos` / `atribuicoes` | Catálogo de funções e vínculo de pessoa com função, se necessário ao processo. |
| `agendas` | Evento relacionado à unidade e, opcionalmente, à turma responsável. |
| `auditoria` | Registro de eventos administrativos relevantes, sem armazenar senhas, tokens ou dados excessivos. |

Esse desenho evita usar o campo textual de cargo do aluno como substituto de uma relação organizacional e permite preservar históricos de matrícula e de atribuição de professores. A adoção de entidade `pessoas` deve ser decidida conforme se professores e alunos podem ser a mesma pessoa no processo institucional.

### 6.4 Autenticação e autorização

- Exigir segredo de assinatura definido pelo ambiente; não iniciar em produção com valor padrão.
- Validar token, expiração e identidade em cada rota privada.
- Definir uma matriz de permissões por ação, perfil e unidade.
- Derivar igreja, setor e congregação do usuário autenticado, nunca aceitar o escopo como autorização confiável vindo do formulário.
- Aplicar o mesmo escopo às listagens, relatórios, exportações, criação, edição e exclusão.
- Restringir a administração de usuários a perfis autorizados e manter recuperação e troca de senha seguras.
- Avaliar armazenamento de sessão em cookie `HttpOnly`, `Secure` e `SameSite` em vez de `localStorage`, conforme a arquitetura de publicação e proteção CSRF.
- Usar limites de tentativa, mensagens de falha que não revelem dados internos e trilha de eventos administrativos.

### 6.5 Fluxo operacional proposto

1. Um usuário autenticado escolhe a unidade e a turma disponíveis no seu escopo.
2. A secretaria seleciona a data e abre a chamada; o sistema carrega o conjunto de alunos matriculados na data.
3. O usuário marca presença/falta e revisa a quantidade e os nomes antes de finalizar.
4. O backend valida escopo, data, vínculo ativo e duplicidade e grava a chamada e seus itens em uma transação atômica.
5. Uma alteração posterior exige permissão e gera histórico de auditoria.
6. Painéis e relatórios consultam somente dados acessíveis ao usuário e informam o período, unidade e critérios usados.
7. Uma futura regra de ausência consecutiva gera uma lista de acompanhamento para revisão humana; o sistema não toma decisões automáticas sobre o aluno.

### 6.6 Relatórios e regra de frequência

Preservar os relatórios que já existem como base: individual, turma, geral, trimestre e PDF. Para torná-los consistentes:

- documentar o denominador da taxa (aulas com registro válido para o aluno no período);
- distinguir turma sem registro de frequência de turma com frequência zero;
- garantir que aluno transferido não seja contabilizado fora do período de matrícula;
- exibir filtros aplicados, unidade e data de geração;
- limitar exportação ao escopo do perfil e reduzir dados pessoais ao necessário;
- definir se a regra de 75% é institucional e como tratar matrículas recentes, visitantes e ausências justificadas;
- definir separadamente a regra de “ausências consecutivas” (quantidade, intervalo, exceções, responsável pelo alerta e ação esperada).

## 7. Requisitos propostos

### 7.1 Requisitos funcionais

**RF-01 — Autenticar usuários:** validar credenciais e contexto ativo, emitir sessão segura e registrar horário de acesso sem armazenar a senha em texto.

**RF-02 — Autorizar por perfil e escopo:** permitir cada operação somente quando perfil, igreja e unidade de atuação forem compatíveis.

**RF-03 — Administrar estrutura:** cadastrar e manter instituições, setores/congregações e turmas, conforme a hierarquia aprovada.

**RF-04 — Administrar alunos e vínculos:** cadastrar dados mínimos, transferir entre turmas preservando histórico e impedir duplicidades conforme regra aprovada.

**RF-05 — Administrar professores e funções:** associar responsáveis às turmas com validação de vínculo e vigência.

**RF-06 — Registrar chamada em lote:** registrar todos os alunos elegíveis para uma turma/data em uma única operação validada e atômica; permitir correção auditada.

**RF-07 — Consultar indicadores:** apresentar totais e taxas com filtros de período e unidade explícitos.

**RF-08 — Gerar relatórios:** produzir relatórios individual, por turma, consolidado e temporal, protegidos pelo escopo de acesso.

**RF-09 — Exportar documentos:** gerar PDF com cabeçalho institucional, filtros, horário de geração e paginação, sem exceder permissões do usuário.

**RF-10 — Acompanhar ausências:** após aprovação da regra institucional, identificar casos consecutivos e encaminhar alertas para avaliação humana.

**RF-11 — Gerir agenda:** criar, atualizar e consultar eventos da unidade e da instituição segundo permissões.

**RF-12 — Auditar alterações:** registrar quem realizou alterações relevantes, em qual entidade e quando, preservando integridade e sem registrar segredos.

### 7.2 Requisitos não funcionais

- **Segurança:** HTTPS, autenticação verificada no servidor, autorização por menor privilégio, validação de entrada, codificação segura de saída, gestão de segredos e proteção contra abuso.
- **Privacidade:** minimização de dados pessoais, acesso justificado, retenção e descarte definidos e tratamento responsável de dados de menores.
- **Integridade:** chaves estrangeiras, restrições únicas, transações para chamadas e migrações repetíveis.
- **Disponibilidade e recuperação:** backup automático do banco, retenção documentada e simulação periódica de restauração.
- **Desempenho:** estabelecer uma meta inicial de resposta p95 inferior a 2 segundos para operações usuais no volume de referência, medida em teste com ambiente representativo; ajustar após conhecer carga e conectividade.
- **Usabilidade:** formulários compatíveis com dispositivos móveis, mensagens de validação compreensíveis, confirmação para operações destrutivas e fluxo de chamada tolerante a conexão instável, sem prometer operação offline antes de projetá-la.
- **Acessibilidade:** navegação por teclado, rótulos e estados anunciados por tecnologia assistiva, contraste adequado e revisão segundo WCAG 2.2 nível AA como meta de projeto.
- **Manutenibilidade:** TypeScript estrito, módulos por responsabilidade, migrações versionadas, documentação de execução e testes automatizados.
- **Interoperabilidade:** API JSON documentada e formatos de exportação que possam ser abertos por ferramentas institucionais usuais.

## 8. Segurança, privacidade e governança de dados

Os registros de alunos incluem dados pessoais e podem incluir dados de crianças e adolescentes. A instituição deve definir finalidade, responsáveis pelo tratamento, base legal, período de retenção, canal de atendimento aos titulares e procedimento para correção e eliminação, com orientação jurídica/encarregado de dados quando aplicável.

Controles mínimos recomendados antes de operar com dados reais:

1. **Credenciais:** rotacionar credenciais publicadas, retirar dados reais de arquivos de exemplo e histórico do repositório conforme procedimento seguro; guardar valores apenas no gerenciador de segredos do ambiente.
2. **Autenticação:** retirar contas de demonstração da produção, exigir troca de senha inicial e impedir redefinições automáticas no boot.
3. **Autorização:** verificar token e escopo em todas as rotas; testar explicitamente tentativas de acesso entre unidades.
4. **Transporte:** publicar somente via HTTPS e validar certificados do PostgreSQL.
5. **Entrada e saída:** validar tipos, limites e relações; evitar inserir conteúdo de usuário como HTML.
6. **Exposição:** restringir CORS, adicionar cabeçalhos de segurança, limitar tentativas de login e registrar erros sem conteúdo sensível.
7. **Exportação:** tratar PDFs como cópias de dados pessoais; limitar acesso, orientar armazenamento e evitar expor listas nominais além da finalidade.
8. **Auditoria:** registrar alterações de alunos, vínculos e chamadas; limitar acesso e retenção dos logs.
9. **Continuidade:** manter cópia de segurança independente e documentar teste de restauração.

> **Ação imediata recomendada:** antes de qualquer publicação ou compartilhamento adicional do repositório, revisar e rotacionar a credencial de banco que aparece no arquivo de exemplo versionado. Este relatório não reproduz o valor.

## 9. Plano de execução sugerido

Estimativa indicativa para uma implementação incremental conduzida por equipe pequena. Os prazos dependem da confirmação dos requisitos, disponibilidade dos responsáveis e qualidade dos dados legados; não constituem orçamento fechado.

| Fase | Atividades principais | Entregável | Estimativa |
|---|---|---|---:|
| **0 — Descoberta e decisão** | Confirmar hierarquia (igreja/setor/congregação), perfis, regras de frequência, dados mínimos e operação de boletins; definir banco oficial e mapa de dados. | Requisitos priorizados, matriz de acesso, glossário e plano de migração aprovados. | 1 semana |
| **1 — Contenção e base segura** | Rotacionar credenciais, remover segredos do exemplo, exigir configuração segura, remover redefinições/contas padrão, validar JWT, proteger rotas, restringir CORS e corrigir renderização insegura. | Backend protegido em ambiente de homologação e lista de controles verificada. | 1–2 semanas |
| **2 — Modelo e migrações** | Desenhar escopo organizacional, chaves estrangeiras, matrículas/histórico; criar migrações PostgreSQL e plano de importação/validação do legado. | Modelo aprovado, migrações repetíveis e relatório de reconciliação de dados. | 2–3 semanas |
| **3 — Operação institucional** | Aplicar escopo em cadastros, frequência, dashboard, relatórios e usuários; acrescentar auditoria e regras aprovadas para acompanhamento de ausência. | Fluxos completos por unidade e visão consolidada autorizada. | 2–3 semanas |
| **4 — Qualidade e usabilidade** | Testes unitários e integração, testes de autorização, regressão de relatórios, revisão móvel/acessibilidade, limites de desempenho e correções. | Versão candidata, evidências de teste e manual curto para usuários. | 1–2 semanas |
| **5 — Piloto e implantação** | Treinar usuários, operar inicialmente com uma unidade ou grupo acordado, comparar com boletins, testar restauração, ajustar e então ampliar gradualmente. | Aceite do piloto, plano de suporte e decisão de expansão. | 1–2 semanas |

**Estimativa total:** aproximadamente 8–13 semanas, considerando sobreposição possível e validação institucional. Migração de dados de papel, regras ainda indefinidas ou alteração do banco-alvo podem ampliar o prazo.

### 9.1 Critérios de aceite sugeridos

- Nenhuma rota privada permite leitura ou alteração sem token válido.
- Testes comprovam que um usuário de uma unidade não consulta nem altera registros de outra.
- A chamada em lote é integralmente gravada ou integralmente revertida em caso de erro.
- Migrações podem ser executadas em ambiente limpo e repetidas conforme a estratégia definida, sem inserir dados fictícios em produção.
- Relatórios reconciliam presenças, faltas, matrículas e período com amostras conferidas pela Secretaria.
- A regra de alertas, quando aprovada, tem testes para limite, ausência consecutiva, transferência e ausência de registros.
- A aplicação possui testes automatizados executáveis no pipeline e o comando de teste falha quando há regressão.
- Restauração de backup é demonstrada em ambiente separado; metas propostas para planejamento são **RPO de até 24 horas** e **RTO de até 8 horas**, sujeitas à validação com a instituição.
- Não há segredos em arquivos versionados, logs ou PDFs de diagnóstico.
- Usuários representativos validam o fluxo de chamada e os relatórios em telas móveis e desktop.

## 10. Operação e implantação

### Ambientes

- **Desenvolvimento:** dados fictícios, variáveis locais não versionadas e integração rápida.
- **Homologação:** versão próxima à produção, credenciais separadas e dados anonimizados/sintéticos.
- **Produção:** segredos gerenciados, HTTPS, banco gerenciado com backup, observabilidade e acesso restrito.

### Processo de publicação

1. executar compilação e testes automatizados;
2. aplicar migrações revisadas e com estratégia de rollback/recuperação;
3. implantar uma versão identificável e verificar endpoints de saúde;
4. validar autenticação, cadastro, chamada, relatório e escopo;
5. monitorar erros e desempenho; manter plano de reversão;
6. registrar versão, responsável e data da publicação.

### Monitoramento e suporte

Registrar disponibilidade da API, falhas de conexão, erros por rota, latência e falhas de autenticação, sem registrar senha, token ou payload pessoal desnecessário. Definir quem recebe alertas, como abrir chamado e como comunicar indisponibilidade aos secretários.

### Backup e continuidade

Confirmar as opções reais do provedor, retenção e custo; manter uma cópia protegida separada do ambiente primário e executar restaurações de teste. A existência de backup automático não deve ser tratada como evidência de recuperação até que uma restauração seja validada.

## 11. Indicadores de resultado

Como não há uma linha de base quantitativa validada no repositório, os primeiros indicadores devem ser medidos no processo atual e durante o piloto:

- tempo entre a aula e a consolidação da frequência;
- percentual de turmas com chamada registrada no período;
- quantidade de boletins incompletos, duplicados ou corrigidos;
- tempo necessário para produzir relatório individual, por turma e geral;
- quantidade de divergências entre registro digital e amostra do boletim;
- taxa de adoção por unidade e frequência de uso pelos perfis;
- número de alunos com padrão de ausência conforme regra institucional aprovada;
- disponibilidade, falhas e tempo de recuperação do sistema.

O sucesso do projeto não deve ser definido apenas pelo número de telas ou de cadastros. A comparação com a rotina anterior deve considerar qualidade, pontualidade, segurança e capacidade de uso dos dados pela Secretaria.

## 12. Custos e recursos

Não é possível elaborar um valor financeiro confiável apenas com o repositório: não há especificação de número de usuários, tráfego, SLA, provedor final, retenção de backups ou processo de suporte. A proposta deve orçar separadamente:

- hospedagem da aplicação e domínio/HTTPS;
- plano PostgreSQL, armazenamento, conexões e backups;
- observabilidade, alertas e armazenamento seguro de logs;
- desenvolvimento, testes, migração e treinamento;
- suporte operacional, atualização de dependências e recuperação.

Planos gratuitos podem ser adequados para protótipo acadêmico, mas não devem ser presumidos como suficientes para operação com dados pessoais ou requisitos de disponibilidade sem validar limites, retenção, recuperação e termos do serviço.

## 13. Riscos de projeto e mitigação

| Risco | Mitigação |
|---|---|
| Requisitos de setor/congregação diferentes entre documento e rotina real | Oficina de validação e aprovação do modelo antes da migração. |
| Dados em papel incompletos ou inconsistentes | Regras de saneamento, importação piloto e reconciliação humana; registrar dados não migrados. |
| Acesso cruzado entre unidades | Middleware e escopo obrigatório no backend, mais testes de integração negativos. |
| Credenciais comprometidas ou contas de demonstração ativas | Rotação imediata, segregação de ambientes e remoção de seeds de produção. |
| Baixa conectividade em algumas unidades | Validar conectividade no piloto; definir procedimento operacional alternativo. Só desenvolver modo offline mediante requisito explícito. |
| Relatórios contestados por critérios não definidos | Formalizar denominadores, períodos, transferências e limites junto à Secretaria. |
| Exportações disseminarem dados além da finalidade | Acesso restrito, minimização de campos, orientação de armazenamento e trilha de acesso quando aplicável. |
| Dependência de uma pessoa para manutenção | Documentar ambiente e publicação, criar testes, manter repositório e formar ao menos um responsável substituto. |

## 14. Decisões necessárias antes da próxima fase

1. A hierarquia correta é igreja → setores → congregações → turmas? Os seis setores são unidades de acesso ou apenas uma classificação territorial?
2. Qual perfil pode cadastrar usuários, alterar frequência, excluir dados e emitir relatórios nominais?
3. O banco oficial será PostgreSQL/Supabase? A recomendação técnica é manter o banco utilizado pelo backend e atualizar a documentação de proposta.
4. Qual regra define uma falta consecutiva e qual equipe recebe o alerta?
5. Como devem ser tratados alunos transferidos, visitantes, matrículas inativas e ausências justificadas?
6. Quais campos pessoais são realmente necessários e qual será o prazo de retenção?
7. Qual volume esperado, nível de disponibilidade, custo recorrente aceitável e responsável por suporte?
8. Qual unidade participará do piloto e quem aprovará a reconciliação entre papel e sistema?

## 15. Conclusão e recomendação

O SSS já materializa componentes importantes do MVP: cadastro, chamada em lote, indicadores e relatórios. Isso oferece uma base concreta para a proposta tecnológica e reduz o esforço de construir a solução do zero. O valor institucional esperado — centralizar registros, acelerar relatórios e melhorar o acompanhamento de frequência — é plausível, mas depende de controles que ainda não estão completos no código.

Recomenda-se **não utilizar o estado atual do repositório como sistema de produção para dados reais** até que sejam concluídos, no mínimo, rotação de credenciais, autenticação efetiva das rotas, autorização por perfil e unidade, decisão sobre o banco oficial, migrações, correção de exposição HTML e validação por testes. Depois desses bloqueios, um piloto controlado permitirá verificar se o fluxo reduz atrasos e erros sem prejudicar a rotina das congregações.

## 16. Referências ao material analisado

- [Documento acadêmico da proposta (`main.pdf`)](./main.pdf)
- [Servidor, endpoints e regras de negócio (`src/server.ts`)](./src/server.ts)
- [Esquema PostgreSQL, conexão e inicialização (`src/database.ts`)](./src/database.ts)
- [Inicialização da aplicação (`src/index.ts`)](./src/index.ts)
- [Cliente de API no navegador (`public/js/api.js`)](./public/js/api.js)
- [Interface e fluxos do navegador (`public/js/app.js`)](./public/js/app.js)
- [Estrutura da interface (`index.html`)](./index.html)
- [Estilos (`styles.css`)](./styles.css)
- [Dependências e comandos (`package.json`)](./package.json)
- [Configuração TypeScript (`tsconfig.json`)](./tsconfig.json)
- [Banco SQLite local (`ebd.db`)](./ebd.db)

## Apêndice A — Verificações realizadas

- `npm run build`: **concluído com sucesso** (TypeScript compilado).
- `npm test`: **sem testes configurados**; o script imprime “No tests configured” e retorna sucesso sem executar casos de teste.
- Inspeção somente de leitura do esquema de `ebd.db`: identificada uma tabela SQLite (`alunos`) com uma estrutura simplificada, distinta do esquema PostgreSQL definido no backend.
- Inspeção do código de API: identificada emissão de JWT no login e envio do token pelo cliente; não foi localizada verificação de JWT nas rotas de negócio.
- Não foram executados testes contra banco remoto, pentest, teste de carga, validação jurídica ou restauração de backup.

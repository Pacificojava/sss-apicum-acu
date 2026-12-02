import {
  createAgenda,
  createAluno,
  createCargo,
  createClasse,
  createUsuario,
  deleteAgenda,
  deleteAluno,
  deleteCargo,
  getAgendas,
  getAlunos,
  getAlunosPorClasse,
  getAttendanceYears,
  getCargos,
  getClasses,
  getDashboardStats,
  getFrequenciasDaClasse,
  getProfessores,
  getRelatorioAluno,
  getRelatorioAlunoPorNome,
  getRelatorioClasse,
  getRelatorioGeral,
  getRelatorioTrimestre,
  getUsuarios,
  loginContexto,
  saveFrequenciaClasse,
  updateAgenda,
  updateAluno,
  updateClasse,
  updateCargo,
  validarContexto,
} from './api.js';
import { LOGO_CONFIG, createLogoMarkup, getLogoConfig } from './logo-config.js';

const state = {
  attendanceLoadId: 0,
  presenceBound: false,
  reportControlsBound: false,
  classesBound: false,
  dashboardDetailsBound: false,
  classes: [],
  professores: [],
  dashboardWeekReference: null,
  dashboardWeekIndicators: [],
  reportCache: {
    aluno: null,
    classe: null,
    geral: null,
  },
};

const ALUNO_CARGOS = [
  'Pastor',
  'Professor(a)',
  'Porteiro',
  'Auxiliar Financeiro(a)',
  'Auxiliar da Sec. de Educação Cristã',
  'Secretário(a) Geral',
  'Tesoureiro(a)',
  'Mídia',
  'Membro',
];

const contentSections = document.querySelectorAll('.content-section');
const navItems = document.querySelectorAll('.nav-item');
const toasts = document.querySelector('#toastContainer');
const pageTitle = document.querySelector('#pageTitle');

const sectionTitles = {
  dashboard: 'Dashboard da EBD',
  alunos: 'Alunos',
  professores: 'Professores e Secretaria',
  turmas: 'Turmas da EBD',
  frequencia: 'Presença',
  agenda: 'Agenda da EBD',
  relatorios: 'Relatórios e indicadores',
  configuracoes: 'Configurações',
};

function getCurrentUser() {
  try {
    return JSON.parse(localStorage.getItem('sssUser') || 'null');
  } catch (error) {
    console.warn('Não foi possível recuperar o usuário do localStorage.', error);
    return null;
  }
}

function getUserRoleLabel(nivelPerfil) {
  return nivelPerfil === 'secretaria_geral' ? 'Secretária Geral' : 'Auxiliar da Secretaria';
}

function renderLogos() {
  const logoSlots = document.querySelectorAll('[data-logo-slot]');

  logoSlots.forEach((slot) => {
    const key = slot.dataset.logoSlot;
    const config = getLogoConfig(key);
    const logoMarkup = createLogoMarkup(key, 'report-logo');

    if (!logoMarkup || !config) {
      return;
    }

    slot.innerHTML = logoMarkup;
    const img = slot.querySelector('img');

    if (img) {
      img.src = config.src;
      img.alt = config.alt;
    }
  });
}

function showToast(message, type = 'success') {
  const toast = document.createElement('div');
  toast.className = `toast-message ${type}`;
  toast.textContent = message;

  if (toasts) {
    toasts.appendChild(toast);
    setTimeout(() => toast.remove(), 2800);
  }
}

function renderAuthState() {
  renderLogos();

  const appShell = document.querySelector('#appShellWrapper');
  const loginScreen = document.querySelector('#loginScreen');
  const currentUser = getCurrentUser();

  const userBadge = document.querySelector('#currentUserName');
  const userRole = document.querySelector('#currentUserRole');
  if (userBadge) userBadge.textContent = currentUser?.nome || 'Usuário';
  if (userRole) userRole.textContent = getUserRoleLabel(currentUser?.nivel_perfil);

  const configItem = document.querySelector('.nav-item[data-section="configuracoes"]');
  const userHasAdminAccess = currentUser?.nivel_perfil === 'secretaria_geral';
  if (configItem) {
    configItem.classList.toggle('hidden', !userHasAdminAccess);
  }

  if (!currentUser || !localStorage.getItem('sssToken')) {
    if (appShell) appShell.classList.add('hidden');
    if (loginScreen) loginScreen.classList.remove('hidden');
    return;
  }

  if (appShell) appShell.classList.remove('hidden');
  if (loginScreen) loginScreen.classList.add('hidden');
}

function logoutSession() {
  localStorage.removeItem('sssToken');
  localStorage.removeItem('sssUser');
  localStorage.removeItem('sssChurch');
  renderAuthState();
  showToast('Sessão encerrada.', 'info');
}

function bindAuthControls() {
  const loginForm = document.querySelector('#loginForm');
  const logoutButton = document.querySelector('#btnLogoutSession');

  if (loginForm) {
    loginForm.addEventListener('submit', handleLoginSubmit);
  }

  if (logoutButton) {
    logoutButton.addEventListener('click', logoutSession);
  }
}

async function handleLoginSubmit(event) {
  event.preventDefault();

  const chaveContexto = document.querySelector('#contextoIgreja')?.value.trim();
  const login = document.querySelector('#loginUsuario')?.value.trim();
  const senha = document.querySelector('#loginSenha')?.value;

  if (!chaveContexto || !login || !senha) {
    showToast('Informe a chave da igreja, usuário e senha.', 'error');
    return;
  }

  try {
    const contexto = await validarContexto(chaveContexto);
    if (!contexto?.valido) {
      throw new Error(contexto?.mensagem || 'Contexto da igreja inválido.');
    }

    const response = await loginContexto({ chave_contexto: chaveContexto, login, senha });
    localStorage.setItem('sssToken', response.token);
    localStorage.setItem('sssUser', JSON.stringify(response.user));
    localStorage.setItem('sssChurch', JSON.stringify(response.igreja || contexto.igreja || null));
    renderAuthState();
    await initialize();
    showToast('Login realizado com sucesso!', 'success');
  } catch (error) {
    console.error('Erro ao realizar login:', error);
    showToast(error.message || 'Não foi possível autenticar no sistema.', 'error');
  }
}

function activateSection(sectionName) {
  contentSections.forEach((section) => {
    const isActive = section.dataset.section === sectionName;
    section.classList.toggle('active', isActive);
  });

  navItems.forEach((item) => {
    const isActive = item.dataset.section === sectionName;
    item.classList.toggle('active', isActive);
  });

  if (pageTitle && sectionTitles[sectionName]) {
    pageTitle.textContent = sectionTitles[sectionName];
  }
}

navItems.forEach((item) => {
  item.addEventListener('click', (event) => {
    event.preventDefault();
    activateSection(item.dataset.section);
  });
});

function renderDashboardWeek(stats) {
  const range = document.querySelector('#dashboardWeekRange');
  const chart = document.querySelector('#dashboardWeekIndicators');
  const week = stats?.semana;
  const indicators = week?.indicadores || [];
  const totalRecords = indicators.reduce((total, item) => total + Number(item.total_registros || 0), 0);

  state.dashboardWeekReference = week?.dataReferencia || null;
  state.dashboardWeekIndicators = indicators;

  if (range) {
    range.textContent = week?.inicio && week?.fim
      ? `Semana mais recente com registros: ${formatAttendanceDate(week.inicio)} a ${formatAttendanceDate(week.fim)} · referência ${formatAttendanceDate(week.dataReferencia)}`
      : 'Nenhuma semana com chamada registrada.';
  }

  if (!chart) return;
  if (!totalRecords) {
    chart.innerHTML = '<div class="alert alert-light w-100 mb-0">Ainda não há chamadas registradas para exibir nesta semana.</div>';
    return;
  }

  chart.innerHTML = indicators
    .map((item, index) => {
      const percent = Math.max(0, Math.min(100, Number(item.taxa_presenca || 0)));
      const fillClass = `fill-${(index % 5) + 1}`;
      return `
        <div class="bar-group">
          <span class="bar-label">${escapeHtml(item.nome_classe)}</span>
          <div class="bar-track"><span class="bar ${fillClass}" style="height: ${percent}%"></span></div>
          <strong>${formatPercent(percent)}</strong>
          <small class="text-muted">${Number(item.presencas || 0)}/${Number(item.total_registros || 0)}</small>
        </div>
      `;
    })
    .join('');
}

async function loadDashboardStats() {
  try {
    const stats = await getDashboardStats();

    const totalAlunos = document.querySelector('#totalAlunosStat');
    const taxaPresenca = document.querySelector('#taxaPresencaStat');
    const totalClasses = document.querySelector('#totalClassesStat');
    const presencas = document.querySelector('#presencasStat');
    const reportTaxa = document.querySelector('#reportTaxa');
    const reportAlunos = document.querySelector('#reportAlunos');
    const reportTurmas = document.querySelector('#reportTurmas');

    if (totalAlunos) totalAlunos.textContent = stats.totalAlunos ?? 0;
    if (taxaPresenca) taxaPresenca.textContent = `${stats.taxaPresenca ?? 0}%`;
    if (totalClasses) totalClasses.textContent = stats.totalClasses ?? 0;
    if (presencas) presencas.textContent = `${stats.presencas ?? 0} / ${stats.totalFrequencias ?? 0}`;
    if (reportTaxa) reportTaxa.textContent = `${stats.taxaPresenca ?? 0}%`;
    if (reportAlunos) reportAlunos.textContent = stats.totalAlunos ?? 0;
    if (reportTurmas) reportTurmas.textContent = stats.totalClasses ?? 0;
    renderDashboardWeek(stats);

    return stats;
  } catch (error) {
    console.error('Erro ao carregar estatísticas:', error);
    showToast('Não foi possível carregar as estatísticas do dashboard.', 'error');
    return null;
  }
}

function bindDashboardDetailsButton() {
  if (state.dashboardDetailsBound) return;
  state.dashboardDetailsBound = true;

  document.querySelector('#btnDashboardAttendanceDetails')?.addEventListener('click', () => {
    const dateInput = document.querySelector('#data-aula-chamada');
    const classSelect = document.querySelector('#select-classe-chamada');
    const latestClass = state.dashboardWeekIndicators.find((item) => Number(item.total_registros) > 0);

    if (latestClass && classSelect) {
      classSelect.value = String(latestClass.id);
      if (latestClass.data_referencia && dateInput) {
        dateInput.value = latestClass.data_referencia;
      }
    }

    activateSection('frequencia');
    if (latestClass?.data_referencia && dateInput) {
      loadAttendanceRoster();
    } else {
      showToast('Ainda não há uma chamada recente para detalhar.', 'info');
    }
  });
}

function bindEditAlunoButtons() {
  document.querySelectorAll('.btn-edit-aluno').forEach((button) => {
    button.addEventListener('click', () => {
      const alunoId = Number(button.dataset.alunoId);
      const aluno = button.dataset.aluno;

      const parsedAluno = JSON.parse(aluno || '{}');
      const modal = document.querySelector('#editAlunoModal');
      const form = document.querySelector('#editAlunoForm');
      const inputNome = document.querySelector('#editAlunoNome');
      const inputIdade = document.querySelector('#editAlunoIdade');
      const selectTurma = document.querySelector('#editAlunoTurma');
      const selectCargo = document.querySelector('#editAlunoCargo');

      if (!modal || !form || !inputNome || !inputIdade || !selectTurma || !selectCargo) return;

      inputNome.value = parsedAluno.nome || '';
      inputIdade.value = parsedAluno.idade || 0;
      selectTurma.value = String(parsedAluno.classe_id || '');
      selectCargo.value = ALUNO_CARGOS.includes(parsedAluno.cargo) ? parsedAluno.cargo : 'Membro';
      form.dataset.alunoId = String(alunoId);

      const bootstrapModal = window.bootstrap ? new window.bootstrap.Modal(modal) : null;
      if (bootstrapModal) {
        bootstrapModal.show();
      }
    });
  });
}

function bindDeleteAlunoButtons() {
  document.querySelectorAll('.btn-delete-aluno').forEach((button) => {
    button.addEventListener('click', async () => {
      const alunoId = Number(button.dataset.alunoId);
      const alunoNome = button.dataset.alunoNome || 'este aluno';

      const confirmed = window.confirm(`Deseja realmente excluir ${alunoNome}?`);
      if (!confirmed) return;

      try {
        await deleteAluno(alunoId);
        showToast('Aluno excluído com sucesso!', 'success');
        await Promise.all([loadDashboardStats(), loadAlunos(), loadProfessores(), loadClasses()]);
      } catch (error) {
        console.error('Erro ao excluir aluno:', error);
        showToast(error.message || 'Não foi possível excluir o aluno.', 'error');
      }
    });
  });
}

function renderAlunoRows(alunos, selector = '#alunosTableBody') {
  const tableBody = document.querySelector(selector);

  if (!tableBody) return;

  if (!alunos.length) {
    tableBody.innerHTML = '<tr><td colspan="7" class="text-center text-muted">Nenhum aluno cadastrado.</td></tr>';
    return;
  }

  tableBody.innerHTML = alunos
    .map((aluno) => `
      <tr>
        <td>${aluno.nome}</td>
        <td>${aluno.classe_nome || aluno.classe_id || 'Sem turma'}</td>
        <td>${aluno.cargo || 'Membro'}</td>
        <td>${aluno.idade} anos</td>
        <td><span class="badge badge-good">Ativo</span></td>
        <td>
          <button
            class="btn btn-sm btn-outline-primary btn-edit-aluno"
            type="button"
            data-aluno-id="${aluno.id}"
            data-aluno='${JSON.stringify(aluno).replace(/'/g, '&apos;')}'
          >
            Editar
          </button>
        </td>
        <td>
          <button
            class="btn btn-sm btn-outline-danger btn-delete-aluno"
            type="button"
            data-aluno-id="${aluno.id}"
            data-aluno-nome="${aluno.nome}"
          >
            Excluir
          </button>
        </td>
      </tr>
    `)
    .join('');

  bindEditAlunoButtons();
  bindDeleteAlunoButtons();
}

function renderClassRows(classes) {
  const tableBody = document.querySelector('#classesTableBody');

  if (!tableBody) return;

  if (!classes.length) {
    tableBody.innerHTML = '<tr><td colspan="5" class="text-center text-muted">Nenhuma turma cadastrada.</td></tr>';
    return;
  }

  tableBody.innerHTML = classes
    .map((item) => `
      <tr>
        <td>${item.id}</td>
        <td>${escapeHtml(item.nome_classe)}</td>
        <td>
          <div><strong>Oficial:</strong> ${escapeHtml(item.professor_oficial_nome || 'Não definido')}</div>
          <div class="small text-muted"><strong>Auxiliares:</strong> ${[
    item.professor_auxiliar_1_nome,
    item.professor_auxiliar_2_nome,
  ].filter(Boolean).map(escapeHtml).join(', ') || 'Nenhum'}</div>
        </td>
        <td><span class="badge badge-good">Ativa</span></td>
        <td>
          <button class="btn btn-sm btn-outline-primary btn-edit-classe" type="button" data-classe-id="${Number(item.id)}" data-bs-toggle="modal" data-bs-target="#newClasseModal">Editar</button>
        </td>
      </tr>
    `)
    .join('');
}

function renderUsuarioRows(usuarios) {
  const tableBody = document.querySelector('#professoresTableBody');

  if (!tableBody) return;

  if (!usuarios.length) {
    tableBody.innerHTML = '<tr><td colspan="4" class="text-center text-muted">Nenhum usuário cadastrado.</td></tr>';
    return;
  }

  tableBody.innerHTML = usuarios
    .map((usuario) => `
      <tr>
        <td>${usuario.nome}</td>
        <td>${usuario.login}</td>
        <td>${usuario.nivel_perfil === 'secretaria_geral' ? 'Secretária Geral' : 'Auxiliar da Secretaria'}</td>
        <td><span class="badge badge-good">Ativo</span></td>
      </tr>
    `)
    .join('');
}

function formatPercent(value) {
  const numericValue = Number(value ?? 0);
  return `${numericValue.toFixed(2)}%`;
}

function normalizedReportSearch(value = '') {
  return String(value).trim().toLocaleLowerCase('pt-BR');
}

function matchesReportSearch(search, ...values) {
  return !search || values.some((value) => String(value ?? '').toLocaleLowerCase('pt-BR').includes(search));
}

function getFilteredGeneralReport(report, search) {
  const alunos = (report?.alunos || []).filter((aluno) =>
    matchesReportSearch(search, aluno.nome, aluno.classe_nome));
  const classIds = new Set(alunos.map((aluno) => Number(aluno.classe_id)));
  const turmas = (report?.turmas || [])
    .filter((turma) => matchesReportSearch(search, turma.nome_classe) || classIds.has(Number(turma.id)))
    .map((turma) => {
      if (!search || matchesReportSearch(search, turma.nome_classe)) return turma;
      const alunosCorrespondentes = alunos.filter((aluno) => Number(aluno.classe_id) === Number(turma.id));
      const presencas = alunosCorrespondentes.reduce((total, aluno) => total + Number(aluno.presencas || 0), 0);
      const totalAulas = alunosCorrespondentes.reduce((total, aluno) =>
        total + Number(aluno.presencas || 0) + Number(aluno.faltas || 0), 0);
      return {
        ...turma,
        total_alunos: alunosCorrespondentes.length,
        total_presencas: presencas,
        media_presenca: totalAulas ? (presencas / totalAulas) * 100 : 0,
      };
    });
  const frequencias = (report?.frequencias || []).filter((item) =>
    matchesReportSearch(search, item.aluno_nome, item.classe_nome));

  return { alunos, turmas, frequencias };
}

function renderRelatorioAluno(report, search = '') {
  const tbody = document.querySelector('#relatorioAlunoTableBody');
  const historyBody = document.querySelector('#relatorioAlunoHistoricoBody');
  const card = document.querySelector('#relatorioAlunoSummary');

  if (!tbody) return;

  if (!report || !report.aluno || !matchesReportSearch(search, report.aluno.nome, report.aluno.classe_nome)) {
    tbody.innerHTML = '<tr><td colspan="7" class="text-center text-muted">Nenhum dado disponível.</td></tr>';
    if (historyBody) {
      historyBody.innerHTML = '<tr><td colspan="3" class="text-center text-muted">Selecione um aluno para visualizar o histórico.</td></tr>';
    }
    if (card) {
      card.innerHTML = '<span class="badge bg-secondary">Selecione um aluno</span>';
    }
    return;
  }

  const taxa = Number(report.taxaFrequencia ?? 0);
  const statusClass = taxa >= 75 ? 'bg-success' : 'bg-danger';
  const statusLabel = taxa >= 75 ? 'Frequência OK' : 'Risco de Evasão';
  const faltasDatas = report.faltasDatas || [];
  const faltasFormatadas = faltasDatas.length
    ? faltasDatas.map(formatAttendanceDate).join(', ')
    : 'Nenhuma falta registrada';

  tbody.innerHTML = `
    <tr>
      <td>${escapeHtml(report.aluno.nome)}</td>
      <td>${escapeHtml(report.aluno.classe_nome || 'Sem turma')}</td>
      <td>${report.totalAulas ?? 0}</td>
      <td>${report.totalPresencas ?? 0}</td>
      <td>${report.totalFaltas ?? 0}</td>
      <td>${formatPercent(taxa)}</td>
      <td><span class="badge ${statusClass}">${statusLabel}</span></td>
    </tr>
  `;

  if (historyBody) {
    const history = report.historicoFrequencia || [];
    historyBody.innerHTML = history.length
      ? history.map((frequencia) => {
        const presente = Number(frequencia.presente) === 1;
        return `
          <tr>
            <td>${formatAttendanceDate(frequencia.data_aula)}</td>
            <td>${escapeHtml(frequencia.classe_nome || report.aluno.classe_nome || '—')}</td>
            <td><span class="badge ${presente ? 'bg-success' : 'bg-danger'}">${presente ? 'Presente' : 'Faltou'}</span></td>
          </tr>
        `;
      }).join('')
      : '<tr><td colspan="3" class="text-center text-muted">Ainda não há frequência registrada para este aluno.</td></tr>';
  }

  if (card) {
    card.innerHTML = `
      <div class="d-flex flex-column flex-md-row justify-content-between align-items-md-center gap-2">
        <div>
          <small class="text-muted d-block">Aluno selecionado</small>
          <strong>${escapeHtml(report.aluno.nome)}</strong>
        </div>
        <span class="badge ${statusClass}">${statusLabel}</span>
      </div>
      <div class="mt-3">
        <small class="text-muted d-block">Aulas em que faltou</small>
        <strong>${faltasFormatadas}</strong>
      </div>
    `;
  }
}

function formatAttendanceDate(dateValue) {
  const dateOnly = String(dateValue).slice(0, 10);
  const date = new Date(`${dateOnly}T00:00:00`);
  return Number.isNaN(date.getTime())
    ? dateValue
    : date.toLocaleDateString('pt-BR');
}

function renderRelatorioClasse(report, search = '') {
  const tbody = document.querySelector('#relatorioClasseTableBody');
  const title = document.querySelector('#relatorioClasseTitle');
  const resumo = document.querySelector('#relatorioClasseResumo');

  if (!tbody) return;

  if (!report || !report.classe) {
    tbody.innerHTML = '<tr><td colspan="5" class="text-center text-muted">Nenhuma turma selecionada.</td></tr>';
    if (title) title.textContent = 'Selecione uma turma';
    if (resumo) resumo.innerHTML = '';
    return;
  }

  if (title) title.textContent = report.classe.nome_classe;

  const classMatches = matchesReportSearch(search, report.classe.nome_classe);
  const alunos = (report.alunos || []).filter((aluno) => classMatches || matchesReportSearch(search, aluno.nome));
  const totalAlunos = alunos.length;
  const mediaFrequencia = totalAlunos > 0
    ? alunos.reduce((total, aluno) => total + Number(aluno.frequencia || 0), 0) / totalAlunos
    : 0;

  if (resumo) {
    resumo.innerHTML = `
      <div class="row g-3">
        <div class="col-md-4">
          <div class="border rounded p-3 h-100 bg-light-subtle">
            <small class="text-muted">Total de alunos</small>
            <div class="fs-4 fw-bold">${totalAlunos}</div>
          </div>
        </div>
        <div class="col-md-4">
          <div class="border rounded p-3 h-100 bg-light-subtle">
            <small class="text-muted">Média de frequência</small>
            <div class="fs-4 fw-bold">${formatPercent(mediaFrequencia)}</div>
          </div>
        </div>
        <div class="col-md-4">
          <div class="border rounded p-3 h-100 bg-light-subtle">
            <small class="text-muted">Situação geral</small>
            <div class="fs-5 fw-semibold ${mediaFrequencia >= 75 ? 'text-success' : 'text-danger'}">
              ${mediaFrequencia >= 75 ? 'Regular' : 'Atenção'}
            </div>
          </div>
        </div>
      </div>
    `;
  }

  if (!alunos.length) {
    tbody.innerHTML = '<tr><td colspan="5" class="text-center text-muted">Nenhum aluno corresponde à busca nesta turma.</td></tr>';
    return;
  }

  tbody.innerHTML = alunos
    .map((aluno) => {
      const taxa = Number(aluno.frequencia ?? 0);
      const statusLabel = taxa >= 75 ? 'Regular' : 'Atenção';
      const statusClass = taxa >= 75 ? 'bg-success' : 'bg-warning text-dark';

      return `
        <tr>
          <td>${escapeHtml(aluno.nome)}</td>
          <td>${aluno.presencas ?? 0}</td>
          <td>${aluno.faltas ?? 0}</td>
          <td>${formatPercent(taxa)}</td>
          <td><span class="badge ${statusClass}">${statusLabel}</span></td>
        </tr>
      `;
    })
    .join('');
}

function renderRelatorioGeral(report, search = '') {
  const turmaBody = document.querySelector('#relatorioGeralTurmasTableBody');
  const alunoBody = document.querySelector('#relatorioGeralAlunosTableBody');
  const resumo = document.querySelector('#relatorioGeralResumo');

  const filteredReport = getFilteredGeneralReport(report, search);
  const matchingAlunos = filteredReport.alunos;
  const matchingTurmas = filteredReport.turmas;

  if (turmaBody) {
    if (!matchingTurmas.length) {
      turmaBody.innerHTML = '<tr><td colspan="4" class="text-center text-muted">Nenhuma turma corresponde à busca.</td></tr>';
    } else {
      turmaBody.innerHTML = matchingTurmas
        .map((turma) => `
          <tr>
            <td>${escapeHtml(turma.nome_classe)}</td>
            <td>${turma.total_alunos ?? 0}</td>
            <td>${turma.total_presencas ?? 0}</td>
            <td>${formatPercent(turma.media_presenca ?? 0)}</td>
          </tr>
        `)
        .join('');
    }
  }

  if (alunoBody) {
    if (!matchingAlunos.length) {
      alunoBody.innerHTML = '<tr><td colspan="6" class="text-center text-muted">Nenhum aluno corresponde à busca.</td></tr>';
    } else {
      alunoBody.innerHTML = matchingAlunos
        .map((aluno) => {
          const taxa = Number(aluno.frequencia ?? 0);
          const statusLabel = taxa >= 75 ? 'Regular' : 'Atenção';
          const statusClass = taxa >= 75 ? 'bg-success' : 'bg-warning text-dark';

          return `
            <tr>
              <td>${escapeHtml(aluno.nome)}</td>
              <td>${escapeHtml(aluno.classe_nome || 'Sem turma')}</td>
              <td>${aluno.presencas ?? 0}</td>
              <td>${aluno.faltas ?? 0}</td>
              <td>${formatPercent(taxa)}</td>
              <td><span class="badge ${statusClass}">${statusLabel}</span></td>
            </tr>
          `;
        })
        .join('');
    }
  }

  if (resumo) {
    const totalPresencas = matchingAlunos.reduce((total, aluno) => total + Number(aluno.presencas || 0), 0);
    const totalFaltas = matchingAlunos.reduce((total, aluno) => total + Number(aluno.faltas || 0), 0);
    const summary = {
      totalAlunos: matchingAlunos.length,
      totalClasses: matchingTurmas.length,
      totalPresencas,
      mediaGeral: matchingAlunos.length
        ? matchingAlunos.reduce((total, aluno) => total + Number(aluno.frequencia || 0), 0) / matchingAlunos.length
        : 0,
    };
    resumo.innerHTML = `
      <div class="row g-3">
        <div class="col-md-3">
          <div class="border rounded p-3 h-100 bg-light-subtle">
            <small class="text-muted">Alunos</small>
            <div class="fs-4 fw-bold">${summary.totalAlunos ?? 0}</div>
          </div>
        </div>
        <div class="col-md-3">
          <div class="border rounded p-3 h-100 bg-light-subtle">
            <small class="text-muted">Turmas</small>
            <div class="fs-4 fw-bold">${summary.totalClasses ?? 0}</div>
          </div>
        </div>
        <div class="col-md-3">
          <div class="border rounded p-3 h-100 bg-light-subtle">
            <small class="text-muted">Presenças</small>
            <div class="fs-4 fw-bold">${summary.totalPresencas ?? 0}</div>
          </div>
        </div>
        <div class="col-md-3">
          <div class="border rounded p-3 h-100 bg-light-subtle">
            <small class="text-muted">Média geral</small>
            <div class="fs-4 fw-bold">${formatPercent(summary.mediaGeral ?? 0)}</div>
          </div>
        </div>
      </div>
    `;

    const reportTaxa = document.querySelector('#reportTaxa');
    const reportAlunos = document.querySelector('#reportAlunos');
    const reportTurmas = document.querySelector('#reportTurmas');
    if (reportTaxa) reportTaxa.textContent = formatPercent(summary.mediaGeral);
    if (reportAlunos) reportAlunos.textContent = summary.totalAlunos;
    if (reportTurmas) reportTurmas.textContent = summary.totalClasses;
  }
}

function formatAgendaDate(dateValue) {
  if (!dateValue) return 'Sem data';
  const normalized = new Date(`${dateValue}T00:00:00`);
  if (Number.isNaN(normalized.getTime())) {
    return dateValue;
  }

  return normalized.toLocaleDateString('pt-BR', { day: '2-digit', month: '2-digit' });
}

function renderAgendaSummary(agendas) {
  const list = document.querySelector('#agendaList');
  if (!list) return;

  const items = (agendas || []).slice(0, 4);
  if (!items.length) {
    list.innerHTML = '<li><div><strong>Sem eventos</strong><small>Cadastre uma nova agenda para acompanhar o calendário.</small></div></li>';
    return;
  }

  list.innerHTML = items
    .map((agenda) => {
      const dateParts = formatAgendaDate(agenda.data_evento).split('/');
      const day = dateParts.length === 2 ? dateParts[0] : '--';
      const month = dateParts.length === 2 ? dateParts[1] : '';
      return `
      <li>
        <span class="event-date" aria-label="Data ${escapeHtml(formatAgendaDate(agenda.data_evento))}">
          <strong>${escapeHtml(day)}</strong>
          <small>${escapeHtml(month)}</small>
        </span>
        <div class="event-details">
          <strong title="${escapeHtml(agenda.titulo)}">${escapeHtml(agenda.titulo)}</strong>
          <small>${escapeHtml(agenda.horario || 'Horário não informado')} · ${escapeHtml(agenda.local || 'Local não informado')}</small>
        </div>
      </li>
    `;
    })
    .join('');
}

function renderAgendaRows(agendas) {
  const tableBody = document.querySelector('#agendaTableBody');

  if (!tableBody) return;

  if (!agendas.length) {
    tableBody.innerHTML = '<tr><td colspan="6" class="text-center text-muted">Nenhuma agenda cadastrada.</td></tr>';
    return;
  }

  tableBody.innerHTML = agendas
    .map((agenda) => `
      <tr>
        <td>${agenda.titulo}</td>
        <td>${agenda.descricao || 'Sem descrição'}</td>
        <td>${formatAgendaDate(agenda.data_evento)}</td>
        <td>${agenda.horario || '—'}</td>
        <td>${agenda.local || '—'}</td>
        <td>
          <button class="btn btn-sm btn-outline-primary btn-edit-agenda" type="button" data-agenda-id="${agenda.id}" data-agenda='${JSON.stringify(agenda).replace(/'/g, '&apos;')}'>Editar</button>
          <button class="btn btn-sm btn-outline-danger btn-delete-agenda" type="button" data-agenda-id="${agenda.id}" data-agenda-titulo="${agenda.titulo}">Excluir</button>
        </td>
      </tr>
    `)
    .join('');

  bindAgendaEditButtons();
  bindAgendaDeleteButtons();
}

async function loadAgendas() {
  try {
    const agendas = await getAgendas();
    renderAgendaSummary(agendas);
    renderAgendaRows(agendas);
    return agendas;
  } catch (error) {
    console.error('Erro ao carregar agendas:', error);
    renderAgendaSummary([]);
    renderAgendaRows([]);
    showToast('Erro ao carregar a agenda.', 'error');
    return [];
  }
}

async function loadAlunos() {
  try {
    const alunos = await getAlunos();
    renderAlunoRows(alunos, '#alunosTableBody');
    renderAlunoRows(alunos, '#alunosTableBodySection');

    return alunos;
  } catch (error) {
    console.error('Erro ao carregar alunos:', error);
    renderAlunoRows([], '#alunosTableBody');
    renderAlunoRows([], '#alunosTableBodySection');
    showToast('Erro ao carregar a lista de alunos.', 'error');
    return [];
  }
}

async function loadClasses() {
  try {
    const classes = await getClasses();
    state.classes = classes;
    renderClassRows(classes);

    const selects = document.querySelectorAll('.classeSelect, .attendance-class');
    selects.forEach((select) => {
      select.innerHTML = '<option value="">Escolha a turma</option>' + classes
        .map((item) => `<option value="${item.id}">${item.nome_classe}</option>`)
        .join('');
    });

    return classes;
  } catch (error) {
    console.error('Erro ao carregar turmas:', error);
    state.classes = [];
    renderClassRows([]);
    showToast('Erro ao carregar a lista de turmas.', 'error');
    return [];
  }
}

async function loadProfessores() {
  try {
    state.professores = await getProfessores();
    refreshClassTeacherOptions();
    return state.professores;
  } catch (error) {
    console.error('Erro ao carregar professores:', error);
    state.professores = [];
    refreshClassTeacherOptions();
    showToast(error.message || 'Não foi possível carregar os professores.', 'error');
    return [];
  }
}

function refreshClassTeacherOptions() {
  const selects = [...document.querySelectorAll('.classe-professor')];
  const selectedIds = new Set(selects.map((select) => select.value).filter(Boolean));

  selects.forEach((select) => {
    const currentValue = select.value;
    select.innerHTML = '<option value="">Não definido</option>' + state.professores
      .map((professor) => `<option value="${Number(professor.id)}">${escapeHtml(professor.nome)}</option>`)
      .join('');
    select.value = currentValue;

    [...select.options].forEach((option) => {
      if (option.value && option.value !== currentValue && selectedIds.has(option.value)) {
        option.disabled = true;
      }
    });
  });
}

async function loadUsuarios() {
  try {
    const usuarios = await getUsuarios();
    renderUsuarioRows(usuarios);
    return usuarios;
  } catch (error) {
    console.error('Erro ao carregar usuários:', error);
    renderUsuarioRows([]);
    showToast('Erro ao carregar a lista de usuários.', 'error');
    return [];
  }
}

function renderCargoRows(cargos) {
  const tableBody = document.querySelector('#cargosTableBody');
  if (!tableBody) return;

  if (!cargos.length) {
    tableBody.innerHTML = '<tr><td colspan="3" class="text-center text-muted">Nenhum cargo cadastrado.</td></tr>';
    return;
  }

  tableBody.innerHTML = cargos
    .map((cargo) => `
      <tr>
        <td>${cargo.nome}</td>
        <td><span class="badge ${cargo.ativo ? 'bg-success' : 'bg-secondary'}">${cargo.ativo ? 'Ativo' : 'Inativo'}</span></td>
        <td class="text-end">
          <button type="button" class="btn btn-sm btn-outline-primary me-2 btn-edit-cargo" data-cargo-id="${cargo.id}" data-cargo-nome="${cargo.nome}">Editar</button>
          <button type="button" class="btn btn-sm btn-outline-danger btn-delete-cargo" data-cargo-id="${cargo.id}" data-cargo-nome="${cargo.nome}">Excluir</button>
        </td>
      </tr>
    `)
    .join('');

  document.querySelectorAll('.btn-edit-cargo').forEach((button) => {
    button.addEventListener('click', () => {
      const cargoForm = document.querySelector('#cargoForm');
      const cargoId = document.querySelector('#cargoId');
      const cargoNome = document.querySelector('#cargoNome');
      const cargo = button.dataset.cargoNome || '';

      if (cargoForm && cargoId && cargoNome) {
        cargoId.value = button.dataset.cargoId || '';
        cargoNome.value = cargo;
        cargoNome.focus();
      }
    });
  });

  document.querySelectorAll('.btn-delete-cargo').forEach((button) => {
    button.addEventListener('click', async () => {
      const cargoId = Number(button.dataset.cargoId || 0);
      const nome = button.dataset.cargoNome || 'este cargo';
      const confirmDelete = window.confirm(`Deseja realmente excluir "${nome}"?`);

      if (!confirmDelete || !cargoId) return;

      try {
        await deleteCargo(cargoId);
        showToast('Cargo excluído com sucesso!', 'success');
        await loadCargos();
        await loadAlunos();
      } catch (error) {
        console.error('Erro ao excluir cargo:', error);
        showToast(error.message || 'Não foi possível excluir o cargo.', 'error');
      }
    });
  });
}

async function loadCargos() {
  try {
    const cargos = await getCargos();
    renderCargoRows(cargos || []);
    populateCargoSelects(cargos || []);
    return cargos || [];
  } catch (error) {
    console.error('Erro ao carregar cargos:', error);
    renderCargoRows([]);
    showToast('Erro ao carregar os cargos.', 'error');
    return [];
  }
}

function populateCargoSelects(cargos) {
  const cargoSelects = document.querySelectorAll('#newAlunoCargo, #editAlunoCargo');
  cargoSelects.forEach((select) => {
    const currentValue = select.value || 'Membro';
    const options = [
      '<option value="">Selecione o cargo</option>',
      ...cargos.map((cargo) => `<option value="${cargo.nome}">${cargo.nome}</option>`),
      '<option value="Membro">Membro</option>',
    ];
    select.innerHTML = options.join('');
    if (Array.from(select.options).some((option) => option.value === currentValue)) {
      select.value = currentValue;
    }
  });
}

function bindAgendaEditButtons() {
  document.querySelectorAll('.btn-edit-agenda').forEach((button) => {
    button.addEventListener('click', () => {
      const agenda = JSON.parse(button.dataset.agenda || '{}');
      const modal = document.querySelector('#editAgendaModal');
      const form = document.querySelector('#editAgendaForm');
      const inputTitulo = document.querySelector('#editAgendaTitulo');
      const inputDescricao = document.querySelector('#editAgendaDescricao');
      const inputData = document.querySelector('#editAgendaData');
      const inputHorario = document.querySelector('#editAgendaHorario');
      const inputLocal = document.querySelector('#editAgendaLocal');

      if (!modal || !form || !inputTitulo || !inputDescricao || !inputData || !inputHorario || !inputLocal) return;

      inputTitulo.value = agenda.titulo || '';
      inputDescricao.value = agenda.descricao || '';
      inputData.value = agenda.data_evento || '';
      inputHorario.value = agenda.horario || '';
      inputLocal.value = agenda.local || '';
      form.dataset.agendaId = String(agenda.id || '');

      if (window.bootstrap) {
        new window.bootstrap.Modal(modal).show();
      }
    });
  });
}

function bindAgendaDeleteButtons() {
  document.querySelectorAll('.btn-delete-agenda').forEach((button) => {
    button.addEventListener('click', async () => {
      const agendaId = Number(button.dataset.agendaId);
      const agendaTitulo = button.dataset.agendaTitulo || 'esta agenda';
      const confirmed = window.confirm(`Deseja realmente excluir "${agendaTitulo}"?`);
      if (!confirmed) return;

      try {
        await deleteAgenda(agendaId);
        showToast('Agenda excluída com sucesso!', 'success');
        await Promise.all([loadAgendas(), loadDashboardStats()]);
      } catch (error) {
        console.error('Erro ao excluir agenda:', error);
        showToast(error.message || 'Não foi possível excluir a agenda.', 'error');
      }
    });
  });
}

function bindNewAgendaForm() {
  const form = document.querySelector('#newAgendaForm');
  if (!form) return;

  form.addEventListener('submit', async (event) => {
    event.preventDefault();

    const titulo = document.querySelector('#newAgendaTitulo')?.value.trim();
    const descricao = document.querySelector('#newAgendaDescricao')?.value.trim();
    const dataEvento = document.querySelector('#newAgendaData')?.value;
    const horario = document.querySelector('#newAgendaHorario')?.value.trim();
    const local = document.querySelector('#newAgendaLocal')?.value.trim();

    if (!titulo || !dataEvento) {
      showToast('Preencha o título e a data da agenda.', 'error');
      return;
    }

    try {
      await createAgenda({ titulo, descricao, data_evento: dataEvento, horario, local });
      showToast('Agenda cadastrada com sucesso!', 'success');
      form.reset();
      const modal = document.querySelector('#newAgendaModal');
      if (window.bootstrap && modal) {
        window.bootstrap.Modal.getInstance(modal)?.hide();
      }
      await Promise.all([loadAgendas(), loadDashboardStats()]);
    } catch (error) {
      console.error('Erro ao criar agenda:', error);
      showToast(error.message || 'Não foi possível cadastrar a agenda.', 'error');
    }
  });
}

function bindEditAgendaForm() {
  const form = document.querySelector('#editAgendaForm');
  if (!form) return;

  form.addEventListener('submit', async (event) => {
    event.preventDefault();

    const agendaId = Number(form.dataset.agendaId || 0);
    const titulo = document.querySelector('#editAgendaTitulo')?.value.trim();
    const descricao = document.querySelector('#editAgendaDescricao')?.value.trim();
    const dataEvento = document.querySelector('#editAgendaData')?.value;
    const horario = document.querySelector('#editAgendaHorario')?.value.trim();
    const local = document.querySelector('#editAgendaLocal')?.value.trim();

    if (!agendaId || !titulo || !dataEvento) {
      showToast('Título e data da agenda são obrigatórios.', 'error');
      return;
    }

    try {
      await updateAgenda(agendaId, { titulo, descricao, data_evento: dataEvento, horario, local });
      showToast('Agenda atualizada com sucesso!', 'success');
      form.reset();
      const modal = document.querySelector('#editAgendaModal');
      if (window.bootstrap && modal) {
        window.bootstrap.Modal.getInstance(modal)?.hide();
      }
      await Promise.all([loadAgendas(), loadDashboardStats()]);
    } catch (error) {
      console.error('Erro ao atualizar agenda:', error);
      showToast(error.message || 'Não foi possível atualizar a agenda.', 'error');
    }
  });
}

async function loadLogoToDataUrl(key) {
  const logoPath = LOGO_CONFIG[key]?.src;
  if (!logoPath) {
    return null;
  }

  const response = await fetch(logoPath);
  if (!response.ok) {
    throw new Error(`Não foi possível carregar o logotipo ${key}.`);
  }

  const blob = await response.blob();
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onloadend = () => resolve(reader.result);
    reader.onerror = () => reject(new Error(`Não foi possível ler o logotipo ${key}.`));
    reader.readAsDataURL(blob);
  });
}

async function exportDashboardPdf() {
  const { jsPDF } = window.jspdf || {};
  if (!jsPDF) {
    showToast('Não foi possível exportar o PDF neste momento.', 'error');
    return;
  }

  try {
    const [stats, alunos, classes, agendas] = await Promise.all([
      getDashboardStats(),
      getAlunos(),
      getClasses(),
      getAgendas(),
    ]);

    const doc = new jsPDF();
    const logoKeys = ['igreja', 'educacaoCrista', 'ebd'];

    const logoData = {};
    for (const key of logoKeys) {
      logoData[key] = await loadLogoToDataUrl(key);
    }

    const imageWidth = 38;
    const imageHeight = 28;
    const gap = 12;
    const startX = 14;
    let xPosition = startX;

    doc.setFillColor(255, 255, 255);
    doc.rect(0, 0, 210, 52, 'F');

    logoKeys.forEach((key) => {
      const dataUrl = logoData[key];
      if (dataUrl) {
        try {
          doc.addImage(dataUrl, 'PNG', xPosition, 12, imageWidth, imageHeight);
          xPosition += imageWidth + gap;
        } catch (error) {
          console.warn(`Não foi possível carregar a imagem ${key}:`, error);
        }
      }
    });

    doc.setFontSize(18);
    doc.text('Solution Sunday School (SSS)', 14, 24);
    doc.setFontSize(11);
    doc.text('Relatório de presença, alunos e turmas', 14, 32);

    doc.setFontSize(12);
    doc.text('Resumo geral', 14, 46);
    doc.setFontSize(10);
    const summaryY = 54;
    doc.text(`- Total de alunos: ${stats.totalAlunos ?? 0}`, 14, summaryY);
    doc.text(`- Turmas cadastradas: ${stats.totalClasses ?? 0}`, 14, summaryY + 8);
    doc.text(`- Presenças registradas: ${stats.presencas ?? 0}`, 14, summaryY + 16);
    doc.text(`- Taxa de presença: ${stats.taxaPresenca ?? 0}%`, 14, summaryY + 24);

    let yPos = 90;
    doc.setFontSize(12);
    doc.text('Turmas', 14, yPos);
    doc.setFontSize(10);
    classes.forEach((classe) => {
      const alunosNaTurma = alunos.filter((aluno) => Number(aluno.classe_id) === Number(classe.id)).length;
      doc.text(`- ${classe.nome_classe}: ${alunosNaTurma} aluno(s)`, 18, yPos + 8);
      yPos += 8;
    });

    yPos += 12;
    doc.setFontSize(12);
    doc.text('Alunos', 14, yPos);
    doc.setFontSize(10);
    alunos.slice(0, 12).forEach((aluno) => {
      doc.text(`- ${aluno.nome} (${aluno.classe_nome || 'Sem turma'})`, 18, yPos + 8);
      yPos += 8;
    });

    yPos += 18;
    doc.setFontSize(12);
    doc.text('Agenda', 14, yPos);
    doc.setFontSize(10);
    agendas.slice(0, 8).forEach((agenda) => {
      const label = `${agenda.data_evento} - ${agenda.titulo}`;
      const lines = doc.splitTextToSize(label, 170);
      doc.text(lines, 18, yPos + 8);
      yPos += 10;
    });

    doc.save('relatorio-sss.pdf');
    showToast('PDF exportado com sucesso!', 'success');
  } catch (error) {
    console.error('Erro ao exportar PDF:', error);
    showToast('Não foi possível gerar o relatório em PDF.', 'error');
  }
}

function getReportInstitutionName() {
  try {
    const church = JSON.parse(localStorage.getItem('sssChurch') || 'null');
    return church?.nome_institucao || 'Instituição não identificada';
  } catch (error) {
    console.warn('Não foi possível recuperar a instituição da sessão.', error);
    return 'Instituição não identificada';
  }
}

async function exportAttendanceReportPdf() {
  const { jsPDF } = window.jspdf || {};
  if (!jsPDF) {
    showToast('Não foi possível exportar o PDF neste momento.', 'error');
    return;
  }

  try {
    const filters = getCurrentReportFilters();
    const search = normalizedReportSearch(document.querySelector('#relatorioBusca')?.value || '');
    const selectedClassId = Number(document.querySelector('#classeRelatorioSelect')?.value || 0);
    const selectedStudentId = Number(document.querySelector('#alunoRelatorioSelect')?.value || 0);
    const studentName = document.querySelector('#relatorioAlunoNome')?.value.trim() || '';
    const [report, classReport, individualReport] = await Promise.all([
      getRelatorioGeral(filters),
      selectedClassId ? getRelatorioClasse(selectedClassId, filters) : Promise.resolve(null),
      studentName
        ? getRelatorioAlunoPorNome(studentName, filters)
        : selectedStudentId
          ? getRelatorioAluno(selectedStudentId, filters)
          : Promise.resolve(null),
    ]);
    if (!Array.isArray(report.frequencias)) {
      throw new Error('Atualize o backend local e tente exportar o relatório novamente.');
    }
    const filteredReport = getFilteredGeneralReport(report, search);
    const { alunos: filteredAlunos, turmas: filteredTurmas, frequencias: filteredFrequencias } = filteredReport;

    const doc = new jsPDF();
    const pageWidth = doc.internal.pageSize.getWidth();
    const pageHeight = doc.internal.pageSize.getHeight();
    const margin = 14;
    const contentWidth = pageWidth - margin * 2;
    const bottomLimit = pageHeight - 16;
    const logoKeys = ['igreja', 'educacaoCrista', 'ebd'];
    const logoData = {};

    await Promise.all(logoKeys.map(async (key) => {
      try {
        logoData[key] = await loadLogoToDataUrl(key);
      } catch (error) {
        console.warn(`Não foi possível carregar o logotipo ${key}:`, error);
        logoData[key] = null;
      }
    }));

    doc.setTextColor(25, 55, 60);
    doc.setFont('helvetica', 'bold');
    doc.setFontSize(15);
    doc.text('Solution Sunday School (SSS)', pageWidth / 2, 16, { align: 'center' });
    doc.setFont('helvetica', 'normal');
    doc.setFontSize(10);
    doc.text(getReportInstitutionName(), pageWidth / 2, 22, { align: 'center' });

    const logoWidth = 25;
    const logoHeight = 17;
    const logoCenters = [pageWidth * 0.25, pageWidth * 0.5, pageWidth * 0.75];
    logoKeys.forEach((key, index) => {
      if (!logoData[key]) return;

      try {
        doc.addImage(logoData[key], 'PNG', logoCenters[index] - logoWidth / 2, 26, logoWidth, logoHeight);
      } catch (error) {
        console.warn(`Não foi possível inserir o logotipo ${key} no PDF:`, error);
      }
    });

    doc.setDrawColor(210, 224, 224);
    doc.line(margin, 47, pageWidth - margin, 47);
    doc.setFont('helvetica', 'bold');
    doc.setFontSize(14);
    doc.text('Relatório Geral de Frequência', pageWidth / 2, 55, { align: 'center' });
    doc.setFont('helvetica', 'normal');
    doc.setFontSize(9);
    doc.setTextColor(90, 105, 110);
    const yearLabel = filters.ano === 'todos' ? 'Todos os anos' : filters.ano;
    const quarterLabel = reportQuarterName(filters.trimestre);
    const searchLabel = document.querySelector('#relatorioBusca')?.value.trim() || 'sem filtro';
    const metadata = [
      `Ano: ${yearLabel}  |  Trimestre: ${quarterLabel}`,
      `Busca: ${searchLabel}  |  Gerado em: ${new Date().toLocaleString('pt-BR')}`,
    ];
    const metadataLines = metadata.flatMap((line) => doc.splitTextToSize(line, contentWidth));
    doc.text(metadataLines, pageWidth / 2, 61, { align: 'center' });

    let currentY = Math.max(74, 61 + metadataLines.length * 4.5);
    const startNewPage = () => {
      doc.addPage();
      currentY = 16;
    };
    const ensureSpace = (height) => {
      if (currentY + height > bottomLimit) {
        startNewPage();
      }
    };
    const drawSectionTitle = (title) => {
      ensureSpace(20);
      doc.setFont('helvetica', 'bold');
      doc.setFontSize(11);
      doc.setTextColor(25, 55, 60);
      doc.text(title, margin, currentY + 4);
      currentY += 8;
    };
    const drawTable = (columns, rows) => {
      const rowPadding = 3;
      const lineHeight = 4.2;
      const headerHeight = 9;
      const drawHeader = () => {
        let xPosition = margin;
        doc.setFont('helvetica', 'bold');
        doc.setFontSize(8);
        doc.setTextColor(255, 255, 255);
        columns.forEach((column) => {
          doc.setFillColor(12, 125, 121);
          doc.setDrawColor(220, 230, 230);
          doc.rect(xPosition, currentY, column.width, headerHeight, 'FD');
          doc.text(column.label, xPosition + 2, currentY + 5.8, {
            maxWidth: column.width - 4,
          });
          xPosition += column.width;
        });
        currentY += headerHeight;
      };

      ensureSpace(headerHeight + 1);
      drawHeader();

      const tableRows = rows.length
        ? rows
        : [columns.map((_, index) => (index === 0 ? 'Sem registros para exibir.' : '—'))];
      tableRows.forEach((row) => {
        const values = columns.map((_, index) => String(row[index] ?? '—'));
        const wrappedValues = values.map((value, index) => doc.splitTextToSize(value, columns[index].width - 4));
        const rowHeight = Math.max(8, Math.max(...wrappedValues.map((lines) => lines.length)) * lineHeight + rowPadding * 2);

        if (currentY + rowHeight > bottomLimit) {
          startNewPage();
          drawHeader();
        }

        let xPosition = margin;
        doc.setFont('helvetica', 'normal');
        doc.setFontSize(8);
        doc.setTextColor(45, 55, 60);
        columns.forEach((column, index) => {
          doc.setDrawColor(215, 225, 225);
          doc.setFillColor(255, 255, 255);
          doc.rect(xPosition, currentY, column.width, rowHeight, 'FD');
          doc.text(wrappedValues[index], xPosition + 2, currentY + rowPadding + 3.2, {
            lineHeightFactor: 1.15,
          });
          xPosition += column.width;
        });
        currentY += rowHeight;
      });

      currentY += 5;
    };

    const totalPresencasFiltradas = filteredAlunos.reduce((total, aluno) => total + Number(aluno.presencas || 0), 0);
    const totalFaltasFiltradas = filteredAlunos.reduce((total, aluno) => total + Number(aluno.faltas || 0), 0);
    const mediaFiltrada = filteredAlunos.length
      ? filteredAlunos.reduce((total, aluno) => total + Number(aluno.frequencia || 0), 0) / filteredAlunos.length
      : 0;
    const summary = {
      totalAlunos: filteredAlunos.length,
      totalClasses: filteredTurmas.length,
      totalPresencas: totalPresencasFiltradas,
      totalFaltas: totalFaltasFiltradas,
      mediaGeral: mediaFiltrada,
    };
    const frequencies = filteredFrequencias;
    const lessonDates = new Set(frequencies.map((item) => item.data_aula));
    const summaryRows = [
      ['Alunos matriculados', summary.totalAlunos ?? 0],
      ['Turmas', summary.totalClasses ?? 0],
      ['Datas com frequência registrada', lessonDates.size],
      ['Presenças registradas', summary.totalPresencas ?? 0],
      ['Faltas registradas', summary.totalFaltas ?? 0],
      ['Média geral de frequência', formatPercent(summary.mediaGeral ?? 0)],
    ];

    drawSectionTitle('Resumo geral');
    drawTable([
      { label: 'Indicador', width: contentWidth * 0.68 },
      { label: 'Resultado', width: contentWidth * 0.32 },
    ], summaryRows);

    drawSectionTitle('Resumo por turma');
    drawTable([
      { label: 'Turma', width: contentWidth * 0.34 },
      { label: 'Alunos', width: contentWidth * 0.14 },
      { label: 'Presenças', width: contentWidth * 0.17 },
      { label: 'Frequência média', width: contentWidth * 0.2 },
      { label: 'Faltas', width: contentWidth * 0.15 },
    ], filteredTurmas.map((turma) => {
      const faltas = frequencies.filter((item) => Number(item.classe_id) === Number(turma.id) && Number(item.presente) !== 1).length;
      return [
        turma.nome_classe,
        turma.total_alunos ?? 0,
        turma.total_presencas ?? 0,
        formatPercent(turma.media_presenca ?? 0),
        faltas,
      ];
    }));

    drawSectionTitle('Resumo por aluno');
    drawTable([
      { label: 'Aluno', width: contentWidth * 0.3 },
      { label: 'Turma', width: contentWidth * 0.25 },
      { label: 'Presenças', width: contentWidth * 0.13 },
      { label: 'Faltas', width: contentWidth * 0.1 },
      { label: 'Frequência', width: contentWidth * 0.22 },
    ], filteredAlunos.map((aluno) => [
      aluno.nome,
      aluno.classe_nome || 'Sem turma',
      aluno.presencas ?? 0,
      aluno.faltas ?? 0,
      formatPercent(aluno.frequencia ?? 0),
    ]));

    drawSectionTitle('Frequência detalhada por turma');
    const detailColumns = [
      { label: 'Data', width: contentWidth * 0.18 },
      { label: 'Nome do aluno', width: contentWidth * 0.6 },
      { label: 'Presença', width: contentWidth * 0.22 },
    ];
    const classes = filteredTurmas;
    if (!classes.length) {
      drawTable(detailColumns, [['—', 'Nenhuma turma cadastrada.', '—']]);
    } else {
      classes.forEach((turma) => {
        ensureSpace(20);
        doc.setFont('helvetica', 'bold');
        doc.setFontSize(10);
        doc.setTextColor(25, 55, 60);
        doc.text(turma.nome_classe, margin, currentY + 4);
        currentY += 7;

        const classRows = frequencies
          .filter((item) => Number(item.classe_id) === Number(turma.id))
          .map((item) => [
            formatAttendanceDate(item.data_aula),
            item.aluno_nome,
            Number(item.presente) === 1 ? 'Presente' : 'Faltou',
          ]);
        drawTable(detailColumns, classRows.length
          ? classRows
          : [['—', 'Sem registros de frequência nesta turma.', '—']]);
      });
    }

    if (classReport?.classe) {
      const classMatches = matchesReportSearch(search, classReport.classe.nome_classe);
      const classAlunos = (classReport.alunos || []).filter((aluno) =>
        classMatches || matchesReportSearch(search, aluno.nome));
      drawSectionTitle(`Relatório por turma: ${classReport.classe.nome_classe}`);
      drawTable([
        { label: 'Aluno', width: contentWidth * 0.34 },
        { label: 'Presenças', width: contentWidth * 0.16 },
        { label: 'Faltas', width: contentWidth * 0.16 },
        { label: 'Frequência', width: contentWidth * 0.18 },
        { label: 'Situação', width: contentWidth * 0.16 },
      ], classAlunos.map((aluno) => [
        aluno.nome,
        aluno.presencas ?? 0,
        aluno.faltas ?? 0,
        formatPercent(aluno.frequencia ?? 0),
        Number(aluno.frequencia ?? 0) >= 75 ? 'Regular' : 'Atenção',
      ]));
    }

    if (
      individualReport?.aluno &&
      matchesReportSearch(search, individualReport.aluno.nome, individualReport.aluno.classe_nome)
    ) {
      drawSectionTitle(`Relatório individual: ${individualReport.aluno.nome}`);
      drawTable([
        { label: 'Aluno', width: contentWidth * 0.3 },
        { label: 'Aulas', width: contentWidth * 0.12 },
        { label: 'Presenças', width: contentWidth * 0.16 },
        { label: 'Faltas', width: contentWidth * 0.12 },
        { label: 'Frequência', width: contentWidth * 0.3 },
      ], [[
        individualReport.aluno.nome,
        individualReport.totalAulas ?? 0,
        individualReport.totalPresencas ?? 0,
        individualReport.totalFaltas ?? 0,
        formatPercent(individualReport.taxaFrequencia ?? 0),
      ]]);
      drawTable([
        { label: 'Data da aula', width: contentWidth * 0.28 },
        { label: 'Turma', width: contentWidth * 0.42 },
        { label: 'Status', width: contentWidth * 0.3 },
      ], (individualReport.historicoFrequencia || []).map((item) => [
        formatAttendanceDate(item.data_aula),
        item.classe_nome || individualReport.aluno.classe_nome || '—',
        Number(item.presente) === 1 ? 'Presente' : 'Faltou',
      ]));
    }

    const pageCount = doc.internal.getNumberOfPages();
    for (let page = 1; page <= pageCount; page += 1) {
      doc.setPage(page);
      doc.setFont('helvetica', 'normal');
      doc.setFontSize(8);
      doc.setTextColor(115, 125, 130);
      doc.text(`Página ${page} de ${pageCount}`, pageWidth - margin, pageHeight - 7, { align: 'right' });
    }

    doc.save('relatorio-sss-frequencia.pdf');
    showToast('Relatório de frequência exportado com sucesso!', 'success');
  } catch (error) {
    console.error('Erro ao exportar relatório de frequência:', error);
    showToast(error.message || 'Não foi possível gerar o relatório em PDF.', 'error');
  }
}

function formatLocalDateInput(date) {
  const year = date.getFullYear();
  const month = String(date.getMonth() + 1).padStart(2, '0');
  const day = String(date.getDate()).padStart(2, '0');
  return `${year}-${month}-${day}`;
}

function escapeHtml(value) {
  return String(value).replace(/[&<>"']/g, (character) => ({
    '&': '&amp;',
    '<': '&lt;',
    '>': '&gt;',
    '"': '&quot;',
    "'": '&#39;',
  })[character]);
}

function showAttendanceFeedback(message, type = 'danger') {
  const feedback = document.querySelector('#attendanceFeedback');
  if (!feedback) return;
  feedback.className = `alert alert-${type} mb-0`;
  feedback.textContent = message;
}

function renderAttendanceRoster(alunos, frequencias) {
  const roster = document.querySelector('#attendanceRoster');
  const count = document.querySelector('#attendanceRosterCount');
  const saveButton = document.querySelector('#btnSaveClassAttendance');
  const allPresentButton = document.querySelector('#btnMarcarTodosPresentes');
  const existingStatus = document.querySelector('#attendanceExistingStatus');
  if (!roster) return;

  const currentStatus = new Map(frequencias.map((item) => [Number(item.aluno_id), Number(item.presente)]));
  const existing = frequencias.length > 0;
  if (existingStatus) {
    existingStatus.className = `badge ${existing ? 'text-bg-success' : 'text-bg-secondary'} align-self-center`;
    existingStatus.textContent = existing
      ? `Chamada já lançada (${frequencias.length} de ${alunos.length} alunos) — pode editar`
      : 'Chamada ainda não lançada';
  }
  if (count) count.textContent = `${alunos.length} ${alunos.length === 1 ? 'aluno' : 'alunos'}`;
  if (saveButton) saveButton.disabled = alunos.length === 0;
  if (allPresentButton) allPresentButton.disabled = alunos.length === 0;

  if (alunos.length === 0) {
    roster.innerHTML = '<div class="alert alert-light mb-0">Não há alunos matriculados nesta turma.</div>';
    return;
  }

  roster.innerHTML = `
    <table class="table table-hover align-middle mb-0 attendance-table">
      <thead class="table-light">
        <tr><th scope="col">Aluno</th><th scope="col" class="text-end">Frequência</th></tr>
      </thead>
      <tbody>
        ${alunos.map((aluno) => {
    const status = currentStatus.has(Number(aluno.id)) ? currentStatus.get(Number(aluno.id)) : 1;
    return `
          <tr data-student-id="${Number(aluno.id)}">
            <th scope="row" class="fw-semibold">${escapeHtml(aluno.nome)}</th>
            <td>
              <div class="attendance-toggle-group" role="group" aria-label="Frequência de ${escapeHtml(aluno.nome)}">
                <button type="button" class="btn btn-sm attendance-toggle present ${status === 1 ? 'active' : ''}" data-presente="1" aria-pressed="${status === 1}">Presente</button>
                <button type="button" class="btn btn-sm attendance-toggle absent ${status === 0 ? 'active' : ''}" data-presente="0" aria-pressed="${status === 0}">Faltou</button>
              </div>
            </td>
          </tr>`;
  }).join('')}
      </tbody>
    </table>
  `;
}

async function loadAttendanceRoster() {
  const classSelect = document.querySelector('#select-classe-chamada');
  const dateInput = document.querySelector('#data-aula-chamada');
  const roster = document.querySelector('#attendanceRoster');
  const saveButton = document.querySelector('#btnSaveClassAttendance');
  const allPresentButton = document.querySelector('#btnMarcarTodosPresentes');
  const existingStatus = document.querySelector('#attendanceExistingStatus');
  const classeId = Number(classSelect?.value || 0);
  const dataAula = dateInput?.value || '';
  const loadId = ++state.attendanceLoadId;

  const feedback = document.querySelector('#attendanceFeedback');
  if (feedback) {
    feedback.className = 'alert d-none mb-0';
    feedback.textContent = '';
  }
  if (saveButton) saveButton.disabled = true;
  if (allPresentButton) allPresentButton.disabled = true;
  if (existingStatus) {
    existingStatus.className = 'badge text-bg-secondary align-self-center';
    existingStatus.textContent = 'Selecione uma turma e a data';
  }
  if (!classeId || !dataAula) {
    if (roster) roster.innerHTML = '<div class="alert alert-light mb-0">Selecione uma turma e a data da aula.</div>';
    return;
  }

  if (roster) roster.innerHTML = '<div class="alert alert-info mb-0">Carregando alunos da turma...</div>';
  try {
    const [alunos, frequencias] = await Promise.all([
      getAlunosPorClasse(classeId),
      getFrequenciasDaClasse(classeId, dataAula),
    ]);
    if (loadId !== state.attendanceLoadId) return;
    renderAttendanceRoster(alunos, frequencias);
  } catch (error) {
    if (loadId !== state.attendanceLoadId) return;
    console.error('Erro ao carregar chamada da turma:', error);
    if (roster) roster.innerHTML = `<div class="alert alert-danger mb-0">${escapeHtml(error.message || 'Não foi possível carregar a turma.')}</div>`;
  }
}

function bindPresenceForm() {
  if (state.presenceBound) return;
  state.presenceBound = true;

  const form = document.querySelector('#frequenciaFormSection');
  const classSelect = document.querySelector('#select-classe-chamada');
  const dateInput = document.querySelector('#data-aula-chamada');
  const roster = document.querySelector('#attendanceRoster');
  const quickForm = document.querySelector('#quickAttendanceForm');
  const quickClassSelect = document.querySelector('#quickClassSelect');
  const quickDateInput = document.querySelector('#quickAttendanceDate');
  const markAllButton = document.querySelector('#btnMarcarTodosPresentes');
  const saveButton = document.querySelector('#btnSaveClassAttendance');

  if (dateInput) dateInput.value = formatLocalDateInput(new Date());
  if (quickDateInput) quickDateInput.value = formatLocalDateInput(new Date());
  classSelect?.addEventListener('change', loadAttendanceRoster);
  dateInput?.addEventListener('change', loadAttendanceRoster);

  quickForm?.addEventListener('submit', (event) => {
    event.preventDefault();
    if (!classSelect || !dateInput || !quickClassSelect?.value || !quickDateInput?.value) return;
    classSelect.value = quickClassSelect.value;
    dateInput.value = quickDateInput.value;
    activateSection('frequencia');
    loadAttendanceRoster();
  });

  roster?.addEventListener('click', (event) => {
    const button = event.target.closest('.attendance-toggle');
    if (!button) return;
    const row = button.closest('[data-student-id]');
    if (!row) return;
    row.querySelectorAll('.attendance-toggle').forEach((toggle) => {
      const active = toggle === button;
      toggle.classList.toggle('active', active);
      toggle.setAttribute('aria-pressed', String(active));
    });
  });

  markAllButton?.addEventListener('click', () => {
    roster?.querySelectorAll('tr[data-student-id]').forEach((row) => {
      const presentButton = row.querySelector('.attendance-toggle[data-presente="1"]');
      row.querySelectorAll('.attendance-toggle').forEach((button) => {
        const active = button === presentButton;
        button.classList.toggle('active', active);
        button.setAttribute('aria-pressed', String(active));
      });
    });
  });

  form?.addEventListener('submit', async (event) => {
    event.preventDefault();
    const classeId = Number(classSelect?.value || 0);
    const dataAula = dateInput?.value || '';
    const rows = [...(roster?.querySelectorAll('tr[data-student-id]') || [])];
    if (!classeId || !dataAula || rows.length === 0) {
      showAttendanceFeedback('Selecione uma turma com alunos e informe a data da aula.');
      return;
    }

    const registros = rows.map((row) => ({
      aluno_id: Number(row.dataset.studentId),
      presente: Number(row.querySelector('.attendance-toggle.active')?.dataset.presente),
    }));
    if (registros.some((item) => !item.aluno_id || ![0, 1].includes(item.presente))) {
      showAttendanceFeedback('Defina Presente ou Faltou para todos os alunos antes de salvar.');
      return;
    }

    if (saveButton) {
      saveButton.disabled = true;
      saveButton.dataset.originalText = saveButton.textContent;
      saveButton.innerHTML = '<span class="spinner-border spinner-border-sm me-2" aria-hidden="true"></span>Salvando...';
    }
    if (classSelect) classSelect.disabled = true;
    if (dateInput) dateInput.disabled = true;
    try {
      const result = await saveFrequenciaClasse({ classe_id: classeId, data_aula: dataAula, registros });
      await loadAttendanceRoster();
      showAttendanceFeedback(result.message || 'Frequência da turma salva com sucesso.', 'success');
      showToast('Frequência da turma salva com sucesso!', 'success');
      await Promise.all([
        loadDashboardStats(),
        loadRelatorioClasseData(),
        loadRelatorioGeralData(),
        loadRelatorioTrimestreData(),
      ]);
    } catch (error) {
      console.error('Erro ao salvar frequência da turma:', error);
      showAttendanceFeedback(error.message || 'Não foi possível salvar a frequência da turma.');
      showToast(error.message || 'Não foi possível salvar a frequência da turma.', 'error');
    } finally {
      if (saveButton) {
        saveButton.textContent = saveButton.dataset.originalText || 'Salvar Frequência da Classe';
        delete saveButton.dataset.originalText;
        saveButton.disabled = rows.length === 0;
      }
      if (classSelect) classSelect.disabled = false;
      if (dateInput) dateInput.disabled = false;
    }
  });
}

function bindAlunoEditForm() {
  const form = document.querySelector('#editAlunoForm');
  if (!form) return;

  form.addEventListener('submit', async (event) => {
    event.preventDefault();

    const alunoId = Number(form.dataset.alunoId || 0);
    const nome = document.querySelector('#editAlunoNome')?.value.trim();
    const idade = Number(document.querySelector('#editAlunoIdade')?.value || 0);
    const classeId = Number(document.querySelector('#editAlunoTurma')?.value || 0);
    const cargo = document.querySelector('#editAlunoCargo')?.value || 'Membro';

    if (!alunoId || !nome || !classeId || !Number.isInteger(idade) || idade < 0 || !cargo) {
      showToast('Preencha nome, idade, turma e cargo corretamente.', 'error');
      return;
    }

    try {
      await updateAluno(alunoId, { nome, idade, classe_id: classeId, cargo });
      showToast('Aluno atualizado com sucesso!', 'success');

      const modalElement = document.querySelector('#editAlunoModal');
      const modal = window.bootstrap ? window.bootstrap.Modal.getInstance(modalElement) : null;
      if (modal) modal.hide();
      form.reset();

      await Promise.all([loadDashboardStats(), loadAlunos(), loadProfessores()]);
    } catch (error) {
      console.error('Erro ao atualizar aluno:', error);
      showToast(error.message || 'Não foi possível atualizar o aluno.', 'error');
    }
  });
}

function bindNewAlunoForm() {
  const form = document.querySelector('#newAlunoForm');
  if (!form) return;

  form.addEventListener('submit', async (event) => {
    event.preventDefault();

    const nome = document.querySelector('#newAlunoNome')?.value.trim();
    const idade = Number(document.querySelector('#newAlunoIdade')?.value || 0);
    const classeId = Number(document.querySelector('#newAlunoTurma')?.value || 0);
    const cargo = document.querySelector('#newAlunoCargo')?.value || 'Membro';

    if (!nome || !Number.isInteger(idade) || idade < 0 || !classeId || !cargo) {
      showToast('Preencha nome, idade, turma e cargo antes de salvar.', 'error');
      return;
    }

    try {
      await createAluno({ nome, idade, classe_id: classeId, cargo });
      showToast('Aluno cadastrado com sucesso!', 'success');
      form.reset();
      const modalElement = document.querySelector('#newAlunoModal');
      const modal = window.bootstrap ? window.bootstrap.Modal.getInstance(modalElement) : null;
      if (modal) modal.hide();
      await Promise.all([loadDashboardStats(), loadAlunos(), loadProfessores()]);
    } catch (error) {
      console.error('Erro ao cadastrar aluno:', error);
      showToast(error.message || 'Não foi possível cadastrar o aluno.', 'error');
    }
  });
}

function bindNewClasseForm() {
  const form = document.querySelector('#newClasseForm');
  const classIdInput = document.querySelector('#classeId');
  const title = document.querySelector('#newClasseModalLabel');
  const submitButton = document.querySelector('#btnSalvarClasse');
  const classTable = document.querySelector('#classesTableBody');
  const newClassButton = document.querySelector('#btnNovaTurma');
  if (!form || state.classesBound) return;
  state.classesBound = true;

  const resetClassForm = () => {
    form.reset();
    if (classIdInput) classIdInput.value = '';
    if (title) title.textContent = 'Nova turma';
    if (submitButton) submitButton.textContent = 'Salvar turma';
    refreshClassTeacherOptions();
  };

  newClassButton?.addEventListener('click', resetClassForm);

  form.addEventListener('change', (event) => {
    if (event.target.closest('.classe-professor')) {
      refreshClassTeacherOptions();
    }
  });

  classTable?.addEventListener('click', (event) => {
    const button = event.target.closest('.btn-edit-classe');
    if (!button) return;
    const classe = state.classes.find((item) => Number(item.id) === Number(button.dataset.classeId));
    if (!classe) {
      showToast('Não foi possível carregar os dados desta turma. Atualize a listagem e tente novamente.', 'error');
      return;
    }

    form.reset();
    if (classIdInput) classIdInput.value = String(classe.id);
    document.querySelector('#newClasseNome').value = classe.nome_classe || '';
    document.querySelector('#classeProfessorOficial').value = String(classe.professor_oficial_id || '');
    document.querySelector('#classeProfessorAuxiliar1').value = String(classe.professor_auxiliar_1_id || '');
    document.querySelector('#classeProfessorAuxiliar2').value = String(classe.professor_auxiliar_2_id || '');
    if (title) title.textContent = 'Editar turma';
    if (submitButton) submitButton.textContent = 'Salvar alterações';
    refreshClassTeacherOptions();
  });

  form.addEventListener('submit', async (event) => {
    event.preventDefault();

    const nomeClasse = document.querySelector('#newClasseNome')?.value.trim();
    if (!nomeClasse) {
      showToast('Digite o nome da turma.', 'error');
      return;
    }

    const classeId = Number(classIdInput?.value || 0);
    const payload = {
      nome_classe: nomeClasse,
      professor_oficial_id: document.querySelector('#classeProfessorOficial')?.value || null,
      professor_auxiliar_1_id: document.querySelector('#classeProfessorAuxiliar1')?.value || null,
      professor_auxiliar_2_id: document.querySelector('#classeProfessorAuxiliar2')?.value || null,
    };
    const selectedProfessors = [
      payload.professor_oficial_id,
      payload.professor_auxiliar_1_id,
      payload.professor_auxiliar_2_id,
    ].filter(Boolean);
    if (new Set(selectedProfessors).size !== selectedProfessors.length) {
      showToast('Selecione professores diferentes para cada função.', 'error');
      return;
    }

    try {
      if (submitButton) {
        submitButton.disabled = true;
        submitButton.textContent = classeId ? 'Atualizando...' : 'Salvando...';
      }
      if (classeId) {
        await updateClasse(classeId, payload);
        showToast('Turma atualizada com sucesso!', 'success');
      } else {
        await createClasse(payload);
        showToast('Turma cadastrada com sucesso!', 'success');
      }

      const modalElement = document.querySelector('#newClasseModal');
      const modal = window.bootstrap ? window.bootstrap.Modal.getInstance(modalElement) : null;
      if (modal) modal.hide();
      resetClassForm();
      await Promise.all([loadClasses(), loadProfessores()]);
    } catch (error) {
      console.error('Erro ao salvar turma:', error);
      showToast(error.message || 'Não foi possível salvar a turma.', 'error');
    } finally {
      if (submitButton) submitButton.disabled = false;
    }
  });
}

function bindNewUsuarioForm() {
  const form = document.querySelector('#newUsuarioForm');
  if (!form) return;

  form.addEventListener('submit', async (event) => {
    event.preventDefault();

    const nome = document.querySelector('#newUsuarioNome')?.value.trim();
    const login = document.querySelector('#newUsuarioLogin')?.value.trim();
    const senha = document.querySelector('#newUsuarioSenha')?.value;
    const nivelPerfil = document.querySelector('#newUsuarioPerfil')?.value;

    if (!nome || !login || !senha || !nivelPerfil) {
      showToast('Preencha todos os campos do perfil antes de salvar.', 'error');
      return;
    }

    try {
      await createUsuario({ nome, login, senha, nivel_perfil: nivelPerfil });
      showToast('Perfil cadastrado com sucesso!', 'success');
      form.reset();
      const modalElement = document.querySelector('#newUsuarioModal');
      const modal = window.bootstrap ? window.bootstrap.Modal.getInstance(modalElement) : null;
      if (modal) modal.hide();
      await loadUsuarios();
    } catch (error) {
      console.error('Erro ao cadastrar usuário:', error);
      showToast(error.message || 'Não foi possível cadastrar o perfil.', 'error');
    }
  });
}

function bindCargoForm() {
  const form = document.querySelector('#cargoForm');
  if (!form) return;

  form.addEventListener('submit', async (event) => {
    event.preventDefault();

    const cargoId = document.querySelector('#cargoId')?.value || '';
    const nome = document.querySelector('#cargoNome')?.value.trim() || '';

    if (!nome) {
      showToast('Informe o nome do cargo.', 'error');
      return;
    }

    try {
      if (cargoId) {
        await updateCargo(Number(cargoId), { nome });
        showToast('Cargo atualizado com sucesso!', 'success');
      } else {
        await createCargo({ nome });
        showToast('Cargo cadastrado com sucesso!', 'success');
      }

      form.reset();
      document.querySelector('#cargoId').value = '';
      await loadCargos();
      await loadAlunos();
    } catch (error) {
      console.error('Erro ao salvar cargo:', error);
      showToast(error.message || 'Não foi possível salvar o cargo.', 'error');
    }
  });
}

function populateRelatorioSelects(alunos, classes) {
  const alunoSelect = document.querySelector('#alunoRelatorioSelect');
  const classeSelect = document.querySelector('#classeRelatorioSelect');

  if (alunoSelect) {
    const options = ['<option value="">Selecione o aluno</option>']
      .concat(
        (alunos || []).map((aluno) => `<option value="${aluno.id}">${aluno.nome}</option>`),
      )
      .join('');
    alunoSelect.innerHTML = options;
  }

  if (classeSelect) {
    const options = ['<option value="">Selecione a turma</option>']
      .concat(
        (classes || []).map((classe) => `<option value="${classe.id}">${classe.nome_classe}</option>`),
      )
      .join('');
    classeSelect.innerHTML = options;
  }
}

async function loadRelatorioAlunoData() {
  const alunoSelect = document.querySelector('#alunoRelatorioSelect');
  const nomeInput = document.querySelector('#relatorioAlunoNome');
  const alunoId = Number(alunoSelect?.value || 0);
  const nomeBusca = nomeInput?.value.trim() || '';
  const filters = getCurrentReportFilters();
  const search = normalizedReportSearch(document.querySelector('#relatorioBusca')?.value || '');

  try {
    if (nomeBusca) {
      state.reportCache.aluno = await getRelatorioAlunoPorNome(nomeBusca, filters);
      renderRelatorioAluno(state.reportCache.aluno, search);
      return;
    }

    if (alunoId) {
      state.reportCache.aluno = await getRelatorioAluno(alunoId, filters);
      renderRelatorioAluno(state.reportCache.aluno, search);
      return;
    }

    const alunos = await getAlunos();
    if (alunos.length > 0) {
      state.reportCache.aluno = await getRelatorioAluno(alunos[0].id, filters);
      renderRelatorioAluno(state.reportCache.aluno, search);
      if (alunoSelect) alunoSelect.value = String(alunos[0].id);
    } else {
      state.reportCache.aluno = null;
      renderRelatorioAluno(null);
    }
  } catch (error) {
    console.error('Erro ao carregar relatório do aluno:', error);
    state.reportCache.aluno = null;
    renderRelatorioAluno(null);
    showToast(error.message || 'Não foi possível carregar o relatório do aluno.', 'error');
  }
}

async function loadRelatorioClasseData() {
  const classeSelect = document.querySelector('#classeRelatorioSelect');
  const classeId = Number(classeSelect?.value || 0);
  const filters = getCurrentReportFilters();
  const search = normalizedReportSearch(document.querySelector('#relatorioBusca')?.value || '');

  try {
    if (!classeSelect) {
      renderRelatorioClasse(null);
      return;
    }

    if (!classeId) {
      const classes = await getClasses();
      if (classes.length > 0) {
        classeSelect.value = String(classes[0].id);
        state.reportCache.classe = await getRelatorioClasse(classes[0].id, filters);
        renderRelatorioClasse(state.reportCache.classe, search);
        return;
      }

      state.reportCache.classe = null;
      renderRelatorioClasse(null);
      return;
    }

    state.reportCache.classe = await getRelatorioClasse(classeId, filters);
    renderRelatorioClasse(state.reportCache.classe, search);
  } catch (error) {
    console.error('Erro ao carregar relatório da turma:', error);
    state.reportCache.classe = null;
    renderRelatorioClasse(null);
    showToast(error.message || 'Não foi possível carregar o relatório da turma.', 'error');
  }
}

async function loadRelatorioGeralData() {
  try {
    state.reportCache.geral = await getRelatorioGeral(getCurrentReportFilters());
    const search = normalizedReportSearch(document.querySelector('#relatorioBusca')?.value || '');
    renderRelatorioGeral(state.reportCache.geral, search);
  } catch (error) {
    console.error('Erro ao carregar relatório geral:', error);
    state.reportCache.geral = null;
    renderRelatorioGeral(null);
    showToast(error.message || 'Não foi possível carregar o relatório geral.', 'error');
  }
}

function getCurrentReportFilters() {
  return {
    ano: document.querySelector('#anoRelatorioSelect')?.value || String(new Date().getFullYear()),
    trimestre: document.querySelector('#trimestreRelatorioSelect')?.value || 'todos',
  };
}

function applyReportSearch() {
  const search = normalizedReportSearch(document.querySelector('#relatorioBusca')?.value || '');
  renderRelatorioAluno(state.reportCache.aluno, search);
  renderRelatorioClasse(state.reportCache.classe, search);
  renderRelatorioGeral(state.reportCache.geral, search);
}

async function initializeReportYearOptions() {
  const yearSelect = document.querySelector('#anoRelatorioSelect');
  const quarterSelect = document.querySelector('#trimestreRelatorioSelect');
  const currentDate = new Date();
  const currentYear = String(currentDate.getFullYear());
  const currentQuarter = String(Math.floor(currentDate.getMonth() / 3) + 1);
  if (!yearSelect || !quarterSelect) return;

  yearSelect.innerHTML = '<option value="todos">Todos os anos</option>';
  try {
    const years = await getAttendanceYears();
    const availableYears = [...new Set([Number(currentYear), ...years.map(Number)])]
      .filter((year) => Number.isInteger(year))
      .sort((left, right) => right - left);
    yearSelect.innerHTML += availableYears
      .map((year) => `<option value="${year}">${year}</option>`)
      .join('');
  } catch (error) {
    console.error('Erro ao carregar anos disponíveis para os relatórios:', error);
    showToast(error.message || 'Não foi possível carregar os anos disponíveis.', 'error');
    yearSelect.innerHTML += `<option value="${currentYear}">${currentYear}</option>`;
  }

  yearSelect.value = currentYear;
  quarterSelect.value = currentQuarter;
}

function bindRelatorioControls() {
  if (state.reportControlsBound) return;
  state.reportControlsBound = true;

  const alunoSelect = document.querySelector('#alunoRelatorioSelect');
  const alunoInput = document.querySelector('#relatorioAlunoNome');
  const alunoButton = document.querySelector('#btnBuscarRelatorioAluno');
  const classeSelect = document.querySelector('#classeRelatorioSelect');
  const yearSelect = document.querySelector('#anoRelatorioSelect');
  const trimestreSelect = document.querySelector('#trimestreRelatorioSelect');
  const reportSearch = document.querySelector('#relatorioBusca');

  if (alunoButton) {
    alunoButton.addEventListener('click', loadRelatorioAlunoData);
  }

  if (alunoInput) {
    alunoInput.addEventListener('input', () => {
      if (alunoInput.value.trim() && alunoSelect) alunoSelect.value = '';
    });
    alunoInput.addEventListener('keydown', (event) => {
      if (event.key === 'Enter') {
        event.preventDefault();
        loadRelatorioAlunoData();
      }
    });
  }

  if (alunoSelect) {
    alunoSelect.addEventListener('change', () => {
      if (alunoSelect.value) {
        const nomeInput = document.querySelector('#relatorioAlunoNome');
        if (nomeInput) nomeInput.value = '';
      }
      loadRelatorioAlunoData();
    });
  }

  if (classeSelect) {
    classeSelect.addEventListener('change', loadRelatorioClasseData);
  }

  const reloadFilteredReports = () => Promise.all([
    loadRelatorioAlunoData(),
    loadRelatorioClasseData(),
    loadRelatorioGeralData(),
    loadRelatorioTrimestreData(),
  ]);
  yearSelect?.addEventListener('change', reloadFilteredReports);
  trimestreSelect?.addEventListener('change', reloadFilteredReports);
  reportSearch?.addEventListener('input', applyReportSearch);
  document.querySelector('#btnExportPdfRelatorio')?.addEventListener('click', exportAttendanceReportPdf);
}

function reportQuarterName(trimestre) {
  if (trimestre === 'todos') return 'Todos os trimestres';
  return document.querySelector('#trimestreRelatorioSelect')?.selectedOptions?.[0]?.textContent || `${trimestre}º Trimestre`;
}

function renderRelatorioTrimestre(report) {
  const resumo = document.querySelector('#trimestreRelatorioResumo');
  if (!resumo) return;

  if (!report || !report.resumo) {
    resumo.innerHTML = '<div class="alert alert-light mb-0">Nenhum dado disponível para este período.</div>';
    return;
  }

  const media = Number(report.resumo.mediaGeral ?? 0);
  const statusClass = media >= 75 ? 'success' : 'danger';
  const statusLabel = media >= 75 ? 'Regular' : 'Atenção';

  resumo.innerHTML = `
    <div class="row g-3">
      <div class="col-md-3">
        <div class="border rounded p-3 h-100 bg-light-subtle">
          <small class="text-muted">Período</small>
          <div class="fw-semibold">${escapeHtml(report.period_label || 'Período')}</div>
        </div>
      </div>
      <div class="col-md-3">
        <div class="border rounded p-3 h-100 bg-light-subtle">
          <small class="text-muted">Total de alunos</small>
          <div class="fs-4 fw-bold">${report.resumo.totalAlunos ?? 0}</div>
        </div>
      </div>
      <div class="col-md-3">
        <div class="border rounded p-3 h-100 bg-light-subtle">
          <small class="text-muted">Presenças</small>
          <div class="fs-4 fw-bold">${report.resumo.totalPresencas ?? 0}</div>
        </div>
      </div>
      <div class="col-md-3">
        <div class="border rounded p-3 h-100 bg-light-subtle">
          <small class="text-muted">Média geral</small>
          <div class="fs-4 fw-bold text-${statusClass}">${formatPercent(media)}</div>
          <span class="badge bg-${statusClass}">${statusLabel}</span>
        </div>
      </div>
    </div>
  `;
}

async function loadRelatorioTrimestreData() {
  try {
    const filters = getCurrentReportFilters();
    const trimestre = filters.trimestre === 'todos' ? 0 : Number(filters.trimestre);
    const report = await getRelatorioTrimestre(trimestre, filters.ano);
    renderRelatorioTrimestre(report);
  } catch (error) {
    console.error('Erro ao carregar relatório por trimestre:', error);
    renderRelatorioTrimestre(null);
    showToast(error.message || 'Não foi possível carregar o relatório do trimestre.', 'error');
  }
}

async function initialize() {
  renderLogos();
  bindAuthControls();
  bindPresenceForm();
  bindAlunoEditForm();
  bindNewAlunoForm();
  bindNewClasseForm();
  bindNewUsuarioForm();
  bindNewAgendaForm();
  bindEditAgendaForm();
  bindCargoForm();
  bindRelatorioControls();
  bindDashboardDetailsButton();

  const exportButton = document.querySelector('#btnExportPdf');

  if (exportButton) {
    exportButton.addEventListener('click', exportDashboardPdf);
  }

  renderAuthState();
  if (!localStorage.getItem('sssToken')) {
    activateSection('dashboard');
    return null;
  }

  activateSection('dashboard');

  const [stats, alunos, classes, usuarios, agendas, cargos, professores] = await Promise.all([
    loadDashboardStats(),
    loadAlunos(),
    loadClasses(),
    loadUsuarios(),
    loadAgendas(),
    loadCargos(),
    loadProfessores(),
  ]);

  populateRelatorioSelects(alunos || [], classes || []);
  await initializeReportYearOptions();
  await Promise.all([
    loadRelatorioAlunoData(),
    loadRelatorioClasseData(),
    loadRelatorioGeralData(),
    loadRelatorioTrimestreData(),
  ]);

  return { stats, alunos, classes, usuarios, agendas, professores };
}

if (document.readyState === 'loading') {
  document.addEventListener('DOMContentLoaded', initialize);
} else {
  initialize();
}

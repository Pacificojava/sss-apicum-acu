const { hostname, port } = window.location;
const isLocalHost = hostname === 'localhost' || hostname === '127.0.0.1' || hostname === '';
const API_BASE = isLocalHost && port !== '8080'
  ? `http://${hostname || 'localhost'}:8080`
  : '';

function getAuthToken() {
  return localStorage.getItem('sssToken') || '';
}

async function requestJson(url, options = {}) {
  const headers = {
    'Content-Type': 'application/json',
    ...(options.headers || {}),
  };

  const token = getAuthToken();
  if (token && !url.includes('/api/auth/')) {
    headers.Authorization = `Bearer ${token}`;
  }

  let response;
  try {
    response = await fetch(`${API_BASE}${url}`, {
      ...options,
      headers,
    });
  } catch {
    throw new Error('Não foi possível acessar o servidor local. Inicie o sistema com npm run dev e abra http://localhost:8080.');
  }

  const contentType = response.headers.get('content-type') || '';
  const isJson = contentType.includes('application/json');
  const payload = isJson ? await response.json() : await response.text();

  if (!response.ok) {
    const message = typeof payload === 'object' && payload && payload.error
      ? payload.error
      : response.status === 405
        ? 'A requisição chegou a um servidor sem essa rota. Inicie o sistema com npm run dev e abra http://localhost:8080.'
        : `O servidor respondeu com HTTP ${response.status}. Confirme que o backend local está atualizado.`;
    throw new Error(message);
  }

  if (!isJson) {
    throw new Error('A API retornou uma resposta inesperada. Inicie a versão local com npm run dev e abra http://localhost:8080.');
  }

  return payload;
}

export async function validarContexto(chaveContexto) {
  return requestJson('/api/auth/validar-contexto', {
    method: 'POST',
    body: JSON.stringify({ chave_contexto: chaveContexto }),
  });
}

export async function loginContexto(payload) {
  return requestJson('/api/auth/login', {
    method: 'POST',
    body: JSON.stringify(payload),
  });
}

export async function getClasses() {
  return requestJson('/api/classes');
}

export async function getProfessores() {
  return requestJson('/api/professores');
}

export async function getAgendas() {
  return requestJson('/api/agendas');
}

export async function getAlunos() {
  return requestJson('/api/alunos');
}

export async function getAlunosPorClasse(classeId) {
  return requestJson(`/api/alunos/classe/${encodeURIComponent(classeId)}`);
}

export async function getFrequenciasDaClasse(classeId, dataAula) {
  const params = new URLSearchParams({ classe_id: String(classeId), data_aula: dataAula });
  return requestJson(`/api/frequencias?${params.toString()}`);
}

export async function getUsuarios() {
  return requestJson('/api/usuarios');
}

export async function getCargos() {
  return requestJson('/api/cargos');
}

export async function createCargo(payload) {
  return requestJson('/api/cargos', {
    method: 'POST',
    body: JSON.stringify(payload),
  });
}

export async function updateCargo(id, payload) {
  return requestJson(`/api/cargos/${id}`, {
    method: 'PUT',
    body: JSON.stringify(payload),
  });
}

export async function deleteCargo(id) {
  return requestJson(`/api/cargos/${id}`, {
    method: 'DELETE',
  });
}

export async function getDashboardStats() {
  return requestJson('/api/dashboard/stats');
}

export async function getAttendanceYears() {
  return requestJson('/api/relatorios/anos');
}

export async function saveFrequenciaClasse(payload) {
  return requestJson('/api/frequencias/lote', {
    method: 'POST',
    body: JSON.stringify(payload),
  });
}

export async function createAluno(payload) {
  return requestJson('/api/alunos', {
    method: 'POST',
    body: JSON.stringify(payload),
  });
}

export async function createClasse(payload) {
  return requestJson('/api/classes', {
    method: 'POST',
    body: JSON.stringify(payload),
  });
}

export async function updateClasse(id, payload) {
  return requestJson(`/api/classes/${id}`, {
    method: 'PUT',
    body: JSON.stringify(payload),
  });
}

export async function createUsuario(payload) {
  return requestJson('/api/usuarios', {
    method: 'POST',
    body: JSON.stringify(payload),
  });
}

export async function createAgenda(payload) {
  return requestJson('/api/agendas', {
    method: 'POST',
    body: JSON.stringify(payload),
  });
}

export async function updateAgenda(id, payload) {
  return requestJson(`/api/agendas/${id}`, {
    method: 'PUT',
    body: JSON.stringify(payload),
  });
}

export async function deleteAgenda(id) {
  return requestJson(`/api/agendas/${id}`, {
    method: 'DELETE',
  });
}

export async function updateAluno(id, payload) {
  return requestJson(`/api/alunos/${id}`, {
    method: 'PUT',
    body: JSON.stringify(payload),
  });
}

export async function deleteAluno(id) {
  return requestJson(`/api/alunos/${id}`, {
    method: 'DELETE',
  });
}

function reportFilterQuery(filters = {}) {
  const params = new URLSearchParams();
  if (filters.ano) params.set('ano', String(filters.ano));
  if (filters.trimestre) params.set('trimestre', String(filters.trimestre));
  return params.toString();
}

export async function getRelatorioAluno(id, filters = {}) {
  const query = reportFilterQuery(filters);
  return requestJson(`/api/relatorios/aluno/${id}${query ? `?${query}` : ''}`);
}

export async function getRelatorioAlunoPorNome(nome, filters = {}) {
  const params = new URLSearchParams({ nome });
  const query = reportFilterQuery(filters);
  new URLSearchParams(query).forEach((value, key) => params.set(key, value));
  return requestJson(`/api/relatorios/aluno?${params.toString()}`);
}

export async function getRelatorioClasse(classeId, filters = {}) {
  const query = reportFilterQuery(filters);
  return requestJson(`/api/relatorios/classe/${classeId}${query ? `?${query}` : ''}`);
}

export async function getRelatorioGeral(filters = {}) {
  const query = reportFilterQuery(filters);
  return requestJson(`/api/relatorios/geral${query ? `?${query}` : ''}`);
}

export async function getRelatorioTrimestre(trimestre, ano = 'todos') {
  const params = new URLSearchParams({ ano: String(ano) });
  return requestJson(`/api/relatorios/trimestre/${trimestre}?${params.toString()}`);
}

// Regras do registro de validade. Não mexe na tela nem no armazenamento.
// Validade registrada não é editada: erro de digitação se cancela e se registra de novo.
(function (app) {
  'use strict';

  const baseVazia = () => ({ produtos: [], registros: [] });
  const soNumeros = (texto) => String(texto || '').replace(/\D/g, '');

  function acharPorCodigo(base, codigo) {
    const limpo = soNumeros(codigo);
    return limpo ? base.produtos.find((p) => p.codigo === limpo) : undefined;
  }

  // Mesmo nome é o mesmo produto, a não ser que os códigos de barras sejam diferentes.
  function acharPorNome(base, nome, codigo = '') {
    const chave = app.chaveProduto(nome || '');
    const limpo = soNumeros(codigo);
    return base.produtos.find((p) => app.chaveProduto(p.nome) === chave && (!limpo || !p.codigo || p.codigo === limpo));
  }

  // Devolve uma base nova; a antiga não muda. Com erro, nada é salvo.
  function registrar(base, dados, hoje, id) {
    const nome = (dados.nome || '').trim();
    const codigo = soNumeros(dados.codigo);
    const existente = acharPorCodigo(base, codigo) || (nome ? acharPorNome(base, nome, codigo) : undefined);

    const erros = [];
    if (!existente && !nome) erros.push('Escreva o nome do produto.');
    if (!Number.isInteger(dados.validade)) erros.push('Informe a validade.');
    if (!Number.isInteger(dados.quantidade) || dados.quantidade < 1) erros.push('Informe a quantidade em unidades.');
    if (erros.length) return { base, registro: null, erros };

    const produto = existente
      ? { ...existente, codigo: existente.codigo || codigo }
      : { id: 'p-' + id, codigo, nome, setor: (dados.setor || '').trim() || 'Outros' };
    const produtos = existente ? base.produtos.map((p) => (p.id === produto.id ? produto : p)) : [...base.produtos, produto];
    const registro = {
      id, produtoId: produto.id, validade: dados.validade, quantidade: dados.quantidade,
      lote: (dados.lote || '').trim(), registradoEm: hoje, canceladoEm: null,
    };
    if (dados.loja) registro.loja = dados.loja;
    return { base: { produtos, registros: [...base.registros, registro] }, registro, erros: [] };
  }

  function cancelarRegistro(base, id, hoje) {
    return { produtos: base.produtos, registros: base.registros.map((r) => (r.id === id && r.canceladoEm === null ? { ...r, canceladoEm: hoje } : r)) };
  }

  // Lê o valor do campo de data (aaaa-mm-dd). Recusa data impossível ou ano muito fora.
  function dataDoCampo(texto, hoje) {
    const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(texto || '');
    if (!m) return null;
    const numero = app.numeroDoDia(Number(m[1]), Number(m[2]), Number(m[3]));
    if (app.formatarData(numero) !== `${m[3]}/${m[2]}/${m[1]}`) return null;
    return numero < hoje - 730 || numero > hoje + 3650 ? null : numero;
  }

  function alertaDeValidade(validade, hoje) {
    const dias = validade - hoje;
    const emDias = dias === 0 ? 'hoje' : dias === 1 ? 'amanhã' : `em ${dias} dias`;
    if (dias < 0) return { nivel: 'urgente', texto: 'Já venceu. Não pode ser vendido. Separe e avise o gerente.' };
    if (dias <= app.DIAS_PARA_RETIRAR) return { nivel: 'urgente', texto: `Vence ${emDias}: não vai para a venda. No recebimento, recuse ou avise o gerente.` };
    if (dias <= app.DIAS_PARA_PROMOCAO) return { nivel: 'atencao', texto: `Vence ${emDias}. Validade curta: avise o gerente.` };
    return { nivel: 'ok', texto: `Vence ${emDias}.` };
  }

  function lerBase(texto) {
    if (!texto) return { base: baseVazia(), erro: false };
    try {
      const base = JSON.parse(texto);
      if (Array.isArray(base.produtos) && Array.isArray(base.registros)) return { base, erro: false };
    } catch (e) { /* cai no aviso abaixo */ }
    return { base: baseVazia(), erro: true };
  }

  function celula(valor) {
    // Sem aspas nem espaços no começo: o Excel os descarta e leria o resto como fórmula.
    const texto = String(valor).replace(/[;\r\n]+/g, ',').replace(/\t/g, ' ').replace(/"/g, '″').trim();
    return /^[=+\-@＝＋－＠]/.test(texto) ? "'" + texto : texto;
  }

  function exportarCSV(base) {
    const produtos = new Map(base.produtos.map((p) => [p.id, p]));
    const linhas = base.registros.map((r) => {
      const p = produtos.get(r.produtoId) || { nome: '?', setor: '', codigo: '' };
      return [p.nome, p.setor, p.codigo, r.lote, r.quantidade, app.formatarData(r.validade),
        app.formatarData(r.registradoEm), r.canceladoEm === null ? '' : 'cancelado'].map(celula).join(';');
    });
    return ['produto;setor;código;lote;unidades;validade;registrado em;situação', ...linhas].join('\n');
  }

  const CHAVE = 'plantao-registros';

  // Se o que estava salvo não puder ser lido, guarda uma cópia antes de alguém gravar por cima.
  function carregarBase(armazenamento) {
    let texto = null;
    try { texto = armazenamento.getItem(CHAVE); } catch (e) {
      return { base: baseVazia(), aviso: 'Este navegador não deixa guardar dados. Nada ficará salvo.' };
    }
    const r = lerBase(texto);
    if (!r.erro) return { base: r.base, aviso: '' };
    try { armazenamento.setItem(CHAVE + '-copia', texto); } catch (e) { /* sem espaço */ }
    return { base: r.base, aviso: 'Não consegui ler os registros salvos. Guardei uma cópia. Avise quem cuida do aplicativo.' };
  }

  function gravarBase(armazenamento, base) {
    try { armazenamento.setItem(CHAVE, JSON.stringify(base)); return true; } catch (e) { return false; }
  }

  // "retirar": vencido ou a 5 dias. "avisar": validade curta, falar com o gerente.
  function tipoDeTarefa(registro, hoje) {
    const dias = registro.validade - hoje;
    if (dias <= app.DIAS_PARA_RETIRAR) return 'retirar';
    return dias <= app.DIAS_PARA_PROMOCAO ? 'avisar' : null;
  }

  function tarefasDeHoje(base, hoje) {
    const produtos = new Map(base.produtos.map((p) => [p.id, p]));
    const pendentes = [];
    const feitas = [];
    let semTarefa = 0;
    for (const r of base.registros) {
      if (r.canceladoEm !== null) continue;
      const tipo = tipoDeTarefa(r, hoje);
      if (!tipo) { semTarefa++; continue; }
      const p = produtos.get(r.produtoId) || { nome: '?', setor: 'Outros' };
      const tarefa = { id: r.id, tipo, nome: p.nome, setor: p.setor, lote: r.lote, quantidade: r.quantidade, validade: r.validade, dias: r.validade - hoje };
      const feitaEm = r.feitas && r.feitas[tipo];
      if (feitaEm === undefined || feitaEm === null) pendentes.push(tarefa);
      else if (feitaEm === hoje) feitas.push(tarefa);
    }
    pendentes.sort((a, b) => a.dias - b.dias || a.nome.localeCompare(b.nome));
    const grupos = [];
    for (const tarefa of pendentes) {
      const grupo = grupos.find((g) => g.setor === tarefa.setor);
      if (grupo) grupo.tarefas.push(tarefa); else grupos.push({ setor: tarefa.setor, tarefas: [tarefa] });
    }
    return { grupos, feitas, semTarefa, total: pendentes.length };
  }

  // Marca (ou, com dia null, desmarca) a tarefa. A validade nunca muda.
  function marcarTarefa(base, id, tipo, dia, agora) {
    return { produtos: base.produtos, registros: base.registros.map((r) => (r.id === id ? { ...r, feitas: { ...r.feitas, [tipo]: dia }, ...(agora ? { mudadoEm: agora } : {}) } : r)) };
  }

  const TITULOS = { retirar: 'Tirar da venda', avisar: 'Avisar o gerente' };

  function resumoDoDia(base, hoje) {
    const { grupos, total } = tarefasDeHoje(base, hoje);
    const linhas = [`Validades de ${app.formatarData(hoje)}: ${total} ${total === 1 ? 'pendência' : 'pendências'}.`];
    for (const g of grupos) {
      linhas.push('', g.setor);
      for (const t of g.tarefas) linhas.push(`- ${TITULOS[t.tipo]}: ${t.nome}, ${app.unidades(t.quantidade)} registradas, validade ${app.formatarData(t.validade)}`);
    }
    return linhas.join('\n').replace(/\b1 unidade registradas/g, '1 unidade registrada');
  }

  // Rascunho: o que foi preenchido e ainda não foi salvo. Some só depois de salvar.
  const CHAVE_RASCUNHO = 'plantao-rascunho';

  function guardarRascunho(armazenamento, campos) {
    const preenchido = ['codigo', 'nome', 'validade', 'quantidade', 'lote'].some((c) => campos[c]);
    try {
      if (preenchido) armazenamento.setItem(CHAVE_RASCUNHO, JSON.stringify(campos));
      else armazenamento.removeItem(CHAVE_RASCUNHO);
    } catch (e) { /* sem armazenamento: o registro continua funcionando */ }
  }

  function carregarRascunho(armazenamento) {
    try { return JSON.parse(armazenamento.getItem(CHAVE_RASCUNHO)); } catch (e) { return null; }
  }

  Object.assign(app, { guardarRascunho, carregarRascunho, carregarBase, gravarBase, tarefasDeHoje, marcarTarefa, resumoDoDia, TITULOS_DE_TAREFA: TITULOS, acharPorCodigo, acharPorNome, registrar, cancelarRegistro, dataDoCampo, alertaDeValidade, lerBase, exportarCSV });
})(window.Plantao = window.Plantao || {});

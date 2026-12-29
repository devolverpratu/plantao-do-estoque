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
    const texto = String(valor).replace(/[;\r\n]+/g, ',');
    return /^[=+\-@]/.test(texto) ? "'" + texto : texto;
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

  Object.assign(app, { acharPorCodigo, acharPorNome, registrar, cancelarRegistro, dataDoCampo, alertaDeValidade, lerBase, exportarCSV });
})(window.Plantao = window.Plantao || {});

// Junta o que está no aparelho com o que está no banco. Não conhece tela nem Firebase.
// Só vai para o banco o registro marcado com a loja (feito depois do login existir).
(function (app) {
  'use strict';
  const LOJA = 'loja01';
  const COLECOES = ['produtos', 'registros'];

  // Documento do banco fora do formato é ignorado: não entra no aparelho nem é sobrescrito.
  const texto = (v) => typeof v === 'string';
  const inteiro = Number.isInteger;
  const objeto = (v) => v !== null && typeof v === 'object' && !Array.isArray(v);
  const VALIDO = {
    produtos: (d) => texto(d.nome) && d.nome.trim() !== '' && texto(d.setor) && texto(d.codigo),
    registros: (d) => texto(d.produtoId) && inteiro(d.validade) && inteiro(d.quantidade) && d.quantidade > 0
      && texto(d.lote) && inteiro(d.registradoEm) && (d.canceladoEm === null || inteiro(d.canceladoEm)) && d.loja === LOJA
      && (d.mudadoEm === undefined || inteiro(d.mudadoEm))
      && (d.feitas === undefined || (objeto(d.feitas) && Object.values(d.feitas).every((v) => v === null || inteiro(v)))),
  };
  const valido = (colecao, id, d) => objeto(d) && d.id === id && VALIDO[colecao](d);

  // Cancelamento nunca volta atrás. Em "já tirei/já avisei", vale a mudança mais nova.
  function juntarRegistro(aqui, banco) {
    const bancoEhMaisNovo = (banco.mudadoEm || 0) > (aqui.mudadoEm || 0);
    const [velho, novo] = bancoEhMaisNovo ? [aqui, banco] : [banco, aqui];
    const junto = { ...aqui, canceladoEm: banco.canceladoEm === null ? aqui.canceladoEm : banco.canceladoEm };
    if (aqui.feitas || banco.feitas) junto.feitas = { ...velho.feitas, ...novo.feitas };
    if (novo.mudadoEm) junto.mudadoEm = novo.mudadoEm;
    if (banco.loja) junto.loja = banco.loja;
    return junto;
  }

  const assinaturaRegistro = (r) => JSON.stringify([r.canceladoEm, r.mudadoEm || 0,
    (r.feitas && r.feitas.retirar) || null, (r.feitas && r.feitas.avisar) || null]);

  const juntarProduto = (aqui, banco) => ({ ...aqui, ...banco, codigo: banco.codigo || aqui.codigo });

  // nuvem = { produtos: {id: doc}, registros: {id: doc} }, só com o que o servidor confirmou.
  function sincronizar(base, nuvem) {
    const enviar = [];
    const daLoja = new Set(base.registros.filter((r) => r.loja === LOJA).map((r) => r.produtoId));

    function lado(colecao, juntar, precisaIr, diferente) {
      const vistos = new Set();
      const lista = base[colecao].map((aqui) => {
        vistos.add(aqui.id);
        const banco = nuvem[colecao][aqui.id];
        const existe = banco !== undefined;
        if (existe && !valido(colecao, aqui.id, banco)) return aqui;
        const junto = existe ? juntar(aqui, banco) : aqui;
        if (existe ? diferente(junto, banco) : precisaIr(aqui)) enviar.push({ colecao, id: aqui.id, dados: junto });
        return junto;
      });
      for (const [id, doc] of Object.entries(nuvem[colecao])) if (!vistos.has(id) && valido(colecao, id, doc)) lista.push(doc);
      return lista;
    }

    const produtos = lado('produtos', juntarProduto, (p) => daLoja.has(p.id), (a, b) => a.codigo !== b.codigo);
    const registros = lado('registros', juntarRegistro, (r) => r.loja === LOJA,
      (a, b) => assinaturaRegistro(a) !== assinaturaRegistro(b));
    return { base: { produtos, registros }, enviar };
  }

  // Liga o armazenamento do aparelho ao banco. "enviar" grava um documento e devolve uma promessa.
  function criarSincronia({ armazenamento, enviar, mudou, estado }) {
    const nuvem = { produtos: null, registros: null };
    const aCaminho = new Map();

    function rodar() {
      if (COLECOES.some((c) => nuvem[c] === null)) return;
      const carregada = app.carregarBase(armazenamento);
      if (carregada.aviso) return;
      const r = app.sincronizar(carregada.base, nuvem);
      if (JSON.stringify(r.base) !== JSON.stringify(carregada.base)) {
        if (!app.gravarBase(armazenamento, r.base)) { estado({ erro: 'sem-espaco' }); return; }
        mudou();
      }
      estado({ pendentes: r.enviar.filter((e) => e.colecao === 'registros').length });
      for (const e of r.enviar) {
        const chave = e.colecao + '/' + e.id;
        const texto = JSON.stringify(e.dados);
        if (aCaminho.get(chave) === texto) continue;
        aCaminho.set(chave, texto);
        enviar(e.colecao, e.id, e.dados).catch((erro) => { aCaminho.delete(chave); estado({ erro: erro.code || 'falha' }); });
      }
    }

    return { rodar, receber(colecao, documentos) { nuvem[colecao] = documentos; rodar(); } };
  }

  function mensagemDaNuvem({ pendentes, erro }) {
    if (erro === 'permission-denied') return 'O banco recusou o envio. O que você salvou continua neste aparelho. Confira se entrou na sua conta; se continuar, avise quem cuida do aplicativo.';
    if (erro) return 'Não consegui enviar ao banco. Continua salvo neste aparelho.';
    if (!pendentes) return 'Tudo guardado no banco.';
    return `${pendentes} ${pendentes === 1 ? 'registro esperando' : 'registros esperando'} a internet para ir ao banco.`;
  }

  function mensagemDeErroDeEntrada(codigo) {
    if (['auth/invalid-credential', 'auth/wrong-password', 'auth/user-not-found', 'auth/invalid-email'].includes(codigo)) return 'E-mail ou senha não conferem.';
    if (codigo === 'auth/network-request-failed') return 'Sem internet. Para entrar a primeira vez é preciso estar conectado.';
    if (codigo === 'auth/too-many-requests') return 'Muitas tentativas. Espere alguns minutos.';
    return `Não consegui entrar (${codigo}).`;
  }

  Object.assign(app, { LOJA, sincronizar, criarSincronia, mensagemDaNuvem, mensagemDeErroDeEntrada });
})(window.Plantao = window.Plantao || {});

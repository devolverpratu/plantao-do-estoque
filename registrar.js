// Tela Registrar: liga os botões às regras. Os dados ficam só neste aparelho.
(function (app) {
  'use strict';
  const $ = (id) => document.getElementById(id);
  const hoje = () => app.diaDeHoje();

  function carregar() {
    let armazenamento = null;
    try { armazenamento = window.localStorage; } catch (e) { /* bloqueado: carregarBase avisa */ }
    const r = app.carregarBase(armazenamento);
    if (r.aviso) avisarProblema(r.aviso);
    return r.base;
  }

  const gravar = (base) => app.gravarBase(window.localStorage, base);

  function avisarProblema(texto) {
    $('problema').textContent = texto;
    $('problema').hidden = false;
  }

  // As fotos são grandes: ficam no IndexedDB, separadas dos registros.
  function guardarFoto(id, arquivo) {
    return new Promise((certo, errado) => {
      const pedido = indexedDB.open('plantao-fotos', 1);
      pedido.onupgradeneeded = () => pedido.result.createObjectStore('fotos');
      pedido.onerror = () => errado(pedido.error);
      pedido.onsuccess = () => {
        const operacao = pedido.result.transaction('fotos', 'readwrite');
        operacao.objectStore('fotos').put(arquivo, id);
        operacao.oncomplete = () => { pedido.result.close(); certo(); };
        operacao.onabort = () => errado(operacao.error);
      };
    });
  }

  let base = carregar();

  // --- Produto ---
  function mostrarProduto() {
    const achado = app.acharPorCodigo(base, $('codigo').value);
    $('conhecido').hidden = !achado;
    $('novo').hidden = Boolean(achado);
    if (achado) {
      $('p-nome').textContent = achado.nome;
      $('p-setor').textContent = achado.setor;
    }
  }
  $('codigo').addEventListener('input', mostrarProduto);
  $('nome').addEventListener('change', () => {
    const achado = app.acharPorNome(base, $('nome').value, $('codigo').value);
    if (achado) $('setor').value = achado.setor;
  });

  // --- Validade e quantidade ---
  const lerQuantidade = () => (/^\d{1,5}$/.test($('quantidade').value.trim()) ? Number($('quantidade').value) : null);

  function mostrarAlerta() {
    const validade = app.dataDoCampo($('validade').value, hoje());
    const alerta = $('alerta');
    alerta.hidden = !$('validade').value;
    if (alerta.hidden) return;
    const a = validade === null ? { nivel: 'atencao', texto: 'Confira a data: o ano parece errado.' } : app.alertaDeValidade(validade, hoje());
    alerta.className = 'aviso ' + a.nivel;
    alerta.textContent = a.texto;
  }
  $('validade').addEventListener('input', mostrarAlerta);

  function mostrarQuantidade() {
    const n = lerQuantidade();
    $('por-extenso').textContent = n ? app.unidades(n) : '';
  }
  function somar(passo) {
    const n = Math.max(0, Math.min(99999, (lerQuantidade() || 0) + passo));
    $('quantidade').value = n || '';
    mostrarQuantidade();
    guardarRascunho();
  }
  $('menos').addEventListener('click', () => somar(-1));
  $('mais').addEventListener('click', () => somar(1));
  $('quantidade').addEventListener('input', mostrarQuantidade);

  // --- Voz: preenche os campos; só salva quando a pessoa tocar em Salvar ---
  const Reconhecimento = window.SpeechRecognition || window.webkitSpeechRecognition;
  const alternarEscuta = Reconhecimento && app.criarEscuta(Reconhecimento,
    (texto) => {
      const r = app.interpretarFala(texto, hoje());
      if (r.validade !== null) $('validade').value = app.formatarData(r.validade).split('/').reverse().join('-');
      if (r.quantidade !== null) $('quantidade').value = r.quantidade;
      mostrarAlerta();
      mostrarQuantidade();
      guardarRascunho();
      $('r-voz').textContent = ['Ouvi: "' + app.escreverUnidades(texto) + '"', ...r.avisos, 'Confira antes de salvar.'].join('\n');
    },
    (codigo) => { $('r-voz').textContent = app.mensagemDeErroDeVoz(codigo); },
    (ouvindo) => { $('ouvir').textContent = ouvindo ? 'Ouvindo... toque para parar' : 'Falar validade e quantidade'; });

  $('ouvir').addEventListener('click', () => {
    if (!alternarEscuta) {
      $('r-voz').textContent = 'Este navegador não ouve. Digite a validade e a quantidade.';
      return;
    }
    $('r-voz').textContent = '';
    alternarEscuta();
  });

  // --- Câmera ---
  let camera = null;
  let usouCamera = false;

  function fecharCamera() {
    if (camera) camera.getTracks().forEach((faixa) => faixa.stop());
    camera = null;
    $('video').hidden = true;
    $('ler').firstChild.textContent = 'Aponte para o código';
    $('ler').querySelector('span').textContent = 'Toque para abrir a câmera';
  }

  async function abrirCamera() {
    const ler = navigator.mediaDevices && app.criarLeitor(window);
    if (!ler) {
      $('r-codigo').textContent = 'Este aparelho não lê o código pela câmera. Digite os números ou o nome do produto.';
      return;
    }
    try {
      const fluxo = await navigator.mediaDevices.getUserMedia({ video: { facingMode: 'environment', width: { ideal: 1280 } } });
      camera = fluxo;
      $('video').srcObject = fluxo;
      $('video').hidden = false;
      await $('video').play();
      $('ler').firstChild.textContent = 'Fechar a câmera';
      $('ler').querySelector('span').textContent = 'Lendo...';
      $('r-codigo').textContent = '';
      while (camera === fluxo) {
        const codigo = await ler($('video'));
        if (codigo && camera === fluxo) {
          $('codigo').value = codigo;
          usouCamera = true;
          fecharCamera();
          mostrarProduto();
          guardarRascunho();
          $('r-codigo').textContent = app.acharPorCodigo(base, $('codigo').value) ? 'Código lido.' : 'Código novo: escreva o nome do produto.';
        } else await new Promise((seguir) => setTimeout(seguir, 250));
      }
    } catch (erro) {
      fecharCamera();
      $('r-codigo').textContent = 'A câmera não abriu (' + erro.name + '). Digite os números ou o nome do produto.';
    }
  }
  $('ler').addEventListener('click', () => (camera ? fecharCamera() : abrirCamera()));
  document.addEventListener('visibilitychange', () => { if (document.hidden) fecharCamera(); });

  $('foto').addEventListener('change', () => {
    const arquivo = $('foto').files[0];
    $('previa').hidden = !arquivo;
    if (arquivo) $('previa').src = URL.createObjectURL(arquivo);
  });

  // --- Salvar, listar, cancelar ---
  function listar() {
    const produtos = new Map(base.produtos.map((p) => [p.id, p]));
    $('historico').hidden = base.registros.length === 0;
    $('lista').replaceChildren(...base.registros.slice(-10).reverse().map((r) => {
      const item = document.createElement('li');
      const texto = document.createElement('div');
      const nome = document.createElement('strong');
      nome.textContent = (produtos.get(r.produtoId) || { nome: '?' }).nome;
      texto.append(nome, `${app.unidades(r.quantidade)}, validade ${app.formatarData(r.validade)}`);
      item.append(texto);
      if (r.canceladoEm === null) {
        const botao = document.createElement('button');
        botao.type = 'button';
        botao.textContent = 'Cancelar';
        botao.addEventListener('click', () => cancelar(r, nome.textContent));
        item.append(botao);
      } else item.className = 'cancelado';
      return item;
    }));
    $('produtos').replaceChildren(...base.produtos.map((p) => new Option(p.nome, p.nome)));
  }

  function cancelar(registro, nome) {
    if (!window.confirm(`Cancelar o registro de ${nome}, ${app.unidades(registro.quantidade)}? Ele continua no histórico como cancelado.`)) return;
    const nova = app.cancelarRegistro(carregar(), registro.id, hoje());
    if (!gravar(nova)) { avisarProblema('Não consegui salvar o cancelamento.'); return; }
    base = nova;
    window.dispatchEvent(new Event('plantao-gravou'));
    listar();
  }

  function limpar() {
    for (const id of ['codigo', 'nome', 'validade', 'quantidade', 'lote', 'foto']) $(id).value = '';
    $('previa').hidden = true;
    $('r-voz').textContent = '';
    $('r-codigo').textContent = '';
    mostrarProduto();
    mostrarAlerta();
    mostrarQuantidade();
    guardarRascunho();
  }

  const avisarNuvem = () => window.dispatchEvent(new Event('plantao-gravou'));

  $('salvar').addEventListener('click', async () => {
    const id = 'r-' + Date.now().toString(36) + Math.random().toString(36).slice(2, 6);
    const r = app.registrar(carregar(), {
      codigo: $('codigo').value, nome: $('nome').value, setor: $('setor').value, lote: $('lote').value,
      validade: app.dataDoCampo($('validade').value, hoje()), quantidade: lerQuantidade(), loja: app.LOJA,
    }, hoje(), id);
    if (r.erros.length) { $('resultado').textContent = r.erros.join('\n'); return; }
    if (!gravar(r.base)) { $('resultado').textContent = 'NÃO SALVOU: o aparelho não deixou guardar. Anote este produto.'; return; }
    base = r.base;
    avisarNuvem();
    if (navigator.storage && navigator.storage.persist) navigator.storage.persist();

    const arquivo = $('foto').files[0];
    const produto = base.produtos.find((p) => p.id === r.registro.produtoId);
    const mensagem = `Salvo: ${produto.nome}, ${app.unidades(r.registro.quantidade)}, validade ${app.formatarData(r.registro.validade)}.`;
    $('resultado').textContent = mensagem;
    limpar();
    listar();
    if (usouCamera) { usouCamera = false; window.scrollTo(0, 0); abrirCamera(); }
    if (arquivo) {
      try { await guardarFoto(id, arquivo); } catch (e) { $('resultado').textContent = mensagem + '\nA foto não foi guardada.'; }
    }
  });

  $('exportar').addEventListener('click', () => {
    const link = document.createElement('a');
    link.href = URL.createObjectURL(new Blob(['\ufeff' + app.exportarCSV(base)], { type: 'text/csv' }));
    link.download = 'validades.csv';
    link.click();
  });

  // A mensagem fica no topo até a pessoa começar o próximo registro.
  for (const evento of ['input', 'pointerdown']) {
    document.querySelector('main').addEventListener(evento, (e) => { if (e.target !== $('salvar')) $('resultado').textContent = ''; });
  }

  // --- Rascunho: atualizar a página não apaga o que está sendo preenchido ---
  const CAMPOS = ['codigo', 'nome', 'setor', 'validade', 'quantidade', 'lote'];
  const guardarRascunho = () => app.guardarRascunho(window.localStorage, Object.fromEntries(CAMPOS.map((c) => [c, $(c).value])));
  for (const evento of ['input', 'change']) document.querySelector('main').addEventListener(evento, guardarRascunho);
  window.addEventListener('pagehide', guardarRascunho);
  document.addEventListener('visibilitychange', () => { if (document.hidden) guardarRascunho(); });

  const rascunho = app.carregarRascunho(window.localStorage);
  if (rascunho) {
    for (const c of CAMPOS) $(c).value = rascunho[c] || '';
    mostrarAlerta();
    mostrarQuantidade();
    $('resultado').textContent = 'Recuperei o que você estava preenchendo. Ainda não está salvo.';
  }

  // Chegou coisa nova do banco.
  window.addEventListener('plantao-mudou', () => { base = carregar(); mostrarProduto(); listar(); });

  mostrarProduto();
  listar();
})(window.Plantao);

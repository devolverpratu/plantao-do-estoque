// Tela Hoje: o que fazer com o que foi registrado neste aparelho.
(function (app) {
  'use strict';
  const $ = (id) => document.getElementById(id);
  const hoje = () => app.diaDeHoje();

  function elemento(tag, texto, classe) {
    const e = document.createElement(tag);
    if (texto) e.textContent = texto;
    if (classe) e.className = classe;
    return e;
  }

  function carregar() {
    let armazenamento = null;
    try { armazenamento = window.localStorage; } catch (e) { /* bloqueado: carregarBase avisa */ }
    const r = app.carregarBase(armazenamento);
    if (r.aviso) {
      $('problema').textContent = r.aviso;
      $('problema').hidden = false;
    }
    return r.base;
  }

  function marcar(tarefa, dia) {
    const base = app.marcarTarefa(carregar(), tarefa.id, tarefa.tipo, dia, Date.now());
    if (!app.gravarBase(window.localStorage, base)) {
      $('problema').textContent = 'Não consegui salvar. A tarefa continua pendente.';
      $('problema').hidden = false;
    }
    window.dispatchEvent(new Event('plantao-gravou'));
    mostrar();
  }

  function quando(dias) {
    if (dias === 0) return ['hoje', 'vence'];
    const n = Math.abs(dias);
    return [`${n} ${n === 1 ? 'dia' : 'dias'}`, dias < 0 ? 'venceu há' : 'vence em'];
  }

  function cartao(t) {
    const item = elemento('li', '', 'tarefa');
    const [quanto, rotulo] = quando(t.dias);
    const prazo = elemento('div', '', 'prazo ' + (t.tipo === 'retirar' ? 'urgente' : 'atencao'));
    prazo.append(elemento('small', rotulo), elemento('strong', quanto));
    const texto = elemento('div', '', 'texto');
    texto.append(
      elemento('strong', t.nome),
      elemento('span', app.TITULOS_DE_TAREFA[t.tipo]),
      elemento('small', `${app.unidades(t.quantidade)} no registro, validade ${app.formatarData(t.validade)}${t.lote ? ', lote ' + t.lote : ''}`),
    );
    if (t.tipo === 'avisar') texto.append(elemento('small', 'Validade curta. Promoção só com aprovação do gerente.'));
    const botao = elemento('button', t.tipo === 'retirar' ? 'Já tirei' : 'Já avisei');
    botao.type = 'button';
    botao.addEventListener('click', () => marcar(t, hoje()));
    texto.append(botao);
    item.append(prazo, texto);
    return item;
  }

  function mostrar() {
    const base = carregar();
    const r = app.tarefasDeHoje(base, hoje());
    const temRegistro = base.registros.some((x) => x.canceladoEm === null);

    $('contagem').textContent = r.total === 0 ? 'Validade em Dia, Loja 01'
      : `${r.total} ${r.total === 1 ? 'tarefa' : 'tarefas'}, por setor`;
    $('vazio').hidden = r.total > 0;
    $('vazio').textContent = temRegistro ? 'Nada para fazer agora.' : 'Nenhum registro ainda. Comece em Registrar.';

    $('grupos').replaceChildren(...r.grupos.map((g) => {
      const secao = elemento('section');
      const lista = elemento('ul');
      lista.append(...g.tarefas.map(cartao));
      secao.append(elemento('h2', g.setor), lista);
      return secao;
    }));

    $('feitas').hidden = r.feitas.length === 0;
    $('lista-feitas').replaceChildren(...r.feitas.map((t) => {
      const item = elemento('li');
      const botao = elemento('button', 'Desfazer');
      botao.type = 'button';
      botao.addEventListener('click', () => marcar(t, null));
      item.append(elemento('div', `${app.TITULOS_DE_TAREFA[t.tipo]}: ${t.nome}`), botao);
      return item;
    }));

    $('sem-tarefa').textContent = r.semTarefa === 0 ? ''
      : `${r.semTarefa} ${r.semTarefa === 1 ? 'registro vence' : 'registros vencem'} em mais de ${app.DIAS_PARA_PROMOCAO} dias, sem tarefa por enquanto.`;
    $('copiar').hidden = r.total === 0;
  }

  $('copiar').addEventListener('click', async () => {
    const texto = app.resumoDoDia(carregar(), hoje());
    try {
      await navigator.clipboard.writeText(texto);
      $('r-copiar').textContent = 'Copiado. Cole na conversa com o gerente.';
    } catch (e) {
      $('r-copiar').textContent = 'Copie à mão:\n' + texto;
    }
  });

  window.addEventListener('pageshow', mostrar);
  window.addEventListener('plantao-mudou', mostrar);
  document.addEventListener('visibilitychange', () => { if (!document.hidden) mostrar(); });
})(window.Plantao);

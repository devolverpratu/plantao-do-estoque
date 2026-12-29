// Contas do Plantão do Estoque. Este arquivo não mexe na tela.
(function (app) {
  'use strict';

  const DIAS_PARA_PROMOCAO = 15;
  const DIAS_PARA_RETIRAR = 5; // o lote sai da venda quando faltam 5 dias ou menos

  // Transforma uma data em "número do dia", para subtrair datas sem erro de fuso ou horário de verão.
  function numeroDoDia(ano, mes, dia) {
    return Math.round(Date.UTC(ano, mes - 1, dia) / 86400000);
  }

  function diaDeHoje(data = new Date()) {
    return numeroDoDia(data.getFullYear(), data.getMonth() + 1, data.getDate());
  }

  function formatarData(numero) {
    const d = new Date(numero * 86400000);
    const dois = (n) => String(n).padStart(2, '0');
    return `${dois(d.getUTCDate())}/${dois(d.getUTCMonth() + 1)}/${d.getUTCFullYear()}`;
  }

  function formatarDinheiro(valor) {
    return 'R$ ' + valor.toFixed(2).replace('.', ',').replace(/\B(?=(\d{3})+(?!\d))/g, '.');
  }

  function chaveProduto(nome) {
    return nome.trim().toLocaleLowerCase('pt-BR');
  }

  // PVPS: agrupa por produto e ordena os lotes do que vence primeiro para o último.
  function agruparPorProduto(lotes) {
    const grupos = new Map();
    for (const lote of lotes) {
      const chave = chaveProduto(lote.produto);
      if (!grupos.has(chave)) grupos.set(chave, []);
      grupos.get(chave).push(lote);
    }
    for (const grupo of grupos.values()) {
      grupo.sort((a, b) => a.validade - b.validade || a.lote.localeCompare(b.lote));
    }
    return [...grupos.values()];
  }

  // Para cada lote: quanto deve sobrar quando vencer e quanto dinheiro isso representa.
  // Só vende até o dia da retirada. Lote que já deve sair não entra na venda.
  function analisar(lotes, hoje) {
    const resultado = [];
    for (const grupo of agruparPorProduto(lotes)) {
      let jaVendido = 0; // vendido pelos lotes que vencem antes
      for (const lote of grupo) {
        const dias = lote.validade - hoje;
        const quantidade = lote.gondola + lote.deposito;
        let sobra = quantidade;
        const retirar = dias <= DIAS_PARA_RETIRAR;
        if (!retirar) {
          const vende = Math.max(0, Math.min(quantidade, lote.vendaDia * (dias - DIAS_PARA_RETIRAR) - jaVendido));
          jaVendido += vende;
          sobra = Math.ceil(quantidade - vende - 1e-9);
        }
        resultado.push({ ...lote, dias, quantidade, vencido: dias < 0, retirar, sobra, risco: sobra * lote.custo });
      }
    }
    return resultado;
  }

  // Sempre por extenso, para ninguém confundir com caixa ou pacote.
  const unidades = (n) => `${n} ${n === 1 ? 'unidade' : 'unidades'}`;

  const ORDEM = { retirar: 1, promocao: 2, repor: 3, puxar: 4 };

  function criarTarefa(tipo, lote, titulo, detalhe, risco = 0) {
    // O id inclui as quantidades: se o estoque mudar, a tarefa volta como pendente.
    const id = [tipo, chaveProduto(lote.produto), lote.lote, lote.validade, lote.gondola, lote.deposito].join('|');
    return { id, tipo, produto: lote.produto, setor: lote.setor, lote: lote.lote, dias: lote.dias, titulo, detalhe, risco };
  }


  function gerarTarefas(lotes, hoje) {
    const analise = analisar(lotes, hoje);
    const tarefas = [];

    for (const l of analise) {
      if (l.quantidade === 0) continue;
      if (l.retirar) {
        tarefas.push(criarTarefa('retirar', l,
          `Retirar ${unidades(l.quantidade)} ${l.vencido ? (l.quantidade === 1 ? 'vencida' : 'vencidas') : 'da venda'}`,
          `${l.vencido ? 'Venceu' : 'Vence'} em ${formatarData(l.validade)}. Gôndola: ${l.gondola}. Depósito: ${l.deposito}.`,
          l.risco));
      } else if (l.sobra > 0 && l.dias <= DIAS_PARA_PROMOCAO) {
        tarefas.push(criarTarefa('promocao', l,
          `${l.sobra === 1 ? 'Pode' : 'Podem'} sobrar ${unidades(l.sobra)}`,
          `Validade: ${formatarData(l.validade)}. Sai da venda em ${formatarData(l.validade - DIAS_PARA_RETIRAR)}. Só com aprovação do gerente.`,
          l.risco));
      }
    }

    for (const grupo of agruparPorProduto(analise)) {
      const validos = grupo.filter((l) => !l.retirar && l.quantidade > 0);
      if (validos.length === 0) continue;

      // Repor: gôndola com menos de 1 dia de venda e há estoque no depósito.
      const naGondola = validos.reduce((soma, l) => soma + l.gondola, 0);
      const noDeposito = validos.reduce((soma, l) => soma + l.deposito, 0);
      const vendaDia = validos[0].vendaDia;
      const repor = naGondola < vendaDia && noDeposito > 0;
      if (repor) {
        let falta = Math.min(Math.ceil(vendaDia - naGondola), noDeposito);
        for (const l of validos) {
          if (falta <= 0) break;
          const levar = Math.min(falta, l.deposito);
          if (levar === 0) continue;
          falta -= levar;
          tarefas.push(criarTarefa('repor', l,
            `Levar pelo menos ${unidades(levar)} para a gôndola`,
            `Gôndola com ${unidades(naGondola)} para venda de ${String(vendaDia).replace('.', ',')} por dia. Use este lote (vence ${formatarData(l.validade)}).`));
        }
      }

      // Puxar para a frente: o lote que vence antes precisa ser o primeiro a sair.
      const primeiro = validos[0];
      const depoisNaGondola = validos.some((l) => l.validade > primeiro.validade && l.gondola > 0);
      if (depoisNaGondola && primeiro.gondola > 0) {
        tarefas.push(criarTarefa('puxar', primeiro,
          'Colocar este lote na frente da gôndola',
          `Este lote vence antes (${formatarData(primeiro.validade)}) e deve sair primeiro.`));
      } else if (depoisNaGondola && !repor) {
        tarefas.push(criarTarefa('puxar', primeiro,
          'Trazer do depósito e colocar na frente',
          `Este lote vence antes (${formatarData(primeiro.validade)}), mas está só no depósito.`));
      }
    }

    return tarefas.sort((a, b) => ORDEM[a.tipo] - ORDEM[b.tipo] || a.dias - b.dias || b.risco - a.risco);
  }

  Object.assign(app, { numeroDoDia, diaDeHoje, formatarData, formatarDinheiro, chaveProduto, unidades, analisar, gerarTarefas, DIAS_PARA_PROMOCAO, DIAS_PARA_RETIRAR });
})(window.Plantao = window.Plantao || {});

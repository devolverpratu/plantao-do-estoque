// Entende frases como "validade 15 de março, 12 unidades". Não mexe na tela.
// Na dúvida, não adivinha: devolve vazio e um aviso, para a pessoa repetir ou digitar.
(function (app) {
  'use strict';

  const NUMEROS = {
    um: 1, uma: 1, primeiro: 1, dois: 2, duas: 2, tres: 3, quatro: 4, cinco: 5, seis: 6, sete: 7, oito: 8, nove: 9,
    dez: 10, onze: 11, doze: 12, treze: 13, quatorze: 14, catorze: 14, quinze: 15, dezesseis: 16, dezessete: 17,
    dezoito: 18, dezenove: 19, vinte: 20, trinta: 30, quarenta: 40, cinquenta: 50, sessenta: 60, setenta: 70,
    oitenta: 80, noventa: 90, cem: 100,
    cento: 100, duzentos: 200, duzentas: 200, trezentos: 300, trezentas: 300, quatrocentos: 400, quatrocentas: 400,
    quinhentos: 500, quinhentas: 500, seiscentos: 600, seiscentas: 600, setecentos: 700, setecentas: 700,
    oitocentos: 800, oitocentas: 800, novecentos: 900, novecentas: 900,
  };
  const MESES = ['janeiro', 'fevereiro', 'marco', 'abril', 'maio', 'junho', 'julho', 'agosto', 'setembro', 'outubro', 'novembro', 'dezembro'];

  // O celular costuma abreviar "unidades" como "U" ou "und". Escreve por extenso.
  function escreverUnidades(texto) {
    const abreviado = /(\d+|[A-Za-zÀ-ú]+)\s*(?:unds|und|unid|uni|un|u)(?![A-Za-zÀ-ú0-9])\.?/gi;
    return texto.replace(abreviado, (tudo, numero) => {
      const palavra = numero.toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '');
      const valor = /^\d+$/.test(palavra) ? Number(palavra) : NUMEROS[palavra];
      if (typeof valor !== 'number') return tudo;
      return `${numero} ${valor === 1 ? 'unidade' : 'unidades'}`;
    });
  }

  function simplificar(texto) {
    let t = escreverUnidades(texto).replace(/(\d)\s*[º°]/g, '$1').toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/[,;!?]|\.(?!\d)/g, ' ');
    t = t.replace(/[a-z]+/g, (p) => (Object.prototype.hasOwnProperty.call(NUMEROS, p) ? String(NUMEROS[p]) : p));
    t = t.replace(/\b([2-9]0) e ([1-9])\b/g, (_, d, u) => String(Number(d) + Number(u)));
    t = t.replace(/\b([1-9]00) e (\d{1,2})\b/g, (_, c, resto) => String(Number(c) + Number(resto)));
    t = t.replace(/\b2 mil(?: e)? (\d{1,2})\b/g, (_, n) => String(2000 + Number(n)));
    return t.replace(/\s+/g, ' ').trim();
  }

  function montarData(dia, mes, ano) {
    const numero = app.numeroDoDia(ano, mes, dia);
    const esperado = `${String(dia).padStart(2, '0')}/${String(mes).padStart(2, '0')}/${ano}`;
    return app.formatarData(numero) === esperado ? numero : null; // recusa 31/02
  }

  // Sem o ano falado: se venceu há até 90 dias, é essa data; senão, é a próxima.
  function deduzirData(dia, mes, hoje) {
    const anoAtual = new Date(hoje * 86400000).getUTCFullYear();
    const datas = [anoAtual - 1, anoAtual, anoAtual + 1].map((ano) => montarData(dia, mes, ano)).filter((d) => d !== null);
    const recemVencida = datas.find((d) => d < hoje && hoje - d <= 90);
    if (recemVencida !== undefined) return recemVencida;
    const futura = datas.find((d) => d >= hoje);
    return futura === undefined ? null : futura;
  }

  function interpretarFala(texto, hoje) {
    const t = simplificar(texto);
    const avisos = [];
    const datas = [];
    const padrao = new RegExp(`\\b(\\d{1,2})(?: de | )(${MESES.join('|')})(?:(?: de | )(\\d{4}))?|\\b(\\d{1,2})/(\\d{1,2})(?:/(\\d{4}|\\d{2}))?`, 'g');
    for (const m of t.matchAll(padrao)) {
      const dia = Number(m[1] || m[4]);
      const mes = m[2] ? MESES.indexOf(m[2]) + 1 : Number(m[5]);
      let ano = m[3] || m[6];
      if (ano) ano = ano.length === 2 ? 2000 + Number(ano) : Number(ano);
      datas.push({ valor: ano ? montarData(dia, mes, ano) : deduzirData(dia, mes, hoje), semAno: !ano });
    }

    const quantidades = [...t.matchAll(/\b(\d+) (?:unidades?|un)\b|\bquantidade (\d+)\b/g)].map((m) => Number(m[1] || m[2]));
    const temMilhar = /\bmil(?: e)? \d+ (?:unidades?|un)\b|\bquantidade (?:\d+ )?mil\b/.test(t); // melhor perguntar que salvar pela metade

    let validade = null;
    if (datas.length === 0) avisos.push('Não entendi a data. Diga, por exemplo, "15 de março".');
    else if (datas.length > 1) avisos.push('Ouvi mais de uma data. Repita só a certa.');
    else if (datas[0].valor === null) avisos.push('Essa data não existe no calendário.');
    else {
      validade = datas[0].valor;
      if (datas[0].semAno) avisos.push('O ano não foi dito. Confira o ano.');
      if (validade < hoje) avisos.push('Essa data já venceu.');
    }

    let quantidade = null;
    if (quantidades.length === 1 && !temMilhar) quantidade = quantidades[0];
    else avisos.push(quantidades.length ? 'Ouvi mais de uma quantidade. Repita só a certa.' : 'Não entendi a quantidade. Diga, por exemplo, "12 unidades".');

    return { validade, quantidade, avisos };
  }

  const ERROS_DE_VOZ = {
    aborted: 'A escuta foi interrompida. Feche o microfone do teclado e outros apps que usem o microfone, toque em Falar uma vez e espere.',
    'not-allowed': 'O microfone está bloqueado. Libere a permissão deste site no navegador.',
    'service-not-allowed': 'Este navegador não liberou o reconhecimento de voz. Abra a página no Chrome.',
    network: 'O serviço de voz não respondeu. No Opera e em alguns navegadores ele não funciona: abra no Chrome. Se já for o Chrome, confira a internet.',
    'no-speech': 'Não ouvi nada. Toque em Falar e fale mais perto do celular.',
    'audio-capture': 'Não achei o microfone. Outro app pode estar usando.',
  };
  const mensagemDeErroDeVoz = (codigo) => `${ERROS_DE_VOZ[codigo] || 'A voz não funcionou.'} (código: ${codigo})`;

  // Só uma escuta por vez: abrir outra cancela a anterior com o erro "aborted".
  function criarEscuta(Reconhecimento, aoOuvir, aoErrar, aoMudar) {
    let atual = null;
    return function alternar() {
      if (atual) { atual.stop(); return; }
      const ouvinte = new Reconhecimento();
      const terminar = () => { atual = null; aoMudar(false); };
      ouvinte.lang = 'pt-BR';
      ouvinte.onresult = (e) => aoOuvir(e.results[0][0].transcript);
      ouvinte.onerror = (e) => aoErrar(e.error);
      ouvinte.onend = terminar;
      atual = ouvinte;
      aoMudar(true);
      try { ouvinte.start(); } catch (erro) { terminar(); aoErrar(erro.name); }
    };
  }

  Object.assign(app, { interpretarFala, escreverUnidades, criarEscuta, mensagemDeErroDeVoz });
})(window.Plantao = window.Plantao || {});

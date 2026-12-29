// Página de teste: descobre o que o celular consegue fazer. Não salva nada.
(function (app) {
  'use strict';
  const $ = (id) => document.getElementById(id);
  const estado = { voz: 'não testada', foto: 'não testada', codigo: 'não testado' };

  function mostrarLeitura() {
    const texto = $('frase').value.trim();
    if (!texto) { $('r-voz').textContent = ''; return; }
    const r = app.interpretarFala(texto, app.diaDeHoje());
    $('r-voz').textContent = [
      'Validade: ' + (r.validade === null ? '?' : app.formatarData(r.validade)),
      'Quantidade: ' + (r.quantidade === null ? '?' : app.unidades(r.quantidade)),
      ...r.avisos,
    ].join('\n');
  }
  $('frase').addEventListener('input', mostrarLeitura);
  $('frase').addEventListener('change', () => { $('frase').value = app.escreverUnidades($('frase').value); });

  const Reconhecimento = window.SpeechRecognition || window.webkitSpeechRecognition;
  const alternarEscuta = Reconhecimento && app.criarEscuta(Reconhecimento,
    (texto) => {
      $('frase').value = app.escreverUnidades(texto);
      estado.voz = 'ouviu: "' + $('frase').value + '"';
      mostrarLeitura();
    },
    (codigo) => {
      estado.voz = 'erro: ' + codigo;
      $('r-voz').textContent = app.mensagemDeErroDeVoz(codigo);
    },
    (ouvindo) => { $('ouvir').textContent = ouvindo ? 'Ouvindo... toque para parar' : 'Falar'; });

  $('ouvir').addEventListener('click', () => {
    if (!alternarEscuta) {
      estado.voz = 'o navegador não tem o recurso';
      $('r-voz').textContent = 'Este navegador não ouve. Use o microfone do teclado no campo acima.';
      return;
    }
    $('r-voz').textContent = '';
    alternarEscuta();
  });

  const podeLerCodigo = 'BarcodeDetector' in window;

  async function procurarCodigo(imagem) {
    const achados = await new window.BarcodeDetector().detect(imagem);
    return achados.length ? achados[0].rawValue : null;
  }

  $('foto').addEventListener('change', async (e) => {
    const arquivo = e.target.files[0];
    if (!arquivo) return;
    $('previa').src = URL.createObjectURL(arquivo);
    $('previa').hidden = false;
    let codigo = null;
    if (podeLerCodigo) {
      try { codigo = await procurarCodigo(await createImageBitmap(arquivo)); } catch (erro) { codigo = null; }
    }
    estado.foto = 'funcionou' + (codigo ? ', com código ' + codigo : '');
    $('r-foto').textContent = 'A foto chegou. Dá para ler a data nela a olho?' + (codigo ? '\nCódigo encontrado: ' + codigo : '');
  });

  let camera = null;
  function fecharCamera() {
    if (camera) camera.getTracks().forEach((faixa) => faixa.stop());
    camera = null;
    $('video').hidden = true;
    $('ler').textContent = 'Abrir a câmera';
  }

  $('ler').addEventListener('click', async () => {
    if (camera) { fecharCamera(); return; }
    if (!podeLerCodigo) {
      estado.codigo = 'o navegador não tem o leitor';
      $('r-codigo').textContent = 'Este navegador não lê códigos sozinho. No app usaríamos uma biblioteca para isso.';
      return;
    }
    try {
      camera = await navigator.mediaDevices.getUserMedia({ video: { facingMode: 'environment' } });
      $('video').srcObject = camera;
      $('video').hidden = false;
      await $('video').play();
      $('ler').textContent = 'Fechar a câmera';
      $('r-codigo').textContent = 'Aponte para o código de barras.';
      while (camera) {
        const codigo = await procurarCodigo($('video'));
        if (codigo) {
          estado.codigo = 'leu ' + codigo;
          $('r-codigo').textContent = 'Código lido: ' + codigo + '\nConfira com os números impressos.';
          fecharCamera();
        } else await new Promise((seguir) => setTimeout(seguir, 250));
      }
    } catch (erro) {
      fecharCamera();
      estado.codigo = 'erro: ' + erro.name;
      $('r-codigo').textContent = 'A câmera não abriu (' + erro.name + '). Confira a permissão. Ela exige endereço https.';
    }
  });

  $('copiar').addEventListener('click', async () => {
    const texto = `Voz: ${estado.voz}\nFoto: ${estado.foto}\nCódigo de barras: ${estado.codigo}`;
    try {
      await navigator.clipboard.writeText(texto);
      $('r-final').textContent = 'Copiado:\n' + texto;
    } catch (erro) {
      $('r-final').textContent = 'Copie à mão:\n' + texto;
    }
  });
})(window.Plantao);

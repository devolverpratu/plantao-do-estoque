// Lê o código de barras de um vídeo ou imagem.
// Usa o leitor do aparelho quando existe; no iPhone, usa o ZXing (arquivo zxing.min.js).
(function (app) {
  'use strict';

  function criarLeitorZXing(ZXing, documento) {
    const leitor = new ZXing.MultiFormatReader();
    const formatos = ['EAN_13', 'EAN_8', 'UPC_A', 'UPC_E'].map((nome) => ZXing.BarcodeFormat[nome]);
    leitor.setHints(new Map([[ZXing.DecodeHintType.POSSIBLE_FORMATS, formatos], [ZXing.DecodeHintType.TRY_HARDER, true]]));
    const tela = documento.createElement('canvas');

    return function ler(imagem) {
      const largura = imagem.videoWidth || imagem.width;
      const altura = imagem.videoHeight || imagem.height;
      if (!largura || !altura) return null;
      tela.width = largura;
      tela.height = altura;
      tela.getContext('2d', { willReadFrequently: true }).drawImage(imagem, 0, 0, largura, altura);
      try {
        const mapa = new ZXing.BinaryBitmap(new ZXing.HybridBinarizer(new ZXing.HTMLCanvasElementLuminanceSource(tela)));
        return leitor.decodeWithState(mapa).getText();
      } catch (e) {
        return null; // nenhum código neste quadro
      }
    };
  }

  // Devolve uma função que recebe a imagem e entrega o código (ou null), ou null se não houver leitor.
  function criarLeitor(janela) {
    if (janela.BarcodeDetector) {
      const nativo = new janela.BarcodeDetector();
      return async (imagem) => {
        const achados = await nativo.detect(imagem);
        return achados.length ? achados[0].rawValue : null;
      };
    }
    return janela.ZXing ? criarLeitorZXing(janela.ZXing, janela.document) : null;
  }

  app.criarLeitor = criarLeitor;
})(window.Plantao = window.Plantao || {});

// Parte que fala com o Firebase. As regras de junção estão em sincronia.js.
(function (app) {
  'use strict';
  const linha = document.getElementById('nuvem');
  const escrever = (texto) => { linha.textContent = texto; };
  const SEM_BANCO = 'Sem conexão com o banco agora. O que você salvar fica neste aparelho e vai depois.';

  if ('serviceWorker' in navigator && location.protocol.startsWith('http')) navigator.serviceWorker.register('sw.js');
  if (!window.firebase) { escrever(SEM_BANCO); return; }

  firebase.initializeApp(app.firebaseConfig);
  const loja = firebase.firestore().collection('lojas').doc(app.LOJA);
  let sincronia = null;
  let parar = [];

  window.addEventListener('plantao-gravou', () => { if (sincronia) sincronia.rodar(); });
  window.addEventListener('offline', () => escrever(SEM_BANCO));

  firebase.auth().onAuthStateChanged((usuario) => {
    parar.forEach((f) => f());
    parar = [];
    sincronia = null;
    if (!usuario) { location.replace('entrar.html'); return; }

    escrever(SEM_BANCO);
    sincronia = app.criarSincronia({
      armazenamento: window.localStorage,
      enviar: (colecao, id, dados) => loja.collection(colecao).doc(id).set(dados),
      mudou: () => window.dispatchEvent(new Event('plantao-mudou')),
      estado: (e) => escrever(app.mensagemDaNuvem(e)),
    });
    for (const colecao of ['produtos', 'registros']) {
      parar.push(loja.collection(colecao).onSnapshot({ includeMetadataChanges: true }, (foto) => {
        // Só vale o que o servidor confirmou.
        if (foto.metadata.fromCache || foto.metadata.hasPendingWrites) return;
        sincronia.receber(colecao, Object.fromEntries(foto.docs.map((d) => [d.id, d.data()])));
      }, (erro) => escrever(app.mensagemDaNuvem({ erro: erro.code }))));
    }
  });
})(window.Plantao);

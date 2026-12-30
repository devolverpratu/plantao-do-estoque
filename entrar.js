// Tela Entrar. A senha vai direto para o Firebase: o app não a guarda.
(function (app) {
  'use strict';
  const $ = (id) => document.getElementById(id);

  if ('serviceWorker' in navigator && location.protocol.startsWith('http')) navigator.serviceWorker.register('sw.js');
  if (!window.firebase) {
    $('resultado').textContent = 'Sem internet. Para entrar a primeira vez é preciso estar conectado.';
    $('entrar').disabled = true;
    return;
  }
  firebase.initializeApp(app.firebaseConfig);
  const auth = firebase.auth();
  let acabouDeEntrar = false;

  auth.onAuthStateChanged((usuario) => {
    if (usuario && acabouDeEntrar) { location.replace('registrar.html'); return; }
    $('formulario').hidden = Boolean(usuario);
    $('dentro').hidden = !usuario;
    if (usuario) $('quem').textContent = 'Você entrou como ' + usuario.email;
  });

  $('formulario').addEventListener('submit', async (evento) => {
    evento.preventDefault();
    $('resultado').textContent = 'Entrando...';
    acabouDeEntrar = true;
    try {
      await auth.signInWithEmailAndPassword($('email').value.trim(), $('senha').value);
      $('senha').value = '';
      $('resultado').textContent = '';
    } catch (erro) {
      acabouDeEntrar = false;
      $('resultado').textContent = app.mensagemDeErroDeEntrada(erro.code);
    }
  });

  $('sair').addEventListener('click', () => auth.signOut());
})(window.Plantao);

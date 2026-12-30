// Ligação com o projeto Firebase. Não é senha: identifica o projeto e aparece no site.
// Quem protege os dados são o login e as regras do Firestore.
(function (app) {
  'use strict';
  app.firebaseConfig = {
    apiKey: 'AIzaSyB2Wm7x8xVUlQqcogjt3UIzTUlFxDDi8G8',
    authDomain: 'validade-em-dia-b0d06.firebaseapp.com',
    projectId: 'validade-em-dia-b0d06',
    storageBucket: 'validade-em-dia-b0d06.firebasestorage.app',
    messagingSenderId: '662849943445',
    appId: '1:662849943445:web:b07536cd532ffb2ef3289c',
  };
})(window.Plantao = window.Plantao || {});

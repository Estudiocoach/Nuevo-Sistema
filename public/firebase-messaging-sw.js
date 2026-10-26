importScripts('https://www.gstatic.com/firebasejs/10.9.0/firebase-app-compat.js');
importScripts('https://www.gstatic.com/firebasejs/10.9.0/firebase-messaging-compat.js');

const firebaseConfig = {
  projectId: "gen-lang-client-0987250248",
  appId: "1:379061955055:web:fb18d4d9a3b86c9f2b6e1a",
  apiKey: "AIzaSyD-u705CCRJfqOIZcS-CVF0d-BlOUSDu6c",
  authDomain: "gen-lang-client-0987250248.firebaseapp.com",
  messagingSenderId: "379061955055",
  storageBucket: "gen-lang-client-0987250248.firebasestorage.app",
};

firebase.initializeApp(firebaseConfig);

const messaging = firebase.messaging();

messaging.onBackgroundMessage((payload) => {
  console.log('[firebase-messaging-sw.js] Recibió mensaje en segundo plano ', payload);
  
  const notificationTitle = payload.notification?.title || 'Nueva Notificación';
  const notificationOptions = {
    body: payload.notification?.body || 'Tienes un nuevo mensaje.',
    icon: '/vite.svg' // Cambia esto por el ícono real de tu app
  };

  self.registration.showNotification(notificationTitle, notificationOptions);
});

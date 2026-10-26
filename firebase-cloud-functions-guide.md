# Guía para implementar Firebase Cloud Messaging con Cloud Functions

Para enviar las notificaciones automáticamente cuando se crea un nuevo documento en la colección `notifications`, necesitas desplegar una Cloud Function en Firebase.

A continuación te explico cómo hacerlo y te proporciono el código completo.

## 1. Configurar Firebase Functions en tu proyecto local

Si no tienes instanciadas las funciones de Firebase en tu proyecto, abre una terminal en la raíz de tu proyecto y ejecuta:

```bash
# Iniciar sesión en Firebase CLI (si no lo has hecho)
firebase login

# Inicializar Functions
firebase init functions
```

Cuando te lo pregunte:
- Selecciona **TypeScript**.
- Selecciona **Sí** a usar ESLint.
- Selecciona **Sí** para instalar las dependencias con npm.

## 2. Código de la Función (index.ts)

Abre el archivo `functions/src/index.ts` (que se acaba de crear) y reemplaza todo su contenido con este código:

```typescript
import * as functions from 'firebase-functions';
import * as admin from 'firebase-admin';

// Inicializar la app de Admin de Firebase
admin.initializeApp();

/**
 * Esta función se dispara (trigger) cada vez que se crea un documento en la colección "notifications"
 */
export const sendPushNotification = functions.firestore
  .document('notifications/{notificationId}')
  .onCreate(async (snap, context) => {
    // 1. Obtener los datos de la notificación recién creada
    const newNotification = snap.data();
    const userId = newNotification.userId;

    if (!userId) {
      console.log('No hay userId, cancelando envío de push.');
      return null;
    }

    try {
      // 2. Buscar el documento del usuario para obtener su fcmToken
      const userDoc = await admin.firestore().collection('users').doc(userId).get();

      if (!userDoc.exists) {
        console.log(`Usuario ${userId} no encontrado en /users`);
        return null;
      }

      const fcmToken = userDoc.data()?.fcmToken;

      if (!fcmToken) {
        console.log(`Usuario ${userId} no tiene un fcmToken guardado.`);
        return null;
      }

      // 3. Estructurar el mensaje para FCM
      const payload = {
        notification: {
          title: newNotification.title || 'Nueva notificación',
          body: newNotification.body || 'Tienes un nuevo mensaje u actualización.',
        },
        token: fcmToken,
      };

      // 4. Enviar la notificación a través de Firebase Cloud Messaging
      const response = await admin.messaging().send(payload);
      console.log('Notificación enviada con éxito:', response);

      return null;
    } catch (error) {
      console.error('Error al enviar notificación:', error);
      return null;
    }
  });
```

## 3. Desplegar la Función

Una vez guardado el archivo `index.ts`, en tu terminal simplemente ve a la carpeta de tu proyecto (o la carpeta `functions`) y ejecuta:

```bash
firebase deploy --only functions
```

## Resumen del Flujo de Notificaciones

1. **Frontend:** Cualquiera en la app llama a `createNotification(userId, title, body, type, link)`.
2. **Firestore:** Se guarda un documento nuevo en la colección `notifications`.
3. **Cloud Function:** Detecta esta creación gracias al *trigger* `.onCreate`.
4. **FCM:** La Cloud Function lee el `fcmToken` del usuario de la colección `users` y usa `admin.messaging().send()` para mandar el push a los servidores de Firebase Cloud Messaging.
5. **Usuario:**
   - **En segundo plano (pesataña cerrada o en otra app):** El `firebase-messaging-sw.js` recibe la señal de FCM y muestra la notificación en el sistema operativo.
   - **En primer plano (usando la app):** El `onMessage` de `App.tsx` salta y vemos un Toast visual de inmediato.

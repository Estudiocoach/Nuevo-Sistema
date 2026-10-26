import express from "express";
import { createServer as createViteServer } from "vite";
import path from "path";
import { google } from "googleapis";
import dotenv from "dotenv";
import { Resend } from "resend";
import { initializeApp } from "firebase/app";
import { getFirestore, collection, addDoc } from "firebase/firestore";

dotenv.config();

// Initialize Firebase for the server, initialized lazily
let firebaseApp: any = null;
let db: any = null;

const getFirebaseApp = () => {
  if (!firebaseApp) {
    const firebaseConfig = {
      projectId: "gen-lang-client-0987250248",
      appId: "1:379061955055:web:fb18d4d9a3b86c9f2b6e1a",
      apiKey: process.env.FIREBASE_API_KEY || "AIzaSyD-u705CCRJfqOIZcS-CVF0d-BlOUSDu6c",
      authDomain: "gen-lang-client-0987250248.firebaseapp.com",
      firestoreDatabaseId: "ai-studio-aa9be072-9da7-4fa9-8819-4bd17541efbe",
      storageBucket: "gen-lang-client-0987250248.firebasestorage.app",
      messagingSenderId: "379061955055",
    };
    firebaseApp = initializeApp(firebaseConfig);
    db = getFirestore(firebaseApp, firebaseConfig.firestoreDatabaseId);
  }
  return { firebaseApp, db };
};

const getResend = () => {
  return process.env.RESEND_API_KEY ? new Resend(process.env.RESEND_API_KEY) : null;
};

async function startServer() {
  const app = express();
  const PORT = process.env.PORT ? parseInt(process.env.PORT, 10) : 3000;

  app.use(express.json());

  // Health check for deployment
  app.get("/api/health", (req, res) => {
    res.json({ status: "ok", timestamp: new Date().toISOString() });
  });

  // Agency Contact Form Handler
  app.post("/api/agency-contact", async (req, res) => {
    const { name, brand, email, message } = req.body;

    if (!name || !email || !message) {
      return res.status(400).json({ error: "Faltan campos obligatorios" });
    }

    try {
      // 1. Save to Firestore
      const { db } = getFirebaseApp();
      const contactData = {
        name,
        brand: brand || "",
        email,
        message,
        status: "new",
        createdAt: new Date().toISOString(),
      };
      
      const docRef = await addDoc(collection(db, "agency_contacts"), contactData);
      console.log("Contact saved to Firestore with ID:", docRef.id);

      // 2. Notify via Email
      const resend = getResend();
      if (resend) {
        try {
          await resend.emails.send({
            from: "Estudio Coach <onboarding@resend.dev>", // Resend default for free accounts
            to: ["administracion@estudiocoach.com"],
            subject: `Nuevo contacto: ${name} - ${brand || 'Marca Personal'}`,
            html: `
              <h1>Nuevo mensaje de contacto</h1>
              <p><strong>Nombre:</strong> ${name}</p>
              <p><strong>Marca:</strong> ${brand || 'N/A'}</p>
              <p><strong>Email:</strong> ${email}</p>
              <hr />
              <p><strong>Mensaje:</strong></p>
              <p>${message.replace(/\n/g, '<br>')}</p>
              <hr />
              <p><small>Este mensaje fue enviado desde el formulario de la landing page de Estudio Coach.</small></p>
            `,
          });
          console.log("Email notification sent successfully");
        } catch (emailError) {
          console.error("Error sending email notification:", emailError);
          // We don't fail the whole request if email fails, but we should inform the client or log it
        }
      } else {
        console.warn("RESEND_API_KEY missing. Email notification skipped.");
      }

      res.status(200).json({ success: true, message: "Mensaje enviado correctamente" });
    } catch (error: any) {
      console.error("Error handling agency contact:", error);
      res.status(500).json({ error: "Error interno del servidor al procesar el mensaje" });
    }
  });

  // Helper to get OAuth2 Client with validation
  const getOAuth2Client = (req?: express.Request) => {
    const clientId = process.env.GOOGLE_CLIENT_ID;
    const clientSecret = process.env.GOOGLE_CLIENT_SECRET;
    
    // Always use https since the AI Studio environment strictly enforces it
    const protocol = 'https';
    // Use the host header exactly as the browser sends it (e.g., ais-dev-...run.app)
    const host = req?.get('host') || 'localhost:3000';
    const appUrl = (process.env.APP_URL || `${protocol}://${host}`).replace(/\/$/, "");
    const redirectUri = `${appUrl}/auth/callback`;

    if (!clientId || !clientSecret) {
      console.error("CRITICAL: GOOGLE_CLIENT_ID or GOOGLE_CLIENT_SECRET is missing.");
      return null;
    }

    return new google.auth.OAuth2(clientId, clientSecret, redirectUri);
  };

  // API Routes
  app.get("/api/google-photos/info", async (req, res) => {
    const { url } = req.query;
    if (!url || typeof url !== 'string') {
      return res.status(400).json({ error: "Falta la URL del álbum" });
    }

    try {
      const response = await fetch(url, {
        headers: {
          "User-Agent": "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/120.0.0.0 Safari/537.36"
        }
      });
      if (!response.ok) {
        throw new Error("No se pudo acceder a la URL");
      }
      const html = await response.text();
      
      // Better way to find the main image: collect all og:image and pick the last one
      const ogImageMatches = Array.from(html.matchAll(/<meta\s+property="og:image"\s+content="([^"]+)"/gi));
      const twitterImageMatch = html.match(/<meta\s+name="twitter:image"\s+content="([^"]+)"/i);
      
      const coverUrl = ogImageMatches.length > 0 
        ? ogImageMatches[ogImageMatches.length - 1][1] 
        : (twitterImageMatch ? twitterImageMatch[1] : null);
        
      const titleMatch = html.match(/<meta\s+property="og:title"\s+content="([^"]+)"/i)
        || html.match(/<meta\s+content="([^"]+)"\s+property="og:title"/i)
        || html.match(/<title>([^<]+)<\/title>/i);
      let name = titleMatch ? titleMatch[1] : null;
      
      if (name) {
        name = name.replace(/&quot;/g, '"')
                   .replace(/&amp;/g, '&')
                   .replace(/&#39;/g, "'")
                   .replace(/&lt;/g, '<')
                   .replace(/&gt;/g, '>')
                   .replace(/\s*-\s*Google\s+Photos\s*$/i, '')
                   .trim();
      }

      res.json({
        success: true,
        coverUrl: coverUrl || "https://images.unsplash.com/photo-1542038784456-1ea8e935640e?w=500&auto=format&fit=crop&q=60",
        name: name || "Álbum de Google Photos"
      });
    } catch (err: any) {
      console.error("Error scraping Google Photos:", err);
      res.json({
        success: false,
        coverUrl: "https://images.unsplash.com/photo-1542038784456-1ea8e935640e?w=500&auto=format&fit=crop&q=60",
        name: "Álbum de Google Photos"
      });
    }
  });

  app.get("/api/auth/google/url", (req, res) => {
    const oauth2Client = getOAuth2Client(req);
    if (!oauth2Client) {
      return res.status(500).json({ error: "Configuración de Google OAuth incompleta. Verifique las variables de entorno." });
    }

    const scopes = [
      'https://www.googleapis.com/auth/calendar.events',
      'https://www.googleapis.com/auth/calendar'
    ];

    const url = oauth2Client.generateAuthUrl({
      access_type: 'offline',
      scope: scopes,
      prompt: 'consent'
    });

    res.json({ url });
  });

  app.get("/auth/callback", async (req, res) => {
    const { code } = req.query;
    const oauth2Client = getOAuth2Client(req);
    
    if (!oauth2Client) {
      return res.status(500).send("Authentication failed: Missing OAuth configuration");
    }

    try {
      const { tokens } = await oauth2Client.getToken(code as string);
      
      // In a real app, store this in a DB linked to the user.
      // For this prototype, we'll send it back to the client to store in localStorage
      // as prompted by the user's specific request for a client-sharable explanation.
      
      res.send(`
        <html>
          <body>
            <script>
              if (window.opener) {
                window.opener.postMessage({ 
                  type: 'GOOGLE_AUTH_SUCCESS', 
                  tokens: ${JSON.stringify(tokens)} 
                }, '*');
                window.close();
              } else {
                window.location.href = '/';
              }
            </script>
            <p>Autenticación exitosa. Esta ventana se cerrará automáticamente.</p>
          </body>
        </html>
      `);
    } catch (error) {
      console.error("Error exchanging code:", error);
      res.status(500).send("Authentication failed");
    }
  });

  app.post("/api/calendar/sync", async (req, res) => {
    const { tokens, events } = req.body;
    if (!tokens) return res.status(401).json({ error: "No tokens provided" });

    const client = getOAuth2Client(req);
    if (!client) {
      return res.status(500).json({ error: "Configuración de Google OAuth incompleta." });
    }
    client.setCredentials(tokens);

    const calendar = google.calendar({ version: "v3", auth: client });

    try {
      const results = [];
      for (const event of events) {
        const response = await calendar.events.insert({
          calendarId: "primary",
          requestBody: {
            summary: event.title,
            description: event.description,
            location: event.location,
            start: {
              dateTime: event.start,
              timeZone: "America/Argentina/Buenos_Aires", // Defaulting to BA as usual for these tasks
            },
            end: {
              dateTime: event.end,
              timeZone: "America/Argentina/Buenos_Aires",
            },
          },
        });
        results.push(response.data);
      }
      res.json({ success: true, results });
    } catch (error: any) {
      console.error("Error syncing calendar:", error);
      res.status(500).json({ error: error.message });
    }
  });

  // Vite middleware for development vs static serve for production
  const isProduction = process.env.NODE_ENV === "production" || (typeof __filename !== 'undefined' && __filename.includes('dist'));
  if (!isProduction) {
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: "spa",
    });
    app.use(vite.middlewares);
  } else {
    const distPath = path.join(process.cwd(), 'dist');
    app.use(express.static(distPath));
    app.get('*all', (req, res) => {
      res.sendFile(path.join(distPath, 'index.html'));
    });
  }

  app.listen(PORT, "0.0.0.0", () => {
    console.log(`Server running on http://localhost:${PORT}`);
  });
}

startServer();

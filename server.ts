import express from "express";
import { createServer as createViteServer } from "vite";
import path from "path";
import fs from "fs";
import dotenv from "dotenv";

dotenv.config();

interface FirebaseAppletConfig {
  projectId: string;
  databaseId: string;
}

const loadFirebaseConfig = (): FirebaseAppletConfig => {
  try {
    const raw = fs.readFileSync(path.join(process.cwd(), "firebase-applet-config.json"), "utf8");
    const parsed = JSON.parse(raw);
    return {
      projectId: parsed.projectId || "gen-lang-client-0987250248",
      databaseId: parsed.databaseId || "(default)",
    };
  } catch {
    return {
      projectId: "gen-lang-client-0987250248",
      databaseId: "ai-studio-aa9be072-9da7-4fa9-8819-4bd17541efbe",
    };
  }
};

const fbConfig = loadFirebaseConfig();
const firestoreBaseUrl = `https://firestore.googleapis.com/v1/projects/${fbConfig.projectId}/databases/${fbConfig.databaseId}/documents`;

const fromFirestoreValue = (val: any): any => {
  if (!val || typeof val !== "object") return val;
  if ("stringValue" in val) return val.stringValue;
  if ("integerValue" in val) return Number(val.integerValue);
  if ("doubleValue" in val) return Number(val.doubleValue);
  if ("booleanValue" in val) return Boolean(val.booleanValue);
  if ("nullValue" in val) return null;
  if ("timestampValue" in val) return val.timestampValue;
  if ("arrayValue" in val) {
    return (val.arrayValue?.values || []).map(fromFirestoreValue);
  }
  if ("mapValue" in val) {
    const out: Record<string, any> = {};
    const fields = val.mapValue?.fields || {};
    for (const key of Object.keys(fields)) {
      out[key] = fromFirestoreValue(fields[key]);
    }
    return out;
  }
  return null;
};

const parseFirestoreDoc = (docObj: any): Record<string, any> | null => {
  if (!docObj || !docObj.fields) return null;
  const out: Record<string, any> = {};
  for (const key of Object.keys(docObj.fields)) {
    out[key] = fromFirestoreValue(docObj.fields[key]);
  }
  if (!out.id && typeof docObj.name === "string") {
    const parts = docObj.name.split("/");
    out.id = parts[parts.length - 1];
  }
  return out;
};

async function listFirestoreCollection(collectionName: string): Promise<Array<Record<string, any>>> {
  const results: Array<Record<string, any>> = [];
  try {
    const resp = await fetch(`${firestoreBaseUrl}:runQuery`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        structuredQuery: {
          from: [{ collectionId: collectionName }],
          limit: 500,
        },
      }),
    });
    if (!resp.ok) return results;
    const rows: any = await resp.json();
    if (!Array.isArray(rows)) return results;
    for (const row of rows) {
      if (row.document) {
        const parsed = parseFirestoreDoc(row.document);
        if (parsed) results.push(parsed);
      }
    }
  } catch (err) {
    console.warn(`Firestore REST list failed for ${collectionName}:`, err);
  }
  return results;
}

async function queryFirestoreSingle(
  collectionName: string,
  fieldPath: string,
  value: string
): Promise<Record<string, any> | null> {
  try {
    const resp = await fetch(`${firestoreBaseUrl}:runQuery`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        structuredQuery: {
          from: [{ collectionId: collectionName }],
          where: {
            fieldFilter: {
              field: { fieldPath },
              op: "EQUAL",
              value: { stringValue: value },
            },
          },
          limit: 1,
        },
      }),
    });
    if (!resp.ok) return null;
    const rows: any = await resp.json();
    if (!Array.isArray(rows)) return null;
    for (const row of rows) {
      if (row.document) {
        return parseFirestoreDoc(row.document);
      }
    }
  } catch (err) {
    console.warn(`Firestore REST query failed for ${collectionName}.${fieldPath}:`, err);
  }
  return null;
}

const escapeHtml = (str?: string): string =>
  (str || "")
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&#39;");

const escapeXml = (str?: string): string =>
  (str || "")
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&apos;");

const sanitizeSlug = (raw?: string): string =>
  (raw || "")
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase()
    .trim()
    .replace(/[^a-z0-9\s-]/g, "")
    .replace(/\s+/g, "-")
    .replace(/-+/g, "-")
    .replace(/^-+|-+$/g, "");

const extractNumber = (raw?: string): number | undefined => {
  if (!raw) return undefined;
  const match = String(raw).replace(",", ".").match(/\d+(\.\d+)?/);
  return match ? Number(match[0]) : undefined;
};

const getRequestOrigin = (req: express.Request): string => {
  const proto = (req.headers["x-forwarded-proto"] as string) || req.protocol || "https";
  const host = (req.headers["x-forwarded-host"] as string) || req.get("host") || "localhost:3000";
  return `${proto.split(",")[0].trim()}://${host.split(",")[0].trim()}`;
};

const injectSeoIntoHtml = (
  html: string,
  headTags: string,
  ssrBodyHtml: string
): string => {
  let result = html
    .replace(/<title>[\s\S]*?<\/title>/i, "")
    .replace(/<meta\s+name=["']description["'][^>]*>/i, "")
    .replace(/<meta\s+property=["']og:title["'][^>]*>/i, "")
    .replace(/<meta\s+property=["']og:description["'][^>]*>/i, "");

  result = result.replace("</head>", `${headTags}\n  </head>`);
  result = result.replace(
    /<div\s+id=["']root["']\s*><\/div>/i,
    `<div id="root">${ssrBodyHtml}</div>`
  );
  return result;
};

async function startServer() {
  const app = express();
  const PORT = process.env.PORT ? parseInt(process.env.PORT, 10) : 3000;

  app.use(express.json({ limit: "50mb" }));

  // Health check
  app.get("/api/health", (req, res) => res.json({ status: "ok", timestamp: new Date().toISOString() }));

  // Google Photos info / cover image extractor
  app.get("/api/google-photos/info", async (req, res) => {
    try {
      const rawUrl = req.query.url as string;
      if (!rawUrl) {
        return res.status(400).json({ error: "URL is required" });
      }

      const response = await fetch(rawUrl, {
        headers: {
          "User-Agent": "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/120.0.0.0 Safari/537.36",
        },
        redirect: "follow",
      });

      if (!response.ok) {
        return res.status(500).json({ error: "Failed to fetch Google Photos page" });
      }

      const html = await response.text();
      const ogMatch = html.match(/<meta\s+property=["']og:image["']\s+content=["']([^"']+)["']/i) ||
                      html.match(/<meta\s+content=["']([^"']+)["']\s+property=["']og:image["']/i);

      if (ogMatch && ogMatch[1]) {
        return res.json({ coverUrl: ogMatch[1] });
      }

      const imgMatch = html.match(/https:\/\/lh3\.googleusercontent\.com\/[a-zA-Z0-9_\-]+/);
      if (imgMatch) {
        return res.json({ coverUrl: imgMatch[0] });
      }

      return res.json({ coverUrl: null });
    } catch (err: any) {
      console.error("Error in /api/google-photos/info:", err);
      return res.status(500).json({ error: err.message || "Internal server error" });
    }
  });

  // Dynamic Sitemap XML for Google Search Console
  app.get("/sitemap.xml", async (req, res) => {
    try {
      const origin = getRequestOrigin(req);
      const [props, pillars] = await Promise.all([
        listFirestoreCollection("property_landings"),
        listFirestoreCollection("neighborhood_pillars"),
      ]);

      const urlEntries: string[] = [];

      for (const p of props) {
        if (p.isPublished === false) continue;
        if (p.seo?.indexingEnabled === false) continue;
        const slug = sanitizeSlug(p.slug || p.name || p.id);
        if (!slug) continue;
        const lastmodRaw = p.updatedAt || p.createdAt || new Date().toISOString();
        const lastmod = String(lastmodRaw).split("T")[0];
        urlEntries.push(`  <url>
    <loc>${escapeXml(`${origin}/propiedades/${slug}`)}</loc>
    <lastmod>${escapeXml(lastmod)}</lastmod>
    <changefreq>weekly</changefreq>
    <priority>0.9</priority>
  </url>`);
      }

      for (const pl of pillars) {
        const slug = sanitizeSlug(pl.slug);
        if (!slug) continue;
        const lastmodRaw = pl.updatedAt || pl.createdAt || new Date().toISOString();
        const lastmod = String(lastmodRaw).split("T")[0];
        urlEntries.push(`  <url>
    <loc>${escapeXml(`${origin}/${slug}`)}</loc>
    <lastmod>${escapeXml(lastmod)}</lastmod>
    <changefreq>weekly</changefreq>
    <priority>0.85</priority>
  </url>`);
      }

      const xml = `<?xml version="1.0" encoding="UTF-8"?>
<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">
${urlEntries.join("\n")}
</urlset>`;

      res.setHeader("Content-Type", "application/xml; charset=utf-8");
      res.setHeader("Cache-Control", "public, max-age=300");
      return res.send(xml);
    } catch (err) {
      console.error("Error generating /sitemap.xml:", err);
      return res.status(500).type("text/plain").send("Error generating sitemap.xml");
    }
  });

  const isProduction = process.env.NODE_ENV === "production" || (typeof __filename !== 'undefined' && __filename.includes('dist'));
  const vite = !isProduction
    ? await createViteServer({
        server: { middlewareMode: true, hmr: false, ws: false },
        appType: "spa",
      })
    : null;

  const getIndexTemplate = async (reqUrl: string): Promise<string> => {
    if (!isProduction && vite) {
      const templatePath = path.join(process.cwd(), "index.html");
      const raw = fs.readFileSync(templatePath, "utf-8");
      return vite.transformIndexHtml(reqUrl, raw);
    }
    const distTemplate = path.join(process.cwd(), "dist", "index.html");
    return fs.readFileSync(distTemplate, "utf-8");
  };

  // SSR Meta, Schema JSON-LD & Semantic HTML Injection for Property Landings
  app.get(["/propiedades/:slug", "/propiedad/:slug"], async (req, res, next) => {
    const accept = req.headers.accept || "";
    if (!accept.includes("text/html") && !accept.includes("*/*")) return next();
    try {
      const rawSlugParam = Array.isArray(req.params.slug) ? req.params.slug[0] : req.params.slug;
      const slugParam = decodeURIComponent(rawSlugParam || "").trim();
      if (!slugParam) return next();

      const prop =
        (await queryFirestoreSingle("property_landings", "slug", slugParam)) ||
        (await queryFirestoreSingle("property_landings", "id", slugParam));
      if (!prop) return next();

      // Optional explicit 301 redirect if sold and retired
      if (prop.seo?.commercialStatus === "vendida" && prop.seo?.soldRedirectUrl?.trim()) {
        return res.redirect(301, prop.seo.soldRedirectUrl.trim());
      }

      const origin = getRequestOrigin(req);
      const cleanSlug = sanitizeSlug(prop.slug || prop.id || slugParam);
      const canonicalUrl = `${origin}/propiedades/${cleanSlug}`;
      const seo = prop.seo || {};
      const h1Title = seo.h1Title || prop.name || "Propiedad Exclusiva";
      const metaTitle = seo.metaTitle || h1Title;
      const metaDescription =
        seo.metaDescription ||
        prop.description ||
        seo.hyperlocalEditorial?.slice(0, 158) ||
        metaTitle;
      const ogImage = seo.ogImageUrl || prop.thumbnail || "";
      const keywords = Array.isArray(seo.keywords) ? seo.keywords.filter(Boolean).join(", ") : "";
      const robots = seo.indexingEnabled === false ? "noindex, nofollow" : "index, follow";
      const isSold = seo.commercialStatus === "vendida";
      const numericPrice = String(seo.price || "").replace(/[^\d.,]/g, "").replace(",", ".");

      const latNum = extractNumber(seo.latitude);
      const lngNum = extractNumber(seo.longitude);
      const neighborhood = seo.neighborhood || "";
      const city = seo.city || "";
      const pillarSlug = neighborhood ? `casas-en-venta-en-${sanitizeSlug(neighborhood)}` : "";

      const images = [ogImage, ...(Array.isArray(prop.photos) ? prop.photos : [])]
        .filter(Boolean)
        .slice(0, 8);

      const residenceSchema: Record<string, any> = {
        "@type": "SingleFamilyResidence",
        "@id": `${canonicalUrl}#residence`,
        name: h1Title,
        description: seo.hyperlocalEditorial || prop.description || metaDescription,
        url: canonicalUrl,
        image: images.length > 0 ? images : undefined,
        numberOfRooms: extractNumber(prop.specs?.rooms),
        numberOfBathroomsTotal: extractNumber(prop.specs?.bathrooms),
        floorSize: extractNumber(prop.specs?.area)
          ? {
              "@type": "QuantitativeValue",
              value: extractNumber(prop.specs?.area),
              unitCode: "MTK",
            }
          : undefined,
        address:
          city || neighborhood || prop.location
            ? {
                "@type": "PostalAddress",
                addressLocality: city || prop.location,
                addressRegion: neighborhood || undefined,
              }
            : undefined,
        geo:
          latNum !== undefined && lngNum !== undefined
            ? {
                "@type": "GeoCoordinates",
                latitude: latNum,
                longitude: lngNum,
              }
            : undefined,
        offers: {
          "@type": "Offer",
          url: canonicalUrl,
          price: !isSold && numericPrice ? numericPrice : undefined,
          priceCurrency: seo.currency || "USD",
          availability: isSold ? "https://schema.org/SoldOut" : "https://schema.org/InStock",
        },
      };

      const breadcrumbItems: any[] = [
        { "@type": "ListItem", position: 1, name: "Inicio", item: origin },
        {
          "@type": "ListItem",
          position: 2,
          name: `${seo.propertyType || "Casas"} en ${seo.operationType || "Venta"}`,
          item: canonicalUrl,
        },
      ];
      let pos = 3;
      if (city) breadcrumbItems.push({ "@type": "ListItem", position: pos++, name: city });
      if (neighborhood) {
        breadcrumbItems.push({
          "@type": "ListItem",
          position: pos++,
          name: neighborhood,
          item: pillarSlug ? `${origin}/${pillarSlug}` : undefined,
        });
      }
      breadcrumbItems.push({
        "@type": "ListItem",
        position: pos,
        name: h1Title,
        item: canonicalUrl,
      });

      const graph: any[] = [
        residenceSchema,
        { "@type": "BreadcrumbList", itemListElement: breadcrumbItems },
      ];

      const validFaqs = Array.isArray(seo.faqs)
        ? seo.faqs.filter((f: any) => f?.question?.trim() && f?.answer?.trim())
        : [];
      if (validFaqs.length > 0) {
        graph.push({
          "@type": "FAQPage",
          mainEntity: validFaqs.map((f: any) => ({
            "@type": "Question",
            name: f.question.trim(),
            acceptedAnswer: { "@type": "Answer", text: f.answer.trim() },
          })),
        });
      }

      const headTags = `
    <title>${escapeHtml(metaTitle)}</title>
    <meta name="description" content="${escapeHtml(metaDescription)}" />
    ${keywords ? `<meta name="keywords" content="${escapeHtml(keywords)}" />` : ""}
    <meta name="robots" content="${robots}" />
    <link rel="canonical" href="${escapeHtml(canonicalUrl)}" />
    <meta property="og:type" content="website" />
    <meta property="og:title" content="${escapeHtml(metaTitle)}" />
    <meta property="og:description" content="${escapeHtml(metaDescription)}" />
    <meta property="og:url" content="${escapeHtml(canonicalUrl)}" />
    ${ogImage ? `<meta property="og:image" content="${escapeHtml(ogImage)}" />` : ""}
    <meta name="twitter:card" content="${ogImage ? "summary_large_image" : "summary"}" />
    <meta name="twitter:title" content="${escapeHtml(metaTitle)}" />
    <meta name="twitter:description" content="${escapeHtml(metaDescription)}" />
    ${ogImage ? `<meta name="twitter:image" content="${escapeHtml(ogImage)}" />` : ""}
    <script id="property-seo-jsonld" type="application/ld+json">${JSON.stringify({
      "@context": "https://schema.org",
      "@graph": graph,
    })}</script>`;

      const poisHtml = Array.isArray(seo.pointsOfInterest) && seo.pointsOfInterest.length > 0
        ? `<ul>${seo.pointsOfInterest
            .filter((p: any) => p?.label)
            .map((p: any) => `<li>${escapeHtml(p.label)} - ${escapeHtml(p.travelTime || "")}</li>`)
            .join("")}</ul>`
        : "";
      const faqsHtml =
        validFaqs.length > 0
          ? `<section><h2>Preguntas Frecuentes</h2>${validFaqs
              .map(
                (f: any) =>
                  `<article><h3>${escapeHtml(f.question)}</h3><p>${escapeHtml(
                    f.answer
                  )}</p></article>`
              )
              .join("")}</section>`
          : "";

      const ssrBodyHtml = `<main id="ssr-seo-content" style="background:#000;color:#fff;padding:24px;">
        <nav aria-label="Breadcrumb">Inicio &gt; ${escapeHtml(
          `${seo.propertyType || "Casas"} en ${seo.operationType || "Venta"}`
        )}${city ? ` &gt; ${escapeHtml(city)}` : ""}${
        neighborhood ? ` &gt; ${escapeHtml(neighborhood)}` : ""
      } &gt; ${escapeHtml(prop.name)}</nav>
        <h1>${escapeHtml(h1Title)}</h1>
        ${
          isSold
            ? "<p><strong>Propiedad Vendida</strong></p>"
            : numericPrice
            ? `<p>${escapeHtml(seo.currency || "USD")} ${escapeHtml(seo.price)}</p>`
            : ""
        }
        <p>${escapeHtml(prop.description)}</p>
        ${seo.hyperlocalEditorial ? `<article>${escapeHtml(seo.hyperlocalEditorial)}</article>` : ""}
        ${poisHtml}
        ${faqsHtml}
      </main>`;

      const template = await getIndexTemplate(req.originalUrl);
      const html = injectSeoIntoHtml(template, headTags, ssrBodyHtml);
      return res.status(200).set({ "Content-Type": "text/html" }).send(html);
    } catch (err) {
      console.warn("SSR property fallback to SPA:", err);
      return next();
    }
  });

  // SSR Meta, Schema JSON-LD & Semantic HTML Injection for Neighborhood Pillar Pages
  app.get(/^\/casas-en-venta-en-[^/]+\/?$/, async (req, res, next) => {
    const accept = req.headers.accept || "";
    if (!accept.includes("text/html") && !accept.includes("*/*")) return next();
    try {
      const cleanSlug = sanitizeSlug(decodeURIComponent(req.path.replace(/^\/+|\/+$/g, "")));
      if (!cleanSlug) return next();

      const pillar = await queryFirestoreSingle("neighborhood_pillars", "slug", cleanSlug);
      if (!pillar) return next();

      const origin = getRequestOrigin(req);
      const canonicalUrl = `${origin}/${cleanSlug}`;
      const title =
        pillar.metaTitle ||
        `Casas en Venta en ${pillar.neighborhood}${pillar.city ? `, ${pillar.city}` : ""}`;
      const description =
        pillar.metaDescription || String(pillar.guideText || "").slice(0, 158) || title;

      const headTags = `
    <title>${escapeHtml(title)}</title>
    <meta name="description" content="${escapeHtml(description)}" />
    <meta name="robots" content="index, follow" />
    <link rel="canonical" href="${escapeHtml(canonicalUrl)}" />
    <meta property="og:type" content="website" />
    <meta property="og:title" content="${escapeHtml(title)}" />
    <meta property="og:description" content="${escapeHtml(description)}" />
    <meta property="og:url" content="${escapeHtml(canonicalUrl)}" />
    ${pillar.coverImage ? `<meta property="og:image" content="${escapeHtml(pillar.coverImage)}" />` : ""}
    <script id="property-seo-jsonld" type="application/ld+json">${JSON.stringify({
      "@context": "https://schema.org",
      "@type": "CollectionPage",
      name: pillar.title || title,
      description,
      url: canonicalUrl,
    })}</script>`;

      const ssrBodyHtml = `<main id="ssr-seo-content" style="background:#050505;color:#fff;padding:24px;">
        <h1>${escapeHtml(pillar.title || title)}</h1>
        <p>${escapeHtml(pillar.guideText || description)}</p>
      </main>`;

      const template = await getIndexTemplate(req.originalUrl);
      const html = injectSeoIntoHtml(template, headTags, ssrBodyHtml);
      return res.status(200).set({ "Content-Type": "text/html" }).send(html);
    } catch (err) {
      console.warn("SSR pillar fallback to SPA:", err);
      return next();
    }
  });

  // Vite middleware / Production static handler
  if (!isProduction && vite) {
    // HMR is disabled in this environment; avoid opening a dead WebSocket from /@vite/client
    app.get("/@vite/client", async (_req, res, next) => {
      try {
        const result = await vite.transformRequest("/@vite/client");
        if (!result) return next();
        const patched = result.code.replace(
          "transport.connect(createHMRHandler(handleMessage));",
          "/* HMR disabled: skipped WebSocket connect */"
        );
        res.setHeader("Content-Type", "application/javascript");
        res.send(patched);
      } catch (err) {
        next(err);
      }
    });

    app.use(vite.middlewares);
  } else {
    const distPath = path.join(process.cwd(), "dist");
    app.use(express.static(distPath));
    app.get("*all", (req, res) => res.sendFile(path.join(distPath, "index.html")));
  }

  app.listen(PORT, "0.0.0.0", () => {
    console.log(`Server running on http://localhost:${PORT}`);
  });
}
startServer();

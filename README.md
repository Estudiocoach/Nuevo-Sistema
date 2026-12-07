# Estudio Coach Agency Platform & Content Management System (CMS)

Plataforma integral web de gestión de agencias creativas, producción de contenidos, planificación de sprints trimestrales y control operativo multicuenta. Diseñada específicamente para coordinar equipos multidisciplinarios (Administradores, Directores Creativos, Editores, Diseñadores, Community Managers, Filmmakers y Clientes) bajo una arquitectura en tiempo real.

---

## 📋 Tabla de Contenidos

1. [Descripción General](#-descripción-general)
2. [Características Principales y Módulos](#-características-principales-y-módulos)
3. [Roles y Permisos (RBAC)](#-roles-y-permisos-rbac)
4. [Arquitectura y Stack Tecnológico](#-arquitectura-y-stack-tecnológico)
5. [Guía de Uso para Nuevos Usuarios](#-guía-de-uso-para-nuevos-usuarios)
6. [Estructura del Proyecto y Directorios](#-estructura-del-proyecto-y-directorios)
7. [Instalación, Desarrollo y Despliegue](#-instalación-desarrollo-y-despliegue)

---

## 🎯 Descripción General

**Estudio Coach Agency Platform** es un sistema operativo todo en uno para agencias de marketing y productoras de contenido. Resuelve el desafío de coordinar múltiples clientes, trimestres (Q1–Q4), sprints de producción y aprobaciones cruzadas entre creadores de contenido y la administración de la empresa.

La aplicación permite:
- **Planificar y ejecutar** campañas y calendarios editoriales detallados por semana.
- **Asignar tareas y prioridades** a editores, diseñadores, CMs y filmmakers.
- **Monitorear el progreso en tiempo real** de publicaciones, aprobaciones y estados financieros.
- **Generar reportes profesionales en PDF** con tablas, marcas de agua y analíticas avanzadas.

---

## 🚀 Características Principales y Módulos

### 1. Prioridades del Miembro (`/Prioridades`)
- **Vista Personal y de Equipo**: Filtra contenidos pendientes y prioritarios por trimestre (Q1, Q2, Q3, Q4) y mes.
- **Ver Todo Mi Contenido Asignado**: Permite a editores, diseñadores, CMs y realizadores alternar entre la cuenta seleccionada y una vista global de *todo* su contenido asignado a través de todas las cuentas y clientes de la agencia.
- **Acciones Rápidas en Tarjetas**: Marcar como prioritario (estrellas), cambiar responsable, actualizar fechas de entrega/publicación, enviar a revisión con comentarios persistentes o aprobar directamente para administración.

### 2. Calendario Editorial & Sprints (`/Calendario`)
- Organización visual por semanas y trimestres.
- Tablero Kanban interactivo para el flujo de producción de videos, gráficas y copys.
- Sincronización en tiempo real con Firestore.

### 3. Módulos Especializados por Área
- **CRM y Gestión de Clientes**: Base de datos de clientes, ADN de marca, guías de estilo y accesos rápidos.
- **Módulo de Pauta (Ads)**: Control de campañas publicitarias, presupuestos y rendimiento de anuncios.
- **Seguimiento Orgánico & Estadísticas**: Gráficos analíticos con Recharts para medir crecimiento y engagement.
- **Community Manager & Publicador**: Programación y control de publicaciones en redes sociales.
- **Módulo Financiero (Finance)**: Control de pagos, pasarela protegida por PIN y exportación de reportes contables en PDF.
- **Módulo Inmobiliario (Properties)**: Showrooms y landing pages de propiedades.
- **Centro de Notificaciones y Guía de Usuario**: Alertas en tiempo real de comentarios y menciones.

---

## 👥 Roles y Permisos (RBAC)

El sistema implementa un control estricto de acceso basado en roles:

| Rol | Descripción & Alcance | Módulos Principales |
| :--- | :--- | :--- |
| **Administrador** | Acceso total a toda la plataforma, gestión de usuarios, finanzas y configuración general. | Todos los módulos |
| **Director Creativo** | Supervisión general de sprints, revisión de contenidos y aprobación de campañas. | Prioridades, Calendario, Creación, Analytics |
| **Editor** | Edición de videos y contenidos audiovisuales asignados. | Prioridades, Calendario, Filmmaker, Editor |
| **Diseñador** | Creación de piezas gráficas y recursos visuales. | Prioridades, Calendario, Diseño, Marca |
| **Community Manager (CM)** | Programación y seguimiento de publicaciones y redes sociales. | Prioridades, Calendario, Publicador, Seguimiento Orgánico |
| **Filmmaker** | Producción de material bruto y crudos para edición. | Prioridades, Calendario, Filmmaker |
| **Cliente** | Visualización de avances de su propia marca y aprobación de entregas. | Prioridades (Cliente), Calendario, Estadísticas |

---

## 🛠️ Arquitectura y Stack Tecnológico

- **Frontend**: React 19, TypeScript, Tailwind CSS (estilizado moderno con utilidades y componentes modulares).
- **Enrutamiento & Carga Diferida (Lazy Loading)**: Sistema de rutas optimizado (`/Prioridades`, `/Calendario`, `/CRM`, `/Finanzas`, etc.) con carga dinámica de componentes e aislamiento de `Suspense` para evitar parpadeos en modales.
- **Backend & Base de Datos**: Firebase Firestore (persistencia en tiempo real, autenticación y reglas de seguridad) + Servidor Node.js / Express (`server.ts`) con SSR y middlewares de Vite.
- **Librerías Clave**: Lucide React (iconos), Recharts (analíticas y gráficos), jsPDF & jsPDF-AutoTable (generación dinámica de PDFs en cliente), Sonner (notificaciones toast).

---

## 📖 Guía de Uso para Nuevos Usuarios

Si es tu **primera vez** usando la aplicación, sigue estos pasos recomendados:

1. **Inicio de Sesión**: Ingresa con tu cuenta asignada. El sistema detectará automáticamente tu rol (ej. Editor, CM, Administrador) y configurará los permisos y menús disponibles.
2. **Selección de Cuenta y Trimestre**: En la barra superior o menú, selecciona el cliente o marca con la que deseas trabajar (o selecciona "Todas las cuentas") y el trimestre activo (`Q1`, `Q2`, `Q3` o `Q4`).
3. **Revisión de Prioridades**: Dirígete a la sección **Prioridades** (`/Prioridades`). Aquí verás las tareas más urgentes ordenadas por cuenta y fecha de entrega.
4. **Ver Todo el Contenido Asignado**: Si eres editor, diseñador o CM, haz clic en el botón **"Ver todo mi contenido asignado"** en la tarjeta de control para visualizar de inmediato tus asignaciones pendientes en todas las cuentas de la agencia.
5. **Gestión de Sprints y Estados**: Cambia el estado de tus tarjetas de *Pendiente* a *En Edición*, *A revisar* (dejando comentarios de feedback) o *Listo / Aprobado*.

---

## 📂 Estructura del Proyecto y Directorios

```text
/app/applet/
├── src/
│   ├── components/       # Módulos y componentes de la UI (Prioridades, CRM, Ads, Finance, etc.)
│   ├── lib/              # Utilidades, cargadores de módulos, helpers de PDF y almacenamiento
│   ├── services/         # Servicios de Firebase y notificaciones
│   ├── types.ts          # Definiciones de TypeScript (Client, Campaign, User, CalendarContent)
│   ├── App.tsx           # Componente principal, enrutador y estado global de la SPA
│   └── main.tsx          # Punto de entrada de React
├── public/               # Recursos estáticos, imágenes y assets
├── server.ts             # Servidor Express completo para desarrollo y producción
├── vite.config.mts       # Configuración de Vite y división de chunks de código (Vendor, Charts, PDF)
├── package.json          # Dependencias y scripts de compilación
└── firestore.rules       # Reglas de seguridad de Firebase Firestore
```

---

## ⚙️ Instalación, Desarrollo y Despliegue

### Requisitos Previos
- Node.js (versión 18 o superior recomendada)
- NPM o Bun

### Comandos Principales
- **Instalar dependencias**:
  ```bash
  npm install
  ```
- **Iniciar servidor de desarrollo**:
  ```bash
  npm run dev
  ```
- **Compilar para producción**:
  ```bash
  npm run build
  ```
- **Iniciar servidor de producción**:
  ```bash
  npm start
  ```

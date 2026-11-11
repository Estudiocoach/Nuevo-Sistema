# Módulo de Objetivos de Rendimiento (OKRs y KPIs en Tiempo Real)

Este paquete contiene la implementación completa y autónoma del **Módulo de Objetivos** (`ObjectivesModule`), diseñado para gestionar Metas Trimestrales (OKRs), Key Results prioritarios y métricas operativas en tiempo real.

---

## 📁 Estructura del Paquete
```text
objectivos_export/
├── ObjectivesModule.tsx  # Componente principal de la interfaz y lógica de cálculo
├── types.ts              # Tipos e interfaces de TypeScript necesarios
└── README.md             # Esta guía de integración para la otra IA / desarrollador
```

---

## 🚀 Dependencias Requeridas
Asegúrate de tener instaladas las siguientes dependencias en tu proyecto React:

```bash
npm install react motion lucide-react
```

> **Nota de Styling:** El componente utiliza clases de **Tailwind CSS**.

---

## 📊 Descripción del Funcionamiento y Arquitectura

El módulo calcula de manera automatizada y en tiempo real el cumplimiento del **Progreso General del Trimestre (Q)** combinando datos reales provenientes de las distintas áreas de la app (Producción, CRM, Inmobiliaria/Cartera, Ads y Redes Sociales) con metas personalizables.

### 1. Métricas Calculadas Automáticamente

| Key Result / Variable | Descripción y Fórmula de Cálculo |
| :--- | :--- |
| **Avance Producción** | Porcentaje de piezas de contenido con estado `Publicado`, `Aprobado` o `Hecho` dentro del trimestre activo.<br>`(contenidosCompletados / totalContenidos) * 100` |
| **Cartera CRM** | Relación entre los contactos activos en el CRM y la meta establecida.<br>`(contactosActivos / metaCartera) * 100` |
| **Cartera Activa Producida** | Porcentaje de propiedades ingresadas que ya tienen material producido o expediente listo.<br>`(propiedadesProducidas / propiedadesEnComercialización) * 100` |
| **Propiedades en Cartera** | Propiedades activas actuales vs la meta configurada para el periodo. |
| **Visualizaciones Totales** | Suma de reproducciones/vistas de todos los contenidos del trimestre vs la meta de vistas. |
| **Likes & Interacciones** | Suma de likes, comentarios y compartidos agregados vs la meta trimestral. |
| **Contenido Publicado** | Cantidad total de contenidos que tienen el estado explícito `Publicado`. |
| **Promesa Review (Eficacia)** | Tiempo promedio que tarda una pieza desde que entra a estado `Review`/`Revisar` hasta el siguiente estado.<br>Se evalúa contra un estándar de 48 horas: `100 - (horasPromedio / 48) * 100`. |
| **Reportes en el Mes** | Control de entregas de reportes mensuales del trimestre mediante validaciones por checkbox. |
| **Propiedades Anunciadas** | Propiedades vinculadas a pauta publicitaria activa vs la meta de pauta. |
| **Captaciones Logradas** | Captaciones inmobiliarias ingresadas vs la meta del trimestre. |

---

### 2. Cálculo del Progreso General del Q

El círculo/tarjeta principal **"Progreso General Q"** calcula automáticamente el promedio directo de los 3 Key Results seleccionados prioritariamente por el usuario:

$$\text{Progreso General Q} = \frac{\text{KR}_1 + \text{KR}_2 + \text{KR}_3}{3}$$

---

## ⚙️ Controles e Interactividad de la Interfaz

1. **Selector de Key Results Prioritarios (KR):** Permite elegir hasta 3 métricas principales para destacar en tarjetas de gran formato.
2. **Variables de Seguimiento:** Permite elegir hasta 2 métricas secundarias de monitoreo operativo.
3. **Modal "Metas Manuales":** Permite ajustar las metas numéricas para cada cliente y trimestre (Ej: Meta de Vistas, Meta de Contactos, Meta de Captaciones).
4. **Gestión de Reportes:** Popup interactivo con checkboxes para marcar los meses cuyos reportes ya fueron validados y entregados al cliente.
5. **Propiedades en Pauta:** Modal de selección rápida para marcar qué propiedades están siendo promocionadas en Ads.
6. **Ajuste de OKR:** Botón de edición en vivo para modificar el título y la descripción estratégica del objetivo del trimestre.

---

## 💻 Ejemplo de Integración en el Componente Padre (`App.tsx`)

```tsx
import React from 'react';
import ObjectivesModule from './objectivos_export/ObjectivesModule';

export const App = () => {
  return (
    <ObjectivesModule 
      allCampaigns={campaignsData}     // Lista de campañas del trimestre
      tasks={tasksData}               // Tareas del equipo
      contacts={contactsData}         // Contactos registrados en CRM
      organicFollows={followsData}    // Seguidores orgánicos
      interactions={interactionsData} // Registro de interacciones sociales
      properties={propertiesData}     // Lista de propiedades/inmuebles
      activeQuarter="Q2"              // Trimestre activo ("Q1", "Q2", "Q3", "Q4")
      activeClientId="client-123"     // ID del cliente o null para vista general
    />
  );
};
```

---

## 🛠️ Props del Componente (`ObjectivesModuleProps`)

```typescript
interface ObjectivesModuleProps {
  allCampaigns: Campaign[];      // Array con la estructura de Campañas -> Sprints -> Semanas -> Contenidos
  tasks: Task[];                  // Tareas generales del sistema
  contacts: Contact[];            // Lista de contactos del CRM
  organicFollows: OrganicFollow[];// Seguimientos orgánicos por mes
  interactions: Interaction[];    // Historial de interacciones
  properties: Property[];         // Parque de propiedades inmobiliarias
  activeQuarter: Quarter;         // Trimestre seleccionado ('Q1', 'Q2', 'Q3', 'Q4')
  activeClientId: string | null;  // ID del cliente o null/'all' para omnicanal
}
```

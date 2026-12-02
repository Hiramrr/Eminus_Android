import type { Delivery } from "../../core/api"
import type { Activity, ActivityContent } from "../../core/models"

// Fictional content for demo mode. Nothing here reaches Eminus.
export const demoContent: ActivityContent = {
  description: `<h3>Objetivo</h3><p>Aplicar los conceptos de la <strong>unidad 2</strong> en un caso práctico.</p>
<h3>Instrucciones</h3><ol><li>Lee el capítulo 4 del libro.</li><li>Mira el <a href="https://www.youtube.com/watch?v=dQw4w9WgXcQ">video de la clase</a>.</li>
<li>Responde en el <a href="https://docs.google.com/document/d/ejemplo/edit">documento compartido</a>:<ul><li>Resumen de una página.</li><li>Dos ejemplos propios.</li></ul></li></ol>
<blockquote>Sube tu archivo en PDF con tu nombre completo.</blockquote>
<p>Dudas en la sesión de <a href="https://teams.microsoft.com/l/meetup-join/ejemplo">Teams</a> del jueves.</p>`,
  attachments: [],
  teamID: "0",
  rubricID: "0",
  isTeamActivity: false,
}

export const demoAttachmentNames = ["Rúbrica de evaluación.pdf", "Plantilla del reporte.docx"]

export function demoDelivery(activity: Activity): Delivery {
  if (!activity.submitted) {
    return { id: "0", teamID: "0", rubricID: "0", isTeamActivity: false, text: "", feedback: "", files: [], reviewFiles: [] }
  }
  return {
    id: "1",
    teamID: "0",
    rubricID: "0",
    isTeamActivity: false,
    submitted: true,
    text: "<p>Texto y archivos de la entrega de ejemplo.</p>",
    feedback: activity.grade != null ? "<p>Buen trabajo. Revisa el formato de las referencias en la siguiente entrega.</p>" : "",
    grade: activity.grade,
    files: [],
    reviewFiles: [],
  }
}

export const wait = (ms: number) => new Promise((resolve) => setTimeout(resolve, ms))

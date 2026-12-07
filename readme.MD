# support-agent-core!!!



Orquestador **RAG (Retrieval-Augmented Generation) + Agente con Tool Calling** desarrollado en **Node.js, TypeScript y Express**, diseñado para soporte automatizado en entornos fintech.

## Arquitectura

- **`src/config/env.ts`**: Validación de variables de entorno en tiempo de ejecución con **Zod**.
- **`src/modules/knowledge/vectorStore.ts`**: Almacén vectorial en memoria con búsqueda semántica por **similitud de coseno** y generación de embeddings mediante `@google/genai` (`gemini-embedding-001`) con fallback determinista local para pruebas sin red.
- **`src/modules/tools/agentTools.ts`**: Definición de herramientas tipadas (`getWalletBalance`, `calculateTransferFee`) con declaraciones estructuradas para el modelo y validación estricta de parámetros mediante Zod.
- **`src/modules/agent/agentService.ts`**: Orquestador que recupera contexto relevante de la base de conocimiento, construye el `systemInstruction` y gestiona el bucle iterativo de *function calling* hasta generar la respuesta final.
- **`src/server.ts`**: API REST en Express con endpoints para indexar documentos y conversar con el agente.

## Endpoints

| Método | Ruta | Descripción |
| :--- | :--- | :--- |
| `GET` | `/health` | Estado del servicio y disponibilidad de `GEMINI_API_KEY`. |
| `POST` | `/api/knowledge` | Indexa un documento (`id`, `title`, `content`) en el almacén vectorial. |
| `POST` | `/api/chat` | Ejecuta una consulta (`message`) combinando RAG y *tool calling*. |

## Instalación y ejecución

```bash
npm install
npm test
npm run dev
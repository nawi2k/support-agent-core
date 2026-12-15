# support-agent-core!!

Orquestador **RAG (Retrieval-Augmented Generation) + Agente con Tool Calling + Streaming SSE** desarrollado en **Node.js, TypeScript, Express y Prisma**, diseñado para soporte automatizado en entornos fintech.

## Arquitectura!!!!

- **`src/config/env.ts`**: Validación estricta de variables de entorno (`DATABASE_URL`, `GEMINI_API_KEY`, `PORT`) mediante **Zod**.
- **`src/modules/knowledge/vectorStore.ts`**: Almacén vectorial en memoria con búsqueda semántica por **similitud de coseno** y generación de embeddings con `@google/genai` (`gemini-embedding-001`), incluyendo fallback determinista local para entornos sin red.
- **`src/modules/tools/agentTools.ts`**: Herramientas fintech tipadas (`getWalletBalance`, `calculateTransferFee`) con declaraciones estructuradas para Gemini y validación de parámetros con Zod.
- **`src/modules/agent/conversationRepository.ts`**: Capa de persistencia con **Prisma** (`KnowledgeDocument`, `Conversation`, `ChatMessage`) desacoplada mediante la interfaz `ConversationStore`.
- **`src/modules/agent/agentService.ts`**: Orquestador principal que combina recuperación de contexto RAG, ejecución iterativa de *function calling*, historial opcional y emisión de eventos incrementales (`askStream`).
- **`src/server.ts`**: API REST en Express con soporte para respuestas estándar JSON y *Server-Sent Events* (SSE).

## Endpoints

| Método | Ruta | Descripción |
| :--- | :--- | :--- |
| `GET` | `/health` | Estado del servicio, disponibilidad de `GEMINI_API_KEY` y conexión a base de datos. |
| `POST` | `/api/knowledge` | Indexa un documento (`id`, `title`, `content`) en el almacén vectorial y en PostgreSQL (si `DATABASE_URL` está activa). |
| `POST` | `/api/chat` | Ejecuta una consulta (`message`, `conversationId?`) combinando RAG, *tool calling* y persistencia de turno. |
| `POST` | `/api/chat/stream` | Emite eventos SSE en tiempo real (`retrieved_docs`, `tool_call`, `delta`, `done`). |

## Instalación y pruebas

```bash
npm install
npx prisma generate
npm test
npm run dev
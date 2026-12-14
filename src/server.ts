import path from 'node:path';
import express, { Request, Response } from 'express';
import { PrismaClient } from '@prisma/client';
import { z } from 'zod';
import { env } from './config/env';
import { KnowledgeStore } from './modules/knowledge/vectorStore';
import { SupportAgentService } from './modules/agent/agentService';
import { PrismaConversationStore } from './modules/agent/conversationRepository';

const app = express();
app.use(express.json());
app.use(express.static(path.join(process.cwd(), 'public')));

const prisma = env.DATABASE_URL ? new PrismaClient() : undefined;
const conversationStore = prisma ? new PrismaConversationStore(prisma) : undefined;

const knowledgeStore = new KnowledgeStore();
const agentService = new SupportAgentService(
  knowledgeStore,
  env.GEMINI_API_KEY,
  'gemini-2.5-flash',
  conversationStore
);

const addDocSchema = z.object({
  id: z.string().min(1),
  title: z.string().min(1),
  content: z.string().min(1),
});

const chatSchema = z.object({
  message: z.string().min(1),
  conversationId: z.string().min(1).optional(),
});

app.get('/health', (_req: Request, res: Response) => {
  res.json({
    status: 'ok',
    hasGeminiKey: Boolean(env.GEMINI_API_KEY),
    hasDatabase: Boolean(env.DATABASE_URL),
  });
});

app.post('/api/knowledge', async (req: Request, res: Response) => {
  const parsed = addDocSchema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: 'Payload inválido', details: parsed.error.flatten() });
    return;
  }

  const { id, title, content } = parsed.data;
  await knowledgeStore.addDocument(id, title, content, env.GEMINI_API_KEY);
  if (conversationStore) {
    const matches = await knowledgeStore.search(title, 1, env.GEMINI_API_KEY);
    if (matches[0]) {
      await conversationStore.saveKnowledgeDoc(matches[0].doc);
    }
  }
  res.status(201).json({ message: 'Documento indexado correctamente', id });
});

app.post('/api/chat', async (req: Request, res: Response) => {
  const parsed = chatSchema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: 'Payload inválido', details: parsed.error.flatten() });
    return;
  }

  const reply = await agentService.ask(parsed.data.message, {
    conversationId: parsed.data.conversationId,
  });
  res.json(reply);
});

app.post('/api/chat/stream', async (req: Request, res: Response) => {
  const parsed = chatSchema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: 'Payload inválido', details: parsed.error.flatten() });
    return;
  }

  res.setHeader('Content-Type', 'text/event-stream; charset=utf-8');
  res.setHeader('Cache-Control', 'no-cache, no-transform');
  res.setHeader('Connection', 'keep-alive');
  res.flushHeaders();

  await agentService.askStream(
    parsed.data.message,
    (event) => {
      res.write(`event: ${event.type}\n`);
      res.write(`data: ${JSON.stringify(event.data)}\n\n`);
    },
    { conversationId: parsed.data.conversationId }
  );

  res.end();
});

async function bootstrap() {
  await knowledgeStore.addDocument(
    'policy-fees',
    'Comisiones de Transferencia',
    'Transferencias inmediatas: 1.5% de comisión. Transferencias diferidas (24h): 0.5% de comisión.',
    env.GEMINI_API_KEY
  );
  await knowledgeStore.addDocument(
    'policy-limits',
    'Límites Operativos',
    'El límite diario por billetera activa es de 500000 ARS. Las cuentas inactivas no pueden operar.',
    env.GEMINI_API_KEY
  );

  app.listen(env.PORT, () => {
    console.log(`support-agent-core escuchando en http://localhost:${env.PORT}`);
  });
}

export { app };

if (require.main === module) {
  bootstrap();
}
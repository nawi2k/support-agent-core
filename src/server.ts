import express, { Request, Response } from 'express';
import { z } from 'zod';
import { env } from './config/env';
import { KnowledgeStore } from './modules/knowledge/vectorStore';
import { SupportAgentService } from './modules/agent/agentService';

const app = express();
app.use(express.json());

const knowledgeStore = new KnowledgeStore();
const agentService = new SupportAgentService(knowledgeStore, env.GEMINI_API_KEY);

const addDocSchema = z.object({
  id: z.string().min(1),
  title: z.string().min(1),
  content: z.string().min(1),
});

const chatSchema = z.object({
  message: z.string().min(1),
});

app.get('/health', (_req: Request, res: Response) => {
  res.json({ status: 'ok', hasGeminiKey: Boolean(env.GEMINI_API_KEY) });
});

app.post('/api/knowledge', async (req: Request, res: Response) => {
  const parsed = addDocSchema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: 'Payload inválido', details: parsed.error.flatten() });
    return;
  }

  const { id, title, content } = parsed.data;
  await knowledgeStore.addDocument(id, title, content, env.GEMINI_API_KEY);
  res.status(201).json({ message: 'Documento indexado correctamente', id });
});

app.post('/api/chat', async (req: Request, res: Response) => {
  const parsed = chatSchema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: 'Payload inválido', details: parsed.error.flatten() });
    return;
  }

  const reply = await agentService.ask(parsed.data.message);
  res.json(reply);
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

bootstrap();
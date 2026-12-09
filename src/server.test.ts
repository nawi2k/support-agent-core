import { describe, it, expect, beforeAll, afterAll } from '@jest/globals';
import http from 'node:http';
import { app } from './server';

describe('API endpoints en src/server.ts', () => {
  let server: http.Server;
  let baseUrl: string;

  beforeAll(async () => {
    server = http.createServer(app);
    await new Promise<void>((resolve) => {
      server.listen(0, '127.0.0.1', () => resolve());
    });
    const address = server.address();
    if (!address || typeof address === 'string') {
      throw new Error('No se pudo obtener el puerto de prueba');
    }
    baseUrl = `http://127.0.0.1:${address.port}`;
  });

  afterAll(async () => {
    await new Promise<void>((resolve, reject) => {
      server.close((err) => (err ? reject(err) : resolve()));
    });
  });

  it('GET /health debería responder 200 con status ok', async () => {
    const res = await fetch(`${baseUrl}/health`);
    const body = (await res.json()) as { status: string };

    expect(res.status).toBe(200);
    expect(body.status).toBe('ok');
  });

  it('POST /api/knowledge y POST /api/chat deberían indexar y recuperar contexto', async () => {
    const docRes = await fetch(`${baseUrl}/api/knowledge`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        id: 'policy-chargeback',
        title: 'Contracargos y Disputas',
        content: 'Los reclamos por consumos no reconocidos se revisan en un plazo de 5 días hábiles.',
      }),
    });
    expect(docRes.status).toBe(201);

    const chatRes = await fetch(`${baseUrl}/api/chat`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        message: '¿Cuánto tardan en revisar un consumo no reconocido?',
      }),
    });
    const chatBody = (await chatRes.json()) as {
      answer: string;
      retrievedDocs: Array<{ id: string }>;
    };

    expect(chatRes.status).toBe(200);
    expect(chatBody.retrievedDocs.some((d) => d.id === 'policy-chargeback')).toBe(true);
    expect(chatBody.answer).toContain('Contracargos y Disputas');
  });

  it('POST /api/chat/stream debería emitir eventos SSE y finalizar con done', async () => {
    const streamRes = await fetch(`${baseUrl}/api/chat/stream`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        message: '¿Cuál es la comisión de transferencia inmediata?',
      }),
    });

    expect(streamRes.status).toBe(200);
    expect(streamRes.headers.get('content-type')).toContain('text/event-stream');

    const rawBody = await streamRes.text();
    expect(rawBody).toContain('event: retrieved_docs');
    expect(rawBody).toContain('event: delta');
    expect(rawBody).toContain('event: done');
  });
});
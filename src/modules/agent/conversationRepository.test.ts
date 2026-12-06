import { describe, it, expect, beforeEach, jest } from '@jest/globals';
import { PrismaClient } from '@prisma/client';
import { PrismaConversationStore } from './conversationRepository';

describe('PrismaConversationStore', () => {
  const mockUpsert = jest.fn<(...args: any[]) => Promise<any>>();
  const mockFindMany = jest.fn<(...args: any[]) => Promise<any>>();
  const mockFindUnique = jest.fn<(...args: any[]) => Promise<any>>();
  const mockCreateConversation = jest.fn<(...args: any[]) => Promise<any>>();
  const mockCreateMessage = jest.fn<(...args: any[]) => Promise<any>>();

  const mockPrisma = {
    knowledgeDocument: {
      upsert: (...args: any[]) => mockUpsert(...args),
      findMany: (...args: any[]) => mockFindMany(...args),
    },
    conversation: {
      findUnique: (...args: any[]) => mockFindUnique(...args),
      create: (...args: any[]) => mockCreateConversation(...args),
    },
    chatMessage: {
      create: (...args: any[]) => mockCreateMessage(...args),
    },
  } as unknown as PrismaClient;

  let store: PrismaConversationStore;

  beforeEach(() => {
    jest.clearAllMocks();
    store = new PrismaConversationStore(mockPrisma);
  });

  it('debería guardar o actualizar un documento en KnowledgeDocument', async () => {
    mockUpsert.mockResolvedValueOnce({});

    await store.saveKnowledgeDoc({
      id: 'policy-fees',
      title: 'Comisiones de Transferencia',
      content: 'Inmediata: 1.5%. Diferida: 0.5%.',
      embedding: [0.1, 0.2, 0.3],
    });

    expect(mockUpsert).toHaveBeenCalledTimes(1);
    expect(mockUpsert).toHaveBeenCalledWith(
      expect.objectContaining({
        where: { externalId: 'policy-fees' },
      })
    );
  });

  it('debería mapear correctamente los documentos recuperados de la base', async () => {
    mockFindMany.mockResolvedValueOnce([
      {
        externalId: 'policy-limits',
        title: 'Límites Operativos',
        content: 'Límite diario de 500000 ARS.',
        embedding: [0.5, 0.5],
      },
    ]);

    const docs = await store.listKnowledgeDocs();

    expect(docs).toEqual([
      {
        id: 'policy-limits',
        title: 'Límites Operativos',
        content: 'Límite diario de 500000 ARS.',
        embedding: [0.5, 0.5],
      },
    ]);
  });

  it('debería crear una conversación nueva si no existe el conversationId', async () => {
    mockFindUnique.mockResolvedValueOnce(null);
    mockCreateConversation.mockResolvedValueOnce({ id: 'conv-123' });

    const id = await store.ensureConversation('no-existe');

    expect(id).toBe('conv-123');
    expect(mockCreateConversation).toHaveBeenCalledTimes(1);
  });

  it('debería registrar mensajes de usuario y asistente en ChatMessage', async () => {
    mockCreateMessage.mockResolvedValueOnce({});

    await store.appendMessage({
      conversationId: 'conv-123',
      role: 'assistant',
      content: 'El saldo de wallet-001 es 125000.5 ARS.',
      toolsExecuted: [{ name: 'getWalletBalance' }],
    });

    expect(mockCreateMessage).toHaveBeenCalledTimes(1);
    expect(mockCreateMessage).toHaveBeenCalledWith(
      expect.objectContaining({
        data: expect.objectContaining({
          conversationId: 'conv-123',
          role: 'assistant',
          content: 'El saldo de wallet-001 es 125000.5 ARS.',
        }),
      })
    );
  });
});
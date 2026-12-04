import { PrismaClient, Prisma } from '@prisma/client';
import { KnowledgeDoc } from '../knowledge/vectorStore';

export interface ConversationStore {
  saveKnowledgeDoc(doc: KnowledgeDoc): Promise<void>;
  listKnowledgeDocs(): Promise<KnowledgeDoc[]>;
  ensureConversation(conversationId?: string): Promise<string>;
  appendMessage(input: {
    conversationId: string;
    role: 'user' | 'assistant';
    content: string;
    toolsExecuted?: unknown;
  }): Promise<void>;
}

interface KnowledgeDocumentRow {
  externalId: string;
  title: string;
  content: string;
  embedding: unknown;
}

export class PrismaConversationStore implements ConversationStore {
  constructor(private readonly prisma: PrismaClient) {}

  async saveKnowledgeDoc(doc: KnowledgeDoc): Promise<void> {
    await this.prisma.knowledgeDocument.upsert({
      where: { externalId: doc.id },
      update: {
        title: doc.title,
        content: doc.content,
        embedding: doc.embedding as unknown as Prisma.InputJsonValue,
      },
      create: {
        externalId: doc.id,
        title: doc.title,
        content: doc.content,
        embedding: doc.embedding as unknown as Prisma.InputJsonValue,
      },
    });
  }

  async listKnowledgeDocs(): Promise<KnowledgeDoc[]> {
    const rows: KnowledgeDocumentRow[] = await this.prisma.knowledgeDocument.findMany({
      orderBy: { createdAt: 'asc' },
    });

    return rows.map((row: KnowledgeDocumentRow) => ({
      id: row.externalId,
      title: row.title,
      content: row.content,
      embedding: Array.isArray(row.embedding) ? (row.embedding as number[]) : [],
    }));
  }

  async ensureConversation(conversationId?: string): Promise<string> {
    if (conversationId) {
      const existing = await this.prisma.conversation.findUnique({
        where: { id: conversationId },
      });
      if (existing) return existing.id;
    }

    const created = await this.prisma.conversation.create({
      data: { title: 'Soporte Fintech' },
    });
    return created.id;
  }

  async appendMessage(input: {
    conversationId: string;
    role: 'user' | 'assistant';
    content: string;
    toolsExecuted?: unknown;
  }): Promise<void> {
    await this.prisma.chatMessage.create({
      data: {
        conversationId: input.conversationId,
        role: input.role,
        content: input.content,
        toolsExecuted:
          input.toolsExecuted !== undefined
            ? (input.toolsExecuted as Prisma.InputJsonValue)
            : Prisma.JsonNull,
      },
    });
  }
}
import { GoogleGenAI, Content, Part } from '@google/genai';
import { KnowledgeStore } from '../knowledge/vectorStore';
import { agentToolDeclarations, executeAgentTool } from '../tools/agentTools';
import { ConversationStore } from './conversationRepository';

export interface AgentReply {
  conversationId?: string;
  answer: string;
  retrievedDocs: Array<{ id: string; title: string; score: number }>;
  toolsExecuted: Array<{ name: string; args: unknown; result: Record<string, unknown> }>;
}

export class SupportAgentService {
  constructor(
    private readonly knowledgeStore: KnowledgeStore,
    private readonly apiKey?: string,
    private readonly modelName = 'gemini-2.5-flash',
    private readonly conversationStore?: ConversationStore
  ) {}

  async ask(
    userMessage: string,
    options?: { maxToolRounds?: number; conversationId?: string }
  ): Promise<AgentReply> {
    const maxToolRounds = options?.maxToolRounds ?? 4;
    const activeConversationId = this.conversationStore
      ? await this.conversationStore.ensureConversation(options?.conversationId)
      : undefined;

    if (this.conversationStore && activeConversationId) {
      await this.conversationStore.appendMessage({
        conversationId: activeConversationId,
        role: 'user',
        content: userMessage,
      });
    }

    const matches = await this.knowledgeStore.search(userMessage, 2, this.apiKey);
    const retrievedDocs = matches.map(({ doc, score }) => ({
      id: doc.id,
      title: doc.title,
      score: Number(score.toFixed(4)),
    }));

    const contextBlock =
      matches.length > 0
        ? matches.map(({ doc }) => `[${doc.title}]: ${doc.content}`).join('\n')
        : 'Sin documentos relevantes en la base de conocimiento.';

    if (!this.apiKey) {
      const localAnswer = `Modo local sin GEMINI_API_KEY. Contexto recuperado:\n${contextBlock}`;
      if (this.conversationStore && activeConversationId) {
        await this.conversationStore.appendMessage({
          conversationId: activeConversationId,
          role: 'assistant',
          content: localAnswer,
          toolsExecuted: [],
        });
      }
      return {
        conversationId: activeConversationId,
        answer: localAnswer,
        retrievedDocs,
        toolsExecuted: [],
      };
    }

    const ai = new GoogleGenAI({ apiKey: this.apiKey });
    const contents: Content[] = [{ role: 'user', parts: [{ text: userMessage }] }];
    const toolsExecuted: AgentReply['toolsExecuted'] = [];

    const systemInstruction = [
      'Sos un asistente de soporte fintech preciso y directo.',
      'Respondé usando exclusivamente la documentación de contexto y los resultados de las herramientas.',
      'Contexto recuperado:',
      contextBlock,
    ].join('\n');

    for (let round = 0; round < maxToolRounds; round++) {
      const response = await ai.models.generateContent({
        model: this.modelName,
        contents,
        config: {
          systemInstruction,
          tools: [{ functionDeclarations: agentToolDeclarations }],
        },
      });

      const functionCalls = response.functionCalls;
      if (!functionCalls || functionCalls.length === 0) {
        const finalAnswer = response.text ?? 'No se pudo generar una respuesta.';
        if (this.conversationStore && activeConversationId) {
          await this.conversationStore.appendMessage({
            conversationId: activeConversationId,
            role: 'assistant',
            content: finalAnswer,
            toolsExecuted,
          });
        }
        return {
          conversationId: activeConversationId,
          answer: finalAnswer,
          retrievedDocs,
          toolsExecuted,
        };
      }

      const modelContent = response.candidates?.[0]?.content;
      if (modelContent) {
        contents.push(modelContent);
      }

      const responseParts: Part[] = [];
      for (const call of functionCalls) {
        const toolName = call.name ?? '';
        const toolArgs = call.args ?? {};
        const result = await executeAgentTool(toolName, toolArgs);
        toolsExecuted.push({ name: toolName, args: toolArgs, result });

        responseParts.push({
          functionResponse: {
            name: toolName,
            response: result,
          },
        });
      }

      contents.push({ role: 'user', parts: responseParts });
    }

    const fallbackAnswer = 'Se alcanzó el límite máximo de ejecuciones de herramientas para esta consulta.';
    if (this.conversationStore && activeConversationId) {
      await this.conversationStore.appendMessage({
        conversationId: activeConversationId,
        role: 'assistant',
        content: fallbackAnswer,
        toolsExecuted,
      });
    }

    return {
      conversationId: activeConversationId,
      answer: fallbackAnswer,
      retrievedDocs,
      toolsExecuted,
    };
  }

  async askStream(
    userMessage: string,
    onEvent: (event: {
      type: 'retrieved_docs' | 'tool_call' | 'delta' | 'done';
      data: unknown;
    }) => void,
    options?: { maxToolRounds?: number; conversationId?: string }
  ): Promise<AgentReply> {
    const reply = await this.ask(userMessage, options);

    onEvent({ type: 'retrieved_docs', data: reply.retrievedDocs });

    for (const tool of reply.toolsExecuted) {
      onEvent({ type: 'tool_call', data: tool });
    }

    const chunkSize = 48;
    for (let i = 0; i < reply.answer.length; i += chunkSize) {
      onEvent({ type: 'delta', data: reply.answer.slice(i, i + chunkSize) });
    }

    onEvent({ type: 'done', data: reply });
    return reply;
  }
}
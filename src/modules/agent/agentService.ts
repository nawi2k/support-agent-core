import { GoogleGenAI, Content, Part } from '@google/genai';
import { KnowledgeStore } from '../knowledge/vectorStore';
import { agentToolDeclarations, executeAgentTool } from '../tools/agentTools';

export interface AgentReply {
  answer: string;
  retrievedDocs: Array<{ id: string; title: string; score: number }>;
  toolsExecuted: Array<{ name: string; args: unknown; result: Record<string, unknown> }>;
}

export class SupportAgentService {
  constructor(
    private readonly knowledgeStore: KnowledgeStore,
    private readonly apiKey?: string,
    private readonly modelName = 'gemini-2.5-flash'
  ) {}

  async ask(userMessage: string, maxToolRounds = 4): Promise<AgentReply> {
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
      return {
        answer: `Modo local sin GEMINI_API_KEY. Contexto recuperado:\n${contextBlock}`,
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
        return {
          answer: response.text ?? 'No se pudo generar una respuesta.',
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

    return {
      answer: 'Se alcanzó el límite máximo de ejecuciones de herramientas para esta consulta.',
      retrievedDocs,
      toolsExecuted,
    };
  }
}
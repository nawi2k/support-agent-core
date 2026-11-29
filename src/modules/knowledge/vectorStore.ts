import { GoogleGenAI } from '@google/genai';

export interface KnowledgeDoc {
  id: string;
  title: string;
  content: string;
  embedding: number[];
}

export function cosineSimilarity(a: number[], b: number[]): number {
  if (a.length !== b.length || a.length === 0) return 0;
  let dot = 0;
  let normA = 0;
  let normB = 0;
  for (let i = 0; i < a.length; i++) {
    dot += a[i] * b[i];
    normA += a[i] * a[i];
    normB += b[i] * b[i];
  }
  return normA === 0 || normB === 0 ? 0 : dot / (Math.sqrt(normA) * Math.sqrt(normB));
}

export function localBagEmbedding(text: string, dims = 64): number[] {
  const vec = new Array<number>(dims).fill(0);
  const tokens = text.toLowerCase().replace(/[^a-z0-9áéíóúñ\s]/g, ' ').split(/\s+/).filter(Boolean);
  for (const token of tokens) {
    let hash = 0;
    for (let i = 0; i < token.length; i++) {
      hash = (hash * 31 + token.charCodeAt(i)) >>> 0;
    }
    vec[hash % dims] += 1;
  }
  return vec;
}

export async function embedText(text: string, apiKey?: string): Promise<number[]> {
  if (!apiKey) {
    return localBagEmbedding(text);
  }
  const ai = new GoogleGenAI({ apiKey });
  const res = await ai.models.embedContent({
    model: 'gemini-embedding-001',
    contents: text,
  });
  const values = res.embeddings?.[0]?.values;
  return values && values.length > 0 ? values : localBagEmbedding(text);
}

export class KnowledgeStore {
  private docs: KnowledgeDoc[] = [];

  async addDocument(id: string, title: string, content: string, apiKey?: string): Promise<void> {
    const embedding = await embedText(`${title}\n${content}`, apiKey);
    this.docs.push({ id, title, content, embedding });
  }

  async search(query: string, topK = 2, apiKey?: string): Promise<Array<{ doc: KnowledgeDoc; score: number }>> {
    const queryVec = await embedText(query, apiKey);
    return this.docs
      .map((doc) => ({ doc, score: cosineSimilarity(queryVec, doc.embedding) }))
      .sort((a, b) => b.score - a.score)
      .slice(0, topK);
  }
}
import 'dotenv/config';

export const config = {
  port: parseInt(process.env.PORT || '3000', 10),
  nodeEnv: process.env.NODE_ENV || 'development',
  gemini: {
    apiKey: process.env.GOOGLE_API_KEY || process.env.GEMINI_API_KEY || '',
    modelName: 'gemini-2.5-flash',
    embeddingModelName: 'text-embedding-004',
  },
  langsmith: {
    tracing: process.env.LANGCHAIN_TRACING_V2 === 'true',
    endpoint: process.env.LANGCHAIN_ENDPOINT || 'https://api.smith.langchain.com',
    apiKey: process.env.LANGCHAIN_API_KEY || '',
    project: process.env.LANGCHAIN_PROJECT || 'agentic-rag-system',
  },
  tavily: {
    apiKey: process.env.TAVILY_API_KEY || '',
  },
  rag: {
    defaultRetrievalMode: process.env.RETRIEVAL_MODE || 'hybrid_rerank',
    chunkSize: parseInt(process.env.CHUNK_SIZE || '600', 10),
    chunkOverlap: parseInt(process.env.CHUNK_OVERLAP || '100', 10),
    rrfK: parseInt(process.env.RRF_K || '60', 10),
    topKCandidates: parseInt(process.env.TOP_K_RETRIEVAL || '5', 10),
    rerankTopK: parseInt(process.env.RERANK_TOP_K || '3', 10),
  },
};

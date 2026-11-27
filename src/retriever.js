import { GoogleGenAIEmbeddings, ChatGoogleGenerativeAI } from '@langchain/google-genai';
import bm25 from 'wink-bm25-text-search';
import nlpUtils from 'wink-nlp-utils';
import pdfParse from 'pdf-parse/lib/pdf-parse.js';
import { config } from './config.js';

/**
 * Calculates cosine similarity between two float vectors.
 * @param {number[]} vecA
 * @param {number[]} vecB
 * @returns {number}
 */
export function cosineSimilarity(vecA, vecB) {
  if (!vecA || !vecB || vecA.length !== vecB.length) return 0;
  let dotProduct = 0;
  let normA = 0;
  let normB = 0;
  for (let i = 0; i < vecA.length; i++) {
    dotProduct += vecA[i] * vecB[i];
    normA += vecA[i] * vecA[i];
    normB += vecB[i] * vecB[i];
  }
  const magnitude = Math.sqrt(normA) * Math.sqrt(normB);
  return magnitude === 0 ? 0 : dotProduct / magnitude;
}

/**
 * Splits text into overlapping chunks using recursive separator rules.
 * @param {string} text
 * @param {number} chunkSize
 * @param {number} chunkOverlap
 * @returns {string[]}
 */
export function recursiveTextSplitter(text, chunkSize = config.rag.chunkSize, chunkOverlap = config.rag.chunkOverlap) {
  if (!text || typeof text !== 'string') return [];
  const cleanText = text.replace(/\r\n/g, '\n').trim();
  if (cleanText.length <= chunkSize) {
    return [cleanText];
  }

  const separators = ['\n\n', '\n', '. ', '? ', '! ', '; ', ', ', ' '];
  
  function split(textToSplit, sepIndex = 0) {
    if (textToSplit.length <= chunkSize) {
      return [textToSplit.trim()].filter(Boolean);
    }
    if (sepIndex >= separators.length) {
      // Hard chunk fallback
      const hardChunks = [];
      let start = 0;
      while (start < textToSplit.length) {
        let end = Math.min(start + chunkSize, textToSplit.length);
        hardChunks.push(textToSplit.slice(start, end).trim());
        start += chunkSize - chunkOverlap;
      }
      return hardChunks.filter(Boolean);
    }

    const sep = separators[sepIndex];
    const parts = textToSplit.split(sep);
    const result = [];
    let currentChunk = '';

    for (let i = 0; i < parts.length; i++) {
      const part = parts[i];
      const testChunk = currentChunk ? currentChunk + sep + part : part;

      if (testChunk.length <= chunkSize) {
        currentChunk = testChunk;
      } else {
        if (currentChunk) {
          result.push(currentChunk.trim());
          // Create overlap buffer from previous chunk tail
          const overlapTail = currentChunk.slice(Math.max(0, currentChunk.length - chunkOverlap));
          currentChunk = overlapTail + (overlapTail.endsWith(sep) ? '' : sep) + part;
        } else {
          // Single element exceeds chunkSize, recurse with finer separator
          const subChunks = split(part, sepIndex + 1);
          result.push(...subChunks);
        }
      }
    }

    if (currentChunk.trim()) {
      result.push(currentChunk.trim());
    }

    return result.filter(Boolean);
  }

  return split(cleanText);
}

/**
 * Production-ready Multi-Source In-Memory Hybrid Retriever
 * Combines Gemini Dense Embeddings, BM25 Sparse Search, Reciprocal Rank Fusion,
 * and Gemini 2.5 Flash Cross-Reranking.
 */
export class HybridRetriever {
  constructor(options = {}) {
    this.apiKey = options.apiKey || config.gemini.apiKey;
    this.embeddingModelName = options.embeddingModelName || config.gemini.embeddingModelName;
    this.rerankerModelName = options.rerankerModelName || config.gemini.modelName;

    this.embeddings = new GoogleGenAIEmbeddings({
      apiKey: this.apiKey,
      model: this.embeddingModelName,
    });

    this.rerankerLLM = new ChatGoogleGenerativeAI({
      apiKey: this.apiKey,
      model: this.rerankerModelName,
      temperature: 0.0,
    });

    this.documents = []; // Array<{ id, content, metadata, embedding }>
    this.engine = bm25();
    this.isBm25Indexed = false;
    this.setupBm25Engine();
  }

  setupBm25Engine() {
    this.engine = bm25();
    this.engine.defineConfig({ fldWeights: { content: 1 } });
    this.engine.definePrepTasks([
      nlpUtils.string.tokenize0,
      nlpUtils.tokens.removeWords,
      nlpUtils.tokens.stem,
    ]);
    this.isBm25Indexed = false;
  }

  /**
   * Ingest raw text or parsed content into the retriever store.
   * Chunks text, generates vector embeddings, and builds the BM25 index.
   * @param {string} content
   * @param {Object} metadata
   * @returns {Promise<{ chunkCount: number, docIds: string[] }>}
   */
  async ingestDocument(content, metadata = {}) {
    if (!content || typeof content !== 'string') {
      throw new Error('Valid document content string is required for ingestion.');
    }

    const chunks = recursiveTextSplitter(content);
    if (chunks.length === 0) {
      return { chunkCount: 0, docIds: [] };
    }

    // Embed all chunks in batch using text-embedding-004
    const embeddingsList = await this.embeddings.embedDocuments(chunks);

    const docIds = [];
    const sourceName = metadata.source || 'inline_document';

    for (let i = 0; i < chunks.length; i++) {
      const docId = `doc_${this.documents.length + 1}`;
      const docEntry = {
        id: docId,
        content: chunks[i],
        metadata: {
          ...metadata,
          source: sourceName,
          chunkIndex: i,
          totalChunks: chunks.length,
        },
        embedding: embeddingsList[i],
      };
      this.documents.push(docEntry);
      docIds.push(docId);
    }

    // Rebuild BM25 index over all documents
    this.rebuildBm25Index();

    return {
      chunkCount: chunks.length,
      docIds,
    };
  }

  /**
   * Ingest a file (PDF, TXT, MD) given a buffer or string.
   * @param {Buffer|string} fileBuffer
   * @param {string} originalName
   * @param {Object} metadata
   * @returns {Promise<{ chunkCount: number, docIds: string[] }>}
   */
  async ingestFile(fileBuffer, originalName, metadata = {}) {
    let textContent = '';
    const lowerName = (originalName || '').toLowerCase();

    if (lowerName.endsWith('.pdf') || Buffer.isBuffer(fileBuffer)) {
      try {
        const parsed = await pdfParse(fileBuffer);
        textContent = parsed.text || '';
      } catch (err) {
        // Fallback if it is not actually a binary PDF
        textContent = fileBuffer.toString('utf-8');
      }
    } else {
      textContent = typeof fileBuffer === 'string' ? fileBuffer : fileBuffer.toString('utf-8');
    }

    if (!textContent.trim()) {
      throw new Error(`Failed to extract readable text from file: ${originalName}`);
    }

    return this.ingestDocument(textContent, {
      ...metadata,
      source: originalName || 'uploaded_file',
    });
  }

  rebuildBm25Index() {
    this.setupBm25Engine();
    for (const doc of this.documents) {
      this.engine.addDoc({ content: doc.content }, doc.id);
    }
    this.engine.consolidate();
    this.isBm25Indexed = true;
  }

  /**
   * Dense semantic vector search.
   * @param {string} query
   * @param {number} topK
   * @returns {Promise<Array<{ doc: Object, score: number, rank: number }>>}
   */
  async searchDense(query, topK = config.rag.topKCandidates) {
    if (this.documents.length === 0) return [];
    const queryEmbedding = await this.embeddings.embedQuery(query);

    const scored = this.documents.map((doc) => ({
      doc,
      score: cosineSimilarity(queryEmbedding, doc.embedding),
    }));

    scored.sort((a, b) => b.score - a.score);
    return scored.slice(0, topK).map((item, idx) => ({
      ...item,
      rank: idx + 1,
    }));
  }

  /**
   * Sparse lexical BM25 search.
   * @param {string} query
   * @param {number} topK
   * @returns {Array<{ doc: Object, score: number, rank: number }>}
   */
  searchSparse(query, topK = config.rag.topKCandidates) {
    if (this.documents.length === 0 || !this.isBm25Indexed) return [];
    try {
      const results = this.engine.search(query, topK);
      const docMap = new Map(this.documents.map((d) => [d.id, d]));

      return results.map(([docId, score], idx) => ({
        doc: docMap.get(docId),
        score,
        rank: idx + 1,
      })).filter((item) => Boolean(item.doc));
    } catch {
      return [];
    }
  }

  /**
   * Reciprocal Rank Fusion (RRF) combining dense & sparse results.
   * Formula: RRF_score(d) = sum( 1 / (k + rank_i(d)) )
   * @param {Array} denseResults
   * @param {Array} sparseResults
   * @param {number} topK
   * @param {number} k
   * @returns {Array<{ doc: Object, rrfScore: number, denseRank: number|null, sparseRank: number|null }>}
   */
  reciprocalRankFusion(denseResults, sparseResults, topK = config.rag.topKCandidates, k = config.rag.rrfK) {
    const fusionMap = new Map();

    const recordResult = (results, type) => {
      for (const res of results) {
        const id = res.doc.id;
        if (!fusionMap.has(id)) {
          fusionMap.set(id, {
            doc: res.doc,
            rrfScore: 0,
            denseRank: null,
            sparseRank: null,
          });
        }
        const entry = fusionMap.get(id);
        const rank = res.rank;
        entry.rrfScore += 1 / (k + rank);
        if (type === 'dense') entry.denseRank = rank;
        if (type === 'sparse') entry.sparseRank = rank;
      }
    };

    recordResult(denseResults, 'dense');
    recordResult(sparseResults, 'sparse');

    const fused = Array.from(fusionMap.values());
    fused.sort((a, b) => b.rrfScore - a.rrfScore);
    return fused.slice(0, topK);
  }

  /**
   * Cross-reranks candidate chunks using gemini-2.5-flash with structured relevance scoring.
   * @param {string} query
   * @param {Array<{ doc: Object }>} candidates
   * @param {number} topN
   * @returns {Promise<Array<{ doc: Object, relevanceScore: number, reasoning: string }>>}
   */
  async crossRerank(query, candidates, topN = config.rag.rerankTopK) {
    if (!candidates || candidates.length === 0) return [];
    if (candidates.length <= topN) {
      return candidates.map((c, i) => ({
        doc: c.doc,
        relevanceScore: 1 - i * 0.1,
        reasoning: 'Direct candidate inclusion',
      }));
    }

    const candidatePrompt = candidates
      .map((c, idx) => `[Candidate ${idx + 1} (ID: ${c.doc.id})]:\n${c.doc.content}`)
      .join('\n\n---\n\n');

    const prompt = `You are a high-precision document reranking engine for a RAG retrieval system.
Given the User Query and candidate document snippets, rate the relevance of each candidate chunk to answering the query.

User Query: "${query}"

Candidates:
${candidatePrompt}

Return ONLY a valid JSON array of objects with the following schema, sorted in descending order of relevance score:
[
  {
    "id": "doc_id_here",
    "relevance_score": 0.0 to 1.0,
    "reasoning": "brief 1-sentence justification"
  }
]
`;

    try {
      const response = await this.rerankerLLM.invoke(prompt);
      const text = (response.content || '').toString();
      const jsonMatch = text.match(/\[[\s\S]*\]/);
      if (!jsonMatch) {
        throw new Error('LLM did not return a valid JSON array');
      }

      const parsedScores = JSON.parse(jsonMatch[0]);
      const docMap = new Map(candidates.map((c) => [c.doc.id, c.doc]));

      const reranked = [];
      for (const item of parsedScores) {
        const doc = docMap.get(item.id);
        if (doc) {
          reranked.push({
            doc,
            relevanceScore: parseFloat(item.relevance_score) || 0,
            reasoning: item.reasoning || '',
          });
        }
      }

      reranked.sort((a, b) => b.relevanceScore - a.relevanceScore);
      return reranked.slice(0, topN);
    } catch {
      // Fallback gracefully to candidate order
      return candidates.slice(0, topN).map((c, idx) => ({
        doc: c.doc,
        relevanceScore: 1.0 - idx * 0.15,
        reasoning: 'Heuristic fallback ranking',
      }));
    }
  }

  /**
   * Unified retrieval interface supporting: 'vector', 'hybrid', and 'hybrid_rerank'.
   * @param {string} query
   * @param {Object} [options]
   * @param {'vector'|'hybrid'|'hybrid_rerank'} [options.mode]
   * @param {number} [options.topK]
   * @returns {Promise<Array<{ id: string, content: string, metadata: Object, score: number, mode: string }>>}
   */
  async retrieve(query, options = {}) {
    const mode = options.mode || config.rag.defaultRetrievalMode;
    const topK = options.topK || config.rag.topKCandidates;

    if (this.documents.length === 0) {
      return [];
    }

    if (mode === 'vector') {
      const dense = await this.searchDense(query, topK);
      return dense.map((item) => ({
        id: item.doc.id,
        content: item.doc.content,
        metadata: item.doc.metadata,
        score: item.score,
        mode: 'vector',
      }));
    }

    if (mode === 'hybrid') {
      const [dense, sparse] = await Promise.all([
        this.searchDense(query, topK),
        Promise.resolve(this.searchSparse(query, topK)),
      ]);
      const fused = this.reciprocalRankFusion(dense, sparse, topK);
      return fused.map((item) => ({
        id: item.doc.id,
        content: item.doc.content,
        metadata: item.doc.metadata,
        score: item.rrfScore,
        mode: 'hybrid',
      }));
    }

    // Default: 'hybrid_rerank'
    const [dense, sparse] = await Promise.all([
      this.searchDense(query, topK),
      Promise.resolve(this.searchSparse(query, topK)),
    ]);
    const fused = this.reciprocalRankFusion(dense, sparse, topK);
    const reranked = await this.crossRerank(query, fused, config.rag.rerankTopK);

    return reranked.map((item) => ({
      id: item.doc.id,
      content: item.doc.content,
      metadata: item.doc.metadata,
      score: item.relevanceScore,
      reasoning: item.reasoning,
      mode: 'hybrid_rerank',
    }));
  }

  getDocumentCount() {
    return this.documents.length;
  }

  clear() {
    this.documents = [];
    this.setupBm25Engine();
  }
}

// Global shared singleton instance for server & CLI
export const globalRetriever = new HybridRetriever();

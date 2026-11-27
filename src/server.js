import express from 'express';
import cors from 'cors';
import multer from 'multer';
import { globalRetriever } from './retriever.js';
import { runAgent } from './agent.js';
import { config } from './config.js';

const app = express();
const upload = multer({ storage: multer.memoryStorage() });

app.use(cors());
app.use(express.json({ limit: '20mb' }));
app.use(express.urlencoded({ extended: true, limit: '20mb' }));

/**
 * GET /health
 * System health and retriever index stats
 */
app.get('/health', (req, res) => {
  res.json({
    status: 'ok',
    timestamp: new Date().toISOString(),
    service: 'Multi-Source Agentic RAG System',
    model: config.gemini.modelName,
    embeddingModel: config.gemini.embeddingModelName,
    langsmithTracing: config.langsmith.tracing,
    ingestedDocumentsCount: globalRetriever.getDocumentCount(),
  });
});

/**
 * POST /ingest
 * Ingest document via raw text payload or multipart file upload (.pdf, .txt, .md)
 */
app.post('/ingest', upload.single('file'), async (req, res) => {
  try {
    // Case 1: File upload
    if (req.file) {
      const originalName = req.file.originalname;
      const fileBuffer = req.file.buffer;
      const metadata = req.body.metadata ? JSON.parse(req.body.metadata) : {};

      const result = await globalRetriever.ingestFile(fileBuffer, originalName, metadata);
      return res.status(201).json({
        success: true,
        message: `Successfully ingested file "${originalName}" into ${result.chunkCount} chunks.`,
        data: result,
      });
    }

    // Case 2: JSON payload with raw text
    const { text, source, metadata } = req.body;
    if (!text || typeof text !== 'string') {
      return res.status(400).json({
        success: false,
        error: 'Either a "file" upload or a "text" string property in JSON body is required.',
      });
    }

    const docMetadata = {
      source: source || 'api_payload',
      ...(metadata || {}),
    };

    const result = await globalRetriever.ingestDocument(text, docMetadata);
    return res.status(201).json({
      success: true,
      message: `Successfully ingested document into ${result.chunkCount} chunks.`,
      data: result,
    });
  } catch (err) {
    return res.status(500).json({
      success: false,
      error: `Ingestion failed: ${err.message}`,
    });
  }
});

/**
 * POST /chat
 * Query the agentic RAG system with persistent thread_id memory
 */
app.post('/chat', async (req, res) => {
  try {
    const { message, threadId } = req.body;

    if (!message || typeof message !== 'string') {
      return res.status(400).json({
        success: false,
        error: 'Request body must contain a "message" string.',
      });
    }

    const result = await runAgent(message, { threadId });

    return res.json({
      success: true,
      reply: result.reply,
      threadId: result.threadId,
      latencySeconds: result.latencySeconds,
      toolsInvoked: result.toolsInvoked,
      totalMessagesInThread: result.messageCount,
    });
  } catch (err) {
    return res.status(500).json({
      success: false,
      error: `Agent execution error: ${err.message}`,
    });
  }
});

// Start Express server if run directly
if (process.env.NODE_ENV !== 'test') {
  app.listen(config.port, () => {
    console.log(`=======================================================`);
    console.log(`🚀 Multi-Source Agentic RAG Server listening on port ${config.port}`);
    console.log(`📡 Endpoints:`);
    console.log(`   - GET  http://localhost:${config.port}/health`);
    console.log(`   - POST http://localhost:${config.port}/ingest`);
    console.log(`   - POST http://localhost:${config.port}/chat`);
    console.log(`📊 LangSmith Tracing: ${config.langsmith.tracing ? 'ENABLED' : 'DISABLED'}`);
    console.log(`=======================================================`);
  });
}

export default app;

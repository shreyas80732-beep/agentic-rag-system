import { tool } from '@langchain/core/tools';
import { tavily } from '@tavily/core';
import yahooFinance from 'yahoo-finance2';
import * as math from 'mathjs';
import { globalRetriever } from './retriever.js';
import { config } from './config.js';

/**
 * 1. search_documents
 * Queries the internal multi-source hybrid retriever over ingested PDF/text/markdown documents.
 */
export const searchDocumentsTool = tool(
  async ({ query, mode = 'hybrid_rerank' }) => {
    try {
      const results = await globalRetriever.retrieve(query, { mode });
      if (!results || results.length === 0) {
        return JSON.stringify({
          status: 'empty',
          message: 'No ingested documents found matching the query.',
          results: [],
        });
      }

      return JSON.stringify({
        status: 'success',
        query,
        retrievalMode: mode,
        matchCount: results.length,
        results: results.map((r, idx) => ({
          chunkIndex: idx + 1,
          id: r.id,
          source: r.metadata?.source || 'unknown',
          score: r.score,
          content: r.content,
        })),
      });
    } catch (err) {
      return JSON.stringify({
        status: 'error',
        error: `Failed to search documents: ${err.message}`,
      });
    }
  },
  {
    name: 'search_documents',
    description:
      'Search through ingested internal knowledge base documents (PDFs, Markdown, text). Returns top relevant chunks with dense+sparse RRF and neural reranking.',
    schema: {
      type: 'object',
      properties: {
        query: {
          type: 'string',
          description: 'The search query or concept to look up in internal documents.',
        },
        mode: {
          type: 'string',
          enum: ['vector', 'hybrid', 'hybrid_rerank'],
          description: 'Retrieval strategy to execute (default: hybrid_rerank).',
        },
      },
      required: ['query'],
    },
  }
);

/**
 * 2. web_search
 * Live internet search powered by Tavily Search API.
 */
export const webSearchTool = tool(
  async ({ query, maxResults = 4 }) => {
    try {
      if (!config.tavily.apiKey) {
        return JSON.stringify({
          status: 'error',
          error: 'TAVILY_API_KEY is not configured in the environment.',
        });
      }

      const client = tavily({ apiKey: config.tavily.apiKey });
      const response = await client.search(query, {
        maxResults,
        searchDepth: 'basic',
        includeAnswer: true,
      });

      return JSON.stringify({
        status: 'success',
        query,
        answer: response.answer || null,
        results: (response.results || []).map((r) => ({
          title: r.title,
          url: r.url,
          snippet: r.content,
          score: r.score,
        })),
      });
    } catch (err) {
      return JSON.stringify({
        status: 'error',
        error: `Tavily web search error: ${err.message}`,
      });
    }
  },
  {
    name: 'web_search',
    description:
      'Search the public live web for up-to-date facts, current events, recent discoveries, news, or general world knowledge.',
    schema: {
      type: 'object',
      properties: {
        query: {
          type: 'string',
          description: 'The web search query string.',
        },
        maxResults: {
          type: 'number',
          description: 'Maximum number of results to fetch (default: 4).',
        },
      },
      required: ['query'],
    },
  }
);

/**
 * 3. wikipedia_lookup
 * Factual encyclopedic lookup querying Wikipedia's standard MediaWiki API.
 */
export const wikipediaLookupTool = tool(
  async ({ query }) => {
    try {
      // Direct REST lookup against Wikipedia MediaWiki API for high reliability
      const searchEndpoint = `https://en.wikipedia.org/w/api.php?action=query&list=search&srsearch=${encodeURIComponent(
        query
      )}&utf8=&format=json&srlimit=2`;

      const searchRes = await fetch(searchEndpoint, {
        headers: { 'User-Agent': 'AgenticRAGSystem/1.0 (contact@example.com)' },
      });
      if (!searchRes.ok) {
        throw new Error(`Wikipedia search failed with HTTP status ${searchRes.status}`);
      }

      const searchData = await searchRes.json();
      const firstHit = searchData.query?.search?.[0];

      if (!firstHit) {
        return JSON.stringify({
          status: 'not_found',
          message: `No Wikipedia article found for "${query}".`,
        });
      }

      const pageTitle = firstHit.title;
      const extractEndpoint = `https://en.wikipedia.org/w/api.php?action=query&prop=extracts&exintro=&explaintext=&titles=${encodeURIComponent(
        pageTitle
      )}&format=json`;

      const extractRes = await fetch(extractEndpoint, {
        headers: { 'User-Agent': 'AgenticRAGSystem/1.0 (contact@example.com)' },
      });
      const extractData = await extractRes.json();
      const pages = extractData.query?.pages || {};
      const pageId = Object.keys(pages)[0];
      const pageInfo = pages[pageId];

      const extract = pageInfo?.extract || firstHit.snippet.replace(/<[^>]+>/g, '');

      return JSON.stringify({
        status: 'success',
        title: pageTitle,
        url: `https://en.wikipedia.org/wiki/${encodeURIComponent(pageTitle.replace(/ /g, '_'))}`,
        summary: extract.slice(0, 1500),
      });
    } catch (err) {
      return JSON.stringify({
        status: 'error',
        error: `Wikipedia lookup failed: ${err.message}`,
      });
    }
  },
  {
    name: 'wikipedia_lookup',
    description:
      'Search Wikipedia for authoritative encyclopedic definitions, historical events, scientific discoveries, biographies, and factual overviews.',
    schema: {
      type: 'object',
      properties: {
        query: {
          type: 'string',
          description: 'The entity, concept, historical event, or person to lookup on Wikipedia.',
        },
      },
      required: ['query'],
    },
  }
);

/**
 * 4. get_stock_price
 * Live financial market quotes via Yahoo Finance.
 */
export const getStockPriceTool = tool(
  async ({ symbol }) => {
    try {
      const cleanSymbol = symbol.trim().toUpperCase();
      const quote = await yahooFinance.quote(cleanSymbol);

      if (!quote) {
        return JSON.stringify({
          status: 'not_found',
          message: `No market quote returned for ticker "${cleanSymbol}".`,
        });
      }

      return JSON.stringify({
        status: 'success',
        symbol: quote.symbol,
        shortName: quote.shortName || quote.longName || quote.symbol,
        currency: quote.currency || 'USD',
        regularMarketPrice: quote.regularMarketPrice,
        regularMarketChange: quote.regularMarketChange,
        regularMarketChangePercent: quote.regularMarketChangePercent
          ? `${quote.regularMarketChangePercent.toFixed(2)}%`
          : null,
        regularMarketDayHigh: quote.regularMarketDayHigh,
        regularMarketDayLow: quote.regularMarketDayLow,
        fiftyTwoWeekHigh: quote.fiftyTwoWeekHigh,
        fiftyTwoWeekLow: quote.fiftyTwoWeekLow,
        marketCap: quote.marketCap,
        exchange: quote.exchange,
        regularMarketTime: quote.regularMarketTime,
      });
    } catch (err) {
      return JSON.stringify({
        status: 'error',
        error: `Failed to fetch quote for ${symbol}: ${err.message}`,
      });
    }
  },
  {
    name: 'get_stock_price',
    description:
      'Fetch real-time stock quotes, market prices, price changes, 52-week ranges, and market capitalization for ticker symbols (e.g., AAPL, GOOGL, MSFT, NVDA).',
    schema: {
      type: 'object',
      properties: {
        symbol: {
          type: 'string',
          description: 'The stock ticker symbol (e.g. AAPL, NVDA, TSLA, AMZN, MSFT).',
        },
      },
      required: ['symbol'],
    },
  }
);

/**
 * 5. calculator
 * Exact numerical & mathematical evaluation powered by mathjs.
 */
export const calculatorTool = tool(
  async ({ expression }) => {
    try {
      const cleanExpr = expression.trim();
      const evaluated = math.evaluate(cleanExpr);

      let formattedResult;
      if (typeof evaluated === 'number') {
        formattedResult = Number.isInteger(evaluated) ? evaluated : parseFloat(evaluated.toFixed(8));
      } else {
        formattedResult = evaluated.toString();
      }

      return JSON.stringify({
        status: 'success',
        expression: cleanExpr,
        result: formattedResult,
      });
    } catch (err) {
      return JSON.stringify({
        status: 'error',
        expression,
        error: `Evaluation error: ${err.message}`,
      });
    }
  },
  {
    name: 'calculator',
    description:
      'Perform exact mathematical computations, compound interest calculations, percentages, unit conversions, statistics, and algebraic expressions.',
    schema: {
      type: 'object',
      properties: {
        expression: {
          type: 'string',
          description: 'The math expression to evaluate (e.g. "2500 * (1 + 0.08)^5", "sqrt(144) + 12 * 7").',
        },
      },
      required: ['expression'],
    },
  }
);

/**
 * Export full list of 5 autonomous tools
 */
export const agentTools = [
  searchDocumentsTool,
  webSearchTool,
  wikipediaLookupTool,
  getStockPriceTool,
  calculatorTool,
];

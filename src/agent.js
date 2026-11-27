import { ChatGoogleGenerativeAI } from '@langchain/google-genai';
import { StateGraph, MessagesAnnotation, MemorySaver } from '@langchain/langgraph';
import { ToolNode } from '@langchain/langgraph/prebuilt';
import { AIMessage, HumanMessage, SystemMessage } from '@langchain/core/messages';
import { agentTools } from './tools.js';
import { config } from './config.js';

/**
 * Configure LangSmith environment variables for automated tracing
 */
if (config.langsmith.tracing) {
  process.env.LANGCHAIN_TRACING_V2 = 'true';
  process.env.LANGCHAIN_ENDPOINT = config.langsmith.endpoint;
  process.env.LANGCHAIN_API_KEY = config.langsmith.apiKey;
  process.env.LANGCHAIN_PROJECT = config.langsmith.project;
}

const SYSTEM_PROMPT = `You are an elite, stateful Autonomous Multi-Source Agentic RAG Assistant.
You have access to 5 specialized tools:
1. "search_documents": Query internal ingested knowledge documents (PDFs, Markdown, Tech specs). Always prefer this for proprietary or ingested document questions.
2. "web_search": Real-time web search via Tavily for breaking news, current world facts, and dynamic web content.
3. "wikipedia_lookup": High-reliability encyclopedia queries for history, science definitions, biographies, and foundational concepts.
4. "get_stock_price": Live financial data and market quotes for stock ticker symbols (e.g., AAPL, NVDA, TSLA).
5. "calculator": Exact numerical calculations, percentage changes, compound interest, and mathematical equations.

Guidelines:
- Choose the best tool for the question. If the user mentions "internal documents", "uploaded file", or proprietary topics, call "search_documents".
- For multi-step tasks (e.g., "Find current Apple stock price and calculate the value of 50 shares"), invoke the appropriate tools sequentially.
- Always provide clear, well-structured, factual answers backed by the tool outputs.
- If a calculation is requested, use the "calculator" tool to guarantee numerical precision rather than guessing.
`;

/**
 * Build the stateful LangGraph Agent with persistent memory checkpointer
 */
export function createAgent() {
  const model = new ChatGoogleGenerativeAI({
    apiKey: config.gemini.apiKey,
    model: config.gemini.modelName,
    temperature: 0.1,
  }).bindTools(agentTools);

  const toolNode = new ToolNode(agentTools);

  // Routing condition: decides whether to continue tool execution or end turn
  function shouldContinue(state) {
    const { messages } = state;
    const lastMessage = messages[messages.length - 1];

    if (lastMessage?.tool_calls && lastMessage.tool_calls.length > 0) {
      return 'tools';
    }
    return '__end__';
  }

  // Model node: appends system prompt if needed and executes LLM step
  async function callModel(state) {
    const { messages } = state;
    let messageList = messages;

    const hasSystemMessage = messages.some((m) => m._getType?.() === 'system' || m.role === 'system');
    if (!hasSystemMessage) {
      messageList = [new SystemMessage(SYSTEM_PROMPT), ...messages];
    }

    const response = await model.invoke(messageList);
    return { messages: [response] };
  }

  // Define graph
  const workflow = new StateGraph(MessagesAnnotation)
    .addNode('agent', callModel)
    .addNode('tools', toolNode)
    .addEdge('__start__', 'agent')
    .addConditionalEdges('agent', shouldContinue, {
      tools: 'tools',
      __end__: '__end__',
    })
    .addEdge('tools', 'agent');

  // In-memory persistent checkpointer for thread_id state preservation
  const checkpointer = new MemorySaver();

  return workflow.compile({ checkpointer });
}

// Global compiled graph instance
export const agentGraph = createAgent();

/**
 * Execute a query through the LangGraph agent for a given thread_id.
 * Tracks invoked tools, execution latency, and preserves conversational context.
 *
 * @param {string} input - User query or message
 * @param {Object} [options]
 * @param {string} [options.threadId] - Conversational thread identifier
 * @returns {Promise<{ reply: string, threadId: string, latencySeconds: number, toolsInvoked: string[], messageCount: number }>}
 */
export async function runAgent(input, options = {}) {
  const threadId = options.threadId || `thread_${Date.now()}`;
  const startTime = Date.now();
  const toolsInvoked = [];

  const graphConfig = {
    configurable: {
      thread_id: threadId,
    },
    runName: 'AgenticRAG_Invocation',
    tags: ['agentic-rag', 'gemini-2.5-flash', 'langgraph'],
  };

  const finalState = await agentGraph.invoke(
    {
      messages: [new HumanMessage(input)],
    },
    graphConfig
  );

  const endTime = Date.now();
  const latencySeconds = parseFloat(((endTime - startTime) / 1000).toFixed(3));

  // Extract invoked tools from the state history
  const messages = finalState.messages || [];
  for (const msg of messages) {
    if (msg.tool_calls && Array.isArray(msg.tool_calls)) {
      for (const tc of msg.tool_calls) {
        if (!toolsInvoked.includes(tc.name)) {
          toolsInvoked.push(tc.name);
        }
      }
    }
  }

  const lastMessage = messages[messages.length - 1];
  const reply =
    typeof lastMessage?.content === 'string'
      ? lastMessage.content
      : Array.isArray(lastMessage?.content)
      ? lastMessage.content.map((c) => (typeof c === 'string' ? c : c.text || '')).join('\n')
      : String(lastMessage?.content || '');

  return {
    reply,
    threadId,
    latencySeconds,
    toolsInvoked,
    messageCount: messages.length,
  };
}

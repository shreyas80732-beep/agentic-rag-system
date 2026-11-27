import readline from 'readline';
import { runAgent } from './agent.js';
import { globalRetriever } from './retriever.js';

const rl = readline.createInterface({
  input: process.stdin,
  output: process.stdout,
});

const threadId = `cli_session_${Date.now()}`;

console.log('\n===============================================================');
console.log('🤖 Multi-Source Agentic RAG CLI (Google Gemini + LangGraph)');
console.log('===============================================================');
console.log(`🧵 Active Session Thread ID: ${threadId}`);
console.log('💡 Available Commands:');
console.log('   - Type any question or instruction to chat with the agent.');
console.log('   - /seed   : Load sample enterprise knowledge docs into memory.');
console.log('   - /stats  : Show retriever chunk count and system status.');
console.log('   - /exit   : Quit the CLI.\n');

// Sample seed document for immediate testing
const SAMPLE_KNOWLEDGE = `
[Document: Apollo Quantum Compute Architecture Spec v3.2]
The Apollo Quantum-Classical Hybrid Architecture was deployed in Q3 2025.
It utilizes a 128-qubit superconducting processor integrated with classical NVIDIA H100 GPU clusters via ultra-low latency PCIe Gen 5 interconnects.
Key performance benchmark: The Apollo system achieves a Quantum Volume of 4,096 and demonstrated a 34.2x speedup on combinatorial graph partitioning compared to pure classical Monte Carlo baselines.
Operational constraints: The dilution refrigerator operates at a base temperature of 14 millikelvin (-273.136 Celsius). Liquid helium cooling consumption is budgeted at 120 liters per operating month.
Contact lead: Dr. Sarah Chen, Principal Quantum Architect (sarah.chen@apollo-quantum.internal).
`;

async function promptUser() {
  rl.question('\n\x1b[36mUser > \x1b[0m', async (input) => {
    const trimmed = input.trim();

    if (!trimmed) {
      return promptUser();
    }

    if (trimmed === '/exit' || trimmed === 'exit' || trimmed === 'quit') {
      console.log('\x1b[33m👋 Exiting Agentic RAG CLI. Goodbye!\x1b[0m\n');
      rl.close();
      process.exit(0);
    }

    if (trimmed === '/seed') {
      console.log('\n⏳ Seeding internal knowledge base with Apollo Quantum Architecture Spec...');
      try {
        const res = await globalRetriever.ingestDocument(SAMPLE_KNOWLEDGE, {
          source: 'Apollo_Quantum_Architecture_Spec_v3.2.md',
          author: 'Dr. Sarah Chen',
        });
        console.log(`\x1b[32m✔ Successfully ingested ${res.chunkCount} chunks into Hybrid Retriever!\x1b[0m`);
      } catch (err) {
        console.error(`\x1b[31m✖ Ingestion error: ${err.message}\x1b[0m`);
      }
      return promptUser();
    }

    if (trimmed === '/stats') {
      console.log(`\n📊 Retriever Store: ${globalRetriever.getDocumentCount()} total document chunks indexed.`);
      return promptUser();
    }

    // Run query through Agent
    try {
      process.stdout.write('\x1b[90mThinking & resolving tools...\x1b[0m\r');
      const response = await runAgent(trimmed, { threadId });

      // Clear the thinking line
      readline.clearLine(process.stdout, 0);
      readline.cursorTo(process.stdout, 0);

      // Display telemetry
      console.log('\x1b[35m[Telemetry]\x1b[0m');
      console.log(`⏱ Latency: \x1b[33m${response.latencySeconds}s\x1b[0m`);
      console.log(
        `🛠 Tools Invoked: \x1b[36m${
          response.toolsInvoked.length > 0 ? response.toolsInvoked.join(', ') : 'None (Direct LLM synthesis)'
        }\x1b[0m`
      );

      // Display response
      console.log('\n\x1b[32mAgent:\x1b[0m');
      console.log(response.reply);
    } catch (err) {
      console.error(`\n\x1b[31m✖ Error executing agent: ${err.message}\x1b[0m`);
    }

    promptUser();
  });
}

promptUser();

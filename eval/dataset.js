export const syntheticCorpus = [
  {
    id: "doc_apollo_quantum",
    title: "Apollo Quantum System Architecture",
    text: `The Apollo Quantum Processor integrates 128 superconducting qubits with NVIDIA H100 clusters. The dilution refrigerator maintains an operating base temperature of 14 millikelvin (-273.136 C). Liquid helium usage is metered at 120 liters monthly. The system demonstrated a 34.2x speedup on combinatorial graph partitioning with a Quantum Volume of 4096. System lead: Dr. Sarah Chen.`
  },
  {
    id: "doc_polaris_db",
    title: "Polaris Distributed Database Internals",
    text: `Polaris DB is an ACID-compliant globally distributed database designed for 99.999% availability. It implements Multi-Version Concurrency Control (MVCC) combined with the Raft consensus protocol across 5 availability zones. Default write quorum requires 3 of 5 consensus nodes. Storage engine utilizes an LSM-tree (Log-Structured Merge-tree) with zstandard level-compression yielding a 4.2:1 compression ratio.`
  },
  {
    id: "doc_aegis_security",
    title: "Aegis Zero Trust Security Framework",
    text: `The Aegis security architecture enforces continuous mutual TLS (mTLS) authentication with SPIFFE/SPIRE identity attestation. Session tokens expire strictly after 15 minutes. Hardware security module (HSM) keys use elliptic curve Ed25519 for signature verification. Any unauthenticated RPC request across microservices triggers an immediate circuit breaker lockout.`
  },
  {
    id: "doc_helios_compiler",
    title: "Helios JIT Compiler Specification",
    text: `The Helios JIT compiler dynamically compiles WebAssembly bytecode into native AVX-512 vector instructions. Peak execution throughput hits 42 million transactions per second with an average compilation overhead under 1.8 milliseconds. It employs escape analysis and loop invariant code motion (LICM) to eliminate 67% of heap allocations.`
  },
  {
    id: "doc_chronos_scheduler",
    title: "Chronos Distributed Task Scheduler",
    text: `Chronos orchestrates asynchronous worker pipelines handling 2.5 billion daily events. Worker nodes run on Kubernetes clusters with cgroups v2 resource capping. Priority tiers range from P0 (mission-critical, latency SLA < 50ms) to P3 (batch background ETL). Chronos employs consistent hashing with 1024 virtual tokens per physical node to prevent hotspotting.`
  }
];

export const evaluationQuestions = [
  {
    id: 1,
    question: "What is the operating base temperature of the Apollo quantum dilution refrigerator?",
    groundTruthAnswer: "14 millikelvin (-273.136 Celsius)",
    relevantDocId: "doc_apollo_quantum",
  },
  {
    id: 2,
    question: "How many superconducting qubits does the Apollo Quantum Processor have?",
    groundTruthAnswer: "128 superconducting qubits",
    relevantDocId: "doc_apollo_quantum",
  },
  {
    id: 3,
    question: "What speedup factor did Apollo achieve on combinatorial graph partitioning?",
    groundTruthAnswer: "34.2x speedup compared to classical Monte Carlo baselines",
    relevantDocId: "doc_apollo_quantum",
  },
  {
    id: 4,
    question: "Who is the contact lead and principal architect for the Apollo Quantum system?",
    groundTruthAnswer: "Dr. Sarah Chen",
    relevantDocId: "doc_apollo_quantum",
  },
  {
    id: 5,
    question: "What is the monthly liquid helium consumption budgeted for Apollo?",
    groundTruthAnswer: "120 liters per operating month",
    relevantDocId: "doc_apollo_quantum",
  },
  {
    id: 6,
    question: "What consensus protocol does Polaris DB use across its availability zones?",
    groundTruthAnswer: "Raft consensus protocol across 5 availability zones",
    relevantDocId: "doc_polaris_db",
  },
  {
    id: 7,
    question: "What is the write quorum requirement for Polaris DB?",
    groundTruthAnswer: "3 out of 5 consensus nodes",
    relevantDocId: "doc_polaris_db",
  },
  {
    id: 8,
    question: "What compression algorithm and ratio is used in the Polaris DB storage engine?",
    groundTruthAnswer: "zstandard level-compression with a 4.2:1 compression ratio",
    relevantDocId: "doc_polaris_db",
  },
  {
    id: 9,
    question: "What concurrency control mechanism does Polaris DB implement?",
    groundTruthAnswer: "Multi-Version Concurrency Control (MVCC)",
    relevantDocId: "doc_polaris_db",
  },
  {
    id: 10,
    question: "What availability SLA percentage is Polaris DB designed for?",
    groundTruthAnswer: "99.999% availability",
    relevantDocId: "doc_polaris_db",
  },
  {
    id: 11,
    question: "How long do session tokens remain valid under the Aegis Zero Trust framework?",
    groundTruthAnswer: "Strictly 15 minutes",
    relevantDocId: "doc_aegis_security",
  },
  {
    id: 12,
    question: "Which cryptographic algorithm is used for Aegis HSM signature verification?",
    groundTruthAnswer: "Elliptic curve Ed25519",
    relevantDocId: "doc_aegis_security",
  },
  {
    id: 13,
    question: "What identity attestation standard does Aegis enforce with mTLS?",
    groundTruthAnswer: "SPIFFE/SPIRE identity attestation",
    relevantDocId: "doc_aegis_security",
  },
  {
    id: 14,
    question: "What occurs when an unauthenticated RPC request occurs in Aegis?",
    groundTruthAnswer: "An immediate circuit breaker lockout is triggered",
    relevantDocId: "doc_aegis_security",
  },
  {
    id: 15,
    question: "Into what hardware instruction set does Helios JIT compile WebAssembly bytecode?",
    groundTruthAnswer: "Native AVX-512 vector instructions",
    relevantDocId: "doc_helios_compiler",
  },
  {
    id: 16,
    question: "What is the peak transaction throughput of the Helios JIT compiler?",
    groundTruthAnswer: "42 million transactions per second",
    relevantDocId: "doc_helios_compiler",
  },
  {
    id: 17,
    question: "What is the average compilation overhead of Helios JIT?",
    groundTruthAnswer: "Under 1.8 milliseconds",
    relevantDocId: "doc_helios_compiler",
  },
  {
    id: 18,
    question: "What percentage of heap allocations does Helios JIT eliminate?",
    groundTruthAnswer: "67% of heap allocations via escape analysis and LICM",
    relevantDocId: "doc_helios_compiler",
  },
  {
    id: 19,
    question: "How many daily events does the Chronos task scheduler handle?",
    groundTruthAnswer: "2.5 billion daily events",
    relevantDocId: "doc_chronos_scheduler",
  },
  {
    id: 20,
    question: "What is the latency SLA for P0 mission-critical tasks in Chronos?",
    groundTruthAnswer: "< 50 milliseconds",
    relevantDocId: "doc_chronos_scheduler",
  },
  {
    id: 21,
    question: "How many virtual tokens per physical node are configured in Chronos?",
    groundTruthAnswer: "1024 virtual tokens per physical node",
    relevantDocId: "doc_chronos_scheduler",
  },
  {
    id: 22,
    question: "Which cgroups version does Chronos enforce on worker nodes?",
    groundTruthAnswer: "cgroups v2 resource capping",
    relevantDocId: "doc_chronos_scheduler",
  },
  {
    id: 23,
    question: "What is the Quantum Volume benchmark score achieved by Apollo?",
    groundTruthAnswer: "Quantum Volume of 4096",
    relevantDocId: "doc_apollo_quantum",
  },
  {
    id: 24,
    question: "Which GPU hardware clusters connect to Apollo via PCIe Gen 5?",
    groundTruthAnswer: "NVIDIA H100 GPU clusters",
    relevantDocId: "doc_apollo_quantum",
  },
  {
    id: 25,
    question: "What optimization techniques eliminate heap allocations in Helios?",
    groundTruthAnswer: "Escape analysis and loop invariant code motion (LICM)",
    relevantDocId: "doc_helios_compiler",
  },
  {
    id: 26,
    question: "Which priority tier handles batch background ETL workloads in Chronos?",
    groundTruthAnswer: "Priority tier P3",
    relevantDocId: "doc_chronos_scheduler",
  }
];

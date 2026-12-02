(function (root) {
  'use strict';
  var AIPE = (root.AIPE = root.AIPE || {});

  var BLUEPRINTS = [
    {
      id: 'bp-gateway-30',
      title: '30-Team AI Gateway Blueprint',
      moduleRef: 'Lecture 7 · 35-min Design',
      timeTargetMin: 35,
      summary: 'Design one OpenAI-compatible front door serving 30 teams at 500 RPS peak (<50 ms added p95 latency, EU residency, token budgets, fallbacks, async tracing).',
      sections: [
        {
          id: 'gw-reqpath',
          kind: 'sequence',
          title: '1. Wire the Request Path in Exact Execution Order',
          instruction: 'Order the 7 stages from incoming request to telemetry recording (never put bookkeeping on the hot path).',
          items: [
            'Client presents per-team virtual API key',
            'Gateway authenticates key and checks token budget + rate limit',
            'Gateway applies fast inline input guardrails (PII regex, small classifier)',
            'Router picks allowed backend (model name, EU data residency, cost, health)',
            'Self-hosted vLLM or external cloud provider processes request',
            'Stream tokens back through streaming-safe chunk output checks',
            'Write usage metering and OTel trace span asynchronously off the hot path'
          ],
          explanation: 'Key -> Budget -> Inline input guardrails -> Route -> Backend -> Streaming chunk output checks -> Async trace & metering.'
        },
        {
          id: 'gw-decisions',
          kind: 'match',
          title: '2. Lock Sizing, Failure Modes & Governance Decisions',
          instruction: 'Pick the right architectural decision for each requirement.',
          prompts: [
            {
              id: 'gw-d1',
              label: 'Peak 500 RPS streaming gateway scaling signal & replica type',
              options: [
                'Stateful monolith scaled on CPU utilization',
                'A few I/O-bound async replicas scaled on in-flight requests',
                'One giant GPU VM running LiteLLM sequentially'
              ],
              answer: 1,
              note: 'Gateway is I/O-bound like Module 1 proxy; size by concurrent connections & FDs, scale on in-flight requests.'
            },
            {
              id: 'gw-d2',
              label: 'Upstream provider returns HTTP 429 or 5xx',
              options: [
                'Retry mid-stream after emitting 40 tokens',
                'Retry BEFORE first token only (backoff + jitter), then fall back to next allowed model',
                'Immediately return 200 OK with empty string'
              ],
              answer: 1,
              note: 'Retrying pre-TTFT avoids duplicate streamed output; fallback shifts load transparently.'
            },
            {
              id: 'gw-d3',
              label: 'Usage metering database goes down',
              options: [
                'Block all 30 teams with HTTP 500 until Postgres restarts',
                'Keep serving traffic and buffer usage events locally/in queue',
                'Disable all input guardrails'
              ],
              answer: 1,
              note: 'Blocking production traffic on bookkeeping is far worse than buffered metering.'
            },
            {
              id: 'gw-d4',
              label: 'Latency budget under 50 ms added gateway p95 (when SLO is 1s, model is 600ms)',
              options: [
                'Run LLM-as-judge synchronously on every prompt and response',
                'Run regex/small classifier inline; run LLM-as-judge asynchronously on samples',
                'Buffer the entire response so regex runs once at the end'
              ],
              answer: 1,
              note: 'Expensive hundreds-of-ms LLM checks run async on a sample; buffering kills streaming TTFT.'
            }
          ]
        }
      ]
    },
    {
      id: 'bp-multitenant-10',
      title: 'Auditable 10-Team Multi-Tenant Platform',
      moduleRef: 'Lecture 8 · 40-min Final Design',
      timeTargetMin: 40,
      summary: 'Architect shared serving + dedicated training for 10 teams with hard isolation, graceful degradation, cost attribution, and 6-month EU AI Act / compliance auditability.',
      sections: [
        {
          id: 'mt-degrade',
          kind: 'sequence',
          title: '1. Order Graceful Degradation Under Overload (Fixed Sequence)',
          instruction: 'Lecture 8 requires graceful degradation in a strict 3-step order:',
          items: [
            'Queue excess requests briefly within SLO budget',
            'Route allowed teams to a smaller/faster backup model',
            'Shed low-priority traffic to protect critical workloads'
          ],
          explanation: 'Queue first -> degrade to smaller model for opted-in teams -> shed low-priority traffic.'
        },
        {
          id: 'mt-savings',
          kind: 'sequence',
          title: '2. Order the Five GPU Cost-Saving Levers by Impact',
          instruction: 'Rank from #1 highest impact to #5:',
          items: [
            'Right-size or quantize the model (if evals still pass)',
            'Raise batch utilization (fuller batches per weight read)',
            'Scale idle replicas down (scheduled scaling + fast cold starts)',
            'Run interruptible training on spot / preemptible GPUs',
            'Enable prefix caching on shared prompts'
          ],
          explanation: 'Model right-sizing/quantization -> batch utilization -> scale idle down -> spot training -> prefix caching.'
        },
        {
          id: 'mt-decisions',
          kind: 'match',
          title: '3. Wire Layer-by-Layer Isolation, Billing & 6-Month Audit Trail',
          instruction: 'Choose the exact control for each multi-tenant layer.',
          prompts: [
            {
              id: 'mt-d1',
              label: 'Compute & GPU sharing isolation across teams',
              options: [
                'Time-slicing in production with shared default namespace',
                'Namespaces + RBAC + NetworkPolicy + GPU quotas/Kueue + MIG or dedicated pools for hard isolation + per-tenant prefix caches where timing leaks matter',
                'One shared ServiceAccount with cluster-admin'
              ],
              answer: 1,
              note: 'Isolation is defense-in-depth across K8s tenancy, GPU hardware/MIG, gateway keys, and prefix caches.'
            },
            {
              id: 'mt-d2',
              label: 'Fair GPU cost attribution for Shared Serving vs Dedicated Training',
              options: [
                'Divide total monthly bill equally by 10 teams',
                'Bill by reservation (GPU-hours + show idle separately) for training/dedicated; bill by gateway tokens * model cost/1M for shared serving',
                'Bill only on request count'
              ],
              answer: 1,
              note: 'Reservation exposes idle capacity overhead; gateway token metering fairly bills multi-tenant shared replicas.'
            },
            {
              id: 'mt-d3',
              label: 'Answering an auditor: "Which model version answered Request X 6 months ago?"',
              options: [
                'Check `kubectl get pods` today',
                'Gateway Request ID stored with model name, model digest, prompt template version, guardrail results, backed by signed digest-pinned images/weights',
                'Dump unredacted user passwords to public S3'
              ],
              answer: 1,
              note: 'One query by gateway Request ID resolves model digest, prompt version, and guardrail result.'
            }
          ]
        }
      ]
    },
    {
      id: 'bp-70b-500',
      title: '70B Serving Design: 500 Users, p99 TTFT < 1s',
      moduleRef: 'Lecture 10 · 45-min Flagship Interview',
      timeTargetMin: 45,
      summary: 'Walk through the flagship Lecture 10 design interview: serve a 70B model to 500 concurrent users (2,000-token average context, cloud H100s) under 1s p99 TTFT.',
      sections: [
        {
          id: 's70-steps',
          kind: 'sequence',
          title: '1. Sequence the 45-Minute Design Interview Loop',
          instruction: 'Order the 5 timed phases you run on the whiteboard:',
          items: [
            'Clarify (5 min): users, traffic, latency target, model size, budget, cloud/on-prem, data rules',
            'Estimate (10 min): weights, KV room, concurrency/replica, replicas, GPUs, monthly cost',
            'Draw (15 min): request path, AI gateway, inference gateway, scaling, weight cache, observability',
            'Failure & Scale (10 min): 2x traffic bottleneck, dead GPU node, bad model release',
            'Trade-offs (5 min): what changes with 2x budget vs 50% less budget'
          ],
          explanation: 'Clarify -> Estimate -> Draw -> Failure & Scale -> Trade-offs keeps a 45-min interview tightly structured.'
        },
        {
          id: 's70-sizing',
          kind: 'match',
          title: '2. Lock Whiteboard Numbers & Serving Topology',
          instruction: 'Select the exact calculated engineering value for each slot.',
          prompts: [
            {
              id: 's70-1',
              label: 'Weights memory & GPU topology per replica (70B FP8 on 80 GB H100s)',
              options: [
                '140 GB on 1x H100',
                '65.8 GiB in FP8 -> 2x 80 GB H100s per replica with tensor parallel 2 (TP=2)',
                '35 GB on 4x L4 over PCIe'
              ],
              answer: 1,
              note: '2x 80 GB H100 = 149 GiB * 0.9 = 134.1 GiB usable - 65.8 GiB FP8 weights (70.6B) - 4 GiB working = 64.4 GiB KV room!'
            },
            {
              id: 's70-2',
              label: 'Safe KV cache budget & users per replica (BF16 320 KiB/tok, 2,000 avg ctx)',
              options: [
                '~211,000 tokens -> ~105 users per replica by memory; plan at 100 users/replica (benchmark verifies TTFT cap)',
                '~10,000 tokens -> 5 users per replica',
                '~2,000,000 tokens -> 1,000 users per replica'
              ],
              answer: 0,
              note: '64.4 GiB / 320 KiB ≈ 211k tokens / 2,000 avg ctx ≈ 105 users by memory; plan at 100 users/replica (note FP8 KV halves to 160 KiB/tok).'
            },
            {
              id: 's70-3',
              label: 'Total replicas & H100 GPUs for 500 concurrent users (+25% headroom + 1 spare)',
              options: [
                '5 replicas (10 H100s)',
                '8 replicas (16 H100s), autoscaling on queue depth with warm min of 5',
                '12 replicas (24 H100s)'
              ],
              answer: 1,
              note: 'ceil(500 / 100 * 1.25) + 1 = ceil(6.25) + 1 = 8 replicas (16 H100s); warm min ceil(500 / 100) = 5.'
            },
            {
              id: 's70-4',
              label: 'Serving stack & mitigation for long prompts + FP8 quality risk',
              options: [
                'Plain Service round-robin + no evals',
                'AI gateway -> Inference Gateway KV-aware routing (llm-d) -> vLLM w/ prefix caching + chunked prefill (or P/D disagg) + pre-release CI evals',
                'Docker Compose + pickle weights'
              ],
              answer: 1,
              note: 'Covers all 3 Lecture 10 risks: chunked prefill/P-D disagg for long prompts, CI evals for FP8 drop, spare replica for dead node.'
            }
          ]
        }
      ]
    },
    {
      id: 'bp-capstone-repo',
      title: 'Capstone Repo Layout & Component Trade-Offs',
      moduleRef: 'Lectures 0-10 · Portfolio Readiness',
      timeTargetMin: 20,
      summary: 'Place every deliverable into the exact Capstone Repo folder from Lecture 0 and lock the canonical "Why X over Y" decisions for your README & interviews.',
      sections: [
        {
          id: 'cap-folders',
          kind: 'match',
          title: '1. Map Deliverables to Exact Capstone Repo Folders',
          instruction: 'Place each artifact where a reviewer expects to find it:',
          prompts: [
            {
              id: 'cap-f1',
              label: 'FastAPI streaming proxy (M1) & vLLM / KServe serving configs (M5)',
              options: ['apps/', 'platform/', 'bench/', 'runbooks/'],
              answer: 0,
              note: 'apps/ holds your services (the proxy in M1 and serving configs in M5).'
            },
            {
              id: 'cap-f2',
              label: 'kind.yaml, Terraform/Argo CD, GPU Operator, Kueue, LiteLLM/OTel, Kyverno/SLOs',
              options: ['apps/', 'platform/', 'notes/', 'bench/'],
              answer: 1,
              note: 'platform/ covers Modules 2, 4, 6, 7, 8.'
            },
            {
              id: 'cap-f3',
              label: 'capacity.py, vllm bench serve load tests, and benchmark reports',
              options: ['bench/', 'runbooks/', 'apps/', 'Makefile'],
              answer: 0,
              note: 'bench/ holds capacity.py and load benchmarks from Modules 3 & 5.'
            },
            {
              id: 'cap-f4',
              label: 'docs/runbook.md (12 drills), drills/ break/undo scripts, 3 blameless postmortems',
              options: ['platform/', 'runbooks/ (and docs/)', 'notes/', 'apps/'],
              answer: 1,
              note: 'runbooks/ stores incident runbooks and postmortems (Module 9).'
            }
          ]
        },
        {
          id: 'cap-tradeoffs',
          kind: 'match',
          title: '2. Defend Every "Why X Over Y" Architectural Choice',
          instruction: 'Interviewers care far more about WHY you chose each tool than the tool name itself:',
          prompts: [
            {
              id: 'cap-t1',
              label: 'Gateway API (Gateway + HTTPRoute + InferencePool) vs Ingress NGINX',
              options: [
                'Ingress NGINX was retired March 2026 and lacks native InferencePool / KV-aware routing extensibility',
                'Gateway API disables TLS automatically',
                'Ingress NGINX only supports Python'
              ],
              answer: 0,
              note: 'Gateway API is the modern Kubernetes standard and underpins the Inference Extension.'
            },
            {
              id: 'cap-t2',
              label: 'KEDA on inflight_requests / queue depth vs CPU-based HPA',
              options: [
                'CPU stays ~15% on I/O-bound proxies and GPU-bound servers, causing CPU HPA to scale DOWN mid-spike',
                'KEDA deletes PodDisruptionBudgets',
                'CPU HPA only works on bare metal'
              ],
              answer: 0,
              note: 'Scale on what users feel: in-flight requests or vLLM waiting queue depth.'
            },
            {
              id: 'cap-t3',
              label: 'Kueue ClusterQueues + Cohort vs Plain Kubernetes Jobs',
              options: [
                'Plain Jobs hold partial GPUs and deadlock distributed training; Kueue gives all-or-nothing gang admission, borrowing, and preemption',
                'Plain Jobs cannot run containers',
                'Kueue removes the need for checkpoints'
              ],
              answer: 0,
              note: 'Preemption makes checkpointing mandatory, while gang admission avoids deadlocks.'
            },
            {
              id: 'cap-t4',
              label: 'Safetensors vs Pickle (.bin / .pt) weights',
              options: [
                'Safetensors are tensor data only with verified checksums; loading a pickle file can execute arbitrary malicious code',
                'Safetensors doubles VRAM size automatically',
                'Pickle is faster on NVLink'
              ],
              answer: 0,
              note: 'Enforce safetensors-only weights in production.'
            }
          ]
        }
      ]
    }
  ];

  AIPE.BLUEPRINTS = BLUEPRINTS;

  if (typeof module !== 'undefined' && module.exports) {
    module.exports = BLUEPRINTS;
  }
})(typeof globalThis !== 'undefined' ? globalThis : window);

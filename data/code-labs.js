(function (root) {
  'use strict';
  var AIPE = (root.AIPE = root.AIPE || {});

  // Rule helpers. Patterns run against the answer with all whitespace removed.
  function rule(re, tag, good, note) {
    return { re: re, tag: tag, good: good, note: note || '' };
  }

  function numSlot(id, label, hint, min, max, judge, extra) {
    var s = { id: id, label: label, kind: 'number', placeholder: hint, min: min, max: max, judge: judge };
    if (extra) for (var k in extra) s[k] = extra[k];
    return s;
  }

  function patSlot(id, label, hint, rules) {
    return { id: id, label: label, kind: 'pattern', placeholder: hint, rules: rules };
  }

  var CODE_LABS = [
    {
      id: 'lab-shared-client',
      title: 'One shared httpx.AsyncClient',
      goal: 'The proxy forwards 200 requests to the model server. Build the upstream client so TCP/TLS connections are reused instead of re-opened per request.',
      hint: 'Create the client once when the app starts (lifespan), size the pool, never cut a slow first token, and await aclose() on shutdown.',
      xp: 150,
      skeleton:
        'from contextlib import asynccontextmanager\nimport httpx\n\n' +
        '@asynccontextmanager\nasync def lifespan(app):\n' +
        '    # the client is created in: {{created_in}}\n' +
        '    app.state.client = httpx.AsyncClient(\n' +
        '        limits=httpx.Limits(\n' +
        '            max_connections={{max_connections}},\n' +
        '            max_keepalive_connections={{max_keepalive}},\n' +
        '        ),\n' +
        '        timeout=httpx.Timeout(10.0, read={{read_timeout}}),\n' +
        '    )\n' +
        '    yield\n' +
        '    await app.state.client.{{closer}}()\n',
      slots: [
        patSlot('created_in', 'Where is the client created?', 'lifespan or request', [
          rule(/^(lifespan|startup|app\.state|module)$/i, 'once', true),
          rule(/^(request|handler|endpoint|function|perrequest)$/i, 'per-request', false, 'A client per request throws the connection pool away.')
        ]),
        numSlot('max_connections', 'max_connections', 'e.g. 200', 10, 1000, function (v) {
          return v >= 10 && v <= 1000 && v % 1 === 0 ? null : 'Use a whole number between 10 and 1000.';
        }),
        numSlot('max_keepalive', 'max_keepalive_connections', 'e.g. 50', 1, 1000, function (v, ctx) {
          if (v % 1 !== 0 || v < 1) return 'Use a whole number of at least 1.';
          if (ctx.max_connections && v > ctx.max_connections) return 'Keep-alive connections cannot exceed max_connections.';
          return null;
        }),
        numSlot(
          'read_timeout',
          'read timeout (seconds, or None)',
          'e.g. 60 or None',
          0,
          3600,
          function (v) {
            return v === null || v >= 30 ? null : 'A read timeout under 30 s cuts slow first tokens.';
          },
          { allowNone: true }
        ),
        patSlot('closer', 'Method to close it', 'await client.___()', [
          rule(/^aclose$/, 'aclose', true),
          rule(/^close$/, 'close', false, 'AsyncClient is closed with await client.aclose(), not close().')
        ])
      ]
    },
    {
      id: 'lab-retry-first-byte',
      title: 'Retry only before the first byte',
      goal: 'Retry upstream failures safely: never after tokens reached the client, and with exponential backoff plus jitter so 100 clients do not retry in lockstep.',
      hint: 'Condition: not first_byte_sent. Delay doubles each attempt. Full jitter: random.uniform(0, delay).',
      xp: 150,
      skeleton:
        'import asyncio, random\n\n' +
        'async def call_upstream(send, base=0.5):\n' +
        '    for attempt in range({{max_attempts}}):\n' +
        '        try:\n' +
        '            return await send()\n' +
        '        except UpstreamError:\n' +
        '            if not ({{retry_if}}):\n' +
        '                raise\n' +
        '            delay = {{backoff}}\n' +
        '            await asyncio.sleep({{jitter}})\n' +
        '    raise UpstreamError("out of attempts")\n',
      slots: [
        numSlot('max_attempts', 'max attempts', 'e.g. 3', 2, 5, function (v) {
          return v >= 2 && v <= 5 && v % 1 === 0 ? null : 'Use 2 to 5 attempts: more just hammers a sick upstream.';
        }),
        patSlot('retry_if', 'Retry only if', 'a boolean expression', [
          rule(/^not(first_byte_sent|bytes_sent|started|streaming)$/, 'before-first-byte', true),
          rule(/^(True|always|1)$/, 'always', false, 'Retrying unconditionally also retries after tokens were streamed.')
        ]),
        patSlot('backoff', 'delay = ...', 'uses base and attempt', [
          rule(/^base\*\(?2\*\*\(?attempt\)?\)?$|^\(?2\*\*\(?attempt\)?\)?\*base$/, 'exponential', true),
          rule(/^base$/, 'flat', false, 'A flat delay never backs off.'),
          rule(/^base\*attempt$/, 'linear', false, 'Linear backoff is too gentle; double the delay each attempt.')
        ]),
        patSlot('jitter', 'sleep(...)', 'uses delay and random', [
          rule(/^random\.uniform\(0,delay\)$|^random\.random\(\)\*delay$|^delay\*random\.random\(\)$/, 'full', true),
          rule(/^(delay|0)$/, 'none', false, 'No jitter: every client sleeps the same time.')
        ])
      ]
    },
    {
      id: 'lab-sse-drain',
      title: 'SSE streaming: keep-alive and graceful drain',
      goal: 'Stream tokens as Server-Sent Events through a load balancer with a 60 s idle timeout, and shut down inside a 30 s Kubernetes grace period without cutting live streams.',
      hint: 'Keep-alive is a comment line starting with ":" every <= 30 s. Drain 20 to 25 s: long enough for in-flight streams, short enough to beat SIGKILL at 30 s.',
      xp: 150,
      skeleton:
        'from starlette.responses import StreamingResponse\n\n' +
        'def sse(tokens):\n' +
        '    return StreamingResponse(\n' +
        '        with_keepalive(tokens, every={{interval}}, ping={{keepalive}}),\n' +
        '        media_type="{{media_type}}",\n' +
        '    )\n\n' +
        '# SIGTERM: stop accepting, then wait for in-flight streams\n' +
        'await asyncio.wait_for(drain_streams(), timeout={{drain_timeout}})\n',
      slots: [
        patSlot('media_type', 'media_type', 'a MIME type', [
          rule(/^text\/event-stream$/i, 'sse', true),
          rule(/^(application\/json|text\/plain)$/i, 'wrong', false, 'Browsers and SDKs only parse SSE for text/event-stream.')
        ]),
        patSlot('keepalive', 'ping bytes', 'a Python string literal', [
          rule(/^["']:[^"']*\\n\\n["']$/, 'comment', true),
          rule(/^["']data:/i, 'data-event', false, 'A data: line is a real event, clients would parse it as a token. Use a comment line starting with ":".')
        ]),
        numSlot('interval', 'keep-alive every (seconds)', 'e.g. 15', 1, 300, function (v) {
          return v >= 1 && v <= 30 ? null : 'Send at most every 30 s to leave margin under the 60 s idle timeout.';
        }),
        numSlot('drain_timeout', 'drain timeout (seconds)', 'e.g. 25', 1, 600, function (v) {
          return v >= 20 && v <= 25 ? null : 'Drain 20 to 25 s: streams need up to 20 s, SIGKILL lands at 30 s.';
        })
      ]
    }
  ];

  AIPE.CODE_LABS = CODE_LABS;
  if (typeof module !== 'undefined' && module.exports) module.exports = CODE_LABS;
})(typeof globalThis !== 'undefined' ? globalThis : window);

(function (root) {
  'use strict';
  var AIPE = (root.AIPE = root.AIPE || {});
  var STORAGE_KEY = 'aipe_optional_llm_v1';

  var PROVIDERS = [
    {
      id: 'ollama',
      label: 'Local Ollama',
      defaultEndpoint: 'http://localhost:11434/api/chat',
      defaultModel: 'llama3.2',
      keyPlaceholder: 'Optional API Key (empty for Ollama)'
    },
    {
      id: 'gemini',
      label: 'Google Gemini',
      defaultEndpoint: 'https://generativelanguage.googleapis.com/v1beta/models',
      defaultModel: 'gemini-2.5-flash',
      keyPlaceholder: 'Gemini API Key (required)'
    },
    {
      id: 'openai',
      label: 'OpenAI-Compatible',
      defaultEndpoint: 'https://api.openai.com/v1/chat/completions',
      defaultModel: 'gpt-4o-mini',
      keyPlaceholder: 'API Key (Bearer token)'
    }
  ];

  function getProviderPreset(id) {
    for (var i = 0; i < PROVIDERS.length; i++) {
      if (PROVIDERS[i].id === id) return PROVIDERS[i];
    }
    return PROVIDERS[0];
  }

  var defaultCfg = {
    enabled: false,
    provider: PROVIDERS[0].id,
    endpoint: PROVIDERS[0].defaultEndpoint,
    model: PROVIDERS[0].defaultModel,
    apiKey: ''
  };

  function isKnownDefaultModel(model) {
    return !model || PROVIDERS.some(function (p) { return p.defaultModel === model; });
  }

  function applyProviderPreset(currentCfg, nextProvider) {
    var preset = getProviderPreset(nextProvider);
    var curEp = String((currentCfg && currentCfg.endpoint) || '').trim();
    var curModel = String((currentCfg && currentCfg.model) || '').trim();
    var nextEp = curEp;
    if (preset.id === 'openai') {
      if (!curEp || curEp.indexOf('11434') !== -1 || curEp.indexOf('generativelanguage.googleapis.com') !== -1) {
        nextEp = preset.defaultEndpoint;
      }
    } else if (preset.id === 'ollama') {
      if (!curEp || curEp.indexOf('openai.com') !== -1 || curEp.indexOf('generativelanguage.googleapis.com') !== -1) {
        nextEp = preset.defaultEndpoint;
      }
    } else if (preset.id === 'gemini') {
      if (!curEp || curEp.indexOf('11434') !== -1 || curEp.indexOf('openai.com') !== -1) {
        nextEp = preset.defaultEndpoint;
      }
    }
    var nextModel = isKnownDefaultModel(curModel) ? preset.defaultModel : curModel;
    return { provider: preset.id, endpoint: nextEp, model: nextModel };
  }

  function normalizeConfig(rawCfg) {
    var cfg = Object.assign({}, defaultCfg, rawCfg || {});
    var prov = cfg.provider || (cfg.apiKey ? 'gemini' : 'ollama');
    var preset = getProviderPreset(prov);
    cfg.provider = preset.id;
    cfg.endpoint = String(cfg.endpoint || '').trim();
    cfg.model = String(cfg.model || '').trim();
    cfg.apiKey = String(cfg.apiKey || '').trim();

    if (prov === 'gemini') {
      if (!cfg.model || cfg.model === 'llama3.2' || cfg.model === 'gpt-4o-mini') {
        cfg.model = preset.defaultModel;
      }
      cfg.model = cfg.model.replace(/^models\//i, '');
    } else if (prov === 'openai') {
      if (!cfg.endpoint || cfg.endpoint.indexOf('11434') !== -1) {
        cfg.endpoint = preset.defaultEndpoint;
      } else if (/\/v1\/?$/.test(cfg.endpoint)) {
        cfg.endpoint = cfg.endpoint.replace(/\/+$/, '') + '/chat/completions';
      }
      if (!cfg.model || cfg.model === 'llama3.2') {
        cfg.model = preset.defaultModel;
      }
    } else {
      if (!cfg.endpoint) {
        cfg.endpoint = preset.defaultEndpoint;
      } else if (!/\/api\/|\/v1\//.test(cfg.endpoint)) {
        cfg.endpoint = cfg.endpoint.replace(/\/+$/, '') + '/api/chat';
      }
      if (!cfg.model) cfg.model = preset.defaultModel;
    }
    return cfg;
  }

  function hasTransport() {
    return !!((typeof globalThis !== 'undefined' && typeof globalThis.XMLHttpRequest !== 'undefined') ||
      typeof XMLHttpRequest !== 'undefined');
  }

  function isAvailable(rawCfg) {
    var cfg = rawCfg ? normalizeConfig(rawCfg) : getConfig();
    return !!(cfg && cfg.enabled && hasTransport());
  }

  var memoryCfg = null;

  function getConfig() {
    try {
      if (typeof localStorage !== 'undefined' && typeof localStorage.getItem === 'function') {
        var raw = localStorage.getItem(STORAGE_KEY);
        if (raw) {
          memoryCfg = normalizeConfig(JSON.parse(raw));
          return memoryCfg;
        }
      }
    } catch (e) {}
    return normalizeConfig(memoryCfg || defaultCfg);
  }

  function saveConfig(partial) {
    var next = normalizeConfig(Object.assign({}, getConfig(), partial || {}));
    memoryCfg = next;
    try {
      if (typeof localStorage !== 'undefined' && typeof localStorage.setItem === 'function') {
        localStorage.setItem(STORAGE_KEY, JSON.stringify(next));
      }
    } catch (e) {}
    return next;
  }

  function extractErrorDetail(xhr, url, prov) {
    if (xhr.status === 0) {
      if (prov === 'ollama' || url.indexOf('localhost') !== -1 || url.indexOf('127.0.0.1') !== -1) {
        return 'Cannot reach ' + url + ' (ensure Ollama is running and set OLLAMA_ORIGINS=* for browser CORS)';
      }
      return 'Network/CORS error reaching ' + url + ' (check internet, endpoint URL, or browser CORS)';
    }
    try {
      var errJson = JSON.parse(xhr.responseText || '{}');
      var msg = (errJson.error && (errJson.error.message || errJson.error)) || errJson.message;
      if (msg) return 'HTTP ' + xhr.status + ': ' + String(msg).slice(0, 140);
    } catch (e) {}
    return 'HTTP ' + xhr.status + (xhr.statusText ? ' ' + xhr.statusText : '');
  }

  function extractReplyText(prov, json) {
    if (!json || typeof json !== 'object') return null;
    if (prov === 'gemini') {
      var parts = json.candidates && json.candidates[0] && json.candidates[0].content && json.candidates[0].content.parts;
      if (Array.isArray(parts) && parts.length) {
        var visible = parts.filter(function (p) { return p && !p.thought && p.text; }).map(function (p) { return p.text; }).join('');
        return (visible || parts[0].text || '').trim() || null;
      }
      return null;
    }
    if (prov === 'openai') {
      return (json.choices && json.choices[0] && json.choices[0].message && json.choices[0].message.content) || null;
    }
    return (json.message && json.message.content) ||
      (json.choices && json.choices[0] && json.choices[0].message && json.choices[0].message.content) ||
      json.response ||
      null;
  }

  function sendProviderRequest(rawCfg, sysPrompt, historyMsgs, playerMsg, cb) {
    var cfg = normalizeConfig(rawCfg);
    var prov = cfg.provider;
    var settled = false;
    var finish = function (err, val) {
      if (settled) return;
      settled = true;
      cb(err, val);
    };

    if (prov === 'gemini' && !cfg.apiKey) {
      finish(new Error('Gemini API key is required'));
      return false;
    }
    var XHR = (typeof globalThis !== 'undefined' && globalThis.XMLHttpRequest) || (typeof XMLHttpRequest !== 'undefined' ? XMLHttpRequest : null);
    if (!XHR) {
      finish(new Error('Browser XHR unavailable'));
      return false;
    }

    try {
      var xhr = new XHR();
      var url = cfg.endpoint;
      if (prov === 'gemini') {
        url = 'https://generativelanguage.googleapis.com/v1beta/models/' + encodeURIComponent(cfg.model) + ':generateContent?key=' + encodeURIComponent(cfg.apiKey);
      }

      xhr.open('POST', url, true);
      xhr.timeout = 25000;
      xhr.setRequestHeader('Content-Type', 'application/json');
      if (prov === 'openai' && cfg.apiKey) {
        xhr.setRequestHeader('Authorization', 'Bearer ' + cfg.apiKey);
      }

      xhr.onreadystatechange = function () {
        if (xhr.readyState !== 4) return;
        if (xhr.status >= 200 && xhr.status < 300) {
          try {
            var json = JSON.parse(xhr.responseText);
            var txt = extractReplyText(prov, json);
            if (txt) {
              finish(null, String(txt).trim());
              return;
            }
            finish(new Error('Empty response from ' + prov));
            return;
          } catch (err) {
            finish(new Error('Invalid JSON from ' + prov));
            return;
          }
        }
        finish(new Error(extractErrorDetail(xhr, url, prov)));
      };
      xhr.ontimeout = function () { finish(new Error('LLM request timeout (25s)')); };
      xhr.onerror = function () { finish(new Error(extractErrorDetail(xhr, url, prov))); };

      var cleanHist = (historyMsgs || []).filter(function (m) {
        return m && !m.pending && String(m.content || '').trim();
      });
      if (cleanHist.length && cleanHist[cleanHist.length - 1].role === 'user' && cleanHist[cleanHist.length - 1].content === playerMsg) {
        cleanHist = cleanHist.slice(0, -1);
      }

      var body;
      if (prov === 'gemini') {
        var histText = cleanHist.map(function (m) {
          return (m.role === 'user' ? 'Engineer' : 'Teammate') + ': ' + m.content;
        }).join('\n');
        var fullPrompt = sysPrompt + (histText ? ('\n\nRecent conversation:\n' + histText) : '') + '\n\nEngineer asks: ' + playerMsg;
        body = { contents: [{ role: 'user', parts: [{ text: fullPrompt }] }] };
      } else {
        var msgs = [{ role: 'system', content: sysPrompt }];
        cleanHist.forEach(function (m) {
          msgs.push({ role: m.role === 'assistant' ? 'assistant' : 'user', content: String(m.content || '') });
        });
        msgs.push({ role: 'user', content: playerMsg });
        body = { model: cfg.model, stream: false, messages: msgs };
      }
      xhr.send(JSON.stringify(body));
      return true;
    } catch (e) {
      finish(new Error(e && e.message ? e.message : 'Failed to send LLM request'));
      return false;
    }
  }

  function queryNpc(npcMeta, playerMsg, contextSummary, historyOrCb, maybeCb) {
    var cfg = getConfig();
    var history = Array.isArray(historyOrCb) ? historyOrCb : [];
    var cb = typeof historyOrCb === 'function' ? historyOrCb : maybeCb;
    if (!cfg.enabled || typeof cb !== 'function') {
      return false;
    }
    var sysPrompt =
      'You are ' + npcMeta.name + ' (' + npcMeta.role + ') at Kestrel AI Berlin. ' +
      'Answer practically in 2-5 concise sentences grounded in this live engineering state. ' +
      'Explain why first; include the exact runnable command if the engineer asks how to fix or what command to run.\n\n' +
      contextSummary;
    return sendProviderRequest(cfg, sysPrompt, history, playerMsg, cb);
  }

  function testConnection(cfgOrCb, maybeCb) {
    var hasOverride = typeof cfgOrCb === 'object' && cfgOrCb !== null;
    var cfg = hasOverride ? normalizeConfig(Object.assign({}, getConfig(), cfgOrCb, { enabled: true })) : Object.assign({}, getConfig(), { enabled: true });
    var cb = hasOverride ? maybeCb : cfgOrCb;
    if (typeof cb !== 'function') return false;
    return sendProviderRequest(cfg, 'Reply with OK in 2 words.', [], 'ping', cb);
  }

  // The AI settings form is on the Phone and on the title screen. place is 'phone' or 'title'.
  function showKeyHint(place) {
    var provider = document.getElementById(place + '-llm-provider');
    var key = document.getElementById(place + '-llm-key');
    if (provider && key) key.placeholder = getProviderPreset(provider.value).keyPlaceholder;
  }

  AIPE.OptionalLLM = {
    showKeyHint: showKeyHint,
    PROVIDERS: PROVIDERS,
    getProviderPreset: getProviderPreset,
    applyProviderPreset: applyProviderPreset,
    isAvailable: isAvailable,
    getConfig: getConfig,
    saveConfig: saveConfig,
    normalizeConfig: normalizeConfig,
    queryNpc: queryNpc,
    testConnection: testConnection
  };

  if (typeof module !== 'undefined' && module.exports) {
    module.exports = AIPE.OptionalLLM;
  }
})(typeof globalThis !== 'undefined' ? globalThis : window);

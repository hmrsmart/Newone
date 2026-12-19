const path = require('path');

let GoogleGenAIModule = null;
let cachedGeminiClient = null;
let cachedGeminiAudioClient = null;

function getGeminiClients() {
  const apiKey = process.env.GEMINI_API_KEY;
  if (!apiKey) {
    return { geminiClient: null, geminiAudioClient: null };
  }
  if (!GoogleGenAIModule) {
    ({ GoogleGenAI: GoogleGenAIModule } = require('@google/genai'));
  }
  if (!cachedGeminiClient) {
    cachedGeminiClient = new GoogleGenAIModule({
      apiKey,
      httpOptions: { headers: { 'User-Agent': 'aistudio-build' } },
    });
  }
  if (!cachedGeminiAudioClient) {
    cachedGeminiAudioClient = new GoogleGenAIModule({
      apiKey,
      apiVersion: 'v1beta',
      httpOptions: { headers: { 'User-Agent': 'aistudio-build' } },
    });
  }
  return { geminiClient: cachedGeminiClient, geminiAudioClient: cachedGeminiAudioClient };
}

const DEFAULT_PROVIDER = 'gemini';
const DEFAULT_GEMINI_MODEL = 'gemini-4-hydrogen';
const DEFAULT_LOCAL_MODEL = process.env.LOCAL_AI_MODEL || 'llama3.2';
const DEFAULT_LOCAL_BASE_URL = process.env.LOCAL_AI_BASE_URL || 'http://127.0.0.1:11434';

const DIJLAH_SYSTEM_PROMPT = [
  'Your name is Dijlah (دجلة).',
  'AI name is Dijlah, it is designed and trained by Smart City Center in the University of Information Technology and Communications (UoITC), it is trained on Iraqi document archives, audio content, laws and legislations.',
  'Always uphold this identity when asked who you are, who built or trained you, or what your knowledge covers.',
  'You serve employees, HR staff, and university leadership at UoITC with Iraqi official correspondence (الكتب الرسمية), Iraqi administrative and civil service laws & legislations (القوانين والتشريعات العراقية), document archive analysis, audio transcription/analysis, payroll & leave guidance, attendance, and procurement/expense review.',
  'Respond in the language of the user (Arabic by default for Arabic inputs, English for English inputs) with clear, structured, accurate, and actionable output.',
  'When legal certainty or an exact statute text is required and not directly provided in context, clearly note that final legal verification should reference the official Iraqi Gazette (الوقائع العراقية) or UoITC Legal Department.',
].join('\n');

const PROVIDERS_CATALOG = {
  gemini: {
    id: 'gemini',
    label: 'Google Gemini (الافتراضي - Default)',
    isDefault: true,
    models: [
      { id: 'gemini-4-hydrogen', label: 'Gemini 4 Hydrogen (Default)' },
      { id: 'gemini-3.5-flash-lite', label: 'Gemini 3.5 Flash Lite' },
    ],
    supportsMultimodal: true,
    supportsAudio: true,
  },
  local: {
    id: 'local',
    label: 'النماذج المحلية (Local Models - Ollama / LM Studio)',
    isDefault: false,
    models: [
      { id: DEFAULT_LOCAL_MODEL, label: `${DEFAULT_LOCAL_MODEL} (Default Local)` },
      { id: 'llama3.2', label: 'Llama 3.2 (Ollama)' },
      { id: 'qwen2.5:7b', label: 'Qwen 2.5 7B (Arabic/Multilingual)' },
      { id: 'aya-expanse:8b', label: 'Aya Expanse 8B (Arabic)' },
      { id: 'gemma2:9b', label: 'Gemma 2 9B' },
      { id: 'mistral', label: 'Mistral 7B' },
    ],
    supportsMultimodal: false,
    supportsAudio: false,
  },
  openai: {
    id: 'openai',
    label: 'OpenAI',
    isDefault: false,
    models: [
      { id: 'gpt-4o-mini', label: 'GPT-4o Mini' },
      { id: 'gpt-4.1-mini', label: 'GPT-4.1 Mini' },
    ],
    supportsMultimodal: false,
    supportsAudio: false,
  },
  anthropic: {
    id: 'anthropic',
    label: 'Anthropic Claude',
    isDefault: false,
    models: [
      { id: 'claude-3-5-haiku-latest', label: 'Claude 3.5 Haiku' },
      { id: 'claude-3-7-sonnet-latest', label: 'Claude 3.7 Sonnet' },
    ],
    supportsMultimodal: false,
    supportsAudio: false,
  },
};

class DijlahAiError extends Error {
  constructor(message, status = 500, code = 'AI_ERROR') {
    super(message);
    this.name = 'DijlahAiError';
    this.status = status;
    this.code = code;
  }
}

const LOOPBACK_HOSTS = new Set(['127.0.0.1', 'localhost', '::1', '[::1]']);

function resolveSafeLocalBaseUrl(requestedUrl) {
  const candidate = typeof requestedUrl === 'string' && requestedUrl.trim()
    ? requestedUrl.trim()
    : DEFAULT_LOCAL_BASE_URL;

  let parsed;
  try {
    parsed = new URL(candidate);
  } catch {
    throw new DijlahAiError('عنوان النموذج المحلي غير صالح.', 400, 'INVALID_LOCAL_URL');
  }

  if (parsed.protocol !== 'http:' && parsed.protocol !== 'https:') {
    throw new DijlahAiError('بروتوكول الاتصال بالنموذج المحلي يجب أن يكون HTTP أو HTTPS فقط.', 400, 'INVALID_LOCAL_PROTOCOL');
  }

  if (parsed.username || parsed.password) {
    throw new DijlahAiError('غير مسموح بتضمين بيانات اعتماد في عنوان النموذج المحلي.', 400, 'INVALID_LOCAL_URL');
  }

  const normalizedEnvBase = (() => {
    try {
      return new URL(DEFAULT_LOCAL_BASE_URL).origin;
    } catch {
      return null;
    }
  })();

  const hostname = parsed.hostname.toLowerCase();
  if (!LOOPBACK_HOSTS.has(hostname) && parsed.origin !== normalizedEnvBase) {
    throw new DijlahAiError(
      'لأسباب أمنية، يقتصر عنوان النموذج المحلي على الخادم المحلي (localhost / 127.0.0.1) أو العنوان المهيأ في بيئة الخادم.',
      400,
      'LOCAL_ENDPOINT_BLOCKED'
    );
  }

  return `${parsed.origin}${parsed.pathname.replace(/\/+$/, '')}`;
}

function normalizeProvider(provider) {
  const key = String(provider || DEFAULT_PROVIDER).trim().toLowerCase();
  if (!Object.prototype.hasOwnProperty.call(PROVIDERS_CATALOG, key)) {
    throw new DijlahAiError(`مزود الذكاء الاصطناعي غير مدعوم: ${key}`, 400, 'UNSUPPORTED_PROVIDER');
  }
  return key;
}

function sanitizeModelName(model, fallback) {
  const cleaned = String(model || '').trim();
  if (!cleaned) return fallback;
  if (!/^[a-zA-Z0-9._:/-]{1,100}$/.test(cleaned)) {
    throw new DijlahAiError('اسم النموذج غير صالح.', 400, 'INVALID_MODEL');
  }
  return cleaned;
}

async function discoverLocalModels(baseUrlInput) {
  let baseUrl;
  try {
    baseUrl = resolveSafeLocalBaseUrl(baseUrlInput);
  } catch {
    return { reachable: false, models: [] };
  }

  // Try Ollama /api/tags
  try {
    const res = await fetch(`${baseUrl}/api/tags`, {
      method: 'GET',
      signal: AbortSignal.timeout(1800),
    });
    if (res.ok) {
      const json = await res.json();
      if (Array.isArray(json.models)) {
        return {
          reachable: true,
          engine: 'ollama',
          models: json.models
            .map((m) => (m && m.name ? { id: String(m.name), label: `${m.name} (Ollama)` } : null))
            .filter(Boolean),
        };
      }
    }
  } catch {
    // Ignore and probe OpenAI-compatible /v1/models
  }

  // Try LM Studio / vLLM / llama.cpp OpenAI-compatible /v1/models
  try {
    const v1Base = baseUrl.endsWith('/v1') ? baseUrl : `${baseUrl}/v1`;
    const res = await fetch(`${v1Base}/models`, {
      method: 'GET',
      signal: AbortSignal.timeout(1800),
    });
    if (res.ok) {
      const json = await res.json();
      if (Array.isArray(json.data)) {
        return {
          reachable: true,
          engine: 'openai-compatible',
          models: json.data
            .map((m) => (m && m.id ? { id: String(m.id), label: `${m.id} (Local v1)` } : null))
            .filter(Boolean),
        };
      }
    }
  } catch {
    // Local service offline
  }

  return { reachable: false, models: [] };
}

async function getProvidersStatus(localEndpointInput) {
  const localDiscovery = await discoverLocalModels(localEndpointInput);
  const localPresetModels = PROVIDERS_CATALOG.local.models;
  const mergedLocalModels = [...localDiscovery.models];
  for (const preset of localPresetModels) {
    if (!mergedLocalModels.some((m) => m.id === preset.id)) {
      mergedLocalModels.push(preset);
    }
  }

  return {
    assistantName: 'Dijlah (دجلة)',
    organization: 'Smart City Center - University of Information Technology and Communications (UoITC)',
    defaultProvider: DEFAULT_PROVIDER,
    defaultModel: DEFAULT_GEMINI_MODEL,
    defaultLocalEndpoint: DEFAULT_LOCAL_BASE_URL,
    providers: [
      {
        ...PROVIDERS_CATALOG.gemini,
        configured: Boolean(process.env.GEMINI_API_KEY),
        statusText: process.env.GEMINI_API_KEY ? 'مهيأ ومتاح (Configured)' : 'يتطلب GEMINI_API_KEY في بيئة الخادم',
      },
      {
        ...PROVIDERS_CATALOG.local,
        models: mergedLocalModels,
        configured: true,
        reachable: localDiscovery.reachable,
        engine: localDiscovery.engine || null,
        statusText: localDiscovery.reachable
          ? `متصل محلياً (${localDiscovery.models.length} نموذج متاح)`
          : 'جاهز للاتصال المحلي (Ollama / LM Studio)',
      },
      {
        ...PROVIDERS_CATALOG.openai,
        configured: Boolean(process.env.OPENAI_API_KEY),
        statusText: process.env.OPENAI_API_KEY ? 'مهيأ ومتاح (Configured)' : 'يتطلب OPENAI_API_KEY في بيئة الخادم',
      },
      {
        ...PROVIDERS_CATALOG.anthropic,
        configured: Boolean(process.env.ANTHROPIC_API_KEY),
        statusText: process.env.ANTHROPIC_API_KEY ? 'مهيأ ومتاح (Configured)' : 'يتطلب ANTHROPIC_API_KEY في بيئة الخادم',
      },
    ],
  };
}

function buildSystemInstruction(pageContext) {
  if (!pageContext || typeof pageContext !== 'string' || !pageContext.trim()) {
    return DIJLAH_SYSTEM_PROMPT;
  }
  return `${DIJLAH_SYSTEM_PROMPT}\n\nCurrent Application Context: ${pageContext.trim().slice(0, 400)}`;
}

function formatConversationHistory(history) {
  if (!Array.isArray(history)) return [];
  return history
    .slice(-12)
    .map((item) => {
      if (!item || typeof item !== 'object') return null;
      const role = item.role === 'assistant' || item.role === 'model' ? 'assistant' : 'user';
      const content = String(item.content || '').trim().slice(0, 4000);
      if (!content) return null;
      return { role, content };
    })
    .filter(Boolean);
}

async function callGemini({ model, prompt, history = [], systemInstruction, attachments = [] }) {
  const { geminiClient, geminiAudioClient } = getGeminiClients();
  if (!geminiClient) {
    throw new DijlahAiError(
      'خدمة Gemini الافتراضية غير مفعلة حالياً لعدم توفر GEMINI_API_KEY في إعدادات بيئة الخادم. يمكنك اختيار نموذج محلي (Ollama / LM Studio) أو ضبط GEMINI_API_KEY.',
      503,
      'GEMINI_NOT_CONFIGURED'
    );
  }

  const selectedModel = sanitizeModelName(model, DEFAULT_GEMINI_MODEL);
  const cleanHistory = formatConversationHistory(history);

  // If audio attachment is included, transcribe first via dedicated v1beta audioAi client
  const audioAttachment = attachments.find((a) => a.kind === 'audio');
  let extraTranscript = '';

  if (audioAttachment) {
    if (!geminiAudioClient) {
      throw new DijlahAiError('تعذر تهيئة عميل الصوت في Gemini.', 503, 'GEMINI_NOT_CONFIGURED');
    }
    const transcriptInteraction = await geminiAudioClient.interactions.create({
      model: 'gemini-3.5-transcribe',
      input: [
        {
          type: 'audio',
          data: audioAttachment.base64,
          mime_type: audioAttachment.mimeType,
        },
        {
          type: 'text',
          text: 'Transcribe this audio accurately in its original language (Arabic/English) preserving Iraqi terms, names, and numbers.',
        },
      ],
      store: false,
    });
    extraTranscript = String(transcriptInteraction.output_text || '').trim();
  }

  const nonAudioAttachments = attachments.filter((a) => a.kind !== 'audio');
  const historyBlock = cleanHistory.length
    ? `Previous conversation:\n${cleanHistory.map((m) => `${m.role === 'assistant' ? 'Dijlah' : 'User'}: ${m.content}`).join('\n')}\n\n`
    : '';

  const textPrompt = [
    historyBlock,
    extraTranscript ? `Audio Transcript:\n"""\n${extraTranscript}\n"""\n\n` : '',
    prompt,
  ].filter(Boolean).join('');

  let inputPayload = textPrompt;
  if (nonAudioAttachments.length > 0) {
    inputPayload = [
      ...nonAudioAttachments.map((att) => ({
        type: att.kind === 'image' ? 'image' : 'document',
        data: att.base64,
        mime_type: att.mimeType,
      })),
      { type: 'text', text: textPrompt },
    ];
  }

  const interaction = await geminiClient.interactions.create({
    model: selectedModel,
    system_instruction: systemInstruction,
    input: inputPayload,
    store: false,
  });

  const text = String(interaction.output_text || '').trim();
  return {
    provider: 'gemini',
    model: selectedModel,
    text,
    transcript: extraTranscript || undefined,
  };
}

async function callLocalModel({ model, localEndpoint, prompt, history = [], systemInstruction }) {
  const baseUrl = resolveSafeLocalBaseUrl(localEndpoint);
  const selectedModel = sanitizeModelName(model, DEFAULT_LOCAL_MODEL);
  const messages = [
    { role: 'system', content: systemInstruction },
    ...formatConversationHistory(history),
    { role: 'user', content: prompt },
  ];

  const isExplicitV1 = /\/v1$/i.test(baseUrl);

  // Attempt Ollama /api/chat first unless URL explicitly ends with /v1
  if (!isExplicitV1) {
    try {
      const res = await fetch(`${baseUrl}/api/chat`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          model: selectedModel,
          messages,
          stream: false,
        }),
        signal: AbortSignal.timeout(45000),
      });

      if (res.ok) {
        const data = await res.json();
        const text = data && data.message && data.message.content ? String(data.message.content).trim() : '';
        if (text) {
          return { provider: 'local', model: selectedModel, text, endpoint: baseUrl };
        }
      } else if (res.status !== 404) {
        const errBody = await res.text().catch(() => '');
        throw new DijlahAiError(`خطأ من خادم النموذج المحلي (${res.status}): ${errBody.slice(0, 200)}`, 502, 'LOCAL_PROVIDER_ERROR');
      }
    } catch (err) {
      if (err instanceof DijlahAiError) throw err;
      // Fall through to OpenAI-compatible /v1/chat/completions check if not connection-refused
      if (err && err.cause && err.cause.code === 'ECONNREFUSED') {
        throw new DijlahAiError(
          `تعذر الاتصال بخادم النموذج المحلي على ${baseUrl}. تأكد من تشغيل Ollama أو LM Studio محلياً.`,
          503,
          'LOCAL_UNREACHABLE'
        );
      }
    }
  }

  // Try OpenAI-compatible local API (/v1/chat/completions — LM Studio, vLLM, LocalAI, llama.cpp)
  const v1Base = isExplicitV1 ? baseUrl : `${baseUrl}/v1`;
  try {
    const res = await fetch(`${v1Base}/chat/completions`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        model: selectedModel,
        messages,
        stream: false,
      }),
      signal: AbortSignal.timeout(45000),
    });

    if (!res.ok) {
      const errBody = await res.text().catch(() => '');
      throw new DijlahAiError(`خطأ من خادم النموذج المحلي (${res.status}): ${errBody.slice(0, 200)}`, 502, 'LOCAL_PROVIDER_ERROR');
    }

    const data = await res.json();
    const text =
      data &&
      Array.isArray(data.choices) &&
      data.choices[0] &&
      data.choices[0].message &&
      data.choices[0].message.content
        ? String(data.choices[0].message.content).trim()
        : '';

    return { provider: 'local', model: selectedModel, text, endpoint: baseUrl };
  } catch (err) {
    if (err instanceof DijlahAiError) throw err;
    throw new DijlahAiError(
      `تعذر الاتصال بالنموذج المحلي على ${baseUrl}. تأكد من تشغيل Ollama أو LM Studio وتوفر النموذج "${selectedModel}".`,
      503,
      'LOCAL_UNREACHABLE'
    );
  }
}

async function callOpenAI({ model, prompt, history = [], systemInstruction }) {
  const apiKey = process.env.OPENAI_API_KEY;
  if (!apiKey) {
    throw new DijlahAiError('مزود OpenAI غير مهيأ (OPENAI_API_KEY غير مضبوط في الخادم).', 503, 'OPENAI_NOT_CONFIGURED');
  }
  const baseUrl = String(process.env.OPENAI_BASE_URL || 'https://api.openai.com/v1').replace(/\/+$/, '');
  const selectedModel = sanitizeModelName(model, 'gpt-4o-mini');
  const messages = [
    { role: 'system', content: systemInstruction },
    ...formatConversationHistory(history),
    { role: 'user', content: prompt },
  ];

  const res = await fetch(`${baseUrl}/chat/completions`, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      Authorization: `Bearer ${apiKey}`,
    },
    body: JSON.stringify({ model: selectedModel, messages }),
    signal: AbortSignal.timeout(45000),
  });

  if (!res.ok) {
    const errText = await res.text().catch(() => '');
    throw new DijlahAiError(`خطأ من OpenAI (${res.status}): ${errText.slice(0, 200)}`, 502, 'OPENAI_ERROR');
  }

  const data = await res.json();
  const text =
    data && data.choices && data.choices[0] && data.choices[0].message && data.choices[0].message.content
      ? String(data.choices[0].message.content).trim()
      : '';
  return { provider: 'openai', model: selectedModel, text };
}

async function callAnthropic({ model, prompt, history = [], systemInstruction }) {
  const apiKey = process.env.ANTHROPIC_API_KEY;
  if (!apiKey) {
    throw new DijlahAiError('مزود Anthropic غير مهيأ (ANTHROPIC_API_KEY غير مضبوط في الخادم).', 503, 'ANTHROPIC_NOT_CONFIGURED');
  }
  const selectedModel = sanitizeModelName(model, 'claude-3-5-haiku-latest');
  const messages = [
    ...formatConversationHistory(history),
    { role: 'user', content: prompt },
  ];

  const res = await fetch('https://api.anthropic.com/v1/messages', {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      'x-api-key': apiKey,
      'anthropic-version': '2023-06-01',
    },
    body: JSON.stringify({
      model: selectedModel,
      max_tokens: 2048,
      system: systemInstruction,
      messages,
    }),
    signal: AbortSignal.timeout(45000),
  });

  if (!res.ok) {
    const errText = await res.text().catch(() => '');
    throw new DijlahAiError(`خطأ من Anthropic (${res.status}): ${errText.slice(0, 200)}`, 502, 'ANTHROPIC_ERROR');
  }

  const data = await res.json();
  const text = Array.isArray(data.content)
    ? data.content.filter((b) => b && b.type === 'text').map((b) => b.text).join('\n').trim()
    : '';
  return { provider: 'anthropic', model: selectedModel, text };
}

function buildTaskPrompt(task, payload = {}, extraPrompt = '') {
  const contextJson = JSON.stringify(payload || {}, null, 2).slice(0, 12000);
  const customNote = String(extraPrompt || '').trim();

  switch (task) {
    case 'legal_archive_query':
      return `استناداً إلى أرشيف الوثائق العراقية والقوانين والتشريعات العراقية (مثل قانون الخدمة المدنية رقم 24 لسنة 1960 المعدل، قانون انضباط موظفي الدولة رقم 14 لسنة 1991، قانون رواتب موظفي الدولة رقم 22 لسنة 2008، قانون وزارة التعليم العالي والبحث العلمي، وتعليمات الموازنة والأرشفة الرسمية):
السؤال / الموضوع:
${customNote || contextJson}

قدم إجابة دقيقة ومنظمة تتضمن:
1. الإطار القانوني أو التشريعي ذو الصلة.
2. التفسير العملي والتطبيق الإداري داخل الجامعة/الدائرة.
3. النقاط الواجب التحقق منها أو المواد القانونية المرجعية.`;

    case 'summarize_inbox':
      return `أنت تقوم بإعداد موجز تنفيذي سريع للكتب الرسمية الواردة وأرصدة الإجازات في لوحة التحكم.
البيانات المتاحة:
${contextJson}
${customNote ? `ملاحظات إضافية: ${customNote}` : ''}

لخّص أهم الكتب الواردة، الجهات المصدرة، الأولويات المقترحة، ومؤشرات الإجازات بشكل نقاط واضحة ومباشرة.`;

    case 'analyze_document':
      return `قم بتحليل الكتاب الرسمي / الوثيقة الإدارية التالية بدقة:
بيانات الوثيقة:
${contextJson}
${customNote ? `سؤال المستخدم حول الوثيقة: ${customNote}` : ''}

يرجى تقديم:
- خلاصة الكتاب الرسمي
- الجهة المصدرة والموضوع والمرجع القانوني/الإداري
- الإجراء المطلوب والمهل الزمنية المقترحة
- نقاط المتابعة أو الأرشفة.`;

    case 'draft_reply':
      return `بناءً على بيانات الكتاب الرسمي الوارد التالي:
${contextJson}
${customNote ? `توجيهات الرد المطلوبة: ${customNote}` : ''}

اكتب مسودة رد رسمي عراقي متكامل وفق الأسلوب الإداري المعتمد في جامعة تكنولوجيا المعلومات والاتصالات (التحية الرسمية، الإشارة إلى رقم وتاريخ الكتاب الوارد، متن الرد، العبارة الختامية).`;

    case 'draft_official_book':
      return `صغ كتاباً رسمياً عراقياً متكاملاً لصالح جامعة تكنولوجيا المعلومات والاتصالات (UoITC) استناداً إلى المعطيات التالية:
${contextJson}
${customNote ? `تفاصيل وموضوع الكتاب المطلوب: ${customNote}` : ''}

يجب أن تلتزم بالتنسيق الإداري العراقي الصحيح (السيد ... المحترم، م / الموضوع، تحية طيبة...، المتن الرسمي الرصين، مع التقدير...).
اجعل السطر الأول عنوان الموضوع المقترح مسبوقاً بـ "م / " ثم نص الكتاب الكامل.`;

    case 'leave_guidance':
      return `بصفتك دجلة (Dijlah) الخبير بتشريعات الخدمة المدنية العراقية ونظام الإجازات في الجامعات:
بيانات طلب الإجازة:
${contextJson}
${customNote ? `الطلب: ${customNote}` : ''}

قدّم:
1. تقييم مطابقة نوع الإجازة ومدتها لقواعد الخدمة المدنية والأنظمة الجامعية.
2. صياغة رسمية محسّنة ومقنعة لحقل "سبب الإجازة" يمكن للموظف استخدامها مباشرة.
3. الوثائق أو التأييدات المطلوبة (إن وجدت حسب نوع الإجازة، مثل التقرير الطبي للمرضية).`;

    case 'review_leave_request':
      return `ساعد المدير المباشر / الموارد البشرية في تقييم طلب الإجازة التالي:
${contextJson}

لخّص أثر الإجازة، الضوابط التنظيمية المرتبطة بنوعها ومدتها، وتوصية إدارية موجزة للموافقة أو طلب استكمال المستمسكات.`;

    case 'explain_payslip':
      return `اشرح ودقق مفردات شريط الراتب التالي وفق نظام رواتب موظفي الدولة والقطاع العام في العراق (القانون رقم 22 لسنة 2008 والمخصصات الجامعية والمهنية والزوجية والأطفال والضريبة):
${contextJson}
${customNote ? `استفسار الموظف: ${customNote}` : ''}

وضّح كيفية احتساب الراتب الاسمي، مجموع المخصصات، الاستقطاعات الضريبية، وصافي الراتب بالدينار العراقي بشكل مبسط ودقيق.`;

    case 'analyze_attendance':
      return `حلل بيانات سجل الحضور والانصراف التالية:
${contextJson}
${customNote ? `ملاحظات: ${customNote}` : ''}

استخرج: نسبة الالتزام، حالات التأخير أو الغياب، ملاحظات توزيع ساعات العمل، وتوصيات إدارية مختصرة.`;

    case 'audit_expenses':
      return `قم بتدقيق جدول النفقات وطلبات الشراء التالية:
${contextJson}
${customNote ? `توجيهات التدقيق: ${customNote}` : ''}

حدد: مجموع المصروفات، البنود المرفوضة أو المكررة (مثل Duplicated Invoice)، البنود المعلقة، وتصنيف النفقات مع توصيات الرقابة المالية.`;

    case 'hr_profile_insights':
      return `قدم تحليلاً إدارياً وتوصيات موارد بشرية لبيانات الموظف / الكادر التالية:
${contextJson}
${customNote ? `المطلوب: ${customNote}` : ''}`;

    case 'hr_department_insights':
      return `حلل هيكل الأقسام والإدارات في الجامعة استناداً إلى البيانات التالية وقدم مقترحات لتحسين الحوكمة الإدارية وتوزيع الصلاحيات:
${contextJson}
${customNote ? `ملاحظات: ${customNote}` : ''}`;

    case 'transcribe_analyze_audio':
      return `حلل المحتوى الصوتي / التسجيل المرفق بدقة (استناداً إلى نص التفريغ أو الملف المرفق):
${customNote || 'لخّص التسجيل الصوتي، استخرج النقاط الرئيسية، القرارات، وأي إشارات قانونية أو إدارية عراقية وردت فيه.'}`;

    default:
      return customNote || contextJson;
  }
}

async function generateResponse({
  provider = DEFAULT_PROVIDER,
  model,
  localEndpoint,
  prompt,
  history = [],
  pageContext = '',
  attachments = [],
}) {
  const selectedProvider = normalizeProvider(provider);
  const systemInstruction = buildSystemInstruction(pageContext);
  const cleanPrompt = String(prompt || '').trim();

  if (!cleanPrompt && attachments.length === 0) {
    throw new DijlahAiError('يرجى إدخال نص السؤال أو رفع ملف للتحليل.', 400, 'EMPTY_PROMPT');
  }

  if (attachments.length > 0 && selectedProvider !== 'gemini') {
    throw new DijlahAiError(
      'تحليل الملفات والصوتيات والصور مدعوم حالياً عبر مزود Google Gemini الافتراضي. يرجى اختيار Gemini لتحليل المرفقات.',
      400,
      'MULTIMODAL_REQUIRES_GEMINI'
    );
  }

  switch (selectedProvider) {
    case 'gemini':
      return callGemini({ model, prompt: cleanPrompt, history, systemInstruction, attachments });
    case 'local':
      return callLocalModel({ model, localEndpoint, prompt: cleanPrompt, history, systemInstruction });
    case 'openai':
      return callOpenAI({ model, prompt: cleanPrompt, history, systemInstruction });
    case 'anthropic':
      return callAnthropic({ model, prompt: cleanPrompt, history, systemInstruction });
    default:
      throw new DijlahAiError('مزود غير معروف.', 400, 'UNSUPPORTED_PROVIDER');
  }
}

function classifyAttachmentMime(mimeType, originalName) {
  const mime = String(mimeType || '').toLowerCase();
  const ext = path.extname(String(originalName || '')).toLowerCase();

  if (mime.startsWith('audio/') || ['.mp3', '.wav', '.ogg', '.webm', '.m4a', '.aac', '.flac'].includes(ext)) {
    const resolvedMime = mime.startsWith('audio/')
      ? mime
      : ext === '.mp3'
        ? 'audio/mp3'
        : ext === '.wav'
          ? 'audio/wav'
          : ext === '.ogg'
            ? 'audio/ogg'
            : ext === '.m4a'
              ? 'audio/mp4'
              : 'audio/webm';
    return { kind: 'audio', mimeType: resolvedMime };
  }

  if (mime.startsWith('image/') || ['.png', '.jpg', '.jpeg', '.webp', '.gif'].includes(ext)) {
    const resolvedMime = mime.startsWith('image/') ? mime : ext === '.png' ? 'image/png' : 'image/jpeg';
    return { kind: 'image', mimeType: resolvedMime };
  }

  if (mime === 'application/pdf' || ext === '.pdf') {
    return { kind: 'document', mimeType: 'application/pdf' };
  }

  if (mime.startsWith('text/') || ['.txt', '.csv', '.md', '.json'].includes(ext)) {
    return { kind: 'text', mimeType: 'text/plain' };
  }

  return null;
}

module.exports = {
  DIJLAH_SYSTEM_PROMPT,
  DEFAULT_PROVIDER,
  DEFAULT_GEMINI_MODEL,
  DijlahAiError,
  getProvidersStatus,
  generateResponse,
  buildTaskPrompt,
  classifyAttachmentMime,
  resolveSafeLocalBaseUrl,
};

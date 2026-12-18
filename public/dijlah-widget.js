(function (window, $) {
  'use strict';

  var STORAGE_KEY = 'dijlah_ai_prefs_v1';
  var defaultPrefs = {
    provider: 'gemini',
    model: 'gemini-4-hydrogen',
    localEndpoint: 'http://127.0.0.1:11434',
  };

  var state = {
    prefs: loadPrefs(),
    providersMeta: null,
    history: [],
    isOpen: false,
    isBusy: false,
  };

  function loadPrefs() {
    try {
      var raw = window.localStorage.getItem(STORAGE_KEY);
      if (!raw) return $.extend({}, defaultPrefs);
      var parsed = JSON.parse(raw);
      return $.extend({}, defaultPrefs, parsed && typeof parsed === 'object' ? parsed : {});
    } catch (e) {
      return $.extend({}, defaultPrefs);
    }
  }

  function savePrefs() {
    try {
      window.localStorage.setItem(STORAGE_KEY, JSON.stringify(state.prefs));
    } catch (e) {
      // ignore storage errors
    }
  }

  function getCsrf() {
    return typeof window.csrfp === 'string' ? window.csrfp : '';
  }

  function getPageTitle() {
    var $title = $('#mycontent .page-title').first();
    var text = $title.length ? $title.text().trim() : '';
    return (window.location.pathname || '/') + (text ? ' - ' + text : '');
  }

  // XSS-safe rich text renderer (plain text + basic bold/lists via DOM nodes only)
  function renderSafeFormattedText($container, rawText) {
    $container.empty();
    var text = String(rawText == null ? '' : rawText).replace(/\r\n/g, '\n');
    if (!text) return;

    var lines = text.split('\n');
    var $currentList = null;

    function appendInlineFormatting($parent, lineStr) {
      var parts = lineStr.split(/(\*\*[^*]+\*\*)/g);
      parts.forEach(function (part) {
        if (part.startsWith('**') && part.endsWith('**') && part.length > 4) {
          $parent.append($('<strong>').text(part.slice(2, -2)));
        } else if (part) {
          $parent.append(document.createTextNode(part));
        }
      });
    }

    lines.forEach(function (line) {
      var trimmed = line.trim();
      if (!trimmed) {
        $currentList = null;
        return;
      }
      if (/^[-*•]\s+/.test(trimmed) || /^\d+\.\s+/.test(trimmed)) {
        if (!$currentList) {
          $currentList = $('<ul class="mb-2 pr-4" style="list-style-type: disc;"></ul>');
          $container.append($currentList);
        }
        var $li = $('<li class="mb-1"></li>');
        appendInlineFormatting($li, trimmed.replace(/^([-*•]|\d+\.)\s+/, ''));
        $currentList.append($li);
        return;
      }

      $currentList = null;
      if (/^#{1,4}\s+/.test(trimmed)) {
        var $h = $('<div class="font-weight-bold text-primary mt-2 mb-1"></div>');
        appendInlineFormatting($h, trimmed.replace(/^#{1,4}\s+/, ''));
        $container.append($h);
        return;
      }

      var $p = $('<p class="mb-2" style="line-height: 1.7;"></p>');
      appendInlineFormatting($p, trimmed);
      $container.append($p);
    });
  }

  function injectStylesAndMarkup() {
    if (document.getElementById('dijlah-ai-drawer')) return;

    var style = document.createElement('style');
    style.id = 'dijlah-ai-styles';
    style.textContent = [
      '#dijlah-fab { position: fixed; bottom: 24px; left: 24px; z-index: 1045; border-radius: 999px; box-shadow: 0 8px 24px rgba(15, 38, 86, 0.28); padding: 10px 18px; display: flex; align-items: center; gap: 8px; font-weight: 600; }',
      '#dijlah-ai-drawer { position: fixed; top: 0; left: 0; width: 440px; max-width: 96vw; height: 100vh; z-index: 1055; background: #ffffff; box-shadow: 6px 0 32px rgba(15, 23, 42, 0.22); transform: translateX(-105%); transition: transform 0.24s ease; display: flex; flex-direction: column; border-right: 1px solid #e2e8f0; direction: rtl; text-align: right; }',
      '#dijlah-ai-drawer.open { transform: translateX(0); }',
      '#dijlah-drawer-header { background: linear-gradient(135deg, #1e3a8a 0%, #0f766e 100%); color: #fff; padding: 14px 16px; }',
      '#dijlah-messages { flex: 1; overflow-y: auto; padding: 14px; background: #f8fafc; }',
      '.dijlah-msg { margin-bottom: 12px; padding: 10px 12px; border-radius: 10px; font-size: 13.5px; word-break: break-word; }',
      '.dijlah-msg-user { background: #1e40af; color: #fff; margin-right: 36px; }',
      '.dijlah-msg-ai { background: #ffffff; color: #1e293b; border: 1px solid #e2e8f0; margin-left: 24px; }',
      '.dijlah-msg-err { background: #fef2f2; color: #991b1b; border: 1px solid #fecaca; }',
      '.dijlah-chip { font-size: 12px; margin: 2px; border-radius: 16px; }',
      '.dijlah-inline-box { background: #f8fafc; border: 1px solid #cbd5e1; border-right: 4px solid #0f766e; border-radius: 8px; padding: 12px 14px; margin-top: 12px; }',
    ].join('\n');
    document.head.appendChild(style);

    var drawerHtml = [
      '<button type="button" id="dijlah-fab" class="btn btn-primary" title="مساعد دجلة الذكي - Dijlah AI">',
      '  <i class="fe fe-cpu"></i>',
      '  <span>دجلة AI</span>',
      '</button>',
      '<div id="dijlah-ai-drawer" aria-hidden="true">',
      '  <div id="dijlah-drawer-header">',
      '    <div class="d-flex align-items-center justify-content-between">',
      '      <div>',
      '        <h5 class="mb-0 font-weight-bold text-white"><i class="fe fe-cpu ml-1"></i> دجلة (Dijlah AI)</h5>',
      '        <small class="d-block" style="opacity:0.88;">مركز المدن الذكية • جامعة تكنولوجيا المعلومات والاتصالات</small>',
      '      </div>',
      '      <div class="d-flex align-items-center">',
      '        <button type="button" id="dijlah-open-hub-btn" class="btn btn-sm btn-light ml-1" title="فتح منصة دجلة الكاملة"><i class="fe fe-maximize-2"></i></button>',
      '        <button type="button" id="dijlah-close-drawer" class="btn btn-sm btn-outline-light" aria-label="إغلاق">&times;</button>',
      '      </div>',
      '    </div>',
      '  </div>',
      '  <div class="p-2 border-bottom bg-light">',
      '    <div class="form-row align-items-center">',
      '      <div class="col-6">',
      '        <label class="small font-weight-semibold mb-1">مزود الذكاء الاصطناعي</label>',
      '        <select id="dijlah-provider-select" class="form-control form-control-sm"></select>',
      '      </div>',
      '      <div class="col-6">',
      '        <label class="small font-weight-semibold mb-1">النموذج (Model)</label>',
      '        <select id="dijlah-model-select" class="form-control form-control-sm"></select>',
      '      </div>',
      '    </div>',
      '    <div id="dijlah-local-settings" class="mt-2" style="display:none;">',
      '      <div class="input-group input-group-sm">',
      '        <input type="text" id="dijlah-local-endpoint" class="form-control" placeholder="http://127.0.0.1:11434">',
      '        <div class="input-group-append">',
      '          <button type="button" id="dijlah-refresh-local" class="btn btn-outline-secondary">فحص النماذج المحلية</button>',
      '        </div>',
      '      </div>',
      '      <input type="text" id="dijlah-custom-local-model" class="form-control form-control-sm mt-1" placeholder="أو اكتب اسم النموذج المحلي يدوياً (مثل llama3.2 أو qwen2.5:7b)">',
      '    </div>',
      '    <div class="d-flex justify-content-between align-items-center mt-1">',
      '      <small id="dijlah-provider-status" class="text-muted"></small>',
      '      <button type="button" id="dijlah-clear-chat" class="btn btn-link btn-sm p-0 text-muted">مسح المحادثة</button>',
      '    </div>',
      '  </div>',
      '  <div id="dijlah-quick-chips" class="p-2 border-bottom bg-white"></div>',
      '  <div id="dijlah-messages">',
      '    <div class="dijlah-msg dijlah-msg-ai">',
      '      <strong>أهلاً بك! أنا دجلة (Dijlah)</strong><br>',
      '      مساعدك الذكي المصمم والمدرب في مركز المدن الذكية بجامعة تكنولوجيا المعلومات والاتصالات (UoITC) على أرشيف الوثائق العراقية والمحتوى الصوتي والقوانين والتشريعات العراقية.',
      '    </div>',
      '  </div>',
      '  <div class="p-2 border-top bg-white">',
      '    <div class="mb-2 d-flex align-items-center justify-content-between">',
      '      <label class="btn btn-sm btn-outline-secondary mb-0" style="cursor:pointer;">',
      '        <i class="fe fe-paperclip ml-1"></i> تحليل ملف / صوت / PDF',
      '        <input type="file" id="dijlah-drawer-file" accept=".pdf,.png,.jpg,.jpeg,.webp,.txt,.csv,.mp3,.wav,.ogg,.webm,.m4a" style="display:none;">',
      '      </label>',
      '      <small id="dijlah-drawer-file-name" class="text-muted text-truncate mr-2" style="max-width:210px;"></small>',
      '    </div>',
      '    <div class="input-group">',
      '      <textarea id="dijlah-input" class="form-control" rows="2" placeholder="اسأل دجلة عن القوانين العراقية، صياغة الكتب، الإجازات، الرواتب..."></textarea>',
      '      <div class="input-group-append">',
      '        <button type="button" id="dijlah-send-btn" class="btn btn-primary"><i class="fe fe-send"></i></button>',
      '      </div>',
      '    </div>',
      '  </div>',
      '</div>',
    ].join('\n');

    $('body').append(drawerHtml);
  }

  function fetchProviders(refreshLocal) {
    var url = '/api/ai/providers';
    if (refreshLocal && state.prefs.localEndpoint) {
      url += '?localEndpoint=' + encodeURIComponent(state.prefs.localEndpoint);
    }
    return $.ajax({
      url: url,
      type: 'GET',
      dataType: 'json',
    }).done(function (data) {
      state.providersMeta = data;
      populateProviderControls();
    });
  }

  function populateProviderControls() {
    if (!state.providersMeta || !Array.isArray(state.providersMeta.providers)) return;
    var $provSel = $('#dijlah-provider-select');
    var $modelSel = $('#dijlah-model-select');
    if (!$provSel.length) return;

    $provSel.empty();
    state.providersMeta.providers.forEach(function (p) {
      $provSel.append($('<option>', { value: p.id, text: p.label }));
    });
    $provSel.val(state.prefs.provider);

    var selectedProv = state.providersMeta.providers.find(function (p) {
      return p.id === state.prefs.provider;
    }) || state.providersMeta.providers[0];

    $modelSel.empty();
    if (selectedProv && Array.isArray(selectedProv.models)) {
      selectedProv.models.forEach(function (m) {
        $modelSel.append($('<option>', { value: m.id, text: m.label }));
      });
    }

    if (state.prefs.model && $modelSel.find('option[value="' + CSS.escape(state.prefs.model) + '"]').length) {
      $modelSel.val(state.prefs.model);
    } else if (selectedProv && selectedProv.models && selectedProv.models[0]) {
      state.prefs.model = selectedProv.models[0].id;
      $modelSel.val(state.prefs.model);
      savePrefs();
    }

    if (state.prefs.provider === 'local') {
      $('#dijlah-local-settings').show();
      $('#dijlah-local-endpoint').val(state.prefs.localEndpoint || state.providersMeta.defaultLocalEndpoint || 'http://127.0.0.1:11434');
      $('#dijlah-custom-local-model').val(state.prefs.model || '');
    } else {
      $('#dijlah-local-settings').hide();
    }

    if (selectedProv) {
      var badgeCls = selectedProv.configured ? 'text-success' : 'text-warning';
      $('#dijlah-provider-status').attr('class', badgeCls + ' small').text(selectedProv.statusText || '');
    }

    // Also sync hub page selectors if present
    $(document).trigger('dijlah:providersUpdated', [state.providersMeta, state.prefs]);
  }

  function renderQuickChips() {
    var $chips = $('#dijlah-quick-chips');
    if (!$chips.length) return;
    $chips.empty();

    var presets = [
      { label: 'التعريف بدجلة', prompt: 'عرّف بنفسك وبمركز المدن الذكية ومجالات تدريبك.' },
      { label: 'قانون الخدمة المدنية', prompt: 'ما هي أبرز ضوابط الإجازات الاعتيادية والمرضية في قانون الخدمة المدنية العراقي؟' },
      { label: 'صياغة كتاب رسمي', prompt: 'صغ لي مسودة كتاب رسمي عراقي موجّه إلى رئاسة الجامعة بخصوص تشكيل لجنة فنية.' },
      { label: 'تحليل الوارد', prompt: 'كيف أقيّم الأولويات الإدارية والقانونية في الكتب الرسمية الواردة؟' },
    ];

    presets.forEach(function (item) {
      var $btn = $('<button type="button" class="btn btn-sm btn-outline-primary dijlah-chip"></button>').text(item.label);
      $btn.on('click', function () {
        sendChatMessage(item.prompt);
      });
      $chips.append($btn);
    });
  }

  function appendMessage(role, text, metaLabel) {
    var $box = $('#dijlah-messages');
    var cls = role === 'user' ? 'dijlah-msg dijlah-msg-user' : role === 'error' ? 'dijlah-msg dijlah-msg-err' : 'dijlah-msg dijlah-msg-ai';
    var $msg = $('<div>', { class: cls });
    if (role === 'user') {
      $msg.text(text);
    } else if (role === 'error') {
      $msg.text(text);
    } else {
      var $header = $('<div class="d-flex justify-content-between align-items-center mb-1 pb-1 border-bottom"></div>');
      $header.append($('<strong class="text-primary small">دجلة (Dijlah)</strong>'));
      if (metaLabel) {
        $header.append($('<small class="text-muted"></small>').text(metaLabel));
      }
      var $body = $('<div></div>');
      renderSafeFormattedText($body, text);
      $msg.append($header).append($body);
    }
    $box.append($msg);
    $box.scrollTop($box[0].scrollHeight);
    return $msg;
  }

  function getActiveRequestConfig() {
    var customLocal = $('#dijlah-custom-local-model').val();
    var model = state.prefs.provider === 'local' && customLocal && customLocal.trim()
      ? customLocal.trim()
      : state.prefs.model;
    return {
      provider: state.prefs.provider,
      model: model,
      localEndpoint: state.prefs.localEndpoint,
    };
  }

  function sendChatMessage(overridePrompt) {
    if (state.isBusy) return;
    var fileInput = document.getElementById('dijlah-drawer-file');
    var selectedFile = fileInput && fileInput.files && fileInput.files[0] ? fileInput.files[0] : null;
    var message = typeof overridePrompt === 'string' ? overridePrompt.trim() : $('#dijlah-input').val().trim();

    if (!message && !selectedFile) return;

    if (!overridePrompt) $('#dijlah-input').val('');
    appendMessage('user', selectedFile ? (message || 'تحليل الملف المرفق') + ' [' + selectedFile.name + ']' : message);

    var $loading = $('<div class="dijlah-msg dijlah-msg-ai text-muted"><i class="fe fe-loader fa-spin ml-1"></i> دجلة يعالج طلبك...</div>');
    $('#dijlah-messages').append($loading);
    $('#dijlah-messages').scrollTop($('#dijlah-messages')[0].scrollHeight);
    state.isBusy = true;

    var cfg = getActiveRequestConfig();

    if (selectedFile) {
      var fd = new FormData();
      fd.append('file', selectedFile);
      fd.append('provider', cfg.provider);
      fd.append('model', cfg.model || '');
      fd.append('localEndpoint', cfg.localEndpoint || '');
      fd.append('prompt', message || 'حلل هذا الملف أو الصوت ولخّص أهم ما ورد فيه.');
      fd.append('pageContext', getPageTitle());

      $.ajax({
        url: '/api/ai/analyze-file',
        type: 'POST',
        data: fd,
        processData: false,
        contentType: false,
        headers: { 'X-CSRF-Token': getCsrf() },
      })
        .done(function (res) {
          $loading.remove();
          if (fileInput) fileInput.value = '';
          $('#dijlah-drawer-file-name').text('');
          var output = res.transcript
            ? '**تفريغ الصوت:**\n' + res.transcript + '\n\n**التحليل:**\n' + (res.text || '')
            : (res.text || '');
          appendMessage('ai', output, (res.provider || '') + ' / ' + (res.model || ''));
        })
        .fail(function (xhr) {
          $loading.remove();
          var errMsg = (xhr.responseJSON && xhr.responseJSON.error) || 'تعذر تحليل الملف.';
          appendMessage('error', errMsg);
        })
        .always(function () {
          state.isBusy = false;
        });
      return;
    }

    $.ajax({
      url: '/api/ai/chat',
      type: 'POST',
      contentType: 'application/json',
      headers: { 'X-CSRF-Token': getCsrf() },
      data: JSON.stringify({
        provider: cfg.provider,
        model: cfg.model,
        localEndpoint: cfg.localEndpoint,
        message: message,
        history: state.history.slice(-8),
        pageContext: getPageTitle(),
      }),
    })
      .done(function (res) {
        $loading.remove();
        var reply = res.text || '';
        state.history.push({ role: 'user', content: message });
        state.history.push({ role: 'assistant', content: reply });
        appendMessage('ai', reply, (res.provider || '') + ' / ' + (res.model || ''));
      })
      .fail(function (xhr) {
        $loading.remove();
        var errMsg = (xhr.responseJSON && xhr.responseJSON.error) || 'تعذر الاتصال بخدمة دجلة للذكاء الاصطناعي.';
        appendMessage('error', errMsg);
      })
      .always(function () {
        state.isBusy = false;
      });
  }

  function bindEvents() {
    $(document).on('click', '#dijlah-fab, #dijlah-header-trigger', function () {
      openDrawer();
    });

    $(document).on('click', '#dijlah-close-drawer', function () {
      closeDrawer();
    });

    $(document).on('click', '#dijlah-open-hub-btn', function () {
      closeDrawer();
      if (typeof window.renderPage === 'function') {
        window.renderPage('dijlah-ai');
      }
    });

    $(document).on('change', '#dijlah-provider-select', function () {
      state.prefs.provider = $(this).val();
      state.prefs.model = '';
      savePrefs();
      populateProviderControls();
    });

    $(document).on('change', '#dijlah-model-select', function () {
      state.prefs.model = $(this).val();
      $('#dijlah-custom-local-model').val(state.prefs.model);
      savePrefs();
    });

    $(document).on('change', '#dijlah-local-endpoint', function () {
      state.prefs.localEndpoint = $(this).val().trim();
      savePrefs();
    });

    $(document).on('change', '#dijlah-custom-local-model', function () {
      var val = $(this).val().trim();
      if (val) {
        state.prefs.model = val;
        savePrefs();
      }
    });

    $(document).on('click', '#dijlah-refresh-local', function () {
      state.prefs.localEndpoint = $('#dijlah-local-endpoint').val().trim();
      savePrefs();
      fetchProviders(true);
    });

    $(document).on('click', '#dijlah-clear-chat', function () {
      state.history = [];
      $('#dijlah-messages').empty();
      appendMessage('ai', 'تم مسح المحادثة. أنا دجلة (Dijlah)، كيف يمكنني مساعدتك؟');
    });

    $(document).on('click', '#dijlah-send-btn', function () {
      sendChatMessage();
    });

    $(document).on('keydown', '#dijlah-input', function (e) {
      if (e.key === 'Enter' && !e.shiftKey) {
        e.preventDefault();
        sendChatMessage();
      }
    });

    $(document).on('change', '#dijlah-drawer-file', function () {
      var file = this.files && this.files[0];
      $('#dijlah-drawer-file-name').text(file ? file.name : '');
    });
  }

  function openDrawer(initialPrompt) {
    $('#dijlah-ai-drawer').addClass('open').attr('aria-hidden', 'false');
    state.isOpen = true;
    if (!state.providersMeta) {
      fetchProviders(false);
    }
    if (typeof initialPrompt === 'string' && initialPrompt.trim()) {
      $('#dijlah-input').val(initialPrompt.trim());
    }
    $('#dijlah-input').focus();
  }

  function closeDrawer() {
    $('#dijlah-ai-drawer').removeClass('open').attr('aria-hidden', 'true');
    state.isOpen = false;
  }

  // Inline feature assistant used across every functional module in the portal
  function askTask(opts) {
    var options = opts || {};
    var $box = options.targetEl ? $(options.targetEl) : null;
    var cfg = getActiveRequestConfig();

    if ($box && $box.length) {
      $box.show().html('<div class="dijlah-inline-box"><i class="fe fe-loader fa-spin ml-1"></i> <strong>دجلة (Dijlah)</strong> يقوم بالتحليل باستخدام ' + $('<div>').text(cfg.provider + (cfg.model ? ' / ' + cfg.model : '')).html() + '...</div>');
    }

    return $.ajax({
      url: '/api/ai/assist',
      type: 'POST',
      contentType: 'application/json',
      headers: { 'X-CSRF-Token': getCsrf() },
      data: JSON.stringify({
        provider: cfg.provider,
        model: cfg.model,
        localEndpoint: cfg.localEndpoint,
        task: options.task || 'general_chat',
        data: options.data || {},
        prompt: options.prompt || '',
        pageContext: options.pageContext || getPageTitle(),
      }),
    })
      .done(function (res) {
        if ($box && $box.length) {
          var $card = $('<div class="dijlah-inline-box"></div>');
          var $hdr = $('<div class="d-flex justify-content-between align-items-center mb-2 pb-1 border-bottom"></div>');
          $hdr.append($('<strong class="text-primary"></strong>').text(options.title || 'تحليل دجلة الذكي (Dijlah AI)'));
          $hdr.append($('<small class="text-muted"></small>').text((res.provider || '') + ' • ' + (res.model || '')));
          var $content = $('<div></div>');
          renderSafeFormattedText($content, res.text || '');
          $card.append($hdr).append($content);
          $box.empty().append($card);
        }
        if (typeof options.onResult === 'function') {
          options.onResult(res);
        }
      })
      .fail(function (xhr) {
        var msg = (xhr.responseJSON && xhr.responseJSON.error) || 'تعذر تنفيذ الطلب عبر دجلة.';
        if ($box && $box.length) {
          var $err = $('<div class="alert alert-warning mt-2 mb-0"></div>').text(msg);
          $box.empty().append($err);
        }
        if (typeof options.onError === 'function') {
          options.onError(msg);
        }
      });
  }

  function analyzeMailDocument(opts) {
    var options = opts || {};
    var $box = options.targetEl ? $(options.targetEl) : null;
    var cfg = getActiveRequestConfig();

    if ($box && $box.length) {
      $box.show().html('<div class="dijlah-inline-box"><i class="fe fe-loader fa-spin ml-1"></i> <strong>دجلة (Dijlah)</strong> يقرأ الكتاب الرسمي ويحلله...</div>');
    }

    var fd = new FormData();
    fd.append('mailId', String(options.mailId || ''));
    fd.append('task', options.task || 'analyze_document');
    fd.append('prompt', options.prompt || '');
    fd.append('provider', cfg.provider);
    fd.append('model', cfg.model || '');
    fd.append('localEndpoint', cfg.localEndpoint || '');
    fd.append('pageContext', getPageTitle());

    return $.ajax({
      url: '/api/ai/analyze-file',
      type: 'POST',
      data: fd,
      processData: false,
      contentType: false,
      headers: { 'X-CSRF-Token': getCsrf() },
    })
      .done(function (res) {
        if ($box && $box.length) {
          var $card = $('<div class="dijlah-inline-box"></div>');
          var $hdr = $('<div class="d-flex justify-content-between align-items-center mb-2 pb-1 border-bottom"></div>');
          $hdr.append($('<strong class="text-primary"></strong>').text(options.title || 'تحليل دجلة للوثيقة الرسمية'));
          $hdr.append($('<small class="text-muted"></small>').text((res.provider || '') + ' • ' + (res.model || '')));
          var $content = $('<div></div>');
          renderSafeFormattedText($content, res.text || '');
          $card.append($hdr).append($content);
          $box.empty().append($card);
        }
        if (typeof options.onResult === 'function') {
          options.onResult(res);
        }
      })
      .fail(function (xhr) {
        var msg = (xhr.responseJSON && xhr.responseJSON.error) || 'تعذر تحليل ملف الكتاب.';
        if ($box && $box.length) {
          $box.empty().append($('<div class="alert alert-warning mt-2 mb-0"></div>').text(msg));
        }
      });
  }

  $(document).ready(function () {
    injectStylesAndMarkup();
    renderQuickChips();
    bindEvents();
    fetchProviders(false);
  });

  window.DijlahAI = {
    openDrawer: openDrawer,
    closeDrawer: closeDrawer,
    askTask: askTask,
    analyzeMailDocument: analyzeMailDocument,
    renderSafeText: renderSafeFormattedText,
    getPrefs: function () { return $.extend({}, state.prefs); },
    setPrefs: function (next) {
      $.extend(state.prefs, next || {});
      savePrefs();
      populateProviderControls();
    },
    getProvidersMeta: function () { return state.providersMeta; },
    refreshProviders: fetchProviders,
  };
})(window, jQuery);

const express = require('express');
const fs = require('fs');
const path = require('path');
const multer = require('multer');
const { requireApiAuth, isPrivilegedUser } = require('./auth');
const pool = require('../db');
const {
  DijlahAiError,
  getProvidersStatus,
  generateResponse,
  buildTaskPrompt,
  classifyAttachmentMime,
} = require('../services/dijlahAi');

const router = express.Router();

const PUBLIC_ROOT = path.resolve(__dirname, '..', 'public');
const UPLOADS_ROOT = process.env.VERCEL
  ? path.resolve('/tmp', 'uploads')
  : path.resolve(PUBLIC_ROOT, 'uploads');

const ALLOWED_ANALYZE_EXTENSIONS = new Set([
  '.pdf', '.png', '.jpg', '.jpeg', '.webp', '.gif',
  '.txt', '.csv', '.md', '.json',
  '.mp3', '.wav', '.ogg', '.webm', '.m4a', '.aac', '.flac',
]);

const uploadMemory = multer({
  storage: multer.memoryStorage(),
  limits: { fileSize: 15 * 1024 * 1024 },
  fileFilter: (req, file, cb) => {
    const ext = path.extname(file.originalname || '').toLowerCase();
    const classified = classifyAttachmentMime(file.mimetype, file.originalname);
    if (!ALLOWED_ANALYZE_EXTENSIONS.has(ext) || !classified) {
      const err = new Error('نوع الملف غير مدعوم للتحليل عبر دجلة.');
      err.status = 400;
      return cb(err, false);
    }
    return cb(null, true);
  },
});

const asyncHandler = (fn) => (req, res, next) =>
  Promise.resolve(fn(req, res, next)).catch(next);

function handleAiError(res, err) {
  if (err instanceof DijlahAiError) {
    return res.status(err.status).json({ error: err.message, code: err.code });
  }
  const status = err && err.status ? err.status : 500;
  const message =
    status < 500 && err && err.message
      ? err.message
      : 'تعذر إتمام طلب الذكاء الاصطناعي حالياً.';
  console.error('[Dijlah AI] Request error:', err && err.message ? err.message : err);
  return res.status(status).json({ error: message });
}

router.get(
  '/providers',
  requireApiAuth,
  asyncHandler(async (req, res) => {
    try {
      const localEndpoint = typeof req.query.localEndpoint === 'string' ? req.query.localEndpoint : undefined;
      const status = await getProvidersStatus(localEndpoint);
      return res.json(status);
    } catch (err) {
      return handleAiError(res, err);
    }
  })
);

router.post(
  '/chat',
  requireApiAuth,
  asyncHandler(async (req, res) => {
    try {
      const { provider, model, localEndpoint, message, history, pageContext, recordContext } = req.body || {};
      const cleanMessage = String(message || '').trim();
      if (!cleanMessage) {
        return res.status(400).json({ error: 'الرسالة مطلوبة.' });
      }

      const contextText =
        recordContext && typeof recordContext === 'object'
          ? `\n\nسياق السجل الحالي:\n${JSON.stringify(recordContext, null, 2).slice(0, 6000)}`
          : '';

      const result = await generateResponse({
        provider,
        model,
        localEndpoint,
        prompt: `${cleanMessage}${contextText}`,
        history,
        pageContext,
      });

      return res.json({
        assistant: 'Dijlah (دجلة)',
        ...result,
      });
    } catch (err) {
      return handleAiError(res, err);
    }
  })
);

router.post(
  '/assist',
  requireApiAuth,
  asyncHandler(async (req, res) => {
    try {
      const { provider, model, localEndpoint, task, data, prompt, pageContext } = req.body || {};
      const cleanTask = String(task || 'general_chat').trim();
      const builtPrompt = buildTaskPrompt(cleanTask, data || {}, prompt || '');

      const result = await generateResponse({
        provider,
        model,
        localEndpoint,
        prompt: builtPrompt,
        pageContext: pageContext || cleanTask,
      });

      return res.json({
        assistant: 'Dijlah (دجلة)',
        task: cleanTask,
        ...result,
      });
    } catch (err) {
      return handleAiError(res, err);
    }
  })
);

function resolveAuthorizedMailFilePath(rawFileName, req) {
  const cleaned = String(rawFileName || '').trim().replace(/^\/+/, '');
  if (!cleaned || cleaned.includes('..') || /^[a-z]+:/i.test(cleaned)) {
    return null;
  }

  const ext = path.extname(cleaned).toLowerCase();
  if (!ALLOWED_ANALYZE_EXTENSIONS.has(ext) || ext === '.json') {
    return null;
  }

  const candidate = path.resolve(PUBLIC_ROOT, cleaned);
  if (!candidate.startsWith(PUBLIC_ROOT + path.sep)) {
    return null;
  }

  // If inside /uploads/, enforce owner or privileged role check
  if (candidate.startsWith(UPLOADS_ROOT + path.sep)) {
    const relFromUploads = path.relative(UPLOADS_ROOT, candidate);
    const folder = relFromUploads.split(path.sep)[0];
    const userFolder = String(req.user.username || '').split('@')[0].replace(/[^a-zA-Z0-9._-]/g, '_');
    if (!isPrivilegedUser(req.user) && folder !== userFolder) {
      return null;
    }
  }

  return candidate;
}

router.post(
  '/analyze-file',
  requireApiAuth,
  uploadMemory.single('file'),
  asyncHandler(async (req, res) => {
    try {
      const { provider, model, localEndpoint, prompt, task, mailId, pageContext } = req.body || {};
      let attachments = [];
      let inlineTextPayload = '';

      if (req.file) {
        const classified = classifyAttachmentMime(req.file.mimetype, req.file.originalname);
        if (!classified) {
          return res.status(400).json({ error: 'صيغة الملف غير مدعومة.' });
        }
        if (classified.kind === 'text') {
          inlineTextPayload = req.file.buffer.toString('utf8').slice(0, 20000);
        } else {
          attachments.push({
            kind: classified.kind,
            mimeType: classified.mimeType,
            base64: req.file.buffer.toString('base64'),
            filename: req.file.originalname,
          });
        }
      } else if (mailId) {
        const parsedId = Number.parseInt(String(mailId), 10);
        if (!Number.isInteger(parsedId) || parsedId <= 0) {
          return res.status(400).json({ error: 'معرف الكتاب غير صالح.' });
        }

        const mailResult = await pool.query(
          'SELECT * FROM mailpdf WHERE id = $1 AND to_id = $2',
          [parsedId, req.user.username]
        );
        const mailRow = mailResult.rows && mailResult.rows[0];
        if (!mailRow) {
          return res.status(404).json({ error: 'الكتاب غير موجود أو غير مصرح بالوصول إليه.' });
        }

        const filePath = resolveAuthorizedMailFilePath(mailRow.file_name, req);
        if (filePath && fs.existsSync(filePath)) {
          const stat = fs.statSync(filePath);
          if (stat.isFile() && stat.size <= 15 * 1024 * 1024) {
            const classified = classifyAttachmentMime('', path.basename(filePath));
            if (classified) {
              if (classified.kind === 'text') {
                inlineTextPayload = fs.readFileSync(filePath, 'utf8').slice(0, 20000);
              } else {
                attachments.push({
                  kind: classified.kind,
                  mimeType: classified.mimeType,
                  base64: fs.readFileSync(filePath).toString('base64'),
                  filename: path.basename(filePath),
                });
              }
            }
          }
        }

        inlineTextPayload = [
          `بيانات الكتاب: ${JSON.stringify({
            id: mailRow.id,
            from_name: mailRow.from_name,
            subject: mailRow.subject,
            date: mailRow.date,
            docnom: mailRow.docnom,
            docdate: mailRow.docdate,
            attachments: mailRow.attachments,
          })}`,
          inlineTextPayload,
        ].filter(Boolean).join('\n\n');
      } else {
        return res.status(400).json({ error: 'يرجى إرفاق ملف أو تحديد معرف الكتاب.' });
      }

      const taskName = String(task || (attachments.some((a) => a.kind === 'audio') ? 'transcribe_analyze_audio' : 'analyze_document'));
      const fullPrompt = buildTaskPrompt(
        taskName,
        inlineTextPayload ? { extractedContent: inlineTextPayload } : {},
        prompt || 'حلل المحتوى المرفق ولخّص أهم النقاط والإجراءات.'
      );

      const result = await generateResponse({
        provider,
        model,
        localEndpoint,
        prompt: fullPrompt,
        pageContext: pageContext || taskName,
        attachments,
      });

      return res.json({
        assistant: 'Dijlah (دجلة)',
        task: taskName,
        ...result,
      });
    } catch (err) {
      return handleAiError(res, err);
    }
  })
);

module.exports = router;

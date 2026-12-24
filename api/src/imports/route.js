import express from 'express';
import multer from 'multer';
import { UserError } from '../errors.js';

const MAX_MB = 60;
const MAX_BYTES = MAX_MB * 1024 * 1024;

// Accepts a form upload with one file in any field, or the CSV itself as the request body.
export function importRoute(importFile) {
  const readForm = multer({ storage: multer.memoryStorage(), defParamCharset: 'utf8', limits: { fileSize: MAX_BYTES, files: 1, fields: 10 } }).any();
  const readBody = express.raw({ type: () => true, limit: MAX_BYTES });

  const readUpload = (req, res, next) => {
    const read = req.is('multipart/form-data') ? readForm : readBody;
    read(req, res, (err) => next(err && explain(err)));
  };

  const handle = async (req, res) => {
    const upload = req.files?.[0];
    if (req.is('multipart/form-data') && !upload) {
      throw new UserError(400, 'The form has no file. Add a CSV file, for example: curl -F file=@positions.csv');
    }
    const bytes = upload?.buffer ?? (Buffer.isBuffer(req.body) ? req.body : Buffer.alloc(0));
    const name = (upload?.originalname ?? 'request body').replaceAll('\0', '').slice(0, 255);
    const result = await importFile({ name, bytes });
    res.status(result.sameFileAsBefore ? 200 : 201).json(result);
  };

  return [readUpload, handle];
}

function explain(err) {
  if (err.code === 'LIMIT_FILE_SIZE' || err.type === 'entity.too.large') {
    return new UserError(413, `The file is too large. The limit is ${MAX_MB} MB.`);
  }
  if (err.code === 'LIMIT_FILE_COUNT') return new UserError(400, 'Send one file at a time.');
  // Anything else at this stage is a damaged or interrupted upload.
  return new UserError(400, 'The upload could not be read. Send one CSV file.');
}

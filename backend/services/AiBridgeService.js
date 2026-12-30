const fs = require('fs');
const path = require('path');
const BaseService = require('../core/BaseService');
const Validator = require('../core/Validator');
const {
  ValidationError,
  AuthorizationError,
  ConflictError,
  NotFoundError,
  ServiceUnavailableError,
} = require('../core/AppError');
const User = require('../models/User');

const CNIC_FILENAME_RE = /^[A-Za-z0-9_-]+-cnicFront-\d+-[a-f0-9]{16}\.(jpg|png|webp)$/;

class AiBridgeService extends BaseService {
  constructor({
    aiServiceUrl = process.env.AI_SERVICE_URL || 'http://127.0.0.1:8000',
    uploadDir = (process.env.NODE_ENV === 'test' && process.env.TEST_UPLOAD_DIR) || path.join(__dirname, '..', 'uploads'),
    timeoutMs = 15000,
  } = {}) {
    super();
    this.aiServiceUrl = aiServiceUrl;
    this.uploadDir = uploadDir;
    this.timeoutMs = timeoutMs;
  }

  buildHeaders() {
    const apiKey = process.env.AI_SERVICE_API_KEY;
    return apiKey ? { 'X-AI-Service-Key': apiKey } : {};
  }

  validateUploadFile(file, allowedMimes) {
    if (!file) return;
    if (!allowedMimes.has(file.mimetype)) {
      throw new ValidationError(`Unsupported file type: ${file.mimetype || 'unknown'}.`);
    }
    if (['image/jpeg', 'image/png', 'image/webp'].includes(file.mimetype)) {
      if (!Validator.hasValidFileSignature(file.buffer, file.mimetype)) {
        throw new ValidationError('Uploaded image content does not match a valid JPEG, PNG, or WebP file.');
      }
    }
  }

  async postForm(endpoint, body) {
    try {
      const response = await fetch(this.aiServiceUrl + endpoint, {
        method: 'POST', headers: this.buildHeaders(), body,
        signal: AbortSignal.timeout(this.timeoutMs),
      });
      if ([400, 413, 422].includes(response.status)) {
        const { detail } = await response.json();
        throw new ValidationError(typeof detail === 'string' ? detail : 'Check your upload and try again.');
      }
      if (response.ok) return await response.json();
    } catch (err) {
      if (err instanceof ValidationError) throw err;
    }
    throw new ServiceUnavailableError('AI service is unavailable. Please try again later.');
  }

  async diagnose({ mode = 'image', symptoms = '', imageFile, audioFile }) {
    if (!['image', 'sound'].includes(mode) || typeof symptoms !== 'string'
      || (imageFile && mode !== 'image') || (audioFile && mode !== 'sound')
      || (!imageFile && !audioFile && !symptoms.trim())) {
      throw new ValidationError('Provide symptoms or a file matching the selected mode.');
    }
    this.validateUploadFile(imageFile, new Set(['image/jpeg', 'image/png', 'image/webp']));
    if (audioFile && !audioFile.mimetype?.startsWith('audio/')) {
      throw new ValidationError('Invalid audio file format.');
    }
    const form = new FormData();
    form.append('mode', mode);
    form.append('symptoms', symptoms.trim().slice(0, 1000));
    const file = imageFile || audioFile;
    if (file) {
      form.append(imageFile ? 'image' : 'audio', new Blob([file.buffer], { type: file.mimetype }), file.originalname);
    }
    const result = await this.postForm('/predict', form);
    if (result?.success !== true || !result.diagnosis?.issue) {
      throw new ServiceUnavailableError('Invalid response from the diagnosis service.');
    }
    return result;
  }

  async verifyMechanicBiometric(actor, files = {}) {
    if (actor.role !== 'MECHANIC') {
      throw new AuthorizationError('Only mechanics can submit a mechanic biometric check.');
    }

    const { front, right, left } = files;
    if (!front?.[0] || !right?.[0] || !left?.[0]) {
      throw new ValidationError('All three live face angles are required.');
    }
    for (const file of [front[0], right[0], left[0]]) {
      this.validateUploadFile(file, new Set(['image/jpeg', 'image/png', 'image/webp']));
    }

    const user = await User.findOne({ id: actor.id }).select('id documents');
    const cnicFilename = user?.documents?.cnicFront;
    if (!cnicFilename || !CNIC_FILENAME_RE.test(cnicFilename)) {
      throw new ConflictError('Upload a valid CNIC front image before biometric verification.');
    }

    const cnicPath = path.join(this.uploadDir, cnicFilename);
    if (!fs.existsSync(cnicPath)) {
      throw new ConflictError('The stored CNIC front image is unavailable. Upload it again before verification.');
    }

    const formData = new FormData();
    const cnicBytes = await fs.promises.readFile(cnicPath);
    formData.append('cnicFront', new Blob([cnicBytes], { type: 'image/jpeg' }), cnicFilename);
    for (const [field, file] of [['front', front[0]], ['right', right[0]], ['left', left[0]]]) {
      formData.append(
        field,
        new Blob([file.buffer], { type: file.mimetype || 'image/jpeg' }),
        file.originalname || `${field}.jpg`,
      );
    }

    const result = await this.postForm('/verify-mechanic-biometric', formData);
    if (
      typeof result?.isMatch !== 'boolean'
      || (result.isMatch && (result.livenessVerified !== true || result.anglesVerified !== 3))
      || !Number.isFinite(result.matchScore)
      || Number(result.matchScore) < 0
      || Number(result.matchScore) > 100
    ) {
      throw new ServiceUnavailableError('The biometric service returned an invalid result.');
    }

    const checkedAt = new Date().toISOString();
    const updatedUser = await User.findOneAndUpdate(
      { id: actor.id, 'documents.cnicFront': cnicFilename },
      {
        $set: {
          biometricMatchScore: Number(result.matchScore),
          biometricMatchStatus: result.isMatch ? 'MATCH' : 'NO_MATCH',
          biometricCheckedAt: checkedAt,
          faceVerified: result.isMatch,
          livenessScore: Number(result.livenessScore) || null,
          faceVerifiedAt: result.isMatch ? checkedAt : null,
        },
      },
      { returnDocument: 'after' },
    );
    if (!updatedUser) {
      throw new NotFoundError('Mechanic account was not found after biometric verification.');
    }

    return { ...result, user: this.sanitizeUser(updatedUser) };
  }

  async verifyFace(actorId, files = {}) {
    const frontFile = files.front?.[0];
    const rightFile = files.right?.[0];
    const leftFile = files.left?.[0];
    if (!frontFile || !rightFile || !leftFile) {
      throw new ValidationError('All three face scans (front, right, left) are required.');
    }
    for (const file of [frontFile, rightFile, leftFile]) {
      this.validateUploadFile(file, new Set(['image/jpeg', 'image/png', 'image/webp']));
    }

    const formData = new FormData();
    for (const [field, file] of [['front', frontFile], ['right', rightFile], ['left', leftFile]]) {
      formData.append(
        field,
        new Blob([file.buffer], { type: file.mimetype || 'image/jpeg' }),
        file.originalname || `${field}.jpg`,
      );
    }
    const verificationResult = await this.postForm('/verify-face', formData);
    if (typeof verificationResult?.verified !== 'boolean'
      || !Number.isFinite(verificationResult.livenessScore)
      || verificationResult.livenessScore < 0 || verificationResult.livenessScore > 100) {
      throw new ServiceUnavailableError('Invalid face verification result.');
    }

    if (verificationResult.verified) {
      const updatedUser = await User.findOneAndUpdate(
        { id: actorId },
        {
          $set: {
            faceVerified: true,
            livenessScore: verificationResult.livenessScore,
            faceVerifiedAt: new Date().toISOString(),
          },
        },
        { returnDocument: 'after' },
      );
      if (updatedUser) {
        verificationResult.user = this.sanitizeUser(updatedUser);
      }
    }

    return verificationResult;
  }
}

module.exports = AiBridgeService;

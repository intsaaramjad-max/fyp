const multer = require('multer');
const BaseRouter = require('../core/BaseRouter');
const AiBridgeService = require('../services/AiBridgeService');
const { protect } = require('../middleware/authMiddleware');

class AiRouter extends BaseRouter {
  constructor(aiService = new AiBridgeService()) {
    super();
    this.aiService = aiService;
    this.upload = multer({
      storage: multer.memoryStorage(),
      limits: { fileSize: 10 * 1024 * 1024, files: 3, fields: 2 },
    });
    this.registerRoutes();
  }

  registerRoutes() {
    this.router.post(
      '/diagnose',
      protect,
      this.upload.fields([
        { name: 'image', maxCount: 1 },
        { name: 'audio', maxCount: 1 },
      ]),
      this.handle(async (req, res) => {
        const result = await this.aiService.diagnose({
          mode: req.body?.mode,
          symptoms: req.body?.symptoms,
          imageFile: req.files?.image?.[0],
          audioFile: req.files?.audio?.[0],
        });
        return res.json(result);
      }),
    );

    this.router.post(
      '/verify-mechanic-biometric',
      protect,
      this.upload.fields([
        { name: 'front', maxCount: 1 },
        { name: 'right', maxCount: 1 },
        { name: 'left', maxCount: 1 },
      ]),
      this.handle(async (req, res) => {
        const result = await this.aiService.verifyMechanicBiometric(req.user, req.files);
        return res.json(result);
      }),
    );

    this.router.post(
      '/verify-face',
      protect,
      this.requireRole('DRIVER'),
      this.upload.fields([
        { name: 'front', maxCount: 1 },
        { name: 'right', maxCount: 1 },
        { name: 'left', maxCount: 1 },
      ]),
      this.handle(async (req, res) => {
        const result = await this.aiService.verifyFace(req.user.id, req.files);
        return res.json(result);
      }),
    );
  }
}

module.exports = new AiRouter().router;
module.exports.AiRouter = AiRouter;

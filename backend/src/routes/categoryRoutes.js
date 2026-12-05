const router = require('express').Router();
const controller = require('../controllers/categoryController');
const {authRequired, allowRoles} = require('../middlewares/authMiddleware');
const admin = [authRequired, allowRoles('admin')];

router.get('/', controller.list);
router.get('/:id', controller.detail);
router.post('/', ...admin, controller.create);
router.patch('/:id', ...admin, controller.update);
router.delete('/:id', ...admin, controller.remove);

module.exports = router;

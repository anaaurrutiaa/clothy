const router = require('express').Router();
const controller = require('../controllers/productController');
const {authRequired, allowRoles} = require('../middlewares/authMiddleware');
const admin = [authRequired, allowRoles('admin')];

router.get('/admin/all', ...admin, controller.list);
router.get('/', controller.list);
router.get('/:id', controller.detail);
router.post('/', ...admin, controller.create);
router.patch('/:id', ...admin, controller.update);
router.delete('/:id', ...admin, controller.remove);

module.exports = router;

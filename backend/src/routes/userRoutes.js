
const express = require('express');

const {
    body,
    query,
    param,
    validationResult
} = require('express-validator');

const {
    authRequired,
    allowRoles
} = require('../middlewares/authMiddleware');

const {
    getMe,
    updateMe,
    getUsers,
    updateRole
} = require('../controllers/userController');

const router = express.Router();

// VALIDAR PETICIONES
const validateRequest = (req, res, next) => {
    const errors = validationResult(req);

    if (!errors.isEmpty()) {
        return res.status(400).json({
            message: 'Datos inválidos',
            errors: errors.array().map(error => ({
                field: error.path,
                message: error.msg
            }))
        });
    }

    next();
};

// VALIDAR CAMPOS PERMITIDOS
const validateBody = (allowed) => (req, res, next) => {
    if (!req.is('application/json')) {
        return res.status(415).json({
            message: 'Se requiere application/json'
        });
    }

    if (!req.body ||
        typeof req.body !== 'object' ||
        Array.isArray(req.body) ||
        Object.keys(req.body).length === 0 ||
        Object.keys(req.body).some(key => !allowed.includes(key))) {
        return res.status(400).json({
            message: 'Campos no permitidos o datos vacíos'
        });
    }

    next();
};

// CONSULTAR PERFIL PROPIO
router.get('/me',
    authRequired,
    getMe
);

// MODIFICAR PERFIL PROPIO
router.patch('/me', [
    authRequired,

    validateBody(['name', 'email', 'password']),

    body('name')
        .optional()
        .isString().bail()
        .trim()
        .isLength({ min: 2, max: 80 }),

    body('email')
        .optional()
        .isString().bail()
        .trim()
        .toLowerCase()
        .isEmail()
        .isLength({ max: 254 }),

    body('password')
        .optional()
        .isString().bail()
        .isLength({ min: 8 }).bail()
        .custom(value => Buffer.byteLength(value, 'utf8') <= 72),

    validateRequest

], updateMe);

// LISTAR USUARIOS: SOLO ADMINISTRADOR
router.get('/', [
    authRequired,

    allowRoles('admin'),

    query('page')
        .optional()
        .isInt({ min: 1, max: 1000000 }),

    query('limit')
        .optional()
        .isInt({ min: 1, max: 50 }),

    validateRequest

], getUsers);

// CAMBIAR ROL: SOLO ADMINISTRADOR
router.patch('/:id/role', [
    authRequired,

    allowRoles('admin'),

    validateBody(['role']),

    param('id')
        .isMongoId()
        .withMessage('Identificador no válido'),

    body('role')
        .isString().bail()
        .isIn(['customer', 'admin'])
        .withMessage('Rol no válido'),

    validateRequest

], updateRole);

module.exports = router;

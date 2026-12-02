
const express = require('express');
const { body, validationResult } = require('express-validator');
const { rateLimit } = require('express-rate-limit');

const {
    register,
    login,
    logout
} = require('../controllers/authController');

const {
    requireCookieOrigin
} = require('../middlewares/authMiddleware');

const router = express.Router();

// LÍMITE DE INTENTOS DE LOGIN
const loginLimiter = rateLimit({
    windowMs: 15 * 60 * 1000,
    limit: 10,
    standardHeaders: true,
    legacyHeaders: false,
    message: {
        message: 'Demasiados intentos de acceso. Inténtalo más tarde'
    }
});

// LÍMITE DE REGISTROS
const registerLimiter = rateLimit({
    windowMs: 60 * 60 * 1000,
    limit: 10,
    standardHeaders: true,
    legacyHeaders: false,
    message: {
        message: 'Demasiados registros. Inténtalo más tarde'
    }
});

// VALIDAR JSON Y CAMPOS PERMITIDOS
const validateBody = (allowed) => (req, res, next) => {
    if (!req.is('application/json')) {
        return res.status(415).json({
            message: 'Se requiere application/json'
        });
    }

    if (!req.body ||
        typeof req.body !== 'object' ||
        Array.isArray(req.body) ||
        Object.keys(req.body).some(key => !allowed.includes(key))) {
        return res.status(400).json({
            message: 'Campos no permitidos'
        });
    }

    next();
};

// MANEJO DE ERRORES DE VALIDACIÓN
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

// REGISTRO
router.post('/register', [
    registerLimiter,

    validateBody(['name', 'email', 'password']),

    body('name')
        .isString().bail()
        .trim()
        .isLength({ min: 2, max: 80 })
        .withMessage('El nombre debe tener entre 2 y 80 caracteres'),

    body('email')
        .isString().bail()
        .trim()
        .toLowerCase()
        .isEmail()
        .isLength({ max: 254 })
        .withMessage('Correo no válido'),

    body('password')
        .isString().bail()
        .isLength({ min: 8 })
        .withMessage('La contraseña debe tener al menos 8 caracteres')
        .bail()
        .custom(value => Buffer.byteLength(value, 'utf8') <= 72)
        .withMessage('La contraseña supera el tamaño permitido'),

    validateRequest

], register);

// INICIO DE SESIÓN
router.post('/login', [
    loginLimiter,

    validateBody(['email', 'password']),

    body('email')
        .isString().bail()
        .trim()
        .toLowerCase()
        .isEmail()
        .isLength({ max: 254 })
        .withMessage('Correo no válido'),

    body('password')
        .isString().bail()
        .notEmpty().bail()
        .custom(value => Buffer.byteLength(value, 'utf8') <= 72)
        .withMessage('Contraseña no válida'),

    validateRequest

], login);

// CIERRE DE SESIÓN
router.post('/logout',
    requireCookieOrigin,
    logout
);

module.exports = router;

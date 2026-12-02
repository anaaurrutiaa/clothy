
const jwt = require('jsonwebtoken');
const mongoose = require('mongoose');
const User = require('../models/User');

// PROTEGER PETICIONES QUE UTILIZAN COOKIES
const requireCookieOrigin = (req, res, next) => {
    const safeMethods = ['GET', 'HEAD', 'OPTIONS'];

    if (safeMethods.includes(req.method) ||
        !req.cookies?.clothy_token) {
        return next();
    }

    const allowedOrigin =
        process.env.CLIENT_ORIGIN || 'http://localhost:3100';

    if (req.get('origin') !== allowedOrigin) {
        return res.status(403).json({
            message: 'Origen de la petición no autorizado'
        });
    }

    next();
};

// COMPROBAR AUTENTICACIÓN
const authRequired = async (req, res, next) => {
    const authorization = req.headers.authorization;

    let token;

    if (authorization) {
        if (!/^Bearer \S+$/i.test(authorization)) {
            return res.status(401).json({
                message: 'Autenticación inválida'
            });
        }

        token = authorization.split(' ')[1];

    } else {
        token = req.cookies?.clothy_token;

        const safeMethods = ['GET', 'HEAD', 'OPTIONS'];

        if (token && !safeMethods.includes(req.method)) {
            const allowedOrigin =
                process.env.CLIENT_ORIGIN || 'http://localhost:3100';

            if (req.get('origin') !== allowedOrigin) {
                return res.status(403).json({
                    message: 'Origen de la petición no autorizado'
                });
            }
        }
    }

    if (!token) {
        return res.status(401).json({
            message: 'Autenticación requerida'
        });
    }

    let decoded;

    try {
        decoded = jwt.verify(token, process.env.JWT_SECRET, {
            algorithms: ['HS256']
        });
    } catch (error) {
        return res.status(401).json({
            message: 'Token inválido o expirado'
        });
    }

    if (!decoded.userId ||
        !mongoose.isValidObjectId(decoded.userId)) {
        return res.status(401).json({
            message: 'Token inválido'
        });
    }

    try {
        const user = await User.findById(decoded.userId);

        if (!user) {
            return res.status(401).json({
                message: 'Usuario no encontrado'
            });
        }

        req.user = user;

        next();

    } catch (error) {
        return res.status(500).json({
            message: 'Error interno del servidor'
        });
    }
};

// COMPROBAR ROLES Y PERMISOS
const allowRoles = (...roles) => (req, res, next) => {
    if (!req.user) {
        return res.status(401).json({
            message: 'Autenticación requerida'
        });
    }

    if (!roles.includes(req.user.role)) {
        return res.status(403).json({
            message: 'No tienes permiso para realizar esta acción'
        });
    }

    next();
};

module.exports = {
    authRequired,
    allowRoles,
    requireCookieOrigin
};

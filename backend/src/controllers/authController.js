
const bcrypt = require('bcrypt');
const jwt = require('jsonwebtoken');
const User = require('../models/User');

// CONFIGURACIÓN DE LA COOKIE
const cookieOptions = {
    httpOnly: true,
    secure: process.env.NODE_ENV === 'production',
    sameSite: 'strict',
    path: '/'
};

// REGISTRO DE USUARIOS
const register = async (req, res) => {
    try {
        const { name, email, password } = req.body;

        const existingUser = await User.findOne({ email });

        if (existingUser) {
            return res.status(409).json({
                message: 'El correo ya está registrado'
            });
        }

        const passwordHash = await bcrypt.hash(
            password,
            Number(process.env.BCRYPT_SALT_ROUNDS || 12)
        );

        const user = await User.create({
            name,
            email,
            passwordHash,
            role: 'customer'
        });

        return res
            .location('/api/users/me')
            .status(201)
            .json({
                message: 'Usuario registrado correctamente',
                data: {
                    _id: user._id,
                    name: user.name,
                    email: user.email,
                    role: user.role
                }
            });

    } catch (error) {
        if (error.code === 11000) {
            return res.status(409).json({
                message: 'El correo ya está registrado'
            });
        }

        return res.status(500).json({
            message: 'Error interno del servidor'
        });
    }
};

// INICIO DE SESIÓN
const login = async (req, res) => {
    try {
        const { email, password } = req.body;

        const user = await User.findOne({ email })
            .select('+passwordHash');

        if (!user || !(await bcrypt.compare(password, user.passwordHash))) {
            return res.status(401).json({
                message: 'Credenciales incorrectas'
            });
        }

        const token = jwt.sign(
            {
                userId: user._id.toString(),
                role: user.role
            },
            process.env.JWT_SECRET,
            {
                algorithm: 'HS256',
                expiresIn: process.env.JWT_EXPIRES_IN || '1h'
            }
        );

        const decoded = jwt.decode(token);

        const maxAge = Math.max(
            0,
            decoded.exp * 1000 - Date.now()
        );

        res.cookie('clothy_token', token, {
            ...cookieOptions,
            maxAge
        });

        res.set('Cache-Control', 'no-store');

        return res.status(200).json({
            message: 'Inicio de sesión correcto',
            token,
            tokenType: 'Bearer',
            expiresIn: process.env.JWT_EXPIRES_IN || '1h',
            data: {
                _id: user._id,
                name: user.name,
                email: user.email,
                role: user.role
            }
        });

    } catch (error) {
        return res.status(500).json({
            message: 'Error interno del servidor'
        });
    }
};

// CIERRE DE SESIÓN
const logout = (req, res) => {
    res.clearCookie('clothy_token', cookieOptions);

    res.set('Cache-Control', 'no-store');

    return res.status(200).json({
        message: 'Sesión cerrada correctamente'
    });
};

module.exports = {
    register,
    login,
    logout
};


const bcrypt = require('bcrypt');
const User = require('../models/User');

let roleChanges = Promise.resolve();

// DATOS PÚBLICOS DEL USUARIO
const publicUser = (user) => ({
    _id: user._id,
    name: user.name,
    email: user.email,
    role: user.role,
    createdAt: user.createdAt
});

// CONSULTAR PERFIL PROPIO
const getMe = async (req, res) => {
    return res.status(200).json({
        message: 'Perfil consultado correctamente',
        data: publicUser(req.user)
    });
};

// MODIFICAR PERFIL PROPIO
const updateMe = async (req, res) => {
    try {
        const { name, email, password } = req.body;
        const user = req.user;

        if (name !== undefined) {
            user.name = name;
        }

        if (email !== undefined) {
            const existingUser = await User.findOne({
                email,
                _id: { $ne: user._id }
            });

            if (existingUser) {
                return res.status(409).json({
                    message: 'El correo ya está registrado'
                });
            }

            user.email = email;
        }

        if (password !== undefined) {
            user.passwordHash = await bcrypt.hash(
                password,
                Number(process.env.BCRYPT_SALT_ROUNDS || 12)
            );
        }

        await user.save();

        return res.status(200).json({
            message: 'Perfil actualizado correctamente',
            data: publicUser(user)
        });

    } catch (error) {
        if (error.code === 11000) {
            return res.status(409).json({
                message: 'El correo ya está registrado'
            });
        }

        if (error.name === 'ValidationError') {
            return res.status(400).json({
                message: 'Datos inválidos'
            });
        }

        return res.status(500).json({
            message: 'Error interno del servidor'
        });
    }
};

// LISTAR USUARIOS
const getUsers = async (req, res) => {
    try {
        const page = Number(req.query.page || 1);
        const limit = Number(req.query.limit || 12);

        const total = await User.countDocuments();

        const users = await User.find()
            .sort({ createdAt: -1, _id: -1 })
            .skip((page - 1) * limit)
            .limit(limit);

        return res.status(200).json({
            message: 'Usuarios consultados correctamente',
            data: users.map(publicUser),
            meta: {
                page,
                limit,
                total,
                pages: Math.ceil(total / limit)
            }
        });

    } catch (error) {
        return res.status(500).json({
            message: 'Error interno del servidor'
        });
    }
};

// CAMBIAR ROL DE UN USUARIO
const updateRole = async (req, res) => {

    const operation = roleChanges.then(async () => {
        try {
            const { id } = req.params;
            const { role } = req.body;

            const currentAdmin = await User.findById(req.user._id);

            if (!currentAdmin || currentAdmin.role !== 'admin') {
                return res.status(403).json({
                    message: 'No tienes permiso para realizar esta acción'
                });
            }

            const user = await User.findById(id);

            if (!user) {
                return res.status(404).json({
                    message: 'Usuario no encontrado'
                });
            }

            if (user.role === 'admin' && role === 'customer') {
                const adminCount = await User.countDocuments({
                    role: 'admin'
                });

                if (adminCount <= 1) {
                    return res.status(409).json({
                        message: 'No se puede eliminar el rol del último administrador'
                    });
                }
            }

            user.role = role;
            await user.save();

            return res.status(200).json({
                message: 'Rol actualizado correctamente',
                data: publicUser(user)
            });

        } catch (error) {
            return res.status(500).json({
                message: 'Error interno del servidor'
            });
        }
    });

    roleChanges = operation.catch(() => {});
    return operation;
};

module.exports = {
    getMe,
    updateMe,
    getUsers,
    updateRole
};

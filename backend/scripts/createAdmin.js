
require('dotenv').config();

const bcrypt = require('bcrypt');
const mongoose = require('mongoose');
const connectDB = require('../src/config/db');
const User = require('../src/models/User');

const createAdmin = async () => {
    try {
        const email = 'admin@clothy.example';
        const password = process.env.ADMIN_PASSWORD;

        if (!password ||
            password.length < 8 ||
            Buffer.byteLength(password, 'utf8') > 72) {
            throw new Error('Contraseña de administrador no válida');
        }

        await connectDB();
        await User.init();

        const existingUser = await User.findOne({ email });

        if (existingUser) {
            if (existingUser.role !== 'admin') {
                throw new Error('El correo pertenece a un cliente');
            }

            console.log('El administrador ya existe');
            return;
        }

        const passwordHash = await bcrypt.hash(
            password,
            Number(process.env.BCRYPT_SALT_ROUNDS || 12)
        );

        await User.create({
            name: 'Administrador Clothy',
            email,
            passwordHash,
            role: 'admin'
        });

        console.log('Administrador creado correctamente');
        console.log('Correo: ' + email);
        console.log('Rol: admin');

    } catch (error) {
        console.error('No se pudo crear el administrador:', error.name);
        process.exitCode = 1;

    } finally {
        await mongoose.disconnect();
    }
};

createAdmin();

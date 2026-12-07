
require('dotenv').config();

const express = require('express');
const cors = require('cors');
const cookieParser = require('cookie-parser');
const path = require('path');
const mongoose = require('mongoose');

const connectDB = require('./src/config/db');
const User = require('./src/models/User');

const authRoutes = require('./src/routes/authRoutes');
const userRoutes = require('./src/routes/userRoutes');
const commerceRoutes = require('./src/routes/commerceRoutes');
const Cart = require('./src/models/Cart');
const Order = require('./src/models/Order');

const app = express();

if (process.env.NODE_ENV === 'production') {
    app.set('trust proxy', 1);
}

const PORT = process.env.PORT || 3100;

// MIDDLEWARES
app.use(cors({
    origin: process.env.CLIENT_ORIGIN || 'http://localhost:3100'
}));

app.use(express.json({ limit: '100kb' }));
app.use(cookieParser());

// RUTAS DE LA API
app.use('/api/auth', authRoutes);
app.use('/api/users', userRoutes);
app.use('/api/products', require('./src/routes/productRoutes'));
app.use('/api/categories', require('./src/routes/categoryRoutes'));
app.use('/api', commerceRoutes);

// COMPROBAR ESTADO DEL SERVIDOR
app.get('/api/health', (req, res) => {
    const connected = mongoose.connection.readyState === 1;

    res.status(connected ? 200 : 503).json({
        message: 'API de Clothy',
        mongodb: connected ? 'Conectado' : 'Desconectado'
    });
});

// RUTAS API INEXISTENTES
app.use('/api', (req, res) => {
    res.status(404).json({
        message: 'Ruta no encontrada'
    });
});

// FRONTEND
app.use(express.static(path.join(__dirname, '../frontend')));

// MANEJO GENERAL DE ERRORES
app.use((error, req, res, next) => {
    if (error.type === 'entity.parse.failed') {
        return res.status(400).json({
            message: 'JSON inválido'
        });
    }

    if (error.type === 'entity.too.large') {
        return res.status(413).json({
            message: 'Petición demasiado grande'
        });
    }

    console.error(error.name);

    return res.status(500).json({
        message: 'Error interno del servidor'
    });
});

// INICIAR SERVIDOR
const startServer = async () => {
    try {
        await connectDB();
        await User.init();
        await Cart.init();
        await Order.init();

        app.listen(PORT, () => {
            console.log(`Servidor Clothy en http://localhost:${PORT}`);
        });

    } catch (error) {
        console.error('No se pudo iniciar el servidor');
        process.exit(1);
    }
};

if (require.main === module) startServer();
module.exports = app;


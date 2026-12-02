
const API = '/api';

const byId = id => document.getElementById(id);

// COMUNICACIÓN ASÍNCRONA CON LA API
async function apiRequest(endpoint, method = 'GET', body = null) {
    const options = {
        method,
        credentials: 'same-origin',
        headers: {
            Accept: 'application/json'
        }
    };

    if (body !== null) {
        options.headers['Content-Type'] = 'application/json';
        options.body = JSON.stringify(body);
    }

    const response = await fetch(`${API}${endpoint}`, options);
    const result = await response.json();

    if (!response.ok) {
        const message = result.errors?.map(error =>
            `${error.field}: ${error.message}`
        ).join('. ') || result.message;

        const error = new Error(message || 'Ha ocurrido un error');
        error.status = response.status;
        throw error;
    }

    return result;
}

// MOSTRAR MENSAJES
function showMessage(message, type = 'danger') {
    const element = byId('mensaje');

    if (!element) return;

    element.textContent = message;
    element.className = `alert alert-${type}`;
    element.hidden = false;
}

// REGISTRO
const registerForm = byId('registro-form');

if (registerForm) {
    registerForm.addEventListener('submit', async event => {
        event.preventDefault();

        const button = registerForm.querySelector('button');
        button.disabled = true;

        try {
            await apiRequest('/auth/register', 'POST', {
                name: byId('nombre').value.trim(),
                email: byId('correo').value.trim(),
                password: byId('contrasena').value
            });

            window.location.href = 'login.html?registro=ok';

        } catch (error) {
            showMessage(error.message);

        } finally {
            button.disabled = false;
        }
    });
}

// INICIO DE SESIÓN
const loginForm = byId('login-form');

if (loginForm) {
    const params = new URLSearchParams(window.location.search);

    if (params.get('registro') === 'ok') {
        showMessage(
            'Cuenta creada correctamente. Ya puedes iniciar sesión.',
            'success'
        );
    }

    loginForm.addEventListener('submit', async event => {
        event.preventDefault();

        const button = loginForm.querySelector('button');
        button.disabled = true;

        try {
            await apiRequest('/auth/login', 'POST', {
                email: byId('correo').value.trim(),
                password: byId('contrasena').value
            });

            window.location.href = 'perfil.html';

        } catch (error) {
            showMessage(error.message);

        } finally {
            button.disabled = false;
        }
    });
}

// MOSTRAR DATOS REALES DEL PERFIL
function renderProfile(user) {
    byId('perfil-nombre').textContent = user.name;

    byId('perfil-rol').textContent =
        user.role === 'admin'
            ? 'Administrador de Clothy'
            : 'Cliente de Clothy';

    byId('nombre').value = user.name;
    byId('correo').value = user.email;
}

// CARGAR PERFIL
const profileForm = byId('perfil-form');

if (profileForm) {
    const button = profileForm.querySelector('button');
    button.disabled = true;

    async function loadProfile() {
        try {
            const result = await apiRequest('/users/me');

            renderProfile(result.data);
            button.disabled = false;

        } catch (error) {
            if (error.status === 401) {
                window.location.replace('login.html');
                return;
            }

            showMessage(error.message);
        }
    }

    loadProfile();

    // ACTUALIZAR PERFIL
    profileForm.addEventListener('submit', async event => {
        event.preventDefault();
        button.disabled = true;

        const data = {
            name: byId('nombre').value.trim(),
            email: byId('correo').value.trim()
        };

        const password = byId('contrasena').value;

        if (password) {
            data.password = password;
        }

        try {
            const result = await apiRequest(
                '/users/me',
                'PATCH',
                data
            );

            renderProfile(result.data);
            byId('contrasena').value = '';

            showMessage(
                'Perfil actualizado correctamente',
                'success'
            );

        } catch (error) {
            if (error.status === 401) {
                window.location.replace('login.html');
                return;
            }

            showMessage(error.message);

        } finally {
            button.disabled = false;
        }
    });
}

// CERRAR SESIÓN
const logoutButton = byId('cerrar-sesion');

if (logoutButton) {
    logoutButton.addEventListener('click', async () => {
        logoutButton.disabled = true;

        try {
            await apiRequest('/auth/logout', 'POST');
            window.location.replace('login.html');

        } catch (error) {
            showMessage(error.message);
            logoutButton.disabled = false;
        }
    });
}

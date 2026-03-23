// --- Configuración de Supabase ---
// MÁS TARDE DEBERÁS REEMPLAZAR ESTOS VALORES
const SUPABASE_URL = 'https://eyxtvoacqfnmxhyivudw.supabase.co';
const SUPABASE_ANON_KEY = 'eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJpc3MiOiJzdXBhYmFzZSIsInJlZiI6ImV5eHR2b2FjcWZubXhoeWl2dWR3Iiwicm9sZSI6ImFub24iLCJpYXQiOjE3NzM3MTIyMDAsImV4cCI6MjA4OTI4ODIwMH0.0COBdRYQpXZ__mvORSPN4PsnfQw72nbL2zMP9rRZhho';

// Crear e inicializar el cliente de Supabase
const supabaseClient = window.supabase.createClient(SUPABASE_URL, SUPABASE_ANON_KEY);

// --- Elementos del DOM ---
const loginForm = document.querySelector('#login-form');
const registerForm = document.querySelector('#register-form');
const toggleLink = document.querySelector('#toggle-form');
const authMessage = document.querySelector('#auth-message');

// --- Lógica para mostrar/ocultar formularios ---
toggleLink.addEventListener('click', (e) => {
    e.preventDefault();
    if (loginForm.classList.contains('hidden')) {
        loginForm.classList.remove('hidden');
        registerForm.classList.add('hidden');
        toggleLink.textContent = '¿No tienes una cuenta? Crea una aquí.';
    } else {
        loginForm.classList.add('hidden');
        registerForm.classList.remove('hidden');
        toggleLink.textContent = '¿Ya tienes una cuenta? Inicia sesión.';
    }
    authMessage.classList.add('hidden'); // Ocultar mensajes al cambiar de form
});

// --- Funciones de Autenticación ---

// Función para mostrar mensajes
const showMessage = (message, isError = false) => {
    authMessage.textContent = message;
    authMessage.classList.remove('hidden');
    authMessage.classList.toggle('bg-red-100', isError);
    authMessage.classList.toggle('text-red-700', isError);
    authMessage.classList.toggle('bg-green-100', !isError);
    authMessage.classList.toggle('text-green-700', !isError);
};

// Registrar un nuevo usuario
registerForm.addEventListener('submit', async (e) => {
    e.preventDefault();
    const email = document.querySelector('#register-email').value;
    const password = document.querySelector('#register-password').value;

    showMessage('Creando cuenta...', false);

    const { data, error } = await supabaseClient.auth.signUp({
        email,
        password,
    });

    if (error) {
        showMessage(`Error al crear la cuenta: ${error.message}`, true);
    } else {
        // En Supabase, un email de confirmación es enviado por defecto.
        showMessage('Cuenta creada. Revisa tu email para confirmar tu cuenta antes de iniciar sesión.', false);
        registerForm.reset();
    }
});

// Iniciar sesión de un usuario existente
loginForm.addEventListener('submit', async (e) => {
    e.preventDefault();
    const email = document.querySelector('#login-email').value;
    const password = document.querySelector('#login-password').value;

    showMessage('Iniciando sesión...', false);

    const { data, error } = await supabaseClient.auth.signInWithPassword({
        email,
        password,
    });

    if (error) {
        showMessage(`Error al iniciar sesión: ${error.message}`, true);
    } else {
        // Si el login es exitoso, redirigir a la página principal de la app
        window.location.href = 'index.html';
    }
});

// --- Comprobación de sesión ---
// Si el usuario ya está logueado, llévalo a la página principal
const checkUserLoggedIn = async () => {
    const { data: { session } } = await supabaseClient.auth.getSession();
    if (session) {
        window.location.href = 'index.html';
    }
};

// Comprobar al cargar la página
checkUserLoggedIn();

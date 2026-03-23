// Buyer Clients
let clients = [];
let currentEditingClientId = null;

// Properties (Sellers - Captadas/Colaboradores)
let properties = [];
let currentEditingPropertyId = null;

// NEW: Private Sellers (for tracking)
let privateSellers = [];
let currentEditingPrivateSellerId = null;

// Collaborators
let collaborators = [];
let currentEditingCollaboratorId = null;

// Cartera
let cartera = [];
let currentEditingCarteraId = null;

let darkMode = true; 

const AGENT_INFO = {
    name: "Daniel Hernández",
    title: "Agente experto",
    role: "comercial",
    phone: "620809938",
    email: "daniel.mic2022@gmail.com",
    companyName: "INMOBASE"
};

const ALERT_CONFIG = {
    enabled: true,
    intervalHours: 1,
    urgency: 'any',
    types: {
        seguimientos:    true,
        psInactive:      true,
        clientsInactive: false,
        psNoCita:        false
    }
};
let _alertIntervalId = null;

// Admin / supervision
const ADMIN_EMAIL = AGENT_INFO.email; // El responsable de oficina
let isAdmin = false;
let currentUserEmail = null;

const XLSX_HEADERS_CLIENTS = [
    "ID Cliente", "Nombre Completo", "Teléfono", "Email", "Precio Máximo (€)", 
    "Zona(s) de Interés", "Hipoteca Aprobada", "Estado Cliente", "Nº Habitaciones Indispensables", 
    "Ascensor Preferencia", "Metros Mínimos (m²)", "Metros Máximos (m²)", "Comentarios Adicionales Cliente", "Nombre PDF Adjunto Cliente"
];
const XLSX_HEADERS_PROPERTIES = [ 
    "ID Propiedad", "Dirección/Referencia", "Precio Venta (€)", 
    "Nombre Vendedor/Agencia", "Teléfono Vendedor", "Tipo Vendedor/Origen", "Planta Inmueble",
    "Metros Cuadrados (m²)", "Nº Habitaciones", "Nº Baños", "Ascensor Propiedad", "URL Anuncio", 
    "Comentarios Propiedad", "Nombre Imagen Propiedad"
];
const XLSX_HEADERS_COLLABORATORS = [
    "ID Colaborador", "Nombre Colaborador", "Nombre Agencia", "Teléfono", "Email", "Dirección", "URL", "Comentarios", "Nombre PDF Adjunto"
];
const XLSX_HEADERS_PRIVATE_SELLERS = [
    "ID Particular Seguimiento", "Nombre Propietario", "Teléfono Propietario", "Email Propietario",
    "Dirección Inmueble", "Zona Inmueble", "Planta Inmueble",
    "Nº Habitaciones", "Metros Cuadrados (m²)", "Ascensor Inmueble",
    "URL Anuncio", "Estado Seguimiento", "Comentarios Seguimiento", "Nombre Imagen Inmueble"
];

// --- Supabase configuration ---
// You must replace these values with the ones from your Supabase project dashboard
const SUPABASE_URL = 'https://eyxtvoacqfnmxhyivudw.supabase.co';
const SUPABASE_ANON_KEY = 'eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJpc3MiOiJzdXBhYmFzZSIsInJlZiI6ImV5eHR2b2FjcWZubXhoeWl2dWR3Iiwicm9sZSI6ImFub24iLCJpYXQiOjE3NzM3MTIyMDAsImV4cCI6MjA4OTI4ODIwMH0.0COBdRYQpXZ__mvORSPN4PsnfQw72nbL2zMP9rRZhho';
const supabaseClient = window.supabase.createClient(SUPABASE_URL, SUPABASE_ANON_KEY);

// store the currently logged‑in user id for row‑level filtering
let currentUserId = null;

// Helpers to convert between snake_case (DB) and camelCase (JS)
function dbToJS(dbObj) {
    const jsObj = {};
    // Paso 1: convertir columnas snake_case → camelCase (base)
    for (const key in dbObj) {
        if (key.includes('_')) {
            const camelKey = key.replace(/_([a-z])/g, (_, letter) => letter.toUpperCase());
            jsObj[camelKey] = dbObj[key];
        }
    }
    // Paso 2: columnas ya en camelCase ganan sobre snake_case (solo si tienen valor)
    for (const key in dbObj) {
        if (!key.includes('_')) {
            if (dbObj[key] !== null && dbObj[key] !== undefined) {
                jsObj[key] = dbObj[key];
            } else if (!(key in jsObj)) {
                jsObj[key] = dbObj[key];
            }
        }
    }
    return jsObj;
}

function jsToDb(jsObj) {
    const dbObj = {};
    for (const key in jsObj) {
        // Primero colapsar secuencias de mayúsculas consecutivas (ej: URL → Url) antes de convertir
        const normalized = key.replace(/([A-Z]+)([A-Z][a-z])/g, '$1_$2')
                              .replace(/([a-z\d])([A-Z])/g, '$1_$2');
        const snakeKey = normalized.toLowerCase();
        dbObj[snakeKey] = jsObj[key];
    }
    return dbObj;
}

// redirect the user to login.html if not authenticated
async function requireAuth() {
    try {
        const response = await supabaseClient.auth.getSession();
        const session = response?.data?.session;
        if (!session) {
            window.location.href = 'login.html';
            return false;
        }
        currentUserId = session.user.id;
        currentUserEmail = session.user.email || '';
        isAdmin = (currentUserEmail.toLowerCase() === ADMIN_EMAIL.toLowerCase());
        return true;
    } catch (error) {
        console.error('Auth check failed', error);
        alert('Error al comprobar la sesión. Verifique la conexión de Supabase y vuelva a cargar.');
        return false;
    }
}

document.addEventListener('DOMContentLoaded', () => {
    (async () => {
        try {
            const currentYearEl = document.getElementById('currentYear');
            if (currentYearEl) currentYearEl.textContent = new Date().getFullYear();

            const storedDarkMode = localStorage.getItem('mercatImmoDarkMode');
            if (storedDarkMode === 'false') { darkMode = false; }
            else if (storedDarkMode === 'true') { darkMode = true; }
            applyDarkMode();

            initTabs();
            initSidebarCollapse();

            if (!supabaseClient) {
                throw new Error('Supabase client no disponible.');
            }

            const authOk = await requireAuth();
            if (!authOk) return;

            await loadClientsFromDB();
            await loadPropertiesFromDB();
            await loadCollaboratorsFromDB();
            await loadPrivateSellersFromDB();
            await loadCarteraFromDB();

            updateClientsTable();
            updatePropertiesTable();
            updateCollaboratorsTable();
            updatePrivateSellersTable();
            updateCarteraTable();
            checkWeeklySummary();
            refreshNotificationBadges();

            // Show admin nav button only if role is 'responsable'
            const adminBtn = document.getElementById('adminNavBtn');
            if (adminBtn) {
                if (AGENT_INFO.role === 'responsable') adminBtn.classList.remove('hidden');
                else adminBtn.classList.add('hidden');
            }
            // Check if we're in supervision mode
            checkSupervisionMode();
            // Sync team stats on load
            syncTeamStats();
            // Notificaciones nativas del navegador
            initBrowserNotifications();
            // Modal Agenda del día si hay seguimientos pendientes
            setTimeout(() => showAgendaModal(), 1200);

            document.getElementById('darkModeToggle').addEventListener('click', toggleDarkMode);
            const logoutBtn = document.getElementById('logout-button');
            if (logoutBtn) {
                logoutBtn.addEventListener('click', async () => {
                    await supabaseClient.auth.signOut();
                    window.location.href = 'login.html';
                });
            }

            // Client Listeners
            document.getElementById('saveClientBtn').addEventListener('click', saveClient);
            document.getElementById('newClientBtn').addEventListener('click', prepareNewClientForm);
            document.getElementById('filterStatus').addEventListener('change', updateClientsTable);
            document.getElementById('filterZone').addEventListener('input', updateClientsTable);
            document.getElementById('filterPriceMin').addEventListener('input', updateClientsTable);
            document.getElementById('filterPriceMax').addEventListener('input', updateClientsTable);
            document.getElementById('filterNumRooms').addEventListener('change', updateClientsTable);
            document.getElementById('filterElevator').addEventListener('change', updateClientsTable);
            document.getElementById('resetFiltersBtn').addEventListener('click', resetFilters);

            document.getElementById('filterStatus_c').addEventListener('change', () => renderClientsTable('_c'));
            document.getElementById('filterZone_c').addEventListener('input', () => renderClientsTable('_c'));
            document.getElementById('filterPriceMin_c').addEventListener('input', () => renderClientsTable('_c'));
            document.getElementById('filterPriceMax_c').addEventListener('input', () => renderClientsTable('_c'));
            document.getElementById('filterNumRooms_c').addEventListener('change', () => renderClientsTable('_c'));
            document.getElementById('filterElevator_c').addEventListener('change', () => renderClientsTable('_c'));
            document.getElementById('resetFiltersBtn_c').addEventListener('click', resetFilters_c);

            // Property Listeners
            document.getElementById('savePropertyBtn').addEventListener('click', saveProperty);
            document.getElementById('newPropertyBtn').addEventListener('click', prepareNewPropertyForm);
            document.getElementById('propertyImageFile').addEventListener('change', (e) => previewImage(e, 'propertyImagePreview'));

            // Private Seller Listeners
            document.getElementById('savePrivateSellerBtn').addEventListener('click', savePrivateSeller);
            document.getElementById('newPrivateSellerBtn').addEventListener('click', prepareNewPrivateSellerForm);
            document.getElementById('privateSellerPropertyImageFile').addEventListener('change', (e) => previewImage(e, 'privateSellerPropertyImagePreview'));
            document.getElementById('filterPrivateSellerStatus').addEventListener('change', updatePrivateSellersTable);
            document.getElementById('filterPrivateSellerZone').addEventListener('input', updatePrivateSellersTable);
            document.getElementById('resetPrivateSellerFiltersBtn').addEventListener('click', resetPrivateSellerFilters);
            if (document.getElementById('filterPsUrgency')) document.getElementById('filterPsUrgency').addEventListener('change', updatePrivateSellersTable);

            // Collaborator Listeners
            document.getElementById('saveCollaboratorBtn').addEventListener('click', saveCollaborator);
            document.getElementById('newCollaboratorBtn').addEventListener('click', prepareNewCollaboratorForm);

            document.getElementById('performCruceBtn').addEventListener('click', performCrossReferencing);
            document.getElementById('performCruceCarteraBtn').addEventListener('click', performCruceCartera);

            window.addEventListener('click', (event) => {
                if (event.target.classList.contains('modal')) {
                    closeModal(event.target.id);
                }
            });

            // Client Modal Buttons
            document.getElementById('exportClientPDFBtn').addEventListener('click', function() {
                exportClientDetailsToPDF(this.getAttribute('data-client-id'));
            });
            document.getElementById('editClientModalBtn').addEventListener('click', function() {
                editClient(this.getAttribute('data-client-id'));
                closeModal('clientDetailsModal');
            });
            document.getElementById('deleteClientModalBtn').addEventListener('click', function() {
                deleteClient(this.getAttribute('data-client-id'));
            });
            document.getElementById('modalClientViewPdfBtn').addEventListener('click', function() {
                handleViewPDF(this.getAttribute('data-client-id'), 'client');
            });

            // Property Modal Buttons
            document.getElementById('exportPropertyPDFBtn').addEventListener('click', function() {
                exportPropertyDetailsToPDF(this.getAttribute('data-property-id'));
            });
            document.getElementById('viewPropertyOnlineBtn').addEventListener('click', function() {
                const propertyId = this.getAttribute('data-property-id');
                const prop = properties.find(p => p.id === propertyId);
                if (prop && prop.propertyURL) {
                    let url = prop.propertyURL;
                    if (!url.startsWith('http://') && !url.startsWith('https://')) url = 'https://' + url;
                    window.open(url, '_blank');
                }
            });
            document.getElementById('editPropertyModalBtn').addEventListener('click', function() {
                editProperty(this.getAttribute('data-property-id'));
                closeModal('propertyDetailsModal');
            });
            document.getElementById('deletePropertyModalBtn').addEventListener('click', function() {
                deleteProperty(this.getAttribute('data-property-id'));
            });

            // Collaborator Modal Buttons
            document.getElementById('exportCollaboratorPDFBtn').addEventListener('click', function() {
                exportCollaboratorDetailsToPDF(this.getAttribute('data-collaborator-id'));
            });
            document.getElementById('editCollaboratorModalBtn').addEventListener('click', function() {
                editCollaborator(this.getAttribute('data-collaborator-id'));
                closeModal('collaboratorDetailsModal');
            });
            document.getElementById('deleteCollaboratorModalBtn').addEventListener('click', function() {
                deleteCollaborator(this.getAttribute('data-collaborator-id'));
            });
            document.getElementById('modalCollaboratorViewPdfBtn').addEventListener('click', function() {
                handleViewPDF(this.getAttribute('data-collaborator-id'), 'collaborator');
            });

            // Private Seller Modal Buttons
            document.getElementById('exportPrivateSellerPDFBtn').addEventListener('click', function() {
                exportPrivateSellerDetailsToPDF(this.getAttribute('data-privateseller-id'));
            });
            document.getElementById('editPrivateSellerModalBtn').addEventListener('click', function() {
                editPrivateSeller(this.getAttribute('data-privateseller-id'));
                closeModal('privateSellerDetailsModal');
            });
            document.getElementById('deletePrivateSellerModalBtn').addEventListener('click', function() {
                deletePrivateSeller(this.getAttribute('data-privateseller-id'));
            });
            document.getElementById('viewPrivateSellerPropertyOnlineBtn').addEventListener('click', function() {
                const privateSellerId = this.getAttribute('data-privateseller-id');
                const ps = privateSellers.find(p => p.id === privateSellerId);
                const _url = ps && (ps.propertyURL || ps.propertyUrl);
                if (_url) {
                    let url = _url;
                    if (!url.startsWith('http://') && !url.startsWith('https://')) url = 'https://' + url;
                    window.open(url, '_blank');
                }
            });
            document.getElementById('scheduleGCalPrivateSellerBtn').addEventListener('click', function() {
                generateGoogleCalendarLink(this.getAttribute('data-privateseller-id'));
            });

            // Private Seller Import / Export
            document.getElementById('exportPsCSVBtn').addEventListener('click', exportPrivateSellersCSV);
            document.getElementById('exportPsXLSXBtn').addEventListener('click', exportPrivateSellersXLSX);
            document.getElementById('importPsCSVTriggerBtn').addEventListener('click', () => document.getElementById('importPsCSVInput').click());
            document.getElementById('importPsCSVInput').addEventListener('change', importPrivateSellersFromCSV);
            document.getElementById('importPsXLSXTriggerBtn').addEventListener('click', () => document.getElementById('importPsXLSXInput').click());
            document.getElementById('importPsXLSXInput').addEventListener('change', importPrivateSellersFromXLSX);
            document.getElementById('importPsPasteBtn').addEventListener('click', importPrivateSellersFromPaste);

            // Cartera Import / Export
            document.getElementById('saveCarteraBtn').addEventListener('click', saveCarteraEntry);
            document.getElementById('newCarteraBtn').addEventListener('click', prepareNewCarteraForm);
            document.getElementById('filterCarteraStatus').addEventListener('change', updateCarteraTable);
            document.getElementById('filterCarteraZone').addEventListener('input', updateCarteraTable);
            document.getElementById('resetCarteraFiltersBtn').addEventListener('click', () => {
                document.getElementById('filterCarteraStatus').value = 'todos';
                document.getElementById('filterCarteraZone').value = '';
                updateCarteraTable();
            });
            document.getElementById('exportCarteraCSVBtn').addEventListener('click', exportCarteraCSV);
            document.getElementById('exportCarteraXLSXBtn').addEventListener('click', exportCarteraXLSX);
            document.getElementById('importCarteraCSVTriggerBtn').addEventListener('click', () => document.getElementById('importCarteraCSVInput').click());
            document.getElementById('importCarteraCSVInput').addEventListener('change', importCarteraFromCSV);
            document.getElementById('importCarteraXLSXTriggerBtn').addEventListener('click', () => document.getElementById('importCarteraXLSXInput').click());
            document.getElementById('importCarteraXLSXInput').addEventListener('change', importCarteraFromXLSX);
            document.getElementById('importCarteraPasteBtn').addEventListener('click', importCarteraFromPaste);
            document.getElementById('viewCarteraOnlineBtn').addEventListener('click', function() {
                const id = this.getAttribute('data-cartera-id');
                const entry = cartera.find(c => c.id === id);
                if (entry && entry.propertyUrl) {
                    let url = entry.propertyUrl;
                    if (!url.startsWith('http://') && !url.startsWith('https://')) url = 'https://' + url;
                    window.open(url, '_blank');
                }
            });
            document.getElementById('editCarteraModalBtn').addEventListener('click', function() {
                editCarteraEntry(this.getAttribute('data-cartera-id'));
                closeModal('carteraDetailsModal');
            });
            document.getElementById('deleteCarteraModalBtn').addEventListener('click', function() {
                deleteCarteraEntry(this.getAttribute('data-cartera-id'));
            });

            // Properties Import / Export
            document.getElementById('exportPropertiesCSVBtn').addEventListener('click', exportPropertiesCSV);
            document.getElementById('exportPropertiesXLSXBtn').addEventListener('click', exportPropertiesXLSX);
            document.getElementById('importPropertiesCSVTriggerBtn').addEventListener('click', () => document.getElementById('importPropertiesCSVInput').click());
            document.getElementById('importPropertiesCSVInput').addEventListener('change', importCarteraCSVToProperties);
            document.getElementById('importPropertiesXLSXTriggerBtn').addEventListener('click', () => document.getElementById('importPropertiesXLSXInput').click());
            document.getElementById('importPropertiesXLSXInput').addEventListener('change', importCarteraXLSXToProperties);
            document.getElementById('importPropertiesPasteBtn').addEventListener('click', importPropertiesFromPaste);

            // Collaborators Import / Export
            document.getElementById('exportCollaboratorsCSVBtn').addEventListener('click', exportCollaboratorsCSV);
            document.getElementById('exportCollaboratorsXLSXBtn').addEventListener('click', exportCollaboratorsXLSX);

            // Clients Import / Export
            document.getElementById('exportClientsCSVBtn').addEventListener('click', exportClientsCSV);
            document.getElementById('exportClientsXLSXBtn').addEventListener('click', exportClientsXLSX);
            document.getElementById('importClientsDemandCSVTriggerBtn').addEventListener('click', () => document.getElementById('importClientsDemandCSVInput').click());
            document.getElementById('importClientsDemandCSVInput').addEventListener('change', importClientsFromDemandCSV);
            document.getElementById('importClientsCalifCSVTriggerBtn').addEventListener('click', () => document.getElementById('importClientsCalifCSVInput').click());
            document.getElementById('importClientsCalifCSVInput').addEventListener('change', importClientsFromCalifFile);
            document.getElementById('importClientsPasteBtn').addEventListener('click', importClientsFromPaste);

            // Config Tab Buttons
            document.getElementById('exportJsonBtn').addEventListener('click', exportDBtoJSON);
            document.getElementById('importJsonTriggerBtn').addEventListener('click', () => document.getElementById('importJsonInput').click());
            document.getElementById('importJsonInput').addEventListener('change', handleJSONImport);
            document.getElementById('exportXlsxBtn').addEventListener('click', exportDBtoXLSX);
            document.getElementById('importXlsxTriggerBtn').addEventListener('click', () => document.getElementById('importXlsxInput').click());
            document.getElementById('importXlsxInput').addEventListener('change', handleXLSXImport);

            prepareNewClientForm();
            prepareNewPropertyForm();
            prepareNewCollaboratorForm();
            prepareNewPrivateSellerForm();
            prepareNewCarteraForm();

        } catch (error) {
            console.error('Error en inicialización de app:', error);
            alert('Error al inicializar la aplicación. Verifique la consola (F12) para más detalles.');
        }
    })();
});

function applyDarkMode() {
    const icon = document.getElementById('darkModeIcon');
    if (darkMode) {
        document.body.classList.add('dark');
        document.documentElement.classList.add('dark');
        if (icon) icon.innerHTML = `<svg xmlns="http://www.w3.org/2000/svg" class="h-4 w-4" viewBox="0 0 20 20" fill="currentColor"><path fill-rule="evenodd" d="M10 2a1 1 0 011 1v1a1 1 0 11-2 0V3a1 1 0 011-1zm4 8a4 4 0 11-8 0 4 4 0 018 0zm-.464 4.95l.707.707a1 1 0 001.414-1.414l-.707-.707a1 1 0 00-1.414 1.414zm2.12-10.607a1 1 0 010 1.414l-.706.707a1 1 0 11-1.414-1.414l.707-.707a1 1 0 011.414 0zM17 11a1 1 0 100-2h-1a1 1 0 100 2h1zm-7 4a1 1 0 011 1v1a1 1 0 11-2 0v-1a1 1 0 011-1zM5.05 6.464A1 1 0 106.465 5.05l-.708-.707a1 1 0 00-1.414 1.414l.707.707zm1.414 8.486l-.707.707a1 1 0 01-1.414-1.414l.707-.707a1 1 0 011.414 1.414zM4 11a1 1 0 100-2H3a1 1 0 000 2h1z" clip-rule="evenodd" /></svg>`;
    } else {
        document.body.classList.remove('dark');
        document.documentElement.classList.remove('dark');
        if (icon) icon.innerHTML = `<svg xmlns="http://www.w3.org/2000/svg" class="h-4 w-4" viewBox="0 0 20 20" fill="currentColor"><path d="M17.293 13.293A8 8 0 016.707 2.707a8.001 8.001 0 1010.586 10.586z" /></svg>`;
    }
}

function toggleDarkMode() {
    darkMode = !darkMode;
    localStorage.setItem('mercatImmoDarkMode', darkMode);
    applyDarkMode();
    updateClientsTable();
    updatePropertiesTable();
    updateCollaboratorsTable();
    updatePrivateSellersTable();
    updateCarteraTable();
}

function initTabs() {
    const tabs = document.querySelectorAll('.tab-btn[data-tab]');
    const storedTab = localStorage.getItem('mercatImmoActiveTab') || 'compradores';

    const activateTab = (tabName) => {
        tabs.forEach(t => t.classList.remove('active'));
        document.querySelectorAll('.tab-content').forEach(c => c.classList.remove('active'));

        const btn = document.querySelector(`.tab-btn[data-tab="${tabName}"]`);
        const content = document.getElementById(`${tabName}Tab`);
        if (btn) btn.classList.add('active');
        if (content) content.classList.add('active');
        localStorage.setItem('mercatImmoActiveTab', tabName);
    };

    tabs.forEach(tab => {
        tab.addEventListener('click', () => {
            activateTab(tab.dataset.tab);
            if (tab.dataset.tab === 'dashboard') renderDashboard();
            if (tab.dataset.tab === 'analytics') renderAnalytics();
            if (tab.dataset.tab === 'kanban') renderKanban();
            if (tab.dataset.tab === 'configuracion') fillConfigForm();
            if (tab.dataset.tab === 'metricas') renderUserMetrics();
            if (tab.dataset.tab === 'adminPanel') loadAndRenderAdminPanel();
        });
    });

    activateTab(storedTab);
    if (storedTab === 'dashboard') renderDashboard();
    if (storedTab === 'analytics') renderAnalytics();
    if (storedTab === 'kanban') renderKanban();
    if (storedTab === 'configuracion') fillConfigForm();
}

function setSidebarCollapsed(collapsed) {
    const sidebar = document.getElementById('sidebar');
    const header = document.getElementById('main-header');
    const main = document.getElementById('main-content');
    if (!sidebar) return;

    if (collapsed) {
        sidebar.classList.add('collapsed');
        document.body.classList.add('sidebar-collapsed');
    } else {
        sidebar.classList.remove('collapsed');
        document.body.classList.remove('sidebar-collapsed');
    }

    localStorage.setItem('mercatImmoSidebarCollapsed', collapsed ? 'true' : 'false');
}

function initSidebarCollapse() {
    const toggleBtn = document.getElementById('toggleSidebar');
    if (!toggleBtn) return;

    const stored = localStorage.getItem('mercatImmoSidebarCollapsed') === 'true';
    setSidebarCollapsed(stored);

    toggleBtn.addEventListener('click', () => {
        const sidebar = document.getElementById('sidebar');
        if (!sidebar) return;
        setSidebarCollapsed(!sidebar.classList.contains('collapsed'));
    });
}

function prepareNewClientForm() {
    document.getElementById('formTitle').textContent = 'Añadir Nuevo Cliente Comprador';
    document.getElementById('buyerClientForm').reset();
    document.getElementById('clientStatusForm').value = 'seguimiento'; 
    document.getElementById('clientElevator').value = 'indiferente';
    document.getElementById('clientNumRooms').value = '';
    currentEditingClientId = null;
    const refResult = document.getElementById('clientRefSearchResult');
    if (refResult) { refResult.classList.add('hidden'); refResult.textContent = ''; }
    const phoneWarn = document.getElementById('clientPhoneDuplicateWarning');
    if (phoneWarn) { phoneWarn.classList.add('hidden'); phoneWarn.textContent = ''; }
    const pasteArea = document.getElementById('pasteExcelArea');
    if (pasteArea) pasteArea.value = '';
    const pasteResult = document.getElementById('pasteExcelResult');
    if (pasteResult) { pasteResult.classList.add('hidden'); pasteResult.textContent = ''; }
    document.getElementById('clientName').focus();
}

// ─── Duplicado de teléfono ─────────────────────────────────────────────────
function checkClientPhoneDuplicate(phoneRaw) {
    const div = document.getElementById('clientPhoneDuplicateWarning');
    if (!div) return;
    const phone = phoneRaw.replace(/[\s\-\.\(\)]/g, '');
    if (phone.length < 7) { div.classList.add('hidden'); div.textContent = ''; return; }
    const hits = [];
    clients.forEach(c => {
        if (c.phone && c.phone.replace(/[\s\-\.\(\)]/g, '') === phone && c.id !== currentEditingClientId)
            hits.push(`Comprador: ${c.name}`);
    });
    privateSellers.forEach(ps => {
        if (ps.ownerPhone && ps.ownerPhone.replace(/[\s\-\.\(\)]/g, '') === phone)
            hits.push(`Particular: ${ps.ownerName || 'Sin nombre'}`);
    });
    collaborators.forEach(col => {
        if (col.phone && col.phone.replace(/[\s\-\.\(\)]/g, '') === phone)
            hits.push(`Colaborador: ${col.collaboratorName || 'Sin nombre'}`);
    });
    if (hits.length > 0) {
        div.classList.remove('hidden');
        div.textContent = `⚠️ Teléfono ya existe → ${hits.join(' · ')}`;
    } else {
        div.classList.add('hidden');
        div.textContent = '';
    }
}

// ─── Autorellenar comprador desde referencia de Cartera ───────────────────
function autoFillFromCarteraRef(refInput) {
    const resultDiv = document.getElementById('clientRefSearchResult');
    if (!resultDiv) return;
    const trimmed = refInput.trim();
    if (!trimmed) { resultDiv.classList.add('hidden'); resultDiv.textContent = ''; return; }
    const numMatch = trimmed.match(/\d+/);
    if (!numMatch) { resultDiv.classList.add('hidden'); return; }
    const refNum = numMatch[0];

    const found = cartera.find(c => {
        if (!c.propertyRef) return false;
        const m = c.propertyRef.match(/\d+/);
        return m && m[0] === refNum;
    });

    const style = (bg, color, border) => {
        resultDiv.style.background = bg;
        resultDiv.style.color = color;
        resultDiv.style.border = `1px solid ${border}`;
        resultDiv.classList.remove('hidden');
    };

    if (!found) {
        style('rgba(239,68,68,0.1)', '#dc2626', 'rgba(239,68,68,0.25)');
        resultDiv.textContent = `❌ No se encontró ref. ${refNum} en Cartera`;
        return;
    }

    // Autorellenar campos
    if (found.propertyZone) document.getElementById('clientZone').value = found.propertyZone;
    if (found.price) {
        const priceNum = parseFloat(String(found.price).replace(/[^\d.]/g, ''));
        if (!isNaN(priceNum)) document.getElementById('clientPriceMax').value = priceNum;
    }
    if (found.rooms) document.getElementById('clientNumRooms').value = found.rooms;
    if (found.elevator) {
        const elevMap = {
            'si': 'si', 'sin_ascensor_1': 'no_indispensable_1',
            'sin_ascensor_2': 'no_indispensable_2', 'sin_ascensor_3': 'no_indispensable_3',
            'sin_ascensor_4': 'no_indispensable_4', 'no': 'indiferente', 'indiferente': 'indiferente'
        };
        document.getElementById('clientElevator').value = elevMap[found.elevator] || 'indiferente';
    }

    const parts = [];
    if (found.propertyZone) parts.push(`Zona: ${found.propertyZone}`);
    if (found.price) parts.push(`Precio máx: ${found.price}€`);
    if (found.rooms) parts.push(`Hab: ${found.rooms}`);
    if (found.elevator && found.elevator !== 'indiferente') parts.push(`Ascensor: ${found.elevator}`);

    style('rgba(16,185,129,0.1)', '#065f46', 'rgba(16,185,129,0.25)');
    resultDiv.textContent = `✅ ${found.propertyRef}${parts.length ? ' → ' + parts.join(' · ') : ' encontrada'}`;
}

// ─── Parsear fila pegada desde Excel ──────────────────────────────────────
function parsePastedExcelRow(raw) {
    const resultDiv = document.getElementById('pasteExcelResult');
    const style = (bg, color, border) => {
        resultDiv.style.background = bg; resultDiv.style.color = color;
        resultDiv.style.border = `1px solid ${border}`; resultDiv.classList.remove('hidden');
    };

    const cols = raw.split('\t');
    if (cols.length < 5) { resultDiv.classList.add('hidden'); return; }

    const get = (i) => (cols[i] || '').trim();

    // ── Mapeo de columnas del Excel de demandas ──
    // [0]=teléfono [2]=estado [3]=fecha [4]=nombre [6]=referencia [9]=notas
    // [10]=email [15]=zona [16]=precio [21]=habitaciones [22]=baños [23]=m²
    const phone    = get(0);
    const statusRaw= get(2).toLowerCase();
    const fechaRaw = get(3);   // DD/MM/YYYY
    const name     = get(4);
    const ref      = get(6);   // COR-4117-DA
    const notes    = get(9);
    const email    = get(10);
    const zone     = get(15);
    const price    = get(16);
    const rooms    = get(21);
    const baths    = get(22);
    const sqm      = get(23);

    // Mapear estado
    const statusMap = {
        'activa': 'activo', 'activo': 'activo',
        'no activa': 'no_activo', 'no activo': 'no_activo',
        'seguimiento': 'seguimiento', 'descartada': 'descartado', 'descartado': 'descartado'
    };
    const status = statusMap[statusRaw] || 'seguimiento';

    // Convertir fecha DD/MM/YYYY → YYYY-MM-DD
    let fechaISO = '';
    const dm = fechaRaw.match(/^(\d{1,2})[\/\-](\d{1,2})[\/\-](\d{2,4})$/);
    if (dm) fechaISO = `${dm[3].length === 2 ? '20' + dm[3] : dm[3]}-${dm[2].padStart(2,'0')}-${dm[1].padStart(2,'0')}`;

    // ── Rellenar formulario ──
    const filled = [];
    const setField = (id, val) => { if (val) { const el = document.getElementById(id); if (el) { el.value = val; filled.push(id); } } };

    if (name)     { document.getElementById('clientName').value  = name;  filled.push('nombre'); }
    if (phone)    { document.getElementById('clientPhone').value = phone; filled.push('teléfono'); checkClientPhoneDuplicate(phone); }
    if (email)    setField('clientEmail', email);
    if (zone)     setField('clientZone', zone);
    if (price)    { const p = parseFloat(price.replace(/[^\d.]/g,'')); if (!isNaN(p)) { document.getElementById('clientPriceMax').value = p; filled.push('precio'); } }
    if (rooms)    setField('clientNumRooms', rooms);
    if (sqm)      setField('clientMinSqMeters', sqm);
    if (fechaISO) setField('clientFecha', fechaISO);
    if (status)   { document.getElementById('clientStatusForm').value = status; }

    // Notas/comentarios
    const commentParts = [];
    if (notes) commentParts.push(notes);
    if (baths) commentParts.push(`Baños: ${baths}`);
    if (ref)   commentParts.push(`Ref interés: ${ref}`);
    if (commentParts.length) { document.getElementById('clientComments').value = commentParts.join(' · '); }

    // ── Cruzar con Cartera si hay referencia ──
    if (ref) {
        document.getElementById('clientInterestedRef').value = ref;
        autoFillFromCarteraRef(ref);   // complementa ascensor y datos del piso
    }

    const msg = `✅ Importado: ${name || '(sin nombre)'}${phone ? ' · Tel: '+phone : ''}${price ? ' · Precio máx: '+price+'€' : ''}${rooms ? ' · '+rooms+' hab' : ''}${zone ? ' · '+zone : ''}${ref ? ' · Ref: '+ref : ''}`;
    style('rgba(16,185,129,0.1)', '#065f46', 'rgba(16,185,129,0.25)');
    resultDiv.textContent = msg;
}

async function saveClient() {
    const clientData = {
        id: currentEditingClientId || Date.now().toString() + Math.random().toString(16).slice(2),
        assigned_to: currentUserEmail,
        name: document.getElementById('clientName').value.trim(),
        phone: document.getElementById('clientPhone').value.trim(),
        email: document.getElementById('clientEmail').value.trim(),
        priceMax: parseFloat(document.getElementById('clientPriceMax').value) || 0,
        zone: document.getElementById('clientZone').value.trim(),
        mortgageApproved: document.getElementById('mortgageApproved').value,
        status: document.getElementById('clientStatusForm').value,
        comments: document.getElementById('clientComments').value.trim(),
        numRooms: document.getElementById('clientNumRooms').value.trim() || null, 
        elevator: document.getElementById('clientElevator').value,
        minSqMeters: document.getElementById('clientMinSqMeters').value ? parseInt(document.getElementById('clientMinSqMeters').value) : null,
        maxSqMeters: document.getElementById('clientMaxSqMeters').value ? parseInt(document.getElementById('clientMaxSqMeters').value) : null,
        fecha: document.getElementById('clientFecha').value || null,
        pdfData: null, 
        pdfName: null
    };

    if (!clientData.name) {
        alert(`El nombre del cliente es obligatorio. (${AGENT_INFO.companyName})`);
        return;
    }

    // upsert row into Supabase
    await upsertClientInDB(clientData);

    // reload and redraw
    await loadClientsFromDB();
    updateClientsTable();
    logActivity(currentEditingClientId ? 'update_client' : 'save_client', 'client', clientData.id);
    prepareNewClientForm();
    syncTeamStats();
    alert(`Cliente "${clientData.name}" ${currentEditingClientId ? 'actualizado' : 'guardado'} correctamente. (${AGENT_INFO.companyName})`);
    showMatchNotification('client', clientData);
}

function editClient(clientId) {
    const client = clients.find(c => c.id === clientId);
    if (client) {
        document.getElementById('formTitle').textContent = `Editando Cliente: ${client.name}`;
        document.getElementById('clientId').value = client.id; 
        document.getElementById('clientName').value = client.name;
        document.getElementById('clientPhone').value = client.phone;
        document.getElementById('clientEmail').value = client.email;
        document.getElementById('clientPriceMax').value = client.priceMax;
        document.getElementById('clientZone').value = client.zone;
        document.getElementById('mortgageApproved').value = client.mortgageApproved;
        document.getElementById('clientStatusForm').value = client.status;
        document.getElementById('clientComments').value = client.comments;
        document.getElementById('clientNumRooms').value = client.numRooms || '';
        document.getElementById('clientElevator').value = client.elevator || 'indiferente';
        document.getElementById('clientMinSqMeters').value = client.minSqMeters !== null ? client.minSqMeters : '';
        document.getElementById('clientMaxSqMeters').value = client.maxSqMeters !== null ? client.maxSqMeters : '';
        document.getElementById('clientFecha').value = client.fecha || '';
        currentEditingClientId = client.id;
        
        const formTabButton = document.querySelector('.tab-btn[data-tab="compradores"]');
        if(formTabButton) formTabButton.click();
        openFormPanel('clientFormPanel', 'toggleClientFormBtn');
        
        document.getElementById('clientName').focus();
        document.getElementById('buyerClientForm').scrollIntoView({ behavior: 'smooth', block: 'start' });
    }
}

async function deleteClient(clientId) {
    const clientIndex = clients.findIndex(c => c.id === clientId);
    if (clientIndex !== -1) {
        if (confirm(`¿Está seguro de que desea eliminar al cliente "${clients[clientIndex].name}"? (${AGENT_INFO.companyName})`)) {
            await deleteClientInDB(clientId);
            await loadClientsFromDB();
            updateClientsTable();
            if (currentEditingClientId === clientId) { 
                prepareNewClientForm();
            }
            syncTeamStats();
            alert(`Cliente eliminado. (${AGENT_INFO.companyName})`);
            closeModal('clientDetailsModal'); 
        }
    }
}

function formatCurrency(value) {
    const numValue = parseFloat(value);
    if (isNaN(numValue) || (numValue === 0 && (value !== 0 && value !== '0' && value !== null && value !== undefined)) ) return '-';
    if (numValue === 0 && (value === 0 || value === '0')) return new Intl.NumberFormat('es-ES', { style: 'currency', currency: 'EUR', minimumFractionDigits: 0 }).format(0);
    return new Intl.NumberFormat('es-ES', { style: 'currency', currency: 'EUR', minimumFractionDigits: 0 }).format(numValue);
}

function getStatusText(statusKey, type = 'general') { 
    const mortgageMap = { 'si': 'Sí', 'no': 'No', 'en_proceso': 'En Proceso', 'no_necesita': 'No Necesita' };
    const clientStatusMap = { 'activo': 'Activo', 'no_activo': 'No Activo', 'seguimiento': 'Seguimiento', 'descartado': 'Descartado', 'comprado_nosotros': 'Comprado con nosotros', 'comprado_otra': 'Comprado con otra agencia' };
    const elevatorMap = { // Client preference view
        'si': 'Sí, es indispensable', 
        'no': 'No es indispensable (OK sin él)', 
        'indiferente': 'Indiferente / No especificado', 
        'no_indispensable_1': 'No indisp. hasta 1º',
        'no_indispensable_2': 'No indisp. hasta 2º',
        'no_indispensable_3': 'No indisp. hasta 3º',
        'no_indispensable_4': 'No indisp. hasta 4º'
    };
    const propertyElevatorMap = { 
        'si': 'Sí Tiene', 
        'sin_ascensor_1': '1ª planta sin ascensor',
        'sin_ascensor_2': '2ª planta sin ascensor',
        'sin_ascensor_3': '3ª planta sin ascensor',
        'sin_ascensor_4': '4ª planta sin ascensor',
        'no': 'Sin ascensor', 
        'indiferente': 'Indiferente / No consta'
    };
    const sellerTypeMap = {'particular': 'Particular (Captación propia)', 'agencia': 'Agencia (Colaborador)'};
    const privateSellerStatusMap = {
        'sin_contactar': 'Sin contactar',
        'seguimiento': 'Contactado',
        'activo': 'Interesado',
        'disponible': 'Disponible',
        'permiten_visitas': 'Permiten visitas',
        'negociando': 'Negociando',
        'firmado': 'Firmado',
        'vendido': 'Vendido',
        'no_activo': 'No disponible',
        'descartado': 'Descartado',
        'no_disponible': 'No disponible',
        'no_contactado': 'Sin contactar'
    };
    const carteraStatusMap = {
        'no_contactado': 'No contactado',
        'seguimiento': 'Seguimiento',
        'disponible': 'Disponible',
        'publicado': 'Publicado',
        'permiten_visitas': '🏠 Permiten visitas',
        'no_disponible': 'No disponible',
        'vendido_nosotros': '✅ Vendido por nosotros',
        'vendido_otra': '🔀 Vendido por otra agencia'
    };
    
    let mapToUse;
    if (type === 'mortgage') mapToUse = mortgageMap;
    else if (type === 'clientStatus') mapToUse = clientStatusMap;
    else if (type === 'elevator') mapToUse = elevatorMap; 
    else if (type === 'propertyElevator') mapToUse = propertyElevatorMap;
    else if (type === 'sellerType') mapToUse = sellerTypeMap;
    else if (type === 'privateSellerStatus') mapToUse = privateSellerStatusMap;
    else if (type === 'carteraStatus') mapToUse = carteraStatusMap;
    else mapToUse = {};

    return mapToUse[statusKey] || (statusKey ? String(statusKey).charAt(0).toUpperCase() + String(statusKey).slice(1).replace(/_/g, ' ') : '-');
}

function getStatusColorClass(status, type = 'client') { // Added type for privateSeller differentiation if needed
    const isDark = document.body.classList.contains('dark');
    // For now, client and privateSeller use similar color logic. Can be differentiated if needed.
    switch (status) {
        case 'activo':
        case 'disponible':  return isDark ? 'bg-green-600 text-green-100' : 'bg-green-100 text-green-700';
        case 'no_activo':
        case 'no_disponible': return isDark ? 'bg-red-600 text-red-100' : 'bg-red-100 text-red-700';
        case 'seguimiento': return isDark ? 'bg-yellow-500 text-yellow-100' : 'bg-yellow-100 text-yellow-700';
        case 'descartado': return isDark ? 'bg-gray-500 text-gray-200' : 'bg-gray-200 text-gray-700';
        case 'comprado_nosotros': return isDark ? 'bg-purple-600 text-purple-100' : 'bg-purple-100 text-purple-700';
        case 'comprado_otra': return isDark ? 'bg-orange-600 text-orange-100' : 'bg-orange-100 text-orange-700';
        case 'publicado':   return isDark ? 'bg-blue-600 text-blue-100' : 'bg-blue-100 text-blue-700';
        case 'no_contactado': return isDark ? 'bg-gray-500 text-gray-200' : 'bg-gray-200 text-gray-600';
        default: return isDark ? 'bg-gray-400 text-gray-100' : 'bg-gray-100 text-gray-600';
    }
}

// ─── INLINE EDITING HELPERS ────────────────────────────────────────────────
async function _inlineEditCommit(entity, field, newVal, saveFn, refreshFn) {
    const old = entity[field];
    if (newVal === old) return;
    if (newVal === null && (old === null || old === undefined || old === '')) return;
    entity[field] = newVal;
    try { await saveFn(entity); } catch(e) { entity[field] = old; console.error('Inline save error', e); }
    refreshFn();
}

function _buildInlineEl(def) {
    let el;
    if (def.type === 'select') {
        el = document.createElement('select');
        el.className = 'inline-edit-input';
        def.options.forEach(([v,l]) => {
            const o = document.createElement('option');
            o.value = v; o.textContent = l;
            if (v === String(def.val !== null && def.val !== undefined ? def.val : '')) o.selected = true;
            el.appendChild(o);
        });
    } else if (def.type === 'date') {
        // date picker: safe from password manager since it's type=date
        el = document.createElement('input');
        el.type = 'date';
        el.className = 'inline-edit-input';
        el.value = def.val || '';
        el.setAttribute('autocomplete', 'off');
    } else {
        // text / number: use contenteditable to bypass ALL browser autofill/password managers
        el = document.createElement('div');
        el.contentEditable = 'true';
        el.className = 'inline-edit-input inline-edit-ce';
        el.dataset.ceType = def.type; // 'text' | 'number'
        el.innerText = def.val !== null && def.val !== undefined ? String(def.val) : '';
    }
    return el;
}

function _attachInline(td, el, def, commitFn) {
    const originalHTML = td.innerHTML;
    td.innerHTML = '';
    td.appendChild(el);
    el.focus();
    // For contenteditable: select all text
    if (el.contentEditable === 'true') {
        const range = document.createRange();
        range.selectNodeContents(el);
        const sel = window.getSelection(); sel.removeAllRanges(); sel.addRange(range);
    }
    let committed = false;
    const commit = () => {
        if (committed) return; committed = true;
        let val;
        if (el.tagName === 'SELECT') {
            val = el.value;
        } else if (el.tagName === 'INPUT') {
            val = el.value || null;
        } else {
            // contenteditable div
            val = el.innerText.trim();
            if (el.dataset.ceType === 'number') {
                const f = parseFloat(val); val = isNaN(f) ? null : f;
            } else {
                val = val || null;
            }
        }
        td.innerHTML = originalHTML;
        commitFn(val);
    };
    el.addEventListener('blur', commit);
    el.addEventListener('keydown', e => {
        if (e.key === 'Enter') { e.preventDefault(); el.blur(); }
        if (e.key === 'Escape') {
            committed = true;
            el.removeEventListener('blur', commit);
            td.innerHTML = originalHTML;
        }
    });
}

function inlineEditPS(td, psId, field, ev) {
    if (ev && (ev.target.closest('a') || ev.target.closest('input') || ev.target.closest('select') || ev.target.closest('[contenteditable]'))) return;
    if (td.querySelector('input,select,[contenteditable]')) return;
    const ps = privateSellers.find(p => p.id === psId);
    if (!ps) return;
    const defs = {
        ownerName:        { type:'text',   val: ps.ownerName    || '' },
        ownerPhone:       { type:'text',   val: ps.ownerPhone   || '' },
        propertyAddress:  { type:'text',   val: ps.propertyAddress || '' },
        propertyZone:     { type:'text',   val: ps.propertyZone || '' },
        propertyRooms:    { type:'number', val: ps.propertyRooms !== undefined && ps.propertyRooms !== null ? ps.propertyRooms : '' },
        propertySqMeters: { type:'number', val: ps.propertySqMeters || '' },
        askingPrice:      { type:'number', val: ps.askingPrice  || '' },
        lastContact:      { type:'date',   val: ps.lastContact  || '' },
        nextContact:      { type:'date',   val: ps.nextContact  || '' },
        propertyURL:      { type:'text',   val: (ps.propertyURL || ps.propertyUrl) || '' },
        propertyElevator: { type:'select', val: ps.propertyElevator || 'indiferente',
            options: [
                ['si','Sí Tiene'],
                ['sin_ascensor_1','1ª planta sin ascensor'],
                ['sin_ascensor_2','2ª planta sin ascensor'],
                ['sin_ascensor_3','3ª planta sin ascensor'],
                ['sin_ascensor_4','4ª planta sin ascensor'],
                ['no','Sin ascensor'],
                ['indiferente','Indiferente']
            ] },
        status: { type:'select', val: ps.status || 'sin_contactar',
            options: [
                ['sin_contactar','Sin contactar'],['seguimiento','Contactado'],['activo','Interesado'],
                ['disponible','Disponible'],['permiten_visitas','Permiten visitas'],
                ['negociando','Negociando'],['firmado','Firmado'],['vendido','Vendido'],
                ['no_activo','No disponible'],['descartado','Descartado']
            ]},
    };
    const def = defs[field];
    if (!def) return;
    _attachInline(td, _buildInlineEl(def), def, async (val) => {
        // Auto-fecha cuando cambia de estado a uno que implica contacto activo
        if (field === 'status') {
            const _autoDateStatuses = ['seguimiento','activo','permiten_visitas','negociando'];
            const _daysMap = { 'sin_contactar':2,'seguimiento':5,'activo':3,'permiten_visitas':2,'negociando':1,'firmado':7,'vendido':30 };
            ps.status = val;
            if (_autoDateStatuses.includes(val)) {
                const today = new Date().toISOString().split('T')[0];
                ps.lastContact = today;
                const nextDate = new Date();
                nextDate.setDate(nextDate.getDate() + (_daysMap[val] ?? 7));
                ps.nextContact = nextDate.toISOString().split('T')[0];
                showToast(`📅 Contacto hoy · Próx. seguimiento: ${ps.nextContact}`);
            }
            await upsertPrivateSellerInDB(ps);
            updatePrivateSellersTable(); refreshNotificationBadges();
        } else {
            await _inlineEditCommit(ps, field, val, upsertPrivateSellerInDB, () => {
                updatePrivateSellersTable(); refreshNotificationBadges();
            });
        }
    });
}

function inlineEditClient(td, clientId, field, ev) {
    if (ev && (ev.target.closest('a') || ev.target.closest('input') || ev.target.closest('select') || ev.target.closest('[contenteditable]'))) return;
    if (td.querySelector('input,select,[contenteditable]')) return;
    const c = clients.find(x => x.id === clientId);
    if (!c) return;
    const defs = {
        name:         { type:'text',   val: c.name   || '' },
        phone:        { type:'text',   val: c.phone  || '' },
        email:        { type:'text',   val: c.email  || '' },
        priceMax:     { type:'number', val: c.priceMax     !== null && c.priceMax     !== undefined ? c.priceMax     : '' },
        zone:         { type:'text',   val: c.zone   || '' },
        numRooms:     { type:'text',   val: c.numRooms || '' },
        minSqMeters:  { type:'number', val: c.minSqMeters !== null && c.minSqMeters !== undefined ? c.minSqMeters : '' },
        maxSqMeters:  { type:'number', val: c.maxSqMeters !== null && c.maxSqMeters !== undefined ? c.maxSqMeters : '' },
        fecha:        { type:'date',   val: c.fecha  || '' },
        mortgageApproved: { type:'select', val: c.mortgageApproved || 'no',
            options:[['si','Sí'],['no','No'],['en_proceso','En Proceso'],['no_necesita','No Necesita']] },
        status: { type:'select', val: c.status || 'activo',
            options:[['activo','Activo'],['no_activo','No Activo'],['seguimiento','Seguimiento'],['descartado','Descartado'],['comprado_nosotros','Comprado con nosotros'],['comprado_otra','Comprado con otra agencia']] },
        elevator: { type:'select', val: c.elevator || 'indiferente',
            options:[
                ['si','Sí, indispensable'],['no','No indispensable'],['indiferente','Indiferente'],
                ['no_indispensable_1','No indisp. hasta 1º'],['no_indispensable_2','No indisp. hasta 2º'],
                ['no_indispensable_3','No indisp. hasta 3º'],['no_indispensable_4','No indisp. hasta 4º'],
            ]},
    };
    const def = defs[field];
    if (!def) return;
    _attachInline(td, _buildInlineEl(def), def, async (val) => {
        await _inlineEditCommit(c, field, val, upsertClientInDB, () => {
            updateClientsTable(); refreshNotificationBadges();
        });
    });
}

function inlineEditCartera(td, entryId, field, ev) {
    if (ev && (ev.target.closest('a') || ev.target.closest('input') || ev.target.closest('select') || ev.target.closest('[contenteditable]') || ev.target.closest('button'))) return;
    if (td.querySelector('input,select,[contenteditable]')) return;
    const entry = cartera.find(x => x.id === entryId);
    if (!entry) return;
    const defs = {
        ownerName:    { type:'text',   val: entry.ownerName    || '' },
        ownerPhone:   { type:'text',   val: entry.ownerPhone   || '' },
        propertyRef:  { type:'text',   val: entry.propertyRef  || '' },
        propertyZone: { type:'text',   val: entry.propertyZone || '' },
        price:        { type:'text',   val: entry.price        || '' },
        comments:     { type:'text',   val: entry.comments     || '' },
        fecha:        { type:'date',   val: entry.fecha        || '' },
        status: { type:'select', val: entry.status || 'no_contactado',
            options: [
                ['no_contactado','No contactado'],['seguimiento','Seguimiento'],
                ['disponible','Disponible'],['publicado','Publicado'],
                ['permiten_visitas','🏠 Permiten visitas'],['no_disponible','No disponible'],
                ['vendido_nosotros','✅ Vendido por nosotros'],['vendido_otra','🔀 Vendido por otra agencia'],
            ]},
    };
    const def = defs[field];
    if (!def) return;
    _attachInline(td, _buildInlineEl(def), def, async (val) => {
        await _inlineEditCommit(entry, field, val, upsertCarteraInDB, () => {
            updateCarteraTable();
        });
    });
}
// ─────────────────────────────────────────────────────────────────────────────

function renderClientsTable(suffix) {
    const s = suffix || '';
    const tbody = document.querySelector(`#clientsTable${s} tbody`);
    const noDataMsg = document.getElementById(`noDataMessage${s}`);
    if (!tbody || !noDataMsg) return;
    tbody.innerHTML = '';

    const statusFilter = document.getElementById(`filterStatus${s}`).value;
    const zoneFilter = document.getElementById(`filterZone${s}`).value.toLowerCase();
    const priceMinFilter = parseFloat(document.getElementById(`filterPriceMin${s}`).value) || 0;
    const priceMaxFilter = parseFloat(document.getElementById(`filterPriceMax${s}`).value) || Infinity;
    const numRoomsFilter = document.getElementById(`filterNumRooms${s}`).value;
    const elevatorFilter = document.getElementById(`filterElevator${s}`).value;

    const filteredClients = clients.filter(client => {
        const statusMatch = statusFilter === 'todos' || client.status === statusFilter;
        const zoneMatch = !zoneFilter || (client.zone && client.zone.toLowerCase().includes(zoneFilter));
        const priceMatch = (client.priceMax >= priceMinFilter) && (client.priceMax <= priceMaxFilter);
        
        let clientRoomsText = String(client.numRooms || '').toLowerCase();
        let numRoomsMatch = numRoomsFilter === 'todos';
        if (!numRoomsMatch && client.numRooms !== null) {
            if (numRoomsFilter === '5') { 
                const firstNum = parseInt(clientRoomsText.match(/\d+/)?.[0]); 
                if (!isNaN(firstNum) && firstNum >= 5) numRoomsMatch = true;
            } else if (numRoomsFilter === '0' && (clientRoomsText === '0' || clientRoomsText.includes('estudio'))) {
                 numRoomsMatch = true;
            } else if (clientRoomsText.includes(numRoomsFilter) || clientRoomsText.split(/\s*o\s*|\s*-\s*|\s*,\s*/).includes(numRoomsFilter)){ 
                numRoomsMatch = true;
            }
        }
        
        let elevatorMatch = elevatorFilter === 'todos' || client.elevator === elevatorFilter;
         if (elevatorFilter === 'no' && (client.elevator === 'no' || (client.elevator && client.elevator.startsWith('no_indispensable')))) {
            elevatorMatch = true; 
         }
        return statusMatch && zoneMatch && priceMatch && numRoomsMatch && elevatorMatch;
    });

    if (filteredClients.length === 0) {
        noDataMsg.style.display = 'block';
    } else {
        noDataMsg.style.display = 'none';
        filteredClients.forEach(client => {
            const row = tbody.insertRow();
            row.innerHTML = `
                <td class="editable-cell" onclick="inlineEditClient(this,'${client.id}','name',event)">${client.name}${_clientOverdueBadge(client)}</td>
                <td class="editable-cell" onclick="inlineEditClient(this,'${client.id}','phone',event)">${client.phone || '-'}</td>
                <td class="editable-cell" onclick="inlineEditClient(this,'${client.id}','email',event)">${client.email || '-'}</td>
                <td class="editable-cell" onclick="inlineEditClient(this,'${client.id}','priceMax',event)">${formatCurrency(client.priceMax)}</td>
                <td class="editable-cell" onclick="inlineEditClient(this,'${client.id}','zone',event)">${client.zone || '-'}</td>
                <td class="editable-cell" onclick="inlineEditClient(this,'${client.id}','mortgageApproved',event)">${getStatusText(client.mortgageApproved, 'mortgage')}</td>
                <td class="editable-cell" onclick="inlineEditClient(this,'${client.id}','status',event)"><span class="px-2 py-1 rounded-full text-xs font-semibold ${getStatusColorClass(client.status)}">${getStatusText(client.status, 'clientStatus')}</span></td>
                <td class="editable-cell" onclick="inlineEditClient(this,'${client.id}','numRooms',event)">${client.numRooms || '-'}</td>
                <td class="editable-cell" onclick="inlineEditClient(this,'${client.id}','elevator',event)">${getStatusText(client.elevator, 'elevator')}</td>
                <td class="editable-cell" onclick="inlineEditClient(this,'${client.id}','minSqMeters',event)">${client.minSqMeters !== null ? client.minSqMeters + ' m²' : '-'}</td>
                <td class="editable-cell" onclick="inlineEditClient(this,'${client.id}','maxSqMeters',event)">${client.maxSqMeters !== null ? client.maxSqMeters + ' m²' : '-'}</td>
                <td class="editable-cell" onclick="inlineEditClient(this,'${client.id}','fecha',event)">${client.fecha || '-'}</td>
                <td>
                    <button data-action="attach-pdf" data-type="client" data-id="${client.id}" class="text-green-500 hover:text-green-700 dark:text-green-400 dark:hover:text-green-300 p-1" title="Adjuntar PDF (Cliente)">
                        <svg xmlns="http://www.w3.org/2000/svg" class="h-5 w-5" viewBox="0 0 20 20" fill="currentColor"><path fill-rule="evenodd" d="M3 17a1 1 0 011-1h12a1 1 0 110 2H4a1 1 0 01-1-1zM6 10a1 1 0 011-1h6a1 1 0 110 2H7a1 1 0 01-1-1zm1 4a1 1 0 100 2h4a1 1 0 100-2H7zM3 3a1 1 0 000 2h14a1 1 0 100-2H3zm2 4a1 1 0 011-1h2a1 1 0 110 2H6a1 1 0 01-1-1z" clip-rule="evenodd" /></svg>
                    </button>
                    ${client.pdfData ? `
                    <button data-action="view-pdf" data-type="client" data-id="${client.id}" class="text-beige-300 hover:text-beige-100 dark:text-beige-100 dark:hover:text-beige-100 ml-1 p-1" title="Ver ${client.pdfName || 'PDF Cliente'}">
                        <svg xmlns="http://www.w3.org/2000/svg" class="h-5 w-5" viewBox="0 0 20 20" fill="currentColor"><path fill-rule="evenodd" d="M4 4a2 2 0 012-2h4.586A2 2 0 0112 2.586L15.414 6A2 2 0 0116 7.414V16a2 2 0 01-2 2H6a2 2 0 01-2-2V4zm2 6a1 1 0 011-1h6a1 1 0 110 2H7a1 1 0 01-1-1zm1 3a1 1 0 100 2h6a1 1 0 100-2H7z" clip-rule="evenodd" /></svg>
                    </button>` : ''}
                </td>
                <td>
                    <div class="flex space-x-1 items-center">
                        <button data-action="view" data-id="${client.id}" data-type="client" class="text-beige-300 hover:text-beige-100 p-1" title="Ver Detalles"><svg class="w-5 h-5" fill="none" stroke="currentColor" viewBox="0 0 24 24" xmlns="http://www.w3.org/2000/svg"><path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M15 12a3 3 0 11-6 0 3 3 0 016 0z"></path><path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M2.458 12C3.732 7.943 7.523 5 12 5c4.478 0 8.268 2.943 9.542 7-1.274 4.057-5.064 7-9.542 7-4.477 0-8.268-2.943-9.542-7z"></path></svg></button>
                        <button data-action="edit" data-id="${client.id}" data-type="client" class="text-yellow-600 hover:text-yellow-800 p-1" title="Editar Cliente"><svg class="w-5 h-5" fill="none" stroke="currentColor" viewBox="0 0 24 24" xmlns="http://www.w3.org/2000/svg"><path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M11 5H6a2 2 0 00-2 2v11a2 2 0 002 2h11a2 2 0 002-2v-5m-1.414-9.414a2 2 0 112.828 2.828L11.828 15H9v-2.828l8.586-8.586z"></path></svg></button>
                        <button data-action="delete" data-id="${client.id}" data-type="client" class="text-red-600 hover:text-red-800 p-1" title="Eliminar Cliente"><svg class="w-5 h-5" fill="none" stroke="currentColor" viewBox="0 0 24 24" xmlns="http://www.w3.org/2000/svg"><path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M19 7l-.867 12.142A2 2 0 0116.138 21H7.862a2 2 0 01-1.995-1.858L5 7m5 4v6m4-6v6m1-10V4a1 1 0 00-1-1h-4a1 1 0 00-1 1v3M4 7h16"></path></svg></button>
                        ${client.phone ? `<button data-action="whatsapp" data-id="${client.id}" data-type="client" class="btn-whatsapp p-1" title="Enviar WhatsApp"><svg xmlns="http://www.w3.org/2000/svg" class="h-4 w-4" viewBox="0 0 24 24" fill="currentColor"><path d="M.057 24l1.687-6.163c-1.041-1.804-1.588-3.849-1.587-5.946.003-6.556 5.338-11.891 11.893-11.891 3.181.001 6.167 1.24 8.413 3.488 2.245 2.248 3.481 5.236 3.48 8.414-.003 6.557-5.338 11.892-11.893 11.892-1.99-.001-3.951-.5-5.688-1.448l-6.305 1.654zm6.597-3.807c1.676.995 3.276 1.591 5.392 1.592 5.448 0 9.886-4.434 9.889-9.885.002-5.462-4.415-9.89-9.881-9.892-5.452 0-9.887 4.434-9.889 9.884-.001 2.225.651 3.891 1.746 5.634l-.999 3.648 3.742-.981zm11.387-5.464c-.074-.124-.272-.198-.57-.347-.297-.149-1.758-.868-2.031-.967-.272-.099-.47-.149-.669.149-.198.297-.768.967-.941 1.165-.173.198-.347.223-.644.074-.297-.149-1.255-.462-2.39-1.475-.883-.788-1.48-1.761-1.653-2.059-.173-.297-.018-.458.13-.606.134-.133.297-.347.446-.521.151-.172.2-.296.3-.495.099-.198.05-.372-.025-.521-.075-.148-.669-1.611-.916-2.206-.242-.579-.487-.501-.669-.51l-.57-.01c-.198 0-.47.074-.742.372-.272.297-1.04 1.016-1.04 2.479 0 1.462 1.065 2.875 1.213 3.074.149.198 2.096 3.2 5.076 4.487.709.306 1.262.489 1.694.626.712.226 1.36.194 1.872.118.571-.085 1.758-.719 2.006-1.413.248-.695.248-1.29.173-1.414z"/></svg></button>` : ''}
                    </div>
                </td>
            `;
        });
    }
    addTableActionListeners(`clientsTable${s}`, 'client');
}

function updateClientsTable() {
    renderClientsTable('');
    renderClientsTable('_c');
    refreshNotificationBadges();
}

function addTableActionListeners(tableId, defaultItemType) { 
    document.querySelectorAll(`#${tableId} [data-action]`).forEach(button => {
        const newButton = button.cloneNode(true); 
        button.parentNode.replaceChild(newButton, button);

        newButton.addEventListener('click', function() {
            const action = this.dataset.action;
            const id = this.dataset.id;
            const type = this.dataset.type || defaultItemType; 

            if (type === 'client') {
                if (action === 'view') showClientDetailsModal(id);
                else if (action === 'edit') editClient(id);
                else if (action === 'delete') deleteClient(id);
                else if (action === 'attach-pdf') handleAttachPDF(id, 'client');
                else if (action === 'view-pdf') handleViewPDF(id, 'client');
                else if (action === 'whatsapp') { logActivity('whatsapp', 'client', id); openWhatsAppModal('client', id); }
            } else if (type === 'property') {
                if (action === 'view') showPropertyDetailsModal(id);
                else if (action === 'edit') editProperty(id);
                else if (action === 'delete') deleteProperty(id);
            } else if (type === 'collaborator') {
                if (action === 'view') showCollaboratorDetailsModal(id);
                else if (action === 'edit') editCollaborator(id);
                else if (action === 'delete') deleteCollaborator(id);
                else if (action === 'attach-pdf') handleAttachPDF(id, 'collaborator');
                else if (action === 'view-pdf') handleViewPDF(id, 'collaborator');
            } else if (type === 'privateSeller') {
                if (action === 'view') showPrivateSellerDetailsModal(id);
                else if (action === 'edit') editPrivateSeller(id);
                else if (action === 'delete') deletePrivateSeller(id);
                else if (action === 'whatsapp') { logActivity('whatsapp', 'private_seller', id); openWhatsAppModal('privateSeller', id); }
                else if (action === 'schedule-gcal') generateGoogleCalendarLink(id);
            }
        });
    });
}

function resetFilters() {
    document.getElementById('filterStatus').value = 'todos';
    document.getElementById('filterZone').value = '';
    document.getElementById('filterPriceMin').value = '';
    document.getElementById('filterPriceMax').value = '';
    document.getElementById('filterNumRooms').value = 'todos';
    document.getElementById('filterElevator').value = 'todos';
    updateClientsTable();
}

function resetFilters_c() {
    document.getElementById('filterStatus_c').value = 'todos';
    document.getElementById('filterZone_c').value = '';
    document.getElementById('filterPriceMin_c').value = '';
    document.getElementById('filterPriceMax_c').value = '';
    document.getElementById('filterNumRooms_c').value = 'todos';
    document.getElementById('filterElevator_c').value = 'todos';
    renderClientsTable('_c');
}

function showClientDetailsModal(clientId) {
    const client = clients.find(c => c.id === clientId);
    if (client) {
        document.getElementById('modalClientName').textContent = client.name;
        document.getElementById('modalClientPhone').textContent = client.phone || '-';
        document.getElementById('modalClientEmail').textContent = client.email || '-';
        document.getElementById('modalClientPriceMax').textContent = formatCurrency(client.priceMax);
        document.getElementById('modalClientZone').textContent = client.zone || '-';
        document.getElementById('modalMortgageApproved').textContent = getStatusText(client.mortgageApproved, 'mortgage');
        document.getElementById('modalClientStatus').textContent = getStatusText(client.status, 'clientStatus');
        document.getElementById('modalClientComments').textContent = client.comments || '-';
        document.getElementById('modalClientNumRooms').textContent = client.numRooms || '-';
        document.getElementById('modalClientElevator').textContent = getStatusText(client.elevator, 'elevator');
        document.getElementById('modalClientMinSqMeters').textContent = client.minSqMeters !== null ? client.minSqMeters : '-';
        document.getElementById('modalClientMinSqMetersUnit').textContent = client.minSqMeters !== null ? ' m²' : '';
        document.getElementById('modalClientMaxSqMeters').textContent = client.maxSqMeters !== null ? client.maxSqMeters : '-';
        document.getElementById('modalClientMaxSqMetersUnit').textContent = client.maxSqMeters !== null ? ' m²' : '';

        document.getElementById('exportClientPDFBtn').setAttribute('data-client-id', client.id);
        document.getElementById('editClientModalBtn').setAttribute('data-client-id', client.id);
        document.getElementById('deleteClientModalBtn').setAttribute('data-client-id', client.id);
        
        const modalPdfSection = document.getElementById('modalClientPdfSection');
        const modalViewPdfBtn = document.getElementById('modalClientViewPdfBtn');
        if (client.pdfData) {
            modalViewPdfBtn.setAttribute('data-client-id', client.id);
            modalViewPdfBtn.textContent = `Ver ${client.pdfName || 'PDF Adjunto (Cliente)'}`;
            modalPdfSection.classList.remove('hidden');
        } else {
            modalPdfSection.classList.add('hidden');
        }
        document.getElementById('clientDetailsModal').style.display = 'block';
    }
}

function closeModal(modalId) {
    const modal = document.getElementById(modalId);
    if (modal) {
        modal.style.display = 'none';
    }
}

function toggleFormPanel(panelId, btnId) {
    const panel = document.getElementById(panelId);
    const btn   = document.getElementById(btnId);
    if (!panel || !btn) return;
    const isOpen = panel.classList.contains('open');
    if (isOpen) {
        panel.classList.remove('open');
        btn.classList.remove('open');
    } else {
        panel.classList.add('open');
        btn.classList.add('open');
        setTimeout(() => btn.scrollIntoView({ behavior: 'smooth', block: 'start' }), 50);
    }
}

function openFormPanel(panelId, btnId) {
    const panel = document.getElementById(panelId);
    const btn   = document.getElementById(btnId);
    if (!panel || !btn) return;
    panel.classList.add('open');
    btn.classList.add('open');
    setTimeout(() => panel.scrollIntoView({ behavior: 'smooth', block: 'start' }), 80);
}

function handleAttachPDF(itemId, itemType) { 
    const itemArray = itemType === 'client' ? clients : (itemType === 'collaborator' ? collaborators : []);
    const item = itemArray.find(i => i.id === itemId);
    if (!item) return;

    const fileInput = document.createElement('input');
    fileInput.type = 'file';
    fileInput.accept = '.pdf';
    fileInput.onchange = (e) => {
        const file = e.target.files[0];
        if (file) {
            if (file.size > 5 * 1024 * 1024) { 
                alert(`El archivo es demasiado grande. El límite es 5MB. (${AGENT_INFO.companyName})`);
                return;
            }
            const reader = new FileReader();
            reader.onload = (event) => {
                item.pdfData = event.target.result; 
                item.pdfName = file.name;
                
                let itemNameForAlert = '';
                if (itemType === 'client') {
                    saveClientsToLocalStorage();
                    updateClientsTable(); 
                    itemNameForAlert = item.name;
                } else if (itemType === 'collaborator') {
                    saveCollaboratorsToLocalStorage();
                    updateCollaboratorsTable();
                    itemNameForAlert = item.collaboratorName;
                }
                alert(`PDF "${file.name}" adjuntado para ${itemNameForAlert}. (${AGENT_INFO.companyName})`);
            };
            reader.onerror = () => { alert(`Error al leer el archivo. (${AGENT_INFO.companyName})`); };
            reader.readAsDataURL(file);
        }
    };
    fileInput.click();
}

function handleViewPDF(itemId, itemType) {
    const itemArray = itemType === 'client' ? clients : (itemType === 'collaborator' ? collaborators : []);
    const item = itemArray.find(i => i.id === itemId);
    
    let itemTypeName = itemType === 'client' ? 'cliente' : (itemType === 'collaborator' ? 'colaborador' : 'elemento');

    if (!item || !item.pdfData) {
        alert(`No hay PDF adjunto para este ${itemTypeName}. (${AGENT_INFO.companyName})`);
        return;
    }
    try {
        const newTab = window.open();
        if (newTab) {
            newTab.document.write(`<iframe width='100%' height='100%' src='${item.pdfData}' title='${item.pdfName || "Documento PDF"}'></iframe>`);
            newTab.document.title = item.pdfName || "Documento PDF";
        } else {
             alert(`No se pudo abrir el PDF. Revisa si tu navegador bloqueó la ventana emergente. (${AGENT_INFO.companyName})`);
        }
    } catch (error) {
         alert(`Error al intentar abrir el PDF: ${error.message} (${AGENT_INFO.companyName})`);
    }
}

function saveClientsToLocalStorage() {
    try {
        localStorage.setItem('mercatImmoClientsDB', JSON.stringify(clients)); // Updated key
    } catch (e) {
        alert(`Error al guardar clientes: ${(e.name === 'QuotaExceededError' ? "Límite de almacenamiento excedido." : e.message)} (${AGENT_INFO.companyName})`);
    }
}
function loadClientsFromLocalStorage() {
    const savedClients = localStorage.getItem('mercatImmoClientsDB'); // Updated key
    if (savedClients) {
        try {
            clients = JSON.parse(savedClients);
            clients.forEach(c => { 
                c.id = c.id || Date.now().toString() + Math.random();
                c.name = c.name || '';
                c.priceMax = parseFloat(c.priceMax) || 0;
                c.contribution = parseFloat(c.contribution) || 0;
                c.status = c.status || 'seguimiento';
                c.numRooms = c.numRooms !== undefined ? String(c.numRooms) : null;
                c.elevator = c.elevator || 'indiferente';
                c.minSqMeters = c.minSqMeters !== undefined && c.minSqMeters !== null ? parseInt(c.minSqMeters) : null;
                c.maxSqMeters = c.maxSqMeters !== undefined && c.maxSqMeters !== null ? parseInt(c.maxSqMeters) : null;
                c.pdfData = c.pdfData || null;
                c.pdfName = c.pdfName || null;
            });
        } catch (error) {
            console.error("Error loading clients from localStorage:", error);
            clients = [];
        }
    }
}

// ---------- Supabase helpers ----------
// The following helpers encapsulate basic CRUD operations for each table.
// You can keep the localStorage functions for offline debugging but they are
// not used once you migrate to the database.

// Modelo compartido: todos los comerciales ven la base de datos conjunta.
// assigned_to se conserva en cada registro para estadísticas del supervisor.
function _assignedToFilter(query) {
    return query; // sin filtro — base de datos compartida
}

async function loadClientsFromDB() {
    const { data, error } = await _assignedToFilter(
        supabaseClient.from('clients').select('*')
    );
    if (error) {
        console.error('Loading clients from Supabase error', error);
        clients = [];
    } else {
        clients = (data || []).map(dbToJS);
    }
}

// ── safeUpsert ──────────────────────────────────────────────────────────────
// Detecta automáticamente columnas inexistentes en Supabase (schema cache error)
// y las elimina del objeto antes de reintentar, para que el guardado nunca falle
// por un campo que no tiene columna en la tabla.
async function safeUpsert(table, obj, onConflict = 'id') {
    const data = { ...obj };
    for (let attempt = 0; attempt < 30; attempt++) {
        const { error } = await supabaseClient.from(table).upsert(data, { onConflict });
        if (!error) return null;
        const match = error.message.match(/Could not find the '([^']+)' column/);
        if (match) {
            console.warn(`safeUpsert [${table}]: descartando columna desconocida "${match[1]}" y reintentando.`);
            delete data[match[1]];
            continue;
        }
        return error; // Error distinto (red, permisos…) — no reintentar
    }
    return null;
}
// ────────────────────────────────────────────────────────────────────────────

// ── logActivity ──────────────────────────────────────────────────────────────
// Registra interacciones del comercial en activity_log (fire & forget)
function logActivity(action, entityType, entityId = null) {
    if (!currentUserId) return;
    supabaseClient.from('activity_log').insert({
        user_id: currentUserId,
        user_email: currentUserEmail || '',
        action,
        entity_type: entityType,
        entity_id: entityId ? String(entityId) : null
    }).then(({ error }) => {
        if (error) console.debug('logActivity silenced:', error.message);
    });
}
// ────────────────────────────────────────────────────────────────────────────

async function upsertClientInDB(client) {
    const dbClient = { ...client };
    delete dbClient.pdfData;
    delete dbClient.pdfName;
    const error = await safeUpsert('clients', dbClient);
    if (error) {
        console.error('Upsert client error', error);
        alert(`Error al guardar cliente en Supabase:\n${error.message}`);
    }
}

async function deleteClientInDB(clientId) {
    const { error } = await supabaseClient
        .from('clients')
        .delete()
        .eq('id', clientId);
    if (error) console.error('Delete client error', error);
}

async function loadPropertiesFromDB() {
    const { data, error } = await _assignedToFilter(
        supabaseClient.from('properties').select('*')
    );
    if (error) {
        console.error('Loading properties error', error);
        properties = [];
    } else {
        properties = (data || []).map(dbToJS);
    }
}

async function upsertPropertyInDB(prop) {
    const dbProp = { ...prop };
    delete dbProp.image;
    delete dbProp.imageName;
    const error = await safeUpsert('properties', dbProp);
    if (error) {
        console.error('Upsert property error', error);
        alert(`Error al guardar propiedad en Supabase:\n${error.message}`);
    }
}

async function deletePropertyInDB(propId) {
    const { error } = await supabaseClient
        .from('properties')
        .delete()
        .eq('id', propId);
    if (error) console.error('Delete property error', error);
}

async function loadCollaboratorsFromDB() {
    const { data, error } = await _assignedToFilter(
        supabaseClient.from('collaborators').select('*')
    );
    if (error) {
        console.error('Loading collaborators error', error);
        collaborators = [];
    } else {
        collaborators = (data || []).map(dbToJS);
    }
}

async function upsertCollaboratorInDB(collab) {
    const dbCollab = { ...collab };
    delete dbCollab.pdfData;
    delete dbCollab.pdfName;
    const error = await safeUpsert('collaborators', dbCollab);
    if (error) {
        console.error('Upsert collaborator error', error);
        alert(`Error al guardar colaborador en Supabase:\n${error.message}`);
    }
}

async function deleteCollaboratorInDB(collabId) {
    const { error } = await supabaseClient
        .from('collaborators')
        .delete()
        .eq('id', collabId);
    if (error) console.error('Delete collaborator error', error);
}

async function loadPrivateSellersFromDB() {
    const { data, error } = await _assignedToFilter(
        supabaseClient.from('private_sellers').select('*')
    );
    if (error) {
        console.error('Loading private sellers error', error);
        privateSellers = [];
    } else {
        privateSellers = (data || []).map(dbToJS);
    }
}

async function upsertPrivateSellerInDB(ps) {
    const raw = { ...ps };
    // Remove image blobs (too large for DB)
    delete raw.propertyImage;
    delete raw.propertyImageName;
    // Remove Supabase auto-generated timestamp fields
    delete raw.createdAt;
    delete raw.updatedAt;
    delete raw.created_at;
    delete raw.updated_at;
    // Convert camelCase → snake_case so Supabase column names match
    const dbPS = jsToDb(raw);
    const error = await safeUpsert('private_sellers', dbPS);
    if (error) {
        console.error('Upsert private seller error', error);
        alert(`Error al guardar particular en Supabase:\n${error.message}`);
    }
}

async function deletePrivateSellerInDB(psId) {
    const { error } = await supabaseClient
        .from('private_sellers')
        .delete()
        .eq('id', psId);
    if (error) console.error('Delete private seller error', error);
}

// Generic image previewer
function previewImage(event, previewElementId) {
    const reader = new FileReader();
    const preview = document.getElementById(previewElementId);
    reader.onload = function(){
        preview.src = reader.result; 
        preview.classList.remove('hidden');
    }
    if (event.target.files[0]) {
        if (event.target.files[0].size > 2 * 1024 * 1024) { 
            alert(`La imagen es muy grande para la vista previa (límite 2MB). Se guardará, pero la vista previa puede no funcionar bien. (${AGENT_INFO.companyName})`);
            preview.src = "#";
            preview.classList.add('hidden');
             event.target.value = ""; // Clear the file input
        } else {
            reader.readAsDataURL(event.target.files[0]);
        }
    } else {
        preview.src = "#";
        preview.classList.add('hidden');
    }
}

function prepareNewPropertyForm() {
    document.getElementById('propertyFormTitle').textContent = 'Añadir Nueva Propiedad (Captada/Colaborador)';
    document.getElementById('propertyForm').reset();
    document.getElementById('propertyElevator').value = 'indiferente';
    document.getElementById('sellerType').value = 'particular';
    const preview = document.getElementById('propertyImagePreview');
    preview.src = "#";
    preview.classList.add('hidden');
    currentEditingPropertyId = null;
    document.getElementById('propertyAddress').focus();
}

async function saveProperty() { 
    const imageFile = document.getElementById('propertyImageFile').files[0];
    let imageBase64FromPreview = document.getElementById('propertyImagePreview').src;
    
    let finalImageBase64 = null;
    let finalImageName = null;

    if (imageFile) { // New image selected or changed
        try {
            finalImageBase64 = await readFileAsBase64(imageFile);
            finalImageName = imageFile.name;
        } catch (error) {
            alert(`Error procesando la imagen: ${error.message}. La propiedad se guardará sin imagen. (${AGENT_INFO.companyName})`);
        }
    } else if (currentEditingPropertyId) { // Editing, no new file selected
        const oldProperty = properties.find(p => p.id === currentEditingPropertyId);
        if (oldProperty && imageBase64FromPreview !== '#' && !imageBase64FromPreview.startsWith(window.location.origin + "/#")) {
            finalImageBase64 = oldProperty.image;
            finalImageName = oldProperty.imageName;
        }
    }

    const propertyData = {
        id: currentEditingPropertyId || Date.now().toString() + Math.random().toString(16).slice(2),
        assigned_to: currentUserEmail,
        propertyRef: document.getElementById('propertyRef').value.trim() || null,
        address: document.getElementById('propertyAddress').value.trim(),
        price: parseFloat(document.getElementById('propertyPrice').value) || 0,
        sellerName: document.getElementById('sellerName').value.trim(), // NEW
        sellerPhone: document.getElementById('sellerPhone').value.trim(),
        sellerType: document.getElementById('sellerType').value,
        propertyFloor: document.getElementById('propertyFloor').value.trim(), // NEW
        sqMeters: parseFloat(document.getElementById('propertySqMeters').value) || 0,
        rooms: parseInt(document.getElementById('propertyRooms').value) || 0,
        baths: parseInt(document.getElementById('propertyBaths').value) || 0,
        elevator: document.getElementById('propertyElevator').value,
        propertyURL: document.getElementById('propertyURL').value.trim() || null,
        fecha: document.getElementById('propertyFecha').value || null,
        comments: document.getElementById('propertyComments').value.trim(),
        image: finalImageBase64,
        imageName: finalImageName
    };

    if (!propertyData.address || propertyData.price <= 0) {
        alert(`La dirección y un precio válido son obligatorios para la propiedad. (${AGENT_INFO.companyName})`);
        return;
    }
    
    // write to supabase
    await upsertPropertyInDB(propertyData);

    // reload from database and refresh UI
    await loadPropertiesFromDB();
    updatePropertiesTable();
    prepareNewPropertyForm(); 
    alert(`Propiedad en "${propertyData.address}" ${currentEditingPropertyId ? 'actualizada' : 'guardada'} correctamente. (${AGENT_INFO.companyName})`);
    showMatchNotification('property', propertyData);
}

// --- NOTIFICACIONES DE MATCHING ---
function showMatchNotification(type, entity) {
    const modal = document.getElementById('matchNotificationModal');
    const titleEl = document.getElementById('matchModalTitle');
    const subtitleEl = document.getElementById('matchModalSubtitle');
    const bodyEl = document.getElementById('matchModalBody');
    if (!modal) return;

    let matches = [];
    let propMatches = [];
    let carteraMatches = [];

    if (type === 'client') {
        propMatches = properties
            .map(prop => ({ item: prop, result: scoreMatch(entity, prop), source: 'property' }))
            .filter(x => x.result.pct > 0)
            .sort((a, b) => b.result.pct - a.result.pct)
            .slice(0, 5);
        carteraMatches = cartera
            .filter(c => !['vendido_nosotros','vendido_otra','no_disponible'].includes(c.status))
            .map(entry => ({ item: entry, result: scoreMatchCartera(entity, entry), source: 'cartera' }))
            .filter(x => x.result.pct > 0)
            .sort((a, b) => b.result.pct - a.result.pct)
            .slice(0, 5);
        matches = [...propMatches, ...carteraMatches];
        titleEl.textContent = `Matches para ${entity.name || 'nuevo cliente'}`;
        const total = propMatches.length + carteraMatches.length;
        subtitleEl.textContent = total > 0
            ? `${propMatches.length} propiedad(es) captada(s) · ${carteraMatches.length} en Cartera`
            : 'No hay coincidencias aún — añade propiedades o entradas de Cartera';
    } else {
        const activeClients = clients.filter(c => c.status === 'activo' || c.status === 'seguimiento');
        matches = activeClients
            .map(client => ({ item: client, result: scoreMatch(client, entity), source: 'buyer' }))
            .filter(x => x.result.pct > 0)
            .sort((a, b) => b.result.pct - a.result.pct)
            .slice(0, 6);
        titleEl.textContent = `Compradores compatibles`;
        subtitleEl.textContent = matches.length > 0
            ? `${matches.length} comprador(es) activo(s) compatibles con esta propiedad`
            : 'No hay compradores activos compatibles aún';
    }

    if (matches.length === 0) {
        bodyEl.innerHTML = `<div class="p-6 text-center text-gray-400 text-sm">No se encontraron matches. Añade más ${type === 'client' ? 'propiedades o entradas de Cartera' : 'compradores activos'} para ver resultados.</div>`;
    } else {
        const renderPctBar = (pct, pctColor) =>
            `<div class="w-full bg-gray-200 rounded-full h-1.5"><div class="${pctColor} h-1.5 rounded-full" style="width:${pct}%"></div></div>`;
        const renderTags = (details) => details
            .map(d => `<span class="px-1.5 py-0.5 rounded text-xs ${d.assumed ? 'bg-gray-100 text-gray-400' : d.met ? 'bg-green-100 text-green-700' : 'bg-red-100 text-red-600'}">${d.assumed ? '' : d.met ? '✓' : '✗'} ${d.label}</span>`)
            .join(' ');

        const sections = [];

        // ── Propiedades captadas ──
        if (propMatches.length > 0) {
            sections.push(`<div class="px-5 py-2 text-xs font-bold text-gray-400 uppercase tracking-wider border-b border-gray-100 dark:border-gray-700">🏠 Propiedades captadas</div>`);
            sections.push(...propMatches.map(({ item, result }) => {
                const pctColor = result.pct >= 80 ? 'bg-green-500' : result.pct >= 60 ? 'bg-blue-500' : result.pct >= 40 ? 'bg-yellow-500' : 'bg-gray-400';
                const mainLabel = item.address || item.propertyAddress || '—';
                const subLabel = `${item.price ? Number(item.price).toLocaleString('es-ES') + ' €' : ''} · ${item.rooms || '?'} hab · ${item.sqMeters || '?'} m²`;
                return `<div class="px-5 py-4 hover:bg-gray-50 dark:hover:bg-gray-750">
                    <div class="flex items-center justify-between mb-1">
                        <span class="font-semibold text-sm text-gray-800 dark:text-gray-200">${mainLabel}</span>
                        <span class="font-bold text-sm text-white px-2 py-0.5 rounded-full ${pctColor}">${result.pct}% ${result.label}</span>
                    </div>
                    <div class="text-xs text-gray-500 mb-2">${subLabel}</div>
                    <div class="flex flex-wrap gap-1 mb-1">${renderTags(result.details)}</div>
                    ${renderPctBar(result.pct, pctColor)}
                </div>`;
            }));
        }

        // ── Cartera ──
        if (type === 'client' && carteraMatches.length > 0) {
            sections.push(`<div class="px-5 py-2 text-xs font-bold text-gray-400 uppercase tracking-wider border-b border-gray-100 dark:border-gray-700">📋 Cartera</div>`);
            sections.push(...carteraMatches.map(({ item, result }) => {
                const pctColor = result.pct >= 80 ? 'bg-green-500' : result.pct >= 60 ? 'bg-blue-500' : result.pct >= 40 ? 'bg-yellow-500' : 'bg-gray-400';
                const mainLabel = item.propertyRef ? `📌 ${item.propertyRef}` : (item.propertyZone || item.ownerName || '—');
                const subLabel = [
                    item.price ? `${Number(item.price).toLocaleString('es-ES')} €` : null,
                    item.propertyZone || null,
                    item.ownerName ? `Prop: ${item.ownerName}` : null,
                    item.ownerPhone ? `📞 ${item.ownerPhone}` : null,
                ].filter(Boolean).join(' · ');
                const waBtn = item.ownerPhone
                    ? `<a href="https://wa.me/${item.ownerPhone.replace(/[\s\-\.\(\)]/g,'')}" target="_blank" rel="noopener noreferrer" onclick="event.stopPropagation()" class="btn-whatsapp text-xs px-2 py-1 rounded flex items-center gap-1" title="WhatsApp propietario"><svg xmlns='http://www.w3.org/2000/svg' class='h-3 w-3' viewBox='0 0 24 24' fill='currentColor'><path d='M.057 24l1.687-6.163c-1.041-1.804-1.588-3.849-1.587-5.946.003-6.556 5.338-11.891 11.893-11.891 3.181.001 6.167 1.24 8.413 3.488 2.245 2.248 3.481 5.236 3.48 8.414-.003 6.557-5.338 11.892-11.893 11.892-1.99-.001-3.951-.5-5.688-1.448l-6.305 1.654zm6.597-3.807c1.676.995 3.276 1.591 5.392 1.592 5.448 0 9.886-4.434 9.889-9.885.002-5.462-4.415-9.89-9.881-9.892-5.452 0-9.887 4.434-9.889 9.884-.001 2.225.651 3.891 1.746 5.634l-.999 3.648 3.742-.981zm11.387-5.464c-.074-.124-.272-.198-.57-.347-.297-.149-1.758-.868-2.031-.967-.272-.099-.47-.149-.669.149-.198.297-.768.967-.941 1.165-.173.198-.347.223-.644.074-.297-.149-1.255-.462-2.39-1.475-.883-.788-1.48-1.761-1.653-2.059-.173-.297-.018-.458.13-.606.134-.133.297-.347.446-.521.151-.172.2-.296.3-.495.099-.198.05-.372-.025-.521-.075-.148-.669-1.611-.916-2.206-.242-.579-.487-.501-.669-.51l-.57-.01c-.198 0-.52.074-.792.372s-1.04 1.016-1.04 2.479 1.065 2.876 1.213 3.074c.149.198 2.095 3.2 5.076 4.487.709.306 1.263.489 1.694.626.712.226 1.36.194 1.872.118.571-.085 1.758-.719 2.006-1.413.248-.695.248-1.29.173-1.414z'/></svg> WhatsApp</a>`
                    : '';
                return `<div class="px-5 py-4 hover:bg-gray-50 dark:hover:bg-gray-750">
                    <div class="flex items-center justify-between mb-1">
                        <span class="font-semibold text-sm text-gray-800 dark:text-gray-200">${mainLabel}</span>
                        <div class="flex items-center gap-2">${waBtn}<span class="font-bold text-sm text-white px-2 py-0.5 rounded-full ${pctColor}">${result.pct}% ${result.label}</span></div>
                    </div>
                    <div class="text-xs text-gray-500 mb-2">${subLabel}</div>
                    <div class="flex flex-wrap gap-1 mb-1">${renderTags(result.details)}</div>
                    ${renderPctBar(result.pct, pctColor)}
                </div>`;
            }));
        }

        // ── Compradores (cuando type=property) ──
        if (type === 'property') {
            sections.push(...matches.map(({ item, result }) => {
                const pctColor = result.pct >= 80 ? 'bg-green-500' : result.pct >= 60 ? 'bg-blue-500' : result.pct >= 40 ? 'bg-yellow-500' : 'bg-gray-400';
                const waBtn = item.phone
                    ? `<button onclick="event.stopPropagation();closeMatchModal();openWhatsAppModal('client','${item.id}')" class="btn-whatsapp text-xs px-2 py-1 rounded flex items-center gap-1" title="Enviar WhatsApp"><svg xmlns='http://www.w3.org/2000/svg' class='h-3 w-3' viewBox='0 0 24 24' fill='currentColor'><path d='M.057 24l1.687-6.163c-1.041-1.804-1.588-3.849-1.587-5.946.003-6.556 5.338-11.891 11.893-11.891 3.181.001 6.167 1.24 8.413 3.488 2.245 2.248 3.481 5.236 3.48 8.414-.003 6.557-5.338 11.892-11.893 11.892-1.99-.001-3.951-.5-5.688-1.448l-6.305 1.654zm6.597-3.807c1.676.995 3.276 1.591 5.392 1.592 5.448 0 9.886-4.434 9.889-9.885.002-5.462-4.415-9.89-9.881-9.892-5.452 0-9.887 4.434-9.889 9.884-.001 2.225.651 3.891 1.746 5.634l-.999 3.648 3.742-.981zm11.387-5.464c-.074-.124-.272-.198-.57-.347-.297-.149-1.758-.868-2.031-.967-.272-.099-.47-.149-.669.149-.198.297-.768.967-.941 1.165-.173.198-.347.223-.644.074-.297-.149-1.255-.462-2.39-1.475-.883-.788-1.48-1.761-1.653-2.059-.173-.297-.018-.458.13-.606.134-.133.297-.347.446-.521.151-.172.2-.296.3-.495.099-.198.05-.372-.025-.521-.075-.148-.669-1.611-.916-2.206-.242-.579-.487-.501-.669-.51l-.57-.01c-.198 0-.52.074-.792.372s-1.04 1.016-1.04 2.479 1.065 2.876 1.213 3.074c.149.198 2.095 3.2 5.076 4.487.709.306 1.263.489 1.694.626.712.226 1.36.194 1.872.118.571-.085 1.758-.719 2.006-1.413.248-.695.248-1.29.173-1.414z'/></svg> WhatsApp</button>`
                    : '';
                return `<div class="px-5 py-4 hover:bg-gray-50 dark:hover:bg-gray-750">
                    <div class="flex items-center justify-between mb-1">
                        <span class="font-semibold text-sm text-gray-800 dark:text-gray-200">${item.name}</span>
                        <div class="flex items-center gap-2">${waBtn}<span class="font-bold text-sm text-white px-2 py-0.5 rounded-full ${pctColor}">${result.pct}% ${result.label}</span></div>
                    </div>
                    <div class="text-xs text-gray-500 mb-2">Hasta ${item.priceMax ? item.priceMax.toLocaleString('es-ES') + ' €' : '?'} · ${item.zone || '—'}</div>
                    <div class="flex flex-wrap gap-1 mb-1">${renderTags(result.details)}</div>
                    ${renderPctBar(result.pct, pctColor)}
                </div>`;
            }));
        }

        bodyEl.innerHTML = sections.join('');
    }

    modal.classList.remove('hidden');
    // Track clients with phones for WA queue
    if (type === 'property') {
        _lastMatchClients = matches.filter(m => m.item.phone).map(m => m.item.id);
        _lastMatchPropId = entity.id;
    } else {
        _lastMatchClients = [];
        _lastMatchPropId = null;
    }
    const sendAllBtn = document.getElementById('matchSendAllBtn');
    if (sendAllBtn) sendAllBtn.classList.toggle('hidden', _lastMatchClients.length === 0);
}

function closeMatchModal() {
    const modal = document.getElementById('matchNotificationModal');
    if (modal) modal.classList.add('hidden');
}

// ─── Toast helper ─────────────────────────────────────────────────────────
function showToast(msg, duration = 3500) {
    let t = document.getElementById('_crm_toast');
    if (!t) {
        t = document.createElement('div');
        t.id = '_crm_toast';
        t.style.cssText = 'position:fixed;bottom:24px;left:50%;transform:translateX(-50%);background:#1e293b;color:#f1f5f9;padding:10px 20px;border-radius:10px;font-size:0.85rem;z-index:99999;box-shadow:0 4px 20px rgba(0,0,0,0.35);transition:opacity .3s;pointer-events:none;white-space:nowrap';
        document.body.appendChild(t);
    }
    t.textContent = msg;
    t.style.opacity = '1';
    clearTimeout(t._timer);
    t._timer = setTimeout(() => { t.style.opacity = '0'; }, duration);
}

// --- WA QUEUE (envío masivo WhatsApp) ---
let _lastMatchClients = [];
let _lastMatchPropId = null;
let _waQueue = [];
let _waQueueIdx = 0;
let _waQueuePropId = null;

function startWaQueueFromModal() {
    closeMatchModal();
    startWaQueue(_lastMatchClients, _lastMatchPropId);
}

function startWaQueue(clientIds, propId) {
    _waQueue = [...clientIds];
    _waQueueIdx = 0;
    _waQueuePropId = propId || null;
    _showWaQueueItem();
    document.getElementById('waQueueModal').classList.remove('hidden');
}

function _showWaQueueItem() {
    if (_waQueueIdx >= _waQueue.length) { closeWaQueue(); return; }
    const clientId = _waQueue[_waQueueIdx];
    const client = clients.find(c => c.id === clientId);
    if (!client) { _waQueueIdx++; _showWaQueueItem(); return; }
    document.getElementById('waQueueCounter').textContent = `${_waQueueIdx + 1} de ${_waQueue.length}`;
    document.getElementById('waQueueRecipient').textContent = `${client.name} · ${client.phone}`;
    const templates = WA_TEMPLATES.client || [];
    const tpl = _waQueuePropId
        ? (templates.find(t => t.needsProp) || templates[0])
        : templates[0];
    const prop = _waQueuePropId ? properties.find(p => p.id === _waQueuePropId) : null;
    let text = tpl ? tpl.text : '';
    const vars = {
        agente: AGENT_INFO.name,
        empresa: AGENT_INFO.companyName,
        nombre: client.name,
        zona: client.zone || '—',
        precio_max: client.priceMax ? client.priceMax.toLocaleString('es-ES') : '—',
        dir_prop: prop ? prop.address : '—',
        zona_prop: prop ? (prop.propertyZone || prop.address || '—') : '—',
        precio_prop: prop ? (prop.price || 0).toLocaleString('es-ES') : '—',
        hab_prop: prop ? (prop.rooms || '—') : '—',
        m2_prop: prop ? (prop.sqMeters || '—') : '—',
        enlace_prop: prop ? (prop.propertyURL || '') : ''
    };
    Object.entries(vars).forEach(([k, v]) => { text = text.split(`{{${k}}}`).join(v); });
    document.getElementById('waQueueMessage').value = text;
}

function sendWaQueueCurrent(andNext) {
    const clientId = _waQueue[_waQueueIdx];
    const client = clients.find(c => c.id === clientId);
    if (client && client.phone) {
        const message = document.getElementById('waQueueMessage').value.trim();
        const cleaned = client.phone.replace(/\s+/g, '').replace(/^\+/, '');
        const intlPhone = cleaned.startsWith('34') ? cleaned : `34${cleaned}`;
        window.open(`https://wa.me/${intlPhone}?text=${encodeURIComponent(message)}`, '_blank');
    }
    if (andNext) { _waQueueIdx++; _showWaQueueItem(); }
    else { closeWaQueue(); }
}

function closeWaQueue() {
    document.getElementById('waQueueModal').classList.add('hidden');
    _waQueue = [];
    _waQueueIdx = 0;
}

function readFileAsBase64(file) {
    return new Promise((resolve, reject) => {
        const reader = new FileReader();
        reader.onload = () => resolve(reader.result);
        reader.onerror = error => reject(error);
        if (file.size > 10 * 1024 * 1024) { 
            reject(new Error(`Archivo demasiado grande para guardar (límite 10MB). (${AGENT_INFO.companyName})`));
            return;
        }
        reader.readAsDataURL(file);
    });
}

function editProperty(propertyId) {
    const prop = properties.find(p => p.id === propertyId);
    if (prop) {
        document.getElementById('propertyFormTitle').textContent = `Editando Propiedad: ${prop.address}`;
        document.getElementById('propertyId').value = prop.id;
        document.getElementById('propertyRef').value = prop.propertyRef || '';
        document.getElementById('propertyAddress').value = prop.address;
        document.getElementById('propertyPrice').value = prop.price;
        document.getElementById('sellerName').value = prop.sellerName || ''; // NEW
        document.getElementById('sellerPhone').value = prop.sellerPhone;
        document.getElementById('sellerType').value = prop.sellerType;
        document.getElementById('propertyFloor').value = prop.propertyFloor || ''; // NEW
        document.getElementById('propertySqMeters').value = prop.sqMeters;
        document.getElementById('propertyRooms').value = prop.rooms;
        document.getElementById('propertyBaths').value = prop.baths;
        document.getElementById('propertyElevator').value = prop.elevator;
        document.getElementById('propertyURL').value = prop.propertyURL || ''; 
        document.getElementById('propertyFecha').value = prop.fecha || '';
        document.getElementById('propertyComments').value = prop.comments;
        
        const preview = document.getElementById('propertyImagePreview');
        if (prop.image && prop.image !== "#") {
            preview.src = prop.image;
            preview.classList.remove('hidden');
        } else {
            preview.src = "#";
            preview.classList.add('hidden');
        }
        document.getElementById('propertyImageFile').value = ''; 
        currentEditingPropertyId = prop.id;
        
        const formTabButton = document.querySelector('.tab-btn[data-tab="vendedores"]');
        if(formTabButton) formTabButton.click();
        openFormPanel('propertyFormPanel', 'togglePropertyFormBtn');
        document.getElementById('propertyAddress').focus();
    }
}

async function deleteProperty(propertyId) {
    const propIndex = properties.findIndex(p => p.id === propertyId);
    if (propIndex !== -1) {
        if (confirm(`¿Está seguro de que desea eliminar la propiedad en "${properties[propIndex].address}"? (${AGENT_INFO.companyName})`)) {
            await deletePropertyInDB(propertyId);
            await loadPropertiesFromDB();
            updatePropertiesTable();
            if (currentEditingPropertyId === propertyId) { 
                prepareNewPropertyForm();
            }
            alert(`Propiedad eliminada. (${AGENT_INFO.companyName})`);
            closeModal('propertyDetailsModal');
        }
    }
}

function updatePropertiesTable() {
    const tbody = document.querySelector('#propertiesTable tbody');
    const noDataMsg = document.getElementById('noPropertiesMessage');
    if (!tbody || !noDataMsg) return;
    tbody.innerHTML = '';

    if (properties.length === 0) {
        noDataMsg.style.display = 'block';
    } else {
        noDataMsg.style.display = 'none';
        properties.forEach(prop => {
            const row = tbody.insertRow();
            const imageSrc = (prop.image && prop.image !== "#") ? prop.image : 'https://via.placeholder.com/150x100.png?text=Sin+Imagen';
            const urlDisplay = prop.propertyURL ? `<a href="${prop.propertyURL.startsWith('http') ? prop.propertyURL : 'https://' + prop.propertyURL}" target="_blank" class="text-beige-300 hover:underline">${prop.propertyURL.length > 20 ? prop.propertyURL.substring(0,20) + '...' : prop.propertyURL}</a>` : '-';
            row.innerHTML = `
                <td><img src="${imageSrc}" alt="Propiedad" class="thumbnail-image cursor-pointer" onclick="zoomPropertyImage('${imageSrc}')"></td>
                <td class="editable-cell" onclick="inlineEditProperty(this,'${prop.id}','propertyRef',event)">${prop.propertyRef || '-'}</td>
                <td class="editable-cell" onclick="inlineEditProperty(this,'${prop.id}','address',event)">${prop.address}</td>
                <td class="editable-cell" onclick="inlineEditProperty(this,'${prop.id}','price',event)">${formatCurrency(prop.price)}</td>
                <td class="editable-cell" onclick="inlineEditProperty(this,'${prop.id}','sellerName',event)">${prop.sellerName || '-'}</td>
                <td class="editable-cell" onclick="inlineEditProperty(this,'${prop.id}','sellerPhone',event)">${prop.sellerPhone || '-'}</td>
                <td class="editable-cell" onclick="inlineEditProperty(this,'${prop.id}','sellerType',event)">${getStatusText(prop.sellerType, 'sellerType')}</td>
                <td class="editable-cell" onclick="inlineEditProperty(this,'${prop.id}','propertyFloor',event)">${prop.propertyFloor || '-'}</td>
                <td class="editable-cell" onclick="inlineEditProperty(this,'${prop.id}','sqMeters',event)">${prop.sqMeters || '-'} m²</td>
                <td class="editable-cell" onclick="inlineEditProperty(this,'${prop.id}','rooms',event)">${prop.rooms === 0 ? 'Estudio' : (prop.rooms || '-')}</td>
                <td class="editable-cell" onclick="inlineEditProperty(this,'${prop.id}','baths',event)">${prop.baths || '-'}</td>
                <td class="editable-cell" onclick="inlineEditProperty(this,'${prop.id}','elevator',event)">${getStatusText(prop.elevator, 'propertyElevator')}</td>
                <td>${urlDisplay}</td>
                <td class="editable-cell" onclick="inlineEditProperty(this,'${prop.id}','fecha',event)">${prop.fecha || '-'}</td>
                <td>
                    <div class="flex space-x-1 items-center">
                        <button data-action="view" data-id="${prop.id}" data-type="property" class="text-blue-600 hover:text-blue-800 p-1" title="Ver Detalles"><svg class="w-5 h-5" fill="none" stroke="currentColor" viewBox="0 0 24 24" xmlns="http://www.w3.org/2000/svg"><path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M15 12a3 3 0 11-6 0 3 3 0 016 0z"></path><path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M2.458 12C3.732 7.943 7.523 5 12 5c4.478 0 8.268 2.943 9.542 7-1.274 4.057-5.064 7-9.542 7-4.477 0-8.268-2.943-9.542-7z"></path></svg></button>
                        <button data-action="edit" data-id="${prop.id}" data-type="property" class="text-yellow-600 hover:text-yellow-800 p-1" title="Editar Propiedad"><svg class="w-5 h-5" fill="none" stroke="currentColor" viewBox="0 0 24 24" xmlns="http://www.w3.org/2000/svg"><path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M11 5H6a2 2 0 00-2 2v11a2 2 0 002 2h11a2 2 0 002-2v-5m-1.414-9.414a2 2 0 112.828 2.828L11.828 15H9v-2.828l8.586-8.586z"></path></svg></button>
                        <button data-action="delete" data-id="${prop.id}" data-type="property" class="text-red-600 hover:text-red-800 p-1" title="Eliminar Propiedad"><svg class="w-5 h-5" fill="none" stroke="currentColor" viewBox="0 0 24 24" xmlns="http://www.w3.org/2000/svg"><path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M19 7l-.867 12.142A2 2 0 0116.138 21H7.862a2 2 0 01-1.995-1.858L5 7m5 4v6m4-6v6m1-10V4a1 1 0 00-1-1h-4a1 1 0 00-1 1v3M4 7h16"></path></svg></button>
                        <button onclick="convertPropertyToCartera('${prop.id}')" class="text-purple-600 hover:text-purple-800 dark:text-purple-400 dark:hover:text-purple-300 p-1" title="Pasar a Cartera">
                            <svg xmlns="http://www.w3.org/2000/svg" class="h-5 w-5" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><rect x="2" y="7" width="20" height="14" rx="2" ry="2"/><path d="M16 21V5a2 2 0 0 0-2-2h-4a2 2 0 0 0-2 2v16"/></svg>
                        </button>
                    </div>
                </td>
            `;
        });
    }
    addTableActionListeners('propertiesTable', 'property');
}

function showPropertyDetailsModal(propertyId) {
    const prop = properties.find(p => p.id === propertyId);
    if (prop) {
        document.getElementById('modalPropertyAddress').textContent = prop.address;
        const modalImage = document.getElementById('modalPropertyImage');
        if (prop.image && prop.image !== "#") {
            modalImage.src = prop.image;
            modalImage.classList.remove('hidden');
        } else {
            modalImage.src = "#";
            modalImage.classList.add('hidden');
        }
        document.getElementById('modalPropertyPrice').textContent = formatCurrency(prop.price);
        document.getElementById('modalSellerName').textContent = prop.sellerName || '-'; // NEW
        document.getElementById('modalSellerPhone').textContent = prop.sellerPhone || '-';
        document.getElementById('modalSellerType').textContent = getStatusText(prop.sellerType, 'sellerType');
        document.getElementById('modalPropertyFloor').textContent = prop.propertyFloor || '-'; // NEW
        document.getElementById('modalPropertySqMeters').textContent = prop.sqMeters || '-';
        document.getElementById('modalPropertyRooms').textContent = prop.rooms === 0 ? 'Estudio' : (prop.rooms || '-');
        document.getElementById('modalPropertyBaths').textContent = prop.baths || '-';
        document.getElementById('modalPropertyElevator').textContent = getStatusText(prop.elevator, 'propertyElevator');
        document.getElementById('modalPropertyURL').textContent = prop.propertyURL || '-';
        document.getElementById('modalPropertyComments').textContent = prop.comments || '-';

        document.getElementById('exportPropertyPDFBtn').setAttribute('data-property-id', prop.id);
        const viewOnlineBtn = document.getElementById('viewPropertyOnlineBtn');
        viewOnlineBtn.setAttribute('data-property-id', prop.id);
        if (prop.propertyURL) {
            viewOnlineBtn.removeAttribute('disabled');
        } else {
            viewOnlineBtn.setAttribute('disabled', true);
        }
        document.getElementById('editPropertyModalBtn').setAttribute('data-property-id', prop.id);
        document.getElementById('deletePropertyModalBtn').setAttribute('data-property-id', prop.id);
        
        document.getElementById('propertyDetailsModal').style.display = 'block';
    }
}

function savePropertiesToLocalStorage() {
    try {
        localStorage.setItem('mercatImmoPropertiesDB', JSON.stringify(properties)); // Updated key
    } catch (e) {
         alert(`Error al guardar propiedades: ${(e.name === 'QuotaExceededError' ? "Límite de almacenamiento excedido." : e.message)} (${AGENT_INFO.companyName})`);
    }
}
function loadPropertiesFromLocalStorage() {
    const savedProperties = localStorage.getItem('mercatImmoPropertiesDB'); // Updated key
    if (savedProperties) {
        try {
            properties = JSON.parse(savedProperties);
            properties.forEach(p => {
                p.id = p.id || Date.now().toString() + Math.random();
                p.price = parseFloat(p.price) || 0;
                p.sellerName = p.sellerName || ''; // NEW
                p.sellerType = p.sellerType || 'particular';
                p.propertyFloor = p.propertyFloor || ''; // NEW
                p.sqMeters = parseFloat(p.sqMeters) || 0;
                p.rooms = parseInt(p.rooms) || 0;
                p.baths = parseInt(p.baths) || 0;
                p.elevator = p.elevator || 'indiferente';
                p.propertyURL = p.propertyURL || null; 
            });
        } catch (error) {
            console.error("Error loading properties from localStorage:", error);
            properties = [];
        }
    }
}

// --- Funciones para Seguimiento Vendedores Particulares (NEW SECTION) ---
function prepareNewPrivateSellerForm() {
    document.getElementById('privateSellerFormTitle').textContent = 'Añadir Vendedor Particular para Seguimiento';
    document.getElementById('privateSellerForm').reset();
    document.getElementById('privateSellerStatus').value = 'sin_contactar';
    document.getElementById('privateSellerPropertyElevator').value = 'indiferente';
    const preview = document.getElementById('privateSellerPropertyImagePreview');
    preview.src = "#";
    preview.classList.add('hidden');
    const situPanel = document.getElementById('psSituacionPanel');
    if (situPanel) situPanel.classList.add('hidden');
    const pasteArea = document.getElementById('pasteExcelAreaPS');
    if (pasteArea) pasteArea.value = '';
    const pasteResult = document.getElementById('pasteExcelResultPS');
    if (pasteResult) { pasteResult.classList.add('hidden'); pasteResult.textContent = ''; }
    currentEditingPrivateSellerId = null;
    document.getElementById('privateSellerOwnerName').focus();
}

// ─── Parsear fila de Excel de Seguimiento Particulares ────────────────────────
function parsePastedExcelRowPS(raw) {
    const resultDiv = document.getElementById('pasteExcelResultPS');
    if (!resultDiv) return;
    const styleDiv = (bg, color, border) => {
        resultDiv.style.background = bg; resultDiv.style.color = color;
        resultDiv.style.border = `1px solid ${border}`; resultDiv.classList.remove('hidden');
    };

    const cols = raw.split('\t');
    if (cols.length < 4) { resultDiv.classList.add('hidden'); return; }

    const get = (i) => (cols[i] || '').trim();

    // Columnas Excel seguimiento:
    // [0]=asesor [1]=fecha [2]=URL/link [3]=dirección [4]=nombre [5]=teléfono
    // [6]=estado [7]=2°contacto [8]=3°contacto [9]=4°contacto [10]=comentarios [11]=enc
    const fechaRaw  = get(1);
    const url       = get(2);
    const address   = get(3);
    const name      = get(4);
    const phone     = get(5);
    const statusRaw = get(6).toLowerCase();
    const comments1 = get(10);
    const comments2 = get(11);

    // Mapear estado
    const statusMap = {
        'no disponible': 'no_activo', 'no_disponible': 'no_activo',
        'seguimiento': 'seguimiento', 'disponible': 'disponible',
        'interesado': 'activo', 'interesada': 'activo', 'activo': 'activo',
        'pendiente': 'seguimiento', 'firmado': 'firmado', 'vendido': 'vendido',
        'negociando': 'negociando'
    };
    const status = statusMap[statusRaw] || 'sin_contactar';

    // Convertir fecha DD/MM/YYYY → YYYY-MM-DD
    let fechaISO = '';
    const dm = fechaRaw.match(/^(\d{1,2})[\/-](\d{1,2})[\/-](\d{2,4})$/);
    if (dm) fechaISO = `${dm[3].length === 2 ? '20'+dm[3] : dm[3]}-${dm[2].padStart(2,'0')}-${dm[1].padStart(2,'0')}`;

    // Detectar si el teléfono es válido o un texto tipo "NO MUESTRA"
    const phoneClean = phone.replace(/[\s\-\.]/g,'');
    const isValidPhone = /^[0-9+]{7,}$/.test(phoneClean);

    // Rellenar formulario
    const setV = (id, val) => { if (val) { const el = document.getElementById(id); if (el) el.value = val; } };

    if (name)          setV('privateSellerOwnerName', name);
    if (isValidPhone)  setV('privateSellerOwnerPhone', phoneClean);
    if (address)       { setV('privateSellerPropertyAddress', address); setV('privateSellerPropertyZone', address); }
    if (url && url.startsWith('http')) setV('privateSellerPropertyURL', url);
    if (status)        document.getElementById('privateSellerStatus').value = status;
    if (fechaISO)      setV('privateSellerLastContact', fechaISO);

    // Comentarios
    const commentParts = [];
    if (comments1) commentParts.push(comments1);
    if (comments2) commentParts.push(comments2);
    if (!isValidPhone && phone) commentParts.push(`Tel: ${phone}`);
    if (commentParts.length) setV('privateSellerComments', commentParts.join(' · '));

    const filled = [name, isValidPhone ? phone : null, address, url].filter(Boolean);
    const msg = `✅ Importado: ${name || '(sin nombre)'}${isValidPhone ? ' · Tel: '+phoneClean : ''}${address ? ' · '+address : ''}${status !== 'sin_contactar' ? ' · Estado: '+status : ''}`;
    styleDiv('rgba(16,185,129,0.1)', '#065f46', 'rgba(16,185,129,0.25)');
    resultDiv.textContent = msg;
}

async function savePrivateSeller() {
    const imageFile = document.getElementById('privateSellerPropertyImageFile').files[0];
    let imageBase64FromPreview = document.getElementById('privateSellerPropertyImagePreview').src;
    
    let finalImageBase64 = null;
    let finalImageName = null;

    if (imageFile) {
        try {
            finalImageBase64 = await readFileAsBase64(imageFile);
            finalImageName = imageFile.name;
        } catch (error) {
            alert(`Error procesando la imagen: ${error.message}. Se guardará sin imagen. (${AGENT_INFO.companyName})`);
        }
    } else if (currentEditingPrivateSellerId) {
        const oldPs = privateSellers.find(ps => ps.id === currentEditingPrivateSellerId);
        if (oldPs && imageBase64FromPreview !== '#' && !imageBase64FromPreview.startsWith(window.location.origin + "/#")) {
            finalImageBase64 = oldPs.propertyImage;
            finalImageName = oldPs.propertyImageName;
        }
    }

    const privateSellerData = {
        id: currentEditingPrivateSellerId || Date.now().toString() + Math.random().toString(16).slice(2),
        assigned_to: currentUserEmail,
        ownerName: document.getElementById('privateSellerOwnerName').value.trim(),
        ownerPhone: document.getElementById('privateSellerOwnerPhone').value.trim(),
        ownerEmail: document.getElementById('privateSellerOwnerEmail').value.trim(),
        status: document.getElementById('privateSellerStatus').value,
        propertyAddress: document.getElementById('privateSellerPropertyAddress').value.trim(),
        propertyZone: document.getElementById('privateSellerPropertyZone').value.trim(),
        propertyFloor: document.getElementById('privateSellerPropertyFloor').value.trim(),
        propertyRooms: parseInt(document.getElementById('privateSellerPropertyRooms').value) || 0,
        propertySqMeters: parseFloat(document.getElementById('privateSellerPropertySqMeters').value) || 0,
        propertyElevator: document.getElementById('privateSellerPropertyElevator').value,
        propertyURL: document.getElementById('privateSellerPropertyURL').value.trim() || null,
        propertyImage: finalImageBase64,
        propertyImageName: finalImageName,
        comments: document.getElementById('privateSellerComments').value.trim(),
        lastContact: document.getElementById('privateSellerLastContact').value || null,
        nextContact: document.getElementById('privateSellerNextContact').value || null,
        nextContactTime: document.getElementById('privateSellerNextContactTime').value || null,
        askingPrice: parseFloat(document.getElementById('privateSellerAskingPrice').value) || null
    };

    // Auto-fecha: si hay lastContact pero nextContact vacío, calcular automáticamente
    if (privateSellerData.lastContact && !privateSellerData.nextContact) {
        const _daysMap = { 'sin_contactar':2,'seguimiento':5,'activo':3,'permiten_visitas':2,'negociando':1,'firmado':7,'vendido':30 };
        const daysAhead = _daysMap[privateSellerData.status] ?? 7;
        const next = new Date(privateSellerData.lastContact);
        next.setDate(next.getDate() + daysAhead);
        privateSellerData.nextContact = next.toISOString().split('T')[0];
        document.getElementById('privateSellerNextContact').value = privateSellerData.nextContact;
    }

    if (!privateSellerData.ownerName || !privateSellerData.propertyAddress) {
        alert(`El nombre del propietario y la dirección del inmueble son obligatorios. (${AGENT_INFO.companyName})`);
        return;
    }

    // persist to Supabase
    await upsertPrivateSellerInDB(privateSellerData);

    // refresh UI
    await loadPrivateSellersFromDB();
    updatePrivateSellersTable();
    refreshNotificationBadges();
    logActivity(currentEditingPrivateSellerId ? 'update_private_seller' : 'save_private_seller', 'private_seller', privateSellerData.id);
    prepareNewPrivateSellerForm();
    syncTeamStats();
    alert(`Vendedor particular "${privateSellerData.ownerName}" ${currentEditingPrivateSellerId ? 'actualizado' : 'guardado'} correctamente. (${AGENT_INFO.companyName})`);
}

function editPrivateSeller(privateSellerId) {
    const ps = privateSellers.find(p => p.id === privateSellerId);
    if (ps) {
        document.getElementById('privateSellerFormTitle').textContent = `Editando Vendedor Particular: ${ps.ownerName}`;
        document.getElementById('privateSellerId').value = ps.id;
        document.getElementById('privateSellerOwnerName').value = ps.ownerName;
        document.getElementById('privateSellerOwnerPhone').value = ps.ownerPhone;
        document.getElementById('privateSellerOwnerEmail').value = ps.ownerEmail;
        document.getElementById('privateSellerStatus').value = ps.status;
        document.getElementById('privateSellerPropertyAddress').value = ps.propertyAddress;
        document.getElementById('privateSellerPropertyZone').value = ps.propertyZone;
        document.getElementById('privateSellerPropertyFloor').value = ps.propertyFloor;
        document.getElementById('privateSellerPropertyRooms').value = ps.propertyRooms;
        document.getElementById('privateSellerPropertySqMeters').value = ps.propertySqMeters;
        document.getElementById('privateSellerPropertyElevator').value = ps.propertyElevator;
        document.getElementById('privateSellerPropertyURL').value = ps.propertyURL || ps.propertyUrl || '';
        document.getElementById('privateSellerComments').value = ps.comments;
        document.getElementById('privateSellerLastContact').value = ps.lastContact || '';
        document.getElementById('privateSellerNextContact').value = ps.nextContact || '';
        document.getElementById('privateSellerNextContactTime').value = ps.nextContactTime || '';
        document.getElementById('privateSellerAskingPrice').value = ps.askingPrice || '';

        const preview = document.getElementById('privateSellerPropertyImagePreview');
        if (ps.propertyImage && ps.propertyImage !== "#") {
            preview.src = ps.propertyImage;
            preview.classList.remove('hidden');
        } else {
            preview.src = "#";
            preview.classList.add('hidden');
        }
        document.getElementById('privateSellerPropertyImageFile').value = '';
        currentEditingPrivateSellerId = ps.id;

        // Mostrar panel Situación solo al editar un particular existente
        const situPanel = document.getElementById('psSituacionPanel');
        if (situPanel) situPanel.classList.remove('hidden');

        const formTabButton = document.querySelector('.tab-btn[data-tab="seguimientoParticulares"]');
        if(formTabButton) formTabButton.click();
        openFormPanel('privateSellerFormPanel', 'togglePrivateSellerFormBtn');
        document.getElementById('privateSellerOwnerName').focus();
    }
}

async function deletePrivateSeller(privateSellerId) {
    const psIndex = privateSellers.findIndex(p => p.id === privateSellerId);
    if (psIndex !== -1) {
        if (confirm(`¿Está seguro de que desea eliminar al vendedor particular "${privateSellers[psIndex].ownerName}" de la lista de seguimiento? (${AGENT_INFO.companyName})`)) {
            await deletePrivateSellerInDB(privateSellerId);
            await loadPrivateSellersFromDB();
            updatePrivateSellersTable();
            if (currentEditingPrivateSellerId === privateSellerId) {
                prepareNewPrivateSellerForm();
            }
            syncTeamStats();
            alert(`Vendedor particular eliminado del seguimiento. (${AGENT_INFO.companyName})`);
            closeModal('privateSellerDetailsModal');
        }
    }
}

function updatePrivateSellersTable() {
    const tbody = document.querySelector('#privateSellersTable tbody');
    const noDataMsg = document.getElementById('noPrivateSellersMessage');
    if (!tbody || !noDataMsg) return;
    tbody.innerHTML = '';

    const statusFilter = document.getElementById('filterPrivateSellerStatus').value;
    const zoneFilter = document.getElementById('filterPrivateSellerZone').value.toLowerCase();
    const urgencyFilter = document.getElementById('filterPsUrgency') ? document.getElementById('filterPsUrgency').value : 'todos';
    const inactivityDays = parseInt((document.getElementById('psInactivityDays') || {value:'30'}).value) || 30;

    const today = new Date(); today.setHours(0,0,0,0);

    function daysDiff(dateStr) {
        if (!dateStr) return null;
        const d = new Date(dateStr); d.setHours(0,0,0,0);
        return Math.round((today - d) / 86400000);
    }

    const filteredPrivateSellers = privateSellers.filter(ps => {
        let statusMatch;
        if (statusFilter === 'todos') {
            statusMatch = true;
        } else if (statusFilter === 'no_activo') {
            statusMatch = ['no_activo', 'descartado', 'no_disponible', 'no_contactado'].includes(ps.status);
        } else if (statusFilter === 'activo') {
            statusMatch = ['activo', 'disponible', 'publicado'].includes(ps.status);
        } else if (statusFilter === 'sin_contactar') {
            statusMatch = ['sin_contactar', 'no_contactado'].includes(ps.status) || !ps.status;
        } else {
            statusMatch = ps.status === statusFilter;
        }
        const zoneMatch = !zoneFilter || (ps.propertyZone && ps.propertyZone.toLowerCase().includes(zoneFilter));
        let urgencyMatch = true;
        if (urgencyFilter === 'vencidos') {
            urgencyMatch = ps.nextContact && daysDiff(ps.nextContact) > 0;
        } else if (urgencyFilter === 'inactivos') {
            const d = daysDiff(ps.lastContact);
            urgencyMatch = d === null || d >= inactivityDays;
        }
        return statusMatch && zoneMatch && urgencyMatch;
    });

    // Ordenar: vencidos primero, luego por próximo contacto ascendente, sin fecha al final
    filteredPrivateSellers.sort((a, b) => {
        const dA = a.nextContact ? new Date(a.nextContact) : new Date('9999-12-31');
        const dB = b.nextContact ? new Date(b.nextContact) : new Date('9999-12-31');
        return dA - dB;
    });

    if (filteredPrivateSellers.length === 0) {
        noDataMsg.style.display = 'block';
    } else {
        noDataMsg.style.display = 'none';
        filteredPrivateSellers.forEach(ps => {
            const row = tbody.insertRow();
            const _psUrl = ps.propertyURL || ps.propertyUrl || '';
            const urlDisplay = _psUrl ? `<a href="${_psUrl.startsWith('http') ? _psUrl : 'https://' + _psUrl}" target="_blank" class="text-blue-500 hover:underline">${_psUrl.length > 20 ? _psUrl.substring(0,20) + '...' : _psUrl}</a>` : '-';

            // Badge inactividad
            const lastDiff = daysDiff(ps.lastContact);
            const isInactive = lastDiff === null || lastDiff >= inactivityDays;
            const lastContactDisplay = ps.lastContact
                ? `<span class="text-sm">${ps.lastContact}</span>${isInactive ? ' <span class="ml-1 px-1 py-0.5 rounded text-xs font-bold bg-red-100 text-red-700">&#128308; Inactivo</span>' : ''}`
                : `<span class="text-gray-400 text-xs">Sin registro</span>${isInactive ? ' <span class="ml-1 px-1 py-0.5 rounded text-xs font-bold bg-red-100 text-red-700">&#128308; Inactivo</span>' : ''}`;

            // Badge próximo vencido
            const nextDiff = ps.nextContact ? daysDiff(ps.nextContact) : null;
            let nextContactDisplay;
            if (!ps.nextContact) {
                nextContactDisplay = '<span class="text-gray-400 text-xs">-</span>';
            } else if (nextDiff > 0) {
                nextContactDisplay = `<span class="px-1 py-0.5 rounded text-xs font-bold bg-red-100 text-red-700">&#128680; ${ps.nextContact} (hace ${nextDiff}d)</span>`;
            } else if (nextDiff === 0) {
                nextContactDisplay = `<span class="px-1 py-0.5 rounded text-xs font-bold bg-orange-100 text-orange-700">&#9888;&#65039; Hoy</span>`;
            } else {
                nextContactDisplay = `<span class="text-sm">${ps.nextContact}</span>`;
            }

            // Resaltar fila si hay urgencia
            if ((nextDiff !== null && nextDiff >= 0) || isInactive) {
                row.classList.add('bg-red-50');
            }

            row.innerHTML = `
                <td class="editable-cell" onclick="inlineEditPS(this,'${ps.id}','ownerName',event)">${ps.ownerName || '-'}</td>
                <td class="editable-cell" onclick="inlineEditPS(this,'${ps.id}','ownerPhone',event)">${ps.ownerPhone || '-'}</td>
                <td class="editable-cell" onclick="inlineEditPS(this,'${ps.id}','propertyAddress',event)">${ps.propertyAddress || '-'}</td>
                <td class="editable-cell" onclick="inlineEditPS(this,'${ps.id}','propertyZone',event)">${ps.propertyZone || '-'}</td>
                <td class="editable-cell" onclick="inlineEditPS(this,'${ps.id}','propertyRooms',event)">${ps.propertyRooms === 0 ? 'Estudio' : (ps.propertyRooms || '-')}</td>
                <td class="editable-cell" onclick="inlineEditPS(this,'${ps.id}','propertySqMeters',event)">${ps.propertySqMeters || '-'} m²</td>
                <td class="editable-cell" onclick="inlineEditPS(this,'${ps.id}','propertyElevator',event)">${getStatusText(ps.propertyElevator, 'propertyElevator')}</td>
                <td class="editable-cell" onclick="inlineEditPS(this,'${ps.id}','status',event)"><span class="px-2 py-1 rounded-full text-xs font-semibold ${getStatusColorClass(ps.status, 'privateSeller')}">${getStatusText(ps.status, 'privateSellerStatus')}</span></td>
                <td class="editable-cell" onclick="inlineEditPS(this,'${ps.id}','lastContact',event)">${lastContactDisplay}</td>
                <td class="editable-cell" onclick="inlineEditPS(this,'${ps.id}','nextContact',event)">${nextContactDisplay}</td>
                <td class="editable-cell" onclick="inlineEditPS(this,'${ps.id}','propertyURL',event)">${urlDisplay}</td>
                <td>
                    <div class="flex space-x-1 items-center">
                        <button data-action="view" data-id="${ps.id}" data-type="privateSeller" class="text-blue-600 hover:text-blue-800 p-1" title="Ver Detalles"><svg class="w-5 h-5" fill="none" stroke="currentColor" viewBox="0 0 24 24" xmlns="http://www.w3.org/2000/svg"><path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M15 12a3 3 0 11-6 0 3 3 0 016 0z"></path><path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M2.458 12C3.732 7.943 7.523 5 12 5c4.478 0 8.268 2.943 9.542 7-1.274 4.057-5.064 7-9.542 7-4.477 0-8.268-2.943-9.542-7z"></path></svg></button>
                        <button data-action="edit" data-id="${ps.id}" data-type="privateSeller" class="text-yellow-600 hover:text-yellow-800 p-1" title="Editar Seguimiento"><svg class="w-5 h-5" fill="none" stroke="currentColor" viewBox="0 0 24 24" xmlns="http://www.w3.org/2000/svg"><path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M11 5H6a2 2 0 00-2 2v11a2 2 0 002 2h11a2 2 0 002-2v-5m-1.414-9.414a2 2 0 112.828 2.828L11.828 15H9v-2.828l8.586-8.586z"></path></svg></button>
                        <button data-action="delete" data-id="${ps.id}" data-type="privateSeller" class="text-red-600 hover:text-red-800 p-1" title="Eliminar Seguimiento"><svg class="w-5 h-5" fill="none" stroke="currentColor" viewBox="0 0 24 24" xmlns="http://www.w3.org/2000/svg"><path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M19 7l-.867 12.142A2 2 0 0116.138 21H7.862a2 2 0 01-1.995-1.858L5 7m5 4v6m4-6v6m1-10V4a1 1 0 00-1-1h-4a1 1 0 00-1 1v3M4 7h16"></path></svg></button>
                        <button data-action="whatsapp" data-id="${ps.id}" data-type="privateSeller" class="btn-whatsapp p-1" title="Contactar por WhatsApp">
                            <svg xmlns="http://www.w3.org/2000/svg" class="h-4 w-4" viewBox="0 0 24 24" fill="currentColor"><path d="M.057 24l1.687-6.163c-1.041-1.804-1.588-3.849-1.587-5.946.003-6.556 5.338-11.891 11.893-11.891 3.181.001 6.167 1.24 8.413 3.488 2.245 2.248 3.481 5.236 3.48 8.414-.003 6.557-5.338 11.892-11.893 11.892-1.99-.001-3.951-.5-5.688-1.448l-6.305 1.654zm6.597-3.807c1.676.995 3.276 1.591 5.392 1.592 5.448 0 9.886-4.434 9.889-9.885.002-5.462-4.415-9.89-9.881-9.892-5.452 0-9.887 4.434-9.889 9.884-.001 2.225.651 3.891 1.746 5.634l-.999 3.648 3.742-.981zm11.387-5.464c-.074-.124-.272-.198-.57-.347-.297-.149-1.758-.868-2.031-.967-.272-.099-.47-.149-.669.149-.198.297-.768.967-.941 1.165-.173.198-.347.223-.644.074-.297-.149-1.255-.462-2.39-1.475-.883-.788-1.48-1.761-1.653-2.059-.173-.297-.018-.458.13-.606.134-.133.297-.347.446-.521.151-.172.2-.296.3-.495.099-.198.05-.372-.025-.521-.075-.148-.669-1.611-.916-2.206-.242-.579-.487-.501-.669-.51l-.57-.01c-.198 0-.47.074-.742.372-.272.297-1.04 1.016-1.04 2.479 0 1.462 1.065 2.875 1.213 3.074.149.198 2.096 3.2 5.076 4.487.709.306 1.262.489 1.694.626.712.226 1.36.194 1.872.118.571-.085 1.758-.719 2.006-1.413.248-.695.248-1.29.173-1.414z"/></svg>
                        </button>
                        <button data-action="schedule-gcal" data-id="${ps.id}" data-type="privateSeller" class="text-purple-600 hover:text-purple-800 dark:text-purple-400 dark:hover:text-purple-300 p-1" title="Agendar Seguimiento en Google Calendar">
                            <svg xmlns="http://www.w3.org/2000/svg" class="h-5 w-5" viewBox="0 0 20 20" fill="currentColor">
                                <path fill-rule="evenodd" d="M6 2a1 1 0 00-1 1v1H4a2 2 0 00-2 2v10a2 2 0 002 2h12a2 2 0 002-2V6a2 2 0 00-2-2h-1V3a1 1 0 10-2 0v1H7V3a1 1 0 00-1-1zm0 5a1 1 0 000 2h8a1 1 0 100-2H6z" clip-rule="evenodd" />
                            </svg>
                        </button>
                        <button onclick="convertToCartera('${ps.id}')" class="text-green-600 hover:text-green-800 dark:text-green-400 dark:hover:text-green-300 p-1" title="Convertir a Cartera (propietario acepta trabajar con nosotros)">
                            <svg xmlns="http://www.w3.org/2000/svg" class="h-5 w-5" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><rect x="2" y="7" width="20" height="14" rx="2" ry="2"/><path d="M16 21V5a2 2 0 0 0-2-2h-4a2 2 0 0 0-2 2v16"/><path d="M12 3v4m0 0l-2-2m2 2l2-2" /></svg>
                        </button>
                    </div>
                </td>
            `;
        });
    }
    addTableActionListeners('privateSellersTable', 'privateSeller');
}

function resetPrivateSellerFilters() {
    document.getElementById('filterPrivateSellerStatus').value = 'todos';
    document.getElementById('filterPrivateSellerZone').value = '';
    if (document.getElementById('filterPsUrgency')) document.getElementById('filterPsUrgency').value = 'todos';
    updatePrivateSellersTable();
    refreshNotificationBadges();
}

function showPrivateSellerDetailsModal(privateSellerId) {
    const ps = privateSellers.find(p => p.id === privateSellerId);
    if (ps) {
        document.getElementById('modalPrivateSellerOwnerName').textContent = ps.ownerName;
        const modalImage = document.getElementById('modalPrivateSellerPropertyImage');
         if (ps.propertyImage && ps.propertyImage !== "#") {
            modalImage.src = ps.propertyImage;
            modalImage.classList.remove('hidden');
        } else {
            modalImage.src = "#";
            modalImage.classList.add('hidden');
        }
        document.getElementById('modalPrivateSellerOwnerPhone').textContent = ps.ownerPhone || '-';
        document.getElementById('modalPrivateSellerOwnerEmail').textContent = ps.ownerEmail || '-';
        document.getElementById('modalPrivateSellerPropertyAddress').textContent = ps.propertyAddress;
        document.getElementById('modalPrivateSellerPropertyZone').textContent = ps.propertyZone || '-';
        document.getElementById('modalPrivateSellerPropertyFloor').textContent = ps.propertyFloor || '-';
        document.getElementById('modalPrivateSellerPropertyRooms').textContent = ps.propertyRooms === 0 ? 'Estudio' : (ps.propertyRooms || '-');
        document.getElementById('modalPrivateSellerPropertySqMeters').textContent = ps.propertySqMeters || '-';
        document.getElementById('modalPrivateSellerPropertyElevator').textContent = getStatusText(ps.propertyElevator, 'propertyElevator');
        document.getElementById('modalPrivateSellerStatus').textContent = getStatusText(ps.status, 'privateSellerStatus');
        const _psModalUrl = ps.propertyURL || ps.propertyUrl || '';
        document.getElementById('modalPrivateSellerPropertyURL').textContent = _psModalUrl || '-';
        document.getElementById('modalPrivateSellerComments').textContent = ps.comments || '-';
        document.getElementById('modalPrivateSellerLastContact').textContent = ps.lastContact || '-';
        document.getElementById('modalPrivateSellerNextContact').textContent = ps.nextContact || '-';

        document.getElementById('exportPrivateSellerPDFBtn').setAttribute('data-privateseller-id', ps.id);
        const viewOnlineBtn = document.getElementById('viewPrivateSellerPropertyOnlineBtn');
        viewOnlineBtn.setAttribute('data-privateseller-id', ps.id);
        if (_psModalUrl) {
            viewOnlineBtn.removeAttribute('disabled');
        } else {
            viewOnlineBtn.setAttribute('disabled', true);
        }

        document.getElementById('scheduleGCalPrivateSellerBtn').setAttribute('data-privateseller-id', ps.id);
        
        document.getElementById('editPrivateSellerModalBtn').setAttribute('data-privateseller-id', ps.id);
        document.getElementById('deletePrivateSellerModalBtn').setAttribute('data-privateseller-id', ps.id);
        
        document.getElementById('privateSellerDetailsModal').style.display = 'block';
    }
}

function savePrivateSellersToLocalStorage() {
    try {
        localStorage.setItem('mercatImmoPrivateSellersDB', JSON.stringify(privateSellers));
    } catch (e) {
         alert(`Error al guardar vendedores particulares: ${(e.name === 'QuotaExceededError' ? "Límite de almacenamiento excedido." : e.message)} (${AGENT_INFO.companyName})`);
    }
}

function loadPrivateSellersFromLocalStorage() {
    const saved = localStorage.getItem('mercatImmoPrivateSellersDB');
    if (saved) {
        try {
            privateSellers = JSON.parse(saved);
        } catch (error) {
            console.error("Error loading private sellers from localStorage:", error);
            privateSellers = [];
        }
    }
}


// Collaborators Functions
function prepareNewCollaboratorForm() {
    document.getElementById('collaboratorFormTitle').textContent = 'Añadir Nuevo Colaborador';
    document.getElementById('collaboratorForm').reset();
    currentEditingCollaboratorId = null;
    document.getElementById('collaboratorName').focus();
}

async function saveCollaborator() {
    const collaboratorData = {
        id: currentEditingCollaboratorId || Date.now().toString() + Math.random().toString(16).slice(2),
        assigned_to: currentUserEmail,
        collaboratorName: document.getElementById('collaboratorName').value.trim(),
        agencyName: document.getElementById('collaboratorAgencyName').value.trim(),
        phone: document.getElementById('collaboratorPhone').value.trim(),
        email: document.getElementById('collaboratorEmail').value.trim(),
        address: document.getElementById('collaboratorAddress').value.trim(),
        url: document.getElementById('collaboratorURL').value.trim(),
        fecha: document.getElementById('collaboratorFecha').value || null,
        comments: document.getElementById('collaboratorComments').value.trim(),
        pdfData: null,
        pdfName: null
    };

    if (!collaboratorData.collaboratorName) {
        alert(`El nombre del colaborador es obligatorio. (${AGENT_INFO.companyName})`);
        return;
    }

    await upsertCollaboratorInDB(collaboratorData);
    await loadCollaboratorsFromDB();
    updateCollaboratorsTable();
    prepareNewCollaboratorForm();
    alert(`Colaborador "${collaboratorData.collaboratorName}" ${currentEditingCollaboratorId ? 'actualizado' : 'guardado'} correctamente. (${AGENT_INFO.companyName})`);
}

function editCollaborator(collaboratorId) {
    const collab = collaborators.find(c => c.id === collaboratorId);
    if (collab) {
        document.getElementById('collaboratorFormTitle').textContent = `Editando Colaborador: ${collab.collaboratorName}`;
        document.getElementById('collaboratorId').value = collab.id;
        document.getElementById('collaboratorName').value = collab.collaboratorName;
        document.getElementById('collaboratorAgencyName').value = collab.agencyName;
        document.getElementById('collaboratorPhone').value = collab.phone;
        document.getElementById('collaboratorEmail').value = collab.email;
        document.getElementById('collaboratorAddress').value = collab.address;
        document.getElementById('collaboratorURL').value = collab.url;
        document.getElementById('collaboratorFecha').value = collab.fecha || '';
        document.getElementById('collaboratorComments').value = collab.comments;
        currentEditingCollaboratorId = collab.id;
        
        const formTabButton = document.querySelector('.tab-btn[data-tab="colaboradores"]');
        if(formTabButton) formTabButton.click();
        openFormPanel('collaboratorFormPanel', 'toggleCollaboratorFormBtn');
        document.getElementById('collaboratorName').focus();
    }
}

async function deleteCollaborator(collaboratorId) {
    const collabIndex = collaborators.findIndex(c => c.id === collaboratorId);
    if (collabIndex !== -1) {
        if (confirm(`¿Está seguro de que desea eliminar al colaborador "${collaborators[collabIndex].collaboratorName}"? (${AGENT_INFO.companyName})`)) {
            await deleteCollaboratorInDB(collaboratorId);
            await loadCollaboratorsFromDB();
            updateCollaboratorsTable();
             if (currentEditingCollaboratorId === collaboratorId) { 
                prepareNewCollaboratorForm();
            }
            alert(`Colaborador eliminado. (${AGENT_INFO.companyName})`);
            closeModal('collaboratorDetailsModal');
        }
    }
}

function updateCollaboratorsTable() {
    const tbody = document.querySelector('#collaboratorsTable tbody');
    const noDataMsg = document.getElementById('noCollaboratorsMessage');
    tbody.innerHTML = '';

    if (collaborators.length === 0) {
        noDataMsg.style.display = 'block';
    } else {
        noDataMsg.style.display = 'none';
        collaborators.forEach(collab => {
            const row = tbody.insertRow();
             const urlDisplay = collab.url ? `<a href="${collab.url.startsWith('http') ? collab.url : 'https://' + collab.url}" target="_blank" class="text-blue-500 hover:underline">${collab.url.length > 20 ? collab.url.substring(0,20) + '...' : collab.url}</a>` : '-';
            row.innerHTML = `
                <td>${collab.collaboratorName}</td>
                <td>${collab.agencyName || '-'}</td>
                <td>${collab.phone || '-'}</td>
                <td>${collab.email || '-'}</td>
                <td>${collab.address || '-'}</td>
                <td>${urlDisplay}</td>
                <td>${collab.fecha || '-'}</td>
                 <td>
                    <button data-action="attach-pdf" data-type="collaborator" data-id="${collab.id}" class="text-green-500 hover:text-green-700 dark:text-green-400 dark:hover:text-green-300 p-1" title="Adjuntar PDF (Colaborador)">
                       <svg xmlns="http://www.w3.org/2000/svg" class="h-5 w-5" viewBox="0 0 20 20" fill="currentColor"><path fill-rule="evenodd" d="M3 17a1 1 0 011-1h12a1 1 0 110 2H4a1 1 0 01-1-1zM6 10a1 1 0 011-1h6a1 1 0 110 2H7a1 1 0 01-1-1zm1 4a1 1 0 100 2h4a1 1 0 100-2H7zM3 3a1 1 0 000 2h14a1 1 0 100-2H3zm2 4a1 1 0 011-1h2a1 1 0 110 2H6a1 1 0 01-1-1z" clip-rule="evenodd" /></svg>
                    </button>
                    ${collab.pdfData ? `
                    <button data-action="view-pdf" data-type="collaborator" data-id="${collab.id}" class="text-blue-500 hover:text-blue-700 dark:text-blue-400 dark:hover:text-blue-300 ml-1 p-1" title="Ver ${collab.pdfName || 'PDF Colaborador'}">
                       <svg xmlns="http://www.w3.org/2000/svg" class="h-5 w-5" viewBox="0 0 20 20" fill="currentColor"><path fill-rule="evenodd" d="M4 4a2 2 0 012-2h4.586A2 2 0 0112 2.586L15.414 6A2 2 0 0116 7.414V16a2 2 0 01-2 2H6a2 2 0 01-2-2V4zm2 6a1 1 0 011-1h6a1 1 0 110 2H7a1 1 0 01-1-1zm1 3a1 1 0 100 2h6a1 1 0 100-2H7z" clip-rule="evenodd" /></svg>
                    </button>` : ''}
                </td>
                <td>
                    <div class="flex space-x-1">
                        <button data-action="view" data-id="${collab.id}" data-type="collaborator" class="text-blue-600 hover:text-blue-800 p-1" title="Ver Detalles"><svg class="w-5 h-5" fill="none" stroke="currentColor" viewBox="0 0 24 24" xmlns="http://www.w3.org/2000/svg"><path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M15 12a3 3 0 11-6 0 3 3 0 016 0z"></path><path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M2.458 12C3.732 7.943 7.523 5 12 5c4.478 0 8.268 2.943 9.542 7-1.274 4.057-5.064 7-9.542 7-4.477 0-8.268-2.943-9.542-7z"></path></svg></button>
                        <button data-action="edit" data-id="${collab.id}" data-type="collaborator" class="text-yellow-600 hover:text-yellow-800 p-1" title="Editar Colaborador"><svg class="w-5 h-5" fill="none" stroke="currentColor" viewBox="0 0 24 24" xmlns="http://www.w3.org/2000/svg"><path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M11 5H6a2 2 0 00-2 2v11a2 2 0 002 2h11a2 2 0 002-2v-5m-1.414-9.414a2 2 0 112.828 2.828L11.828 15H9v-2.828l8.586-8.586z"></path></svg></button>
                        <button data-action="delete" data-id="${collab.id}" data-type="collaborator" class="text-red-600 hover:text-red-800 p-1" title="Eliminar Colaborador"><svg class="w-5 h-5" fill="none" stroke="currentColor" viewBox="0 0 24 24" xmlns="http://www.w3.org/2000/svg"><path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M19 7l-.867 12.142A2 2 0 0116.138 21H7.862a2 2 0 01-1.995-1.858L5 7m5 4v6m4-6v6m1-10V4a1 1 0 00-1-1h-4a1 1 0 00-1 1v3M4 7h16"></path></svg></button>
                    </div>
                </td>
            `;
        });
    }
    addTableActionListeners('collaboratorsTable', 'collaborator');
}

function showCollaboratorDetailsModal(collaboratorId) {
    const collab = collaborators.find(c => c.id === collaboratorId);
    if (collab) {
        document.getElementById('modalCollaboratorName').textContent = collab.collaboratorName;
        document.getElementById('modalCollaboratorAgencyName').textContent = collab.agencyName || '-';
        document.getElementById('modalCollaboratorPhone').textContent = collab.phone || '-';
        document.getElementById('modalCollaboratorEmail').textContent = collab.email || '-';
        document.getElementById('modalCollaboratorAddress').textContent = collab.address || '-';
        document.getElementById('modalCollaboratorURL').textContent = collab.url || '-';
        document.getElementById('modalCollaboratorComments').textContent = collab.comments || '-';

        document.getElementById('exportCollaboratorPDFBtn').setAttribute('data-collaborator-id', collab.id);
        document.getElementById('editCollaboratorModalBtn').setAttribute('data-collaborator-id', collab.id);
        document.getElementById('deleteCollaboratorModalBtn').setAttribute('data-collaborator-id', collab.id);
        
        const modalPdfSection = document.getElementById('modalCollaboratorPdfSection');
        const modalViewPdfBtn = document.getElementById('modalCollaboratorViewPdfBtn');
        if (collab.pdfData) {
            modalViewPdfBtn.setAttribute('data-collaborator-id', collab.id);
            modalViewPdfBtn.textContent = `Ver ${collab.pdfName || 'PDF Adjunto (Colaborador)'}`;
            modalPdfSection.classList.remove('hidden');
        } else {
            modalPdfSection.classList.add('hidden');
        }

        document.getElementById('collaboratorDetailsModal').style.display = 'block';
    }
}

function saveCollaboratorsToLocalStorage() {
    try {
        localStorage.setItem('mercatImmoCollaboratorsDB', JSON.stringify(collaborators)); // Updated key
    } catch (e) {
        alert(`Error al guardar Colaboradores: ${(e.name === 'QuotaExceededError' ? "Límite de almacenamiento excedido." : e.message)} (${AGENT_INFO.companyName})`);
    }
}
function loadCollaboratorsFromLocalStorage() {
    const saved = localStorage.getItem('mercatImmoCollaboratorsDB'); // Updated key
    if (saved) {
        try {
            collaborators = JSON.parse(saved);
        } catch (error) {
            console.error("Error loading collaborators from localStorage:", error);
            collaborators = [];
        }
    }
}

// Cross-referencing
function performCrossReferencing() {
    const resultsContainer = document.getElementById('cruceResults');
    resultsContainer.innerHTML = ''; 

    const activeClients = clients.filter(c => c.status === 'activo' || c.status === 'seguimiento');

    if (activeClients.length === 0 || properties.length === 0) {
        resultsContainer.innerHTML = '<p class="text-gray-500">No hay clientes activos o propiedades para realizar el cruce.</p>';
        return;
    }
    
    let matchesFound = false;

    activeClients.forEach(client => {
        const clientMatches = [];
        properties.forEach(prop => {
            if (isMatch(client, prop)) {
                clientMatches.push(prop);
            }
        });

        if (clientMatches.length > 0) {
            matchesFound = true;
            const clientCard = document.createElement('div');
            clientCard.className = 'bg-white dark:bg-gray-800 rounded-lg shadow p-6 border dark:border-gray-700';
            
            let clientInfoHTML = `
                <div class="flex items-center justify-between mb-1">
                    <h3 class="text-lg font-bold text-beige-300 dark:text-beige-100">${client.name}</h3>
                    ${client.phone ? `<button onclick="openWhatsAppModal('client','${client.id}')" class="btn-whatsapp text-xs px-3 py-1.5 rounded flex items-center gap-1"><svg xmlns='http://www.w3.org/2000/svg' class='h-3.5 w-3.5' viewBox='0 0 24 24' fill='currentColor'><path d='M.057 24l1.687-6.163c-1.041-1.804-1.588-3.849-1.587-5.946.003-6.556 5.338-11.891 11.893-11.891 3.181.001 6.167 1.24 8.413 3.488 2.245 2.248 3.481 5.236 3.48 8.414-.003 6.557-5.338 11.892-11.893 11.892-1.99-.001-3.951-.5-5.688-1.448l-6.305 1.654zm6.597-3.807c1.676.995 3.276 1.591 5.392 1.592 5.448 0 9.886-4.434 9.889-9.885.002-5.462-4.415-9.89-9.881-9.892-5.452 0-9.887 4.434-9.889 9.884-.001 2.225.651 3.891 1.746 5.634l-.999 3.648 3.742-.981zm11.387-5.464c-.074-.124-.272-.198-.57-.347-.297-.149-1.758-.868-2.031-.967-.272-.099-.47-.149-.669.149-.198.297-.768.967-.941 1.165-.173.198-.347.223-.644.074-.297-.149-1.255-.462-2.39-1.475-.883-.788-1.48-1.761-1.653-2.059-.173-.297-.018-.458.13-.606.134-.133.297-.347.446-.521.151-.172.2-.296.3-.495.099-.198.05-.372-.025-.521-.075-.148-.669-1.611-.916-2.206-.242-.579-.487-.501-.669-.51l-.57-.01c-.198 0-.52.074-.792.372s-1.04 1.016-1.04 2.479 1.065 2.876 1.213 3.074c.149.198 2.095 3.2 5.076 4.487.709.306 1.263.489 1.694.626.712.226 1.36.194 1.872.118.571-.085 1.758-.719 2.006-1.413.248-.695.248-1.29.173-1.414z'/></svg> WhatsApp ${client.phone}</button>` : ''}
                </div>
                <p class="text-sm text-gray-500 dark:text-gray-400 mb-4">
                    Busca en <strong class="text-gray-600 dark:text-gray-300">${client.zone || 'N/A'}</strong> | 
                    Precio Máx: <strong class="text-gray-600 dark:text-gray-300">${formatCurrency(client.priceMax)}</strong> |
                    Habitaciones: <strong class="text-gray-600 dark:text-gray-300">${client.numRooms || 'N/A'}</strong>
                </p>
                <div class="mt-4 space-y-4">
            `;
            
            clientMatches.forEach(prop => {
                const imageSrc = (prop.image && prop.image !== "#") ? prop.image : 'https://via.placeholder.com/150x100.png?text=Sin+Imagen';
                clientInfoHTML += `
                    <div class="flex items-start p-3 border-b dark:border-gray-700 last:border-b-0">
                        <img src="${imageSrc}" alt="Propiedad" class="matched-property-thumbnail" onclick="showPropertyDetailsModal('${prop.id}')">
                        <div class="flex-1">
                             <h4 class="font-semibold text-gray-800 dark:text-gray-200">${prop.address}${prop.propertyRef ? ` <span class="text-xs text-gray-400 font-mono">${prop.propertyRef}</span>` : ''}</h4>
                             <p class="text-sm text-gray-600 dark:text-gray-400">
                                <strong class="text-lg text-green-600 dark:text-green-400">${formatCurrency(prop.price)}</strong> - 
                                ${prop.rooms || 'N/A'} hab. - 
                                ${prop.sqMeters || 'N/A'} m² - 
                                Vendedor: ${prop.sellerName || 'N/A'}
                             </p>
                             <div class="mt-2 flex items-center gap-3">
                                <button onclick="showPropertyDetailsModal('${prop.id}')" class="text-sm text-blue-500 hover:underline">Ver detalles</button>
                                ${prop.sellerPhone ? `<button onclick="openWhatsAppModal('client','${client.id}')" class="btn-whatsapp text-xs px-2 py-1 rounded flex items-center gap-1"><svg xmlns='http://www.w3.org/2000/svg' class='h-3 w-3' viewBox='0 0 24 24' fill='currentColor'><path d='M.057 24l1.687-6.163c-1.041-1.804-1.588-3.849-1.587-5.946.003-6.556 5.338-11.891 11.893-11.891 3.181.001 6.167 1.24 8.413 3.488 2.245 2.248 3.481 5.236 3.48 8.414-.003 6.557-5.338 11.892-11.893 11.892-1.99-.001-3.951-.5-5.688-1.448l-6.305 1.654zm6.597-3.807c1.676.995 3.276 1.591 5.392 1.592 5.448 0 9.886-4.434 9.889-9.885.002-5.462-4.415-9.89-9.881-9.892-5.452 0-9.887 4.434-9.889 9.884-.001 2.225.651 3.891 1.746 5.634l-.999 3.648 3.742-.981zm11.387-5.464c-.074-.124-.272-.198-.57-.347-.297-.149-1.758-.868-2.031-.967-.272-.099-.47-.149-.669.149-.198.297-.768.967-.941 1.165-.173.198-.347.223-.644.074-.297-.149-1.255-.462-2.39-1.475-.883-.788-1.48-1.761-1.653-2.059-.173-.297-.018-.458.13-.606.134-.133.297-.347.446-.521.151-.172.2-.296.3-.495.099-.198.05-.372-.025-.521-.075-.148-.669-1.611-.916-2.206-.242-.579-.487-.501-.669-.51l-.57-.01c-.198 0-.52.074-.792.372s-1.04 1.016-1.04 2.479 1.065 2.876 1.213 3.074c.149.198 2.095 3.2 5.076 4.487.709.306 1.263.489 1.694.626.712.226 1.36.194 1.872.118.571-.085 1.758-.719 2.006-1.413.248-.695.248-1.29.173-1.414z'/></svg> Enviar a ${client.name.split(' ')[0]}</button>` : ''}
                             </div>
                        </div>
                    </div>
                `;
            });

            clientInfoHTML += `</div>`; // Close space-y-4
            clientCard.innerHTML = clientInfoHTML;
            resultsContainer.appendChild(clientCard);
        }
    });

    if (!matchesFound) {
        resultsContainer.innerHTML = '<p class="text-gray-500">No se encontraron coincidencias para ningún cliente activo.</p>';
    }
}

// --- MOTOR DE MATCHING CON SCORE NUMÉRICO ---
function scoreMatch(client, prop) {
    let score = 0;
    const maxScore = 10;
    const details = [];

    // Precio (peso 3)
    if (client.priceMax && prop.price) {
        if (prop.price <= client.priceMax) {
            score += 3;
            details.push({ label: 'Precio', met: true });
        } else {
            details.push({ label: 'Precio', met: false });
        }
    } else {
        score += 3;
        details.push({ label: 'Precio', met: true, assumed: true });
    }

    // Zona (peso 3)
    const clientZones = (client.zone || '').toLowerCase().split(/,|\s*y\s*|\s*o\s*/).map(z => z.trim()).filter(z => z);
    const propAddress = (prop.address || '').toLowerCase();
    if (clientZones.length > 0) {
        if (clientZones.some(zone => propAddress.includes(zone))) {
            score += 3;
            details.push({ label: 'Zona', met: true });
        } else {
            details.push({ label: 'Zona', met: false });
        }
    } else {
        score += 3;
        details.push({ label: 'Zona', met: true, assumed: true });
    }

    // Habitaciones (peso 2)
    const clientRoomsRaw = (client.numRooms || '').toString();
    const propRooms = prop.rooms;
    if (clientRoomsRaw) {
        const clientRoomsOptions = clientRoomsRaw.split(/\s*o\s*|\s*,\s*/).map(r => parseInt(r.match(/\d+/)?.[0])).filter(n => !isNaN(n));
        let roomsOk = false;
        if (clientRoomsOptions.length > 0) {
            roomsOk = clientRoomsOptions.some(cr => propRooms >= cr);
        } else if (clientRoomsRaw.includes('+') && propRooms >= parseInt(clientRoomsRaw)) {
            roomsOk = true;
        } else if (propRooms >= parseInt(clientRoomsRaw)) {
            roomsOk = true;
        }
        if (roomsOk) { score += 2; details.push({ label: 'Habitaciones', met: true }); }
        else { details.push({ label: 'Habitaciones', met: false }); }
    } else {
        score += 2;
        details.push({ label: 'Habitaciones', met: true, assumed: true });
    }

    // Ascensor (peso 1)
    let elevatorOk = false;
    if (client.elevator === 'si' && prop.elevator === 'si') {
        elevatorOk = true;
    } else if (client.elevator !== 'si') {
        let clientFlexibility = 99;
        if ((client.elevator || '').startsWith('no_indispensable_')) {
            clientFlexibility = parseInt(client.elevator.slice(-1));
        }
        let propFloorNum = parseInt((prop.propertyFloor || '').match(/\d+/)?.[0]);
        if (isNaN(propFloorNum)) {
            propFloorNum = 0;
            if (String(prop.propertyFloor || '').toLowerCase().includes('ático')) propFloorNum = 5;
        }
        if (prop.elevator === 'si' || propFloorNum <= clientFlexibility) elevatorOk = true;
    }
    if (elevatorOk) { score += 1; details.push({ label: 'Ascensor', met: true }); }
    else { details.push({ label: 'Ascensor', met: false }); }

    // Metros cuadrados (peso 1)
    if (client.minSqMeters || client.maxSqMeters) {
        let sqOk = true;
        if (client.minSqMeters && prop.sqMeters < client.minSqMeters) sqOk = false;
        if (client.maxSqMeters && prop.sqMeters > client.maxSqMeters) sqOk = false;
        if (sqOk) { score += 1; details.push({ label: 'm²', met: true }); }
        else { details.push({ label: 'm²', met: false }); }
    } else {
        score += 1;
        details.push({ label: 'm²', met: true, assumed: true });
    }

    const pct = Math.round((score / maxScore) * 100);
    let label = pct >= 80 ? '🔥 Excelente' : pct >= 60 ? '✅ Bueno' : pct >= 40 ? '⚠️ Parcial' : '❌ Bajo';
    return { score, maxScore, pct, label, details };
}

function isMatch(client, prop) {
    return scoreMatch(client, prop).pct >= 50;
}

// ─── CRUCE CLIENTES ↔ CARTERA ─────────────────────────────────────────────────────
function scoreMatchCartera(client, entry) {
    // entry: { price, propertyZone, comments, propertyRef, ownerName, ownerPhone }
    let score = 0;
    const maxScore = 6;
    const details = [];

    // Precio (peso 3)
    if (client.priceMax && entry.price) {
        if (entry.price <= client.priceMax) {
            score += 3; details.push({ label: 'Precio', met: true });
        } else {
            details.push({ label: 'Precio', met: false });
        }
    } else {
        score += 3; details.push({ label: 'Precio', met: true, assumed: true });
    }

    // Zona (peso 3): compara client.zone con entry.propertyZone + comments
    const clientZones = (client.zone || '').toLowerCase().split(/,|\s*y\s*|\s*o\s*/).map(z => z.trim()).filter(z => z);
    const entryText = ((entry.propertyZone || '') + ' ' + (entry.comments || '')).toLowerCase();
    if (clientZones.length > 0) {
        if (clientZones.some(z => entryText.includes(z))) {
            score += 3; details.push({ label: 'Zona', met: true });
        } else {
            details.push({ label: 'Zona', met: false });
        }
    } else {
        score += 3; details.push({ label: 'Zona', met: true, assumed: true });
    }

    const pct = Math.round((score / maxScore) * 100);
    const label = pct >= 80 ? '\uD83D\uDD25 Excelente' : pct >= 60 ? '\u2705 Bueno' : pct >= 40 ? '\u26A0\uFE0F Parcial' : '\u274C Bajo';
    return { pct, label, details };
}

function performCruceCartera() {
    const resultsContainer = document.getElementById('cruceCarteraResults');
    const countEl = document.getElementById('cruceCarteraCount');
    resultsContainer.innerHTML = '';

    const activeClients = clients.filter(c => c.status === 'activo' || c.status === 'seguimiento');

    if (activeClients.length === 0 || cartera.length === 0) {
        resultsContainer.innerHTML = '<p class="text-gray-500">No hay clientes activos o entradas de Cartera para realizar el cruce.</p>';
        if (countEl) countEl.textContent = '';
        return;
    }

    let totalMatches = 0;
    let matchesFound = false;

    activeClients.forEach(client => {
        const clientMatches = cartera
            .map(entry => ({ entry, result: scoreMatchCartera(client, entry) }))
            .filter(x => x.result.pct >= 50)
            .sort((a, b) => b.result.pct - a.result.pct);

        if (clientMatches.length === 0) return;
        matchesFound = true;
        totalMatches += clientMatches.length;

        const card = document.createElement('div');
        card.className = 'bg-white dark:bg-gray-800 rounded-lg shadow p-6 border dark:border-gray-700';

        const waBtn = client.phone
            ? `<button onclick="openWhatsAppModal('client','${client.id}')" class="btn-whatsapp text-xs px-3 py-1.5 rounded flex items-center gap-1"><svg xmlns='http://www.w3.org/2000/svg' class='h-3.5 w-3.5' viewBox='0 0 24 24' fill='currentColor'><path d='M.057 24l1.687-6.163c-1.041-1.804-1.588-3.849-1.587-5.946.003-6.556 5.338-11.891 11.893-11.891 3.181.001 6.167 1.24 8.413 3.488 2.245 2.248 3.481 5.236 3.48 8.414-.003 6.557-5.338 11.892-11.893 11.892-1.99-.001-3.951-.5-5.688-1.448l-6.305 1.654zm6.597-3.807c1.676.995 3.276 1.591 5.392 1.592 5.448 0 9.886-4.434 9.889-9.885.002-5.462-4.415-9.89-9.881-9.892-5.452 0-9.887 4.434-9.889 9.884-.001 2.225.651 3.891 1.746 5.634l-.999 3.648 3.742-.981zm11.387-5.464c-.074-.124-.272-.198-.57-.347-.297-.149-1.758-.868-2.031-.967-.272-.099-.47-.149-.669.149-.198.297-.768.967-.941 1.165-.173.198-.347.223-.644.074-.297-.149-1.255-.462-2.39-1.475-.883-.788-1.48-1.761-1.653-2.059-.173-.297-.018-.458.13-.606.134-.133.297-.347.446-.521.151-.172.2-.296.3-.495.099-.198.05-.372-.025-.521-.075-.148-.669-1.611-.916-2.206-.242-.579-.487-.501-.669-.51l-.57-.01c-.198 0-.52.074-.792.372s-1.04 1.016-1.04 2.479 1.065 2.876 1.213 3.074c.149.198 2.095 3.2 5.076 4.487.709.306 1.263.489 1.694.626.712.226 1.36.194 1.872.118.571-.085 1.758-.719 2.006-1.413.248-.695.248-1.29.173-1.414z'/></svg> WhatsApp ${client.phone}</button>`
            : '';

        let html = `
            <div class="flex items-center justify-between mb-1">
                <h3 class="text-lg font-bold text-beige-300 dark:text-beige-100 cursor-pointer hover:underline" onclick="showClientDetailsModal('${client.id}')" title="Ver ficha del comprador">${client.name} <span class="text-xs font-normal text-indigo-400 ml-1">👁 ficha</span></h3>
                ${waBtn}
            </div>
            <p class="text-sm text-gray-500 dark:text-gray-400 mb-4">
                Busca en <strong class="text-gray-600 dark:text-gray-300">${client.zone || 'N/A'}</strong> |
                Precio Máx: <strong class="text-gray-600 dark:text-gray-300">${formatCurrency(client.priceMax)}</strong> |
                Hab: <strong class="text-gray-600 dark:text-gray-300">${client.numRooms || 'N/A'}</strong>
            </p>
            <div class="space-y-3">
        `;

        clientMatches.forEach(({ entry, result }) => {
            const pctColor = result.pct >= 80 ? 'bg-green-500' : result.pct >= 60 ? 'bg-blue-500' : 'bg-yellow-500';
            const tagsHtml = result.details.map(d =>
                `<span class="px-1.5 py-0.5 rounded text-xs ${d.assumed ? 'bg-gray-100 text-gray-400' : d.met ? 'bg-green-100 text-green-700' : 'bg-red-100 text-red-600'}">${d.assumed ? '' : d.met ? '\u2713' : '\u2717'} ${d.label}</span>`
            ).join(' ');

            html += `
                <div class="flex items-start justify-between p-4 border dark:border-gray-700 rounded-lg bg-gray-50 dark:bg-gray-700/40">
                    <div class="flex-1 min-w-0">
                        <div class="flex items-center gap-2 mb-1">
                            ${entry.propertyRef ? `<span class="text-xs font-mono bg-purple-100 dark:bg-purple-900 text-purple-700 dark:text-purple-300 px-1.5 py-0.5 rounded">${entry.propertyRef}</span>` : ''}
                            <span class="font-semibold text-sm text-gray-800 dark:text-gray-200">${entry.ownerName || '—'}</span>
                            ${entry.ownerPhone ? `<span class="text-xs text-gray-500">${entry.ownerPhone}</span>` : ''}
                        </div>
                        <div class="text-sm text-gray-600 dark:text-gray-400 mb-2">
                            ${entry.propertyZone ? `<span class="mr-2 cursor-pointer hover:text-indigo-400" onclick="showCarteraDetails('${entry.id}')" title="Ver ficha">📍 ${entry.propertyZone} 👁</span>` : ''}
                            ${entry.price ? `<strong class="text-green-600 dark:text-green-400">${formatCurrency(entry.price)}</strong>` : ''}
                        </div>
                        <div class="flex flex-wrap gap-1">${tagsHtml}</div>
                        <div class="mt-1.5 w-full bg-gray-200 dark:bg-gray-600 rounded-full h-1.5">
                            <div class="${pctColor} h-1.5 rounded-full" style="width:${result.pct}%"></div>
                        </div>
                        ${entry.comments ? `<p class="text-xs text-gray-400 mt-1.5 truncate" title="${entry.comments.replace(/"/g,'&quot;')}">${entry.comments.substring(0,120)}${entry.comments.length > 120 ? '...' : ''}</p>` : ''}
                    </div>
                    <div class="ml-3 flex flex-col items-end gap-2 flex-shrink-0">
                        <span class="font-bold text-xs text-white px-2 py-0.5 rounded-full ${pctColor}">${result.pct}% ${result.label}</span>
                        ${entry.ownerPhone ? `<button onclick="openWhatsAppModal('client','${client.id}')" class="btn-whatsapp text-xs px-2 py-1 rounded">Contactar</button>` : ''}
                    </div>
                </div>
            `;
        });

        html += '</div>';
        card.innerHTML = html;
        resultsContainer.appendChild(card);
    });

    if (!matchesFound) {
        resultsContainer.innerHTML = '<p class="text-gray-500">No se encontraron coincidencias entre clientes activos y la cartera actual.</p>';
        if (countEl) countEl.textContent = '';
    } else {
        if (countEl) countEl.textContent = `${totalMatches} coincidencias encontradas`;
    }
}


// --- ZOOM IMAGE MODAL ---
function zoomPropertyImage(imageSrc) {
    const modal = document.getElementById('imageZoomModal');
    const img = document.getElementById('zoomedImage');
    if(modal && img) {
        img.src = imageSrc;
        modal.style.display = 'flex';
    }
}


// --- IMPORT/EXPORT (will need refactoring for Supabase) ---
function exportDBtoJSON() {
    const data = {
        clients: clients,
        properties: properties,
        collaborators: collaborators,
        privateSellers: privateSellers
    };
    const blob = new Blob([JSON.stringify(data, null, 2)], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `mercat_inmo_backup_${new Date().toISOString().split('T')[0]}.json`;
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
    setTimeout(() => URL.revokeObjectURL(url), 1000);
    alert(`Base de datos exportada a JSON. (${AGENT_INFO.companyName})`);
}

function handleJSONImport(event) {
    const file = event.target.files[0];
    if (file) {
        if (!confirm(`¿Está seguro de que desea reemplazar TODOS los datos actuales con los del archivo "${file.name}"? Esta acción no se puede deshacer. (${AGENT_INFO.companyName})`)) {
            event.target.value = ''; 
            return;
        }
        const reader = new FileReader();
        reader.onload = (e) => {
            try {
                const data = JSON.parse(e.target.result);
                if (data.clients || data.properties || data.collaborators || data.privateSellers) {
                    clients = data.clients || [];
                    properties = data.properties || [];
                    collaborators = data.collaborators || [];
                    privateSellers = data.privateSellers || [];

                    saveClientsToLocalStorage();
                    savePropertiesToLocalStorage();
                    saveCollaboratorsToLocalStorage();
                    savePrivateSellersToLocalStorage();
                    
                    updateAllTables();
                    alert(`Datos importados correctamente desde "${file.name}". La página se recargará.`);
                    location.reload();
                } else {
                    alert(`El archivo JSON no tiene el formato esperado. (${AGENT_INFO.companyName})`);
                }
            } catch (error) {
                alert(`Error al procesar el archivo JSON: ${error.message} (${AGENT_INFO.companyName})`);
            } finally {
                 event.target.value = ''; 
            }
        };
        reader.readAsText(file);
    }
}

function updateAllTables() {
    updateClientsTable();
    updatePropertiesTable();
    updateCollaboratorsTable();
    updatePrivateSellersTable();
}


// --- XLSX IMPORT/EXPORT ---
function exportDBtoXLSX() {
    // 1. Clients
    const clientData = clients.map(c => ({
        "ID Cliente": c.id, "Nombre Completo": c.name, "Teléfono": c.phone, "Email": c.email, 
        "Precio Máximo (€)": c.priceMax, "Zona(s) de Interés": c.zone,
        "Hipoteca Aprobada": getStatusText(c.mortgageApproved, 'mortgage'), 
        "Estado Cliente": getStatusText(c.status, 'clientStatus'), 
        "Nº Habitaciones Indispensables": c.numRooms, "Ascensor Preferencia": getStatusText(c.elevator, 'elevator'), 
        "Metros Mínimos (m²)": c.minSqMeters, "Metros Máximos (m²)": c.maxSqMeters, 
        "Comentarios Adicionales Cliente": c.comments, "Nombre PDF Adjunto Cliente": c.pdfName
    }));
    const wsClients = XLSX.utils.json_to_sheet(clientData, { header: XLSX_HEADERS_CLIENTS });

    // 2. Properties
    const propertyData = properties.map(p => ({
        "ID Propiedad": p.id, "Dirección/Referencia": p.address, "Precio Venta (€)": p.price,
        "Nombre Vendedor/Agencia": p.sellerName, "Teléfono Vendedor": p.sellerPhone, 
        "Tipo Vendedor/Origen": getStatusText(p.sellerType, 'sellerType'),
        "Planta Inmueble": p.propertyFloor, "Metros Cuadrados (m²)": p.sqMeters, "Nº Habitaciones": p.rooms,
        "Nº Baños": p.baths, "Ascensor Propiedad": getStatusText(p.elevator, 'propertyElevator'),
        "URL Anuncio": p.propertyURL, "Comentarios Propiedad": p.comments, "Nombre Imagen Propiedad": p.imageName
    }));
    const wsProperties = XLSX.utils.json_to_sheet(propertyData, { header: XLSX_HEADERS_PROPERTIES });
    
    // 3. Collaborators
    const collaboratorData = collaborators.map(c => ({
        "ID Colaborador": c.id, "Nombre Colaborador": c.collaboratorName, "Nombre Agencia": c.agencyName,
        "Teléfono": c.phone, "Email": c.email, "Dirección": c.address, "URL": c.url, "Comentarios": c.comments,
        "Nombre PDF Adjunto": c.pdfName
    }));
    const wsCollaborators = XLSX.utils.json_to_sheet(collaboratorData, { header: XLSX_HEADERS_COLLABORATORS });

    // 4. Private Sellers
     const privateSellerData = privateSellers.map(ps => ({
        "ID Particular Seguimiento": ps.id, "Nombre Propietario": ps.ownerName, "Teléfono Propietario": ps.ownerPhone, 
        "Email Propietario": ps.ownerEmail, "Dirección Inmueble": ps.propertyAddress, "Zona Inmueble": ps.propertyZone,
        "Planta Inmueble": ps.propertyFloor, "Nº Habitaciones": ps.propertyRooms, "Metros Cuadrados (m²)": ps.propertySqMeters,
        "Ascensor Inmueble": getStatusText(ps.propertyElevator, 'propertyElevator'),
        "URL Anuncio": ps.propertyURL, "Estado Seguimiento": getStatusText(ps.status, 'privateSellerStatus'),
        "Comentarios Seguimiento": ps.comments, "Nombre Imagen Inmueble": ps.propertyImageName
    }));
    const wsPrivateSellers = XLSX.utils.json_to_sheet(privateSellerData, { header: XLSX_HEADERS_PRIVATE_SELLERS });


    const wb = XLSX.utils.book_new();
    XLSX.utils.book_append_sheet(wb, wsClients, "Clientes Compradores");
    XLSX.utils.book_append_sheet(wb, wsProperties, "Propiedades");
    XLSX.utils.book_append_sheet(wb, wsCollaborators, "Colaboradores");
    XLSX.utils.book_append_sheet(wb, wsPrivateSellers, "Seguimiento Particulares");

    XLSX.writeFile(wb, `mercat_inmo_backup_${new Date().toISOString().split('T')[0]}.xlsx`);
    alert(`Base de datos exportada a XLSX. (${AGENT_INFO.companyName})`);
}

function handleXLSXImport(event) {
     const file = event.target.files[0];
    if (file) {
         if (!confirm(`¿Está seguro de que desea reemplazar TODOS los datos actuales con los del archivo XLSX "${file.name}"? Esta acción no se puede deshacer. (${AGENT_INFO.companyName})`)) {
            event.target.value = ''; 
            return;
        }
        const reader = new FileReader();
        reader.onload = (e) => {
            try {
                const data = e.target.result;
                const workbook = XLSX.read(data, { type: 'binary' });

                // Process Clients
                const clientsSheet = workbook.Sheets["Clientes Compradores"];
                if (clientsSheet) {
                    const clientJson = XLSX.utils.sheet_to_json(clientsSheet);
                    // TODO: Create a reverse map for getStatusText
                    clients = clientJson.map(row => ({
                         id: row["ID Cliente"], name: row["Nombre Completo"], phone: row["Teléfono"], email: row["Email"],
                         priceMax: row["Precio Máximo (€)"], zone: row["Zona(s) de Interés"],
                         mortgageApproved: 'no', // Placeholder
                         status: 'seguimiento', // Placeholder
                         numRooms: row["Nº Habitaciones Indispensables"], elevator: 'indiferente', // Placeholder
                         minSqMeters: row["Metros Mínimos (m²)"], maxSqMeters: row["Metros Máximos (m²)"],
                         comments: row["Comentarios Adicionales Cliente"], pdfName: row["Nombre PDF Adjunto Cliente"], pdfData: null
                    }));
                }

                // Process Properties, Collaborators, PrivateSellers similarly...
                alert(`Importación desde XLSX está en desarrollo. Solo la hoja de Clientes es parcialmente importada. (${AGENT_INFO.companyName})`);

                saveClientsToLocalStorage();
                updateAllTables();
                // location.reload();

            } catch (error) {
                 alert(`Error al procesar el archivo XLSX: ${error.message} (${AGENT_INFO.companyName})`);
            } finally {
                event.target.value = '';
            }
        };
        reader.readAsBinaryString(file);
    }
}


// =============================================
// SEGUIMIENTO PARTICULARES — Import / Export
// =============================================

function normalizePhone(phone) {
    if (!phone) return '';
    return phone.toString().replace(/[\s\-().+]/g, '').replace(/^34/, '');
}

function getPrivateSellersDeduped() {
    const seen = new Set();
    return privateSellers.filter(ps => {
        const n = normalizePhone(ps.ownerPhone);
        if (!n) return true; // sin teléfono → siempre incluir
        if (seen.has(n)) return false;
        seen.add(n);
        return true;
    });
}

function mapExternalStatusToInternal(status) {
    if (!status) return 'seguimiento';
    const s = status.toLowerCase().trim();
    if (s.includes('publicado')) return 'activo';
    if ((s.includes('disponible') || s.includes('colaborar')) && !s.includes('no_') && !s.includes('no dis')) return 'activo';
    if (s.includes('seguimiento')) return 'seguimiento';
    if (s.includes('no') || s.includes('vendeo') || s.includes('vendido') || s.includes('quitado') || s.includes('quito')) return 'no_activo';
    return 'seguimiento';
}

async function processImportedPrivateSellers(rows, filename) {
    if (!rows || rows.length < 2) {
        alert('El archivo no contiene datos válidos.');
        return;
    }

    // Detect header row and map column indices
    const headers = rows[0].map(h => h.toString().trim().toLowerCase());
    const col = (aliases) => {
        const idx = headers.findIndex(h => aliases.some(a => h.includes(a)));
        return idx >= 0 ? idx : -1;
    };
    const iPhone   = col(['numero', 'teléfono', 'telefono', 'phone']);
    const iName    = col(['nome pro', 'nombre pro', 'nombre', 'name', 'propietario']);
    const iURL     = col(['enlace', 'url', 'link']);
    const iComment = col(['comentario']);
    const iPrice   = col(['precio', 'price']);
    const iZone    = col(['zona', 'zone']);
    const iStatus  = col(['situaci', 'estado', 'status']);

    const getCell = (row, idx, fallback) => idx >= 0 ? (row[idx] || '').toString().trim() : fallback;

    // Track the most recent date-divider to tag imported records
    let currentDateLabel = '';
    const newEntries = [];

    for (let i = 1; i < rows.length; i++) {
        const row = rows[i];
        const phone   = getCell(row, iPhone,   row[0] || '');
        const name    = getCell(row, iName,    row[1] || '');
        const url     = getCell(row, iURL,     row[2] || '');
        const comment = getCell(row, iComment, row[3] || '');
        const price   = getCell(row, iPrice,   row[4] || '');
        const zone    = getCell(row, iZone,    row[5] || '');
        const status  = getCell(row, iStatus,  row[6] || '');

        // Detect date-divider rows (e.g. "09/03", "16/03/26")
        if (/^\d{1,2}[\/\-]\d{2}/.test(phone.toString()) && !url && !name) {
            currentDateLabel = phone.toString().trim();
            continue;
        }
        // Skip truly empty rows
        if (!phone && !name && !url) continue;
        // Skip obvious non-data entries
        if (['chat', 'aitor', 'idealista'].includes(phone.toLowerCase())) continue;

        const priceNote  = (price && price !== '$0.00' && price !== '0') ? `[Precio: ${price}] ` : '';
        const dateNote   = currentDateLabel ? `[${currentDateLabel}] ` : '';
        const fullComment = dateNote + priceNote + comment;

        newEntries.push({
            id: Date.now().toString(36) + Math.random().toString(36).slice(2),
            ownerName: name,
            ownerPhone: phone,
            propertyZone: zone,
            propertyURL: url || null,
            status: mapExternalStatusToInternal(status),
            comments: fullComment.trim(),
            propertyImageName: null,
            propertyImage: null
        });
    }

    if (newEntries.length === 0) {
        alert('No se encontraron registros válidos en el archivo.');
        return;
    }

    // Build set of existing normalized phones
    const existingPhones = new Set(privateSellers.map(ps => normalizePhone(ps.ownerPhone)).filter(Boolean));

    let skipped = 0;
    const toAdd = [];
    const seenInBatch = new Set();

    for (const entry of newEntries) {
        const nPhone = normalizePhone(entry.ownerPhone);
        if (nPhone && (existingPhones.has(nPhone) || seenInBatch.has(nPhone))) {
            skipped++;
            continue;
        }
        if (nPhone) seenInBatch.add(nPhone);
        toAdd.push(entry);
    }

    if (toAdd.length === 0) {
        alert(`No se encontraron registros nuevos para importar (todos eran duplicados por teléfono). (${AGENT_INFO.companyName})`);
        return;
    }

    // Batch upsert — excluir campos que no existen en la tabla Supabase
    const dbRows = toAdd.map(entry => {
        const row = { ...entry };
        delete row.propertyImage;
        delete row.propertyImageName;
        return row;
    });
    const { error: batchError } = await supabaseClient
        .from('private_sellers')
        .upsert(dbRows, { onConflict: 'id' });

    if (batchError) {
        console.error('Batch upsert error completo:', JSON.stringify(batchError, null, 2));
        const detail = batchError.details || batchError.hint || batchError.message || JSON.stringify(batchError);
        alert(`Error al guardar en Supabase:\n\n${batchError.message}\n${detail}\n\n(Revisa F12 → Console para detalle completo)`);
        return;
    }

    await loadPrivateSellersFromDB();
    updatePrivateSellersTable();

    alert(`Importados ${toAdd.length} registros desde "${filename}".\n${skipped} omitidos por teléfono duplicado. (${AGENT_INFO.companyName})`);
}

// ─── Pegado directo formato seguimiento (teléfono·(nombre)·url·comentario·fecha·precio·zona·estado) ────
async function importPrivateSellersFromPaste() {
    const raw = (document.getElementById('psPasteArea').value || '').trim();
    if (!raw) { alert('El área de pegado está vacía.'); return; }

    const rows = raw.split(/\r?\n/).filter(l => l.trim()).map(line => line.split('\t'));
    if (!rows.length) { alert('No se detectaron filas válidas.'); return; }

    function parsePrice(str) {
        if (!str) return null;
        const clean = str.toString().replace(/[$€,\s]/g, '').replace(/\.00$/, '');
        const n = parseFloat(clean);
        return (!isNaN(n) && n > 100) ? n : null;
    }

    function parseDate(str) {
        if (!str) return null;
        const s = str.trim().replace(/[^\d\/\-]/g, '');
        const m = s.match(/^(\d{1,2})[\/-](\d{1,2})[\/-](\d{2,4})$/);
        if (!m) return null;
        const d = m[1].padStart(2,'0'), mo = m[2].padStart(2,'0');
        let y = m[3]; if (y.length === 2) y = '20' + y;
        return `${y}-${mo}-${d}`;
    }

    function mapStatus(s) {
        if (!s) return 'seguimiento';
        const v = s.toLowerCase().trim();
        if (v === 'disponible' || v === 'activo') return 'activo';
        if (v.includes('no') || v.includes('vendido') || v.includes('quita')) return 'no_activo';
        return 'seguimiento';
    }

    const existingPhones = new Set(privateSellers.map(ps => normalizePhone(ps.ownerPhone)).filter(Boolean));
    const seenInBatch = new Set();
    let skipped = 0;
    const toAdd = [];

    for (const row of rows) {
        if (!row || row.length < 2) continue;
        if (row.every(c => String(c).trim() === '')) continue;

        const rawPhone = String(row[0] || '').trim();
        // Saltar filas de sección (chat, aitor, idealista...)
        if (['chat', 'aitor', 'idealista', 'fotocasa', 'habitaclia'].includes(rawPhone.toLowerCase())) continue;

        const phone   = rawPhone.replace(/\s+/g, '');
        const name    = String(row[1]  || '').trim();
        const url     = String(row[2]  || '').trim();
        const comment = String(row[3]  || '').trim();
        const dateRaw = String(row[4]  || '').trim();
        const priceRaw= String(row[5]  || '').trim();
        const zone    = String(row[6]  || '').trim();
        const statusRaw = String(row[7] || '').trim();

        if (!phone && !url) continue;

        const nPhone = normalizePhone(phone);
        if (nPhone && (existingPhones.has(nPhone) || seenInBatch.has(nPhone))) { skipped++; continue; }
        if (nPhone) seenInBatch.add(nPhone);

        const price  = parsePrice(priceRaw);
        const fecha  = parseDate(dateRaw);

        // Construir comentario: texto real primero, luego metadatos
        const meta = [];
        if (dateRaw) meta.push(`[${dateRaw}]`);
        if (price)   meta.push(`[${price.toLocaleString('es-ES')} €]`);
        const fullComment = comment
            ? (meta.length ? `${comment} ${meta.join(' ')}` : comment)
            : meta.join(' ');

        toAdd.push({
            id: Date.now().toString(36) + Math.random().toString(36).slice(2),
            ownerName: name || null,       // null si no hay nombre → se muestra '-' en tabla
            ownerPhone: phone || null,
            propertyZone: zone || null,
            propertyURL: url || null,
            status: mapStatus(statusRaw),
            comments: fullComment.trim() || null
        });
    }

    if (toAdd.length === 0) {
        alert(`No hay registros nuevos para importar (${skipped} omitidos por duplicado o vacíos).`);
        return;
    }

    if (!confirm(`Se van a importar ${toAdd.length} registros nuevos (${skipped} omitidos por teléfono duplicado). ¿Continuar?`)) return;

    const { error: batchError } = await supabaseClient
        .from('private_sellers')
        .upsert(toAdd, { onConflict: 'id' });

    if (batchError) {
        console.error('PS paste upsert error:', JSON.stringify(batchError, null, 2));
        const detail = batchError.details || batchError.hint || batchError.message;
        alert(`Error al guardar en Supabase:\n\n${batchError.message}\n${detail}`);
        return;
    }

    await loadPrivateSellersFromDB();
    updatePrivateSellersTable();
    document.getElementById('psPasteArea').value = '';
    alert(`Importados ${toAdd.length} registros a Seguimiento Particulares (${skipped} omitidos). (${AGENT_INFO.companyName})`);
}

function importPrivateSellersFromCSV(event) {
    const file = event.target.files[0];
    if (!file) return;
    const reader = new FileReader();
    reader.onload = async (e) => {
        try {
            const wb = XLSX.read(e.target.result, { type: 'string' });
            const ws = wb.Sheets[wb.SheetNames[0]];
            const rows = XLSX.utils.sheet_to_json(ws, { header: 1, defval: '' });
            await processImportedPrivateSellers(rows, file.name);
        } catch (err) {
            alert('Error al leer el CSV: ' + err.message);
        } finally {
            event.target.value = '';
        }
    };
    reader.readAsText(file, 'UTF-8');
}

function importPrivateSellersFromXLSX(event) {
    const file = event.target.files[0];
    if (!file) return;
    const reader = new FileReader();
    reader.onload = async (e) => {
        try {
            const wb = XLSX.read(e.target.result, { type: 'binary' });
            // Intentar encontrar la hoja correcta
            const sheetName = wb.SheetNames.find(n => n.toLowerCase().includes('particular') || n.toLowerCase().includes('seguim')) || wb.SheetNames[0];
            const ws = wb.Sheets[sheetName];
            const rows = XLSX.utils.sheet_to_json(ws, { header: 1, defval: '' });
            await processImportedPrivateSellers(rows, file.name);
        } catch (err) {
            alert('Error al leer el XLSX: ' + err.message);
        } finally {
            event.target.value = '';
        }
    };
    reader.readAsBinaryString(file);
}

function exportPrivateSellersCSV() {
    const data = getPrivateSellersDeduped();
    if (data.length === 0) { alert('No hay registros para exportar.'); return; }

    const headers = ['Teléfono', 'Nombre Propietario', 'URL Anuncio', 'Zona', 'Comentarios', 'Estado', 'Dirección Inmueble', 'Planta', 'Hab.', 'm²', 'Ascensor'];
    const rows = data.map(ps => [
        ps.ownerPhone || '',
        ps.ownerName  || '',
        ps.propertyURL || ps.propertyUrl || '',
        ps.propertyZone    || '',
        ps.comments        || '',
        getStatusText(ps.status, 'privateSellerStatus') || ps.status || '',
        ps.propertyAddress || '',
        ps.propertyFloor   || '',
        ps.propertyRooms   || '',
        ps.propertySqMeters || '',
        getStatusText(ps.propertyElevator, 'propertyElevator') || ''
    ]);

    const csvContent = [headers, ...rows]
        .map(row => row.map(cell => `"${String(cell).replace(/"/g, '""')}"`).join(','))
        .join('\r\n');

    const blob = new Blob(['\uFEFF' + csvContent], { type: 'text/csv;charset=utf-8;' });
    const url  = URL.createObjectURL(blob);
    const a    = document.createElement('a');
    a.href = url;
    a.download = `seguimiento_particulares_${new Date().toISOString().split('T')[0]}.csv`;
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
    setTimeout(() => URL.revokeObjectURL(url), 1000);
    alert(`Exportados ${data.length} registros a CSV (duplicados excluidos). (${AGENT_INFO.companyName})`);
}

function exportPrivateSellersXLSX() {
    const data = getPrivateSellersDeduped();
    if (data.length === 0) { alert('No hay registros para exportar.'); return; }

    const headers = [
        'Estado', 'Nombre Propietario', 'Teléfono', 'Precio pedido (€)',
        'Zona', 'Dirección', 'Planta', 'Habitaciones',
        'm²', 'Ascensor', 'Último contacto', 'Próx. seguimiento',
        'URL Anuncio', 'Comentarios'
    ];
    const colWidths = [20, 28, 14, 16, 22, 32, 9, 13, 9, 28, 16, 16, 35, 40];
    const STATUS_COL = 0; // 'Estado' en posición 0

    const psStatusRawMap = {};
    ['sin_contactar','seguimiento','activo','disponible','permiten_visitas',
     'negociando','firmado','vendido','no_activo','descartado','no_disponible','no_contactado'
    ].forEach(k => { psStatusRawMap[getStatusText(k, 'privateSellerStatus')] = k; });

    const sheetData = data.map(ps => ({
        'Estado':              getStatusText(ps.status, 'privateSellerStatus') || ps.status || '',
        'Nombre Propietario':  ps.ownerName        || '',
        'Teléfono':            ps.ownerPhone        || '',
        'Precio pedido (€)':   ps.askingPrice       || '',
        'Zona':                ps.propertyZone      || '',
        'Dirección':           ps.propertyAddress   || '',
        'Planta':              ps.propertyFloor      || '',
        'Habitaciones':        ps.propertyRooms      || '',
        'm²':                  ps.propertySqMeters   || '',
        'Ascensor':            getStatusText(ps.propertyElevator, 'propertyElevator') || '',
        'Último contacto':     ps.lastContact        || '',
        'Próx. seguimiento':   ps.nextContact        || '',
        'URL Anuncio':         ps.propertyURL || ps.propertyUrl || '',
        'Comentarios':         ps.comments           || ''
    }));

    const ws = XLSX.utils.json_to_sheet(sheetData, { header: headers });
    _styleXLSXSheet(ws, headers, sheetData.length, colWidths, STATUS_COL,
        cellVal => psStatusRawMap[cellVal] || cellVal
    );

    const wb = XLSX.utils.book_new();
    XLSX.utils.book_append_sheet(wb, ws, 'Seguimiento Particulares');
    XLSX.writeFile(wb, `seguimiento_particulares_${new Date().toISOString().split('T')[0]}.xlsx`, { cellStyles: true });
    alert(`Exportados ${data.length} registros a XLSX (duplicados excluidos). (${AGENT_INFO.companyName})`);
}

// =============================================
// PROPIEDADES / COLABORADORES — Export helpers
// =============================================

// =============================================
// PROPIEDADES — Importar desde Cartera CSV/XLSX
// =============================================

async function processImportedCarteraToProperties(rows, filename) {
    if (!rows || rows.length < 2) {
        alert('El archivo está vacío o no tiene datos suficientes.');
        return;
    }

    // Saltar filas de cabecera ("CARTERA...", "Ref.,...")
    let dataStart = 0;
    for (let i = 0; i < Math.min(rows.length, 5); i++) {
        const first = String(rows[i][0] || '').trim().toUpperCase();
        if (first && !first.startsWith('CARTERA') && first !== 'REF.' && first !== 'REF') {
            dataStart = i;
            break;
        }
    }

    const agencyRx = /clikalia|clickalia|openllar|grocasa|agencia|mercat|remax|era\b|xxia|century|engel|tinsa/i;

    function extractPrice(str) {
        if (!str) return 0;
        const tokens = String(str).replace(/[€\n\r]/g, ' ').trim().split(/\s+/);
        let last = 0;
        for (const t of tokens) {
            const n = parseFloat(t.replace(/\./g, '').replace(',', '.').replace(/[^0-9.]/g, ''));
            if (!isNaN(n) && n > 0) last = n;
        }
        return last;
    }

    function normalizeElevator(val) {
        const v = String(val || '').trim().toLowerCase();
        if (v === '1' || v === 'si' || v === 'sí' || v === 'yes') return 'si';
        if (v === '0' || v === 'no') return 'no';
        return 'indiferente';
    }

    const toAdd = [];
    let skipped = 0;
    const seenBase = new Set();

    for (let i = dataStart; i < rows.length; i++) {
        const row = rows[i];
        const ref = String(row[0] || '').trim();
        if (!ref) continue;

        // Preferir versión OA; omitir DA si ya existe la misma base
        const baseRef = ref.replace(/-OA$/i, '').replace(/-DA$/i, '');
        if (ref.toUpperCase().endsWith('-DA') && seenBase.has(baseRef)) { skipped++; continue; }
        seenBase.add(baseRef);

        const direccion = String(row[6] || '').trim();
        if (!direccion) continue;
        const zona = String(row[7] || '').trim();
        const address = `[${ref}] ${direccion}${zona ? ' — ' + zona : ''}`;

        const price = extractPrice(String(row[4] || '')) || extractPrice(String(row[3] || ''));
        const propietario = String(row[16] || '').trim();
        const tel = String(row[17] || '').trim();
        const sellerType = agencyRx.test(propietario) ? 'agencia' : 'particular';

        const sqMeters = parseFloat(String(row[14] || '').replace(',', '.').replace(/[^0-9.]/g, ''))
                      || parseFloat(String(row[15] || '').replace(',', '.').replace(/[^0-9.]/g, '')) || 0;
        const rooms = parseInt(String(row[8] || '').replace(/\D/g, '')) || 0;
        const baths = parseInt(String(row[9] || '').replace(/\D/g, '')) || 0;
        const elevator = normalizeElevator(row[10]);

        const estado = String(row[19] || '').trim();
        const comentario = String(row[20] || '').trim();
        const comments = [estado ? `Estado: ${estado}` : '', comentario].filter(Boolean).join(' | ');

        const stableId = 'imp_' + ref.trim().toLowerCase().replace(/[^a-z0-9_-]/g, '_');

        toAdd.push({
            id: stableId, address, price: price || 0,
            sellerName: propietario, sellerPhone: tel, sellerType,
            propertyFloor: '', sqMeters, rooms, baths, elevator,
            propertyURL: null, comments, image: null, imageName: null
        });
    }

    if (toAdd.length === 0) {
        alert('No se encontraron registros válidos para importar.');
        return;
    }

    const dbRows = toAdd.map(p => {
        const r = { ...p };
        delete r.image; delete r.imageName;
        return r;
    });

    const { error } = await supabaseClient.from('properties').upsert(dbRows, { onConflict: 'id' });
    if (error) {
        console.error('Import properties error:', JSON.stringify(error, null, 2));
        const detail = error.details || error.hint || error.message || JSON.stringify(error);
        alert(`Error al guardar en Supabase:\n\n${error.message}\n${detail}`);
        return;
    }

    await loadPropertiesFromDB();
    updatePropertiesTable();
    alert(`Importadas ${toAdd.length} propiedades desde "${filename}".\n${skipped} omitidas (versión -DA con -OA ya importada). (${AGENT_INFO.companyName})`);
}

function importCarteraCSVToProperties(event) {
    const file = event.target.files[0];
    if (!file) return;
    const reader = new FileReader();
    reader.onload = async (e) => {
        try {
            const wb = XLSX.read(e.target.result, { type: 'string' });
            const ws = wb.Sheets[wb.SheetNames[0]];
            const rows = XLSX.utils.sheet_to_json(ws, { header: 1, defval: '' });
            await processImportedCarteraToProperties(rows, file.name);
        } catch (err) { alert('Error al leer el CSV: ' + err.message); }
        finally { event.target.value = ''; }
    };
    reader.readAsText(file, 'UTF-8');
}

function importCarteraXLSXToProperties(event) {
    const file = event.target.files[0];
    if (!file) return;
    const reader = new FileReader();
    reader.onload = async (e) => {
        try {
            const wb = XLSX.read(e.target.result, { type: 'binary' });
            const sheetName = wb.SheetNames.find(n => /cartera|cornella|prop/i.test(n)) || wb.SheetNames[0];
            const ws = wb.Sheets[sheetName];
            const rows = XLSX.utils.sheet_to_json(ws, { header: 1, defval: '' });
            await processImportedCarteraToProperties(rows, file.name);
        } catch (err) { alert('Error al leer el XLSX: ' + err.message); }
        finally { event.target.value = ''; }
    };
    reader.readAsBinaryString(file);
}

function exportPropertiesCSV() {
    if (!properties || properties.length === 0) { alert('No hay propiedades para exportar.'); return; }
    const headers = ['Dirección', 'Precio (€)', 'Vendedor', 'Teléfono Vendedor', 'Tipo', 'Planta', 'm²', 'Hab.', 'Baños', 'Ascensor', 'URL', 'Comentarios'];
    const rows = properties.map(p => [
        p.address || '',
        p.price || '',
        p.sellerName || '',
        p.sellerPhone || '',
        getStatusText(p.sellerType, 'sellerType') || '',
        p.propertyFloor || '',
        p.sqMeters || '',
        p.rooms || '',
        p.baths || '',
        getStatusText(p.elevator, 'propertyElevator') || '',
        p.propertyURL || p.propertyUrl || '',
        p.comments || ''
    ]);
    const csvContent = [headers, ...rows]
        .map(row => row.map(cell => `"${String(cell).replace(/"/g, '""')}"`).join(','))
        .join('\r\n');
    const blob = new Blob(['\uFEFF' + csvContent], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `propiedades_${new Date().toISOString().split('T')[0]}.csv`;
    document.body.appendChild(a); a.click(); document.body.removeChild(a);
    setTimeout(() => URL.revokeObjectURL(url), 1000);
    alert(`Exportados ${properties.length} registros a CSV. (${AGENT_INFO.companyName})`);
}

function exportPropertiesXLSX() {
    if (!properties || properties.length === 0) { alert('No hay propiedades para exportar.'); return; }
    const sheetData = properties.map(p => ({
        'Dirección': p.address || '',
        'Precio (€)': p.price || '',
        'Vendedor': p.sellerName || '',
        'Teléfono Vendedor': p.sellerPhone || '',
        'Tipo': getStatusText(p.sellerType, 'sellerType') || '',
        'Planta': p.propertyFloor || '',
        'm²': p.sqMeters || '',
        'Hab.': p.rooms || '',
        'Baños': p.baths || '',
        'Ascensor': getStatusText(p.elevator, 'propertyElevator') || '',
        'URL': p.propertyURL || p.propertyUrl || '',
        'Comentarios': p.comments || ''
    }));
    const ws = XLSX.utils.json_to_sheet(sheetData);
    const wb = XLSX.utils.book_new();
    XLSX.utils.book_append_sheet(wb, ws, 'Propiedades');
    XLSX.writeFile(wb, `propiedades_${new Date().toISOString().split('T')[0]}.xlsx`);
    alert(`Exportados ${properties.length} registros a XLSX. (${AGENT_INFO.companyName})`);
}

function exportCollaboratorsCSV() {
    if (!collaborators || collaborators.length === 0) { alert('No hay colaboradores para exportar.'); return; }
    const headers = ['Nombre', 'Agencia', 'Teléfono', 'Email', 'Zona', 'URL', 'Comentarios'];
    const rows = collaborators.map(c => [
        c.name || '',
        c.agency || '',
        c.phone || '',
        c.email || '',
        c.zone || '',
        c.propertyURL || c.propertyUrl || c.url || '',
        c.comments || ''
    ]);
    const csvContent = [headers, ...rows]
        .map(row => row.map(cell => `"${String(cell).replace(/"/g, '""')}"`).join(','))
        .join('\r\n');
    const blob = new Blob(['\uFEFF' + csvContent], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `colaboradores_${new Date().toISOString().split('T')[0]}.csv`;
    document.body.appendChild(a); a.click(); document.body.removeChild(a);
    setTimeout(() => URL.revokeObjectURL(url), 1000);
    alert(`Exportados ${collaborators.length} registros a CSV. (${AGENT_INFO.companyName})`);
}

function exportCollaboratorsXLSX() {
    if (!collaborators || collaborators.length === 0) { alert('No hay colaboradores para exportar.'); return; }
    const sheetData = collaborators.map(c => ({
        'Nombre': c.name || '',
        'Agencia': c.agency || '',
        'Teléfono': c.phone || '',
        'Email': c.email || '',
        'Zona': c.zone || '',
        'URL': c.propertyURL || c.propertyUrl || c.url || '',
        'Comentarios': c.comments || ''
    }));
    const ws = XLSX.utils.json_to_sheet(sheetData);
    const wb = XLSX.utils.book_new();
    XLSX.utils.book_append_sheet(wb, ws, 'Colaboradores');
    XLSX.writeFile(wb, `colaboradores_${new Date().toISOString().split('T')[0]}.xlsx`);
    alert(`Exportados ${collaborators.length} registros a XLSX. (${AGENT_INFO.companyName})`);
}


// =============================================
// XLSX STYLE HELPER
// =============================================

/**
 * Aplica estilos visuales a una hoja XLSX:
 *   - Cabecera: fondo azul oscuro, texto blanco negrita
 *   - Columna de estado: fondo según el valor del estado
 *   - Anchos de columna
 *   - Primera fila congelada
 *
 * @param {object} ws           Hoja XLSX generada por json_to_sheet
 * @param {string[]} headers    Array de nombres de cabecera (mismo orden que los datos)
 * @param {number} numDataRows  Número de filas de datos (sin cabecera)
 * @param {number[]} colWidths  Anchura en caracteres de cada columna
 * @param {number} [statusColIdx]  Índice (base 0) de la columna Estado
 * @param {function} [statusRawFn] Función que devuelve el valor RAW del estado dado el texto de la celda
 */
function _styleXLSXSheet(ws, headers, numDataRows, colWidths, statusColIdx, statusRawFn) {
    // Anchos de columna
    ws['!cols'] = colWidths.map(w => ({ wch: w }));

    // Congelar primera fila
    ws['!freeze'] = { xSplit: 0, ySplit: 1, topLeftCell: 'A2', activePane: 'bottomLeft', state: 'frozen' };

    // Estilo cabecera
    const hdrStyle = {
        fill: { patternType: 'solid', fgColor: { rgb: '1E3A5F' } },
        font: { bold: true, color: { rgb: 'FFFFFF' }, sz: 11 },
        alignment: { horizontal: 'center', vertical: 'center', wrapText: true }
    };
    headers.forEach((_, ci) => {
        const addr = XLSX.utils.encode_cell({ r: 0, c: ci });
        if (ws[addr]) ws[addr].s = hdrStyle;
    });

    // Colores de estado
    const STATUS_COLORS = {
        'activo':             'C6EFCE', // verde suave
        'disponible':         'C6EFCE',
        'permiten_visitas':   'BDD7EE', // azul suave
        'seguimiento':        'FFEB9C', // amarillo
        'negociando':         'FCE4D6', // salmón
        'sin_contactar':      'F2F2F2', // gris claro
        'no_contactado':      'F2F2F2',
        'no_activo':          'FFC7CE', // rojo suave
        'no_disponible':      'FFC7CE',
        'descartado':         'D9D9D9', // gris
        'comprado_nosotros':  'E2CFFF', // lila
        'firmado':            'E2CFFF',
        'vendido':            'D4EDDA', // verde oscuro suave
        'vendido_nosotros':   'D4EDDA',
        'vendido_otra':       'FFD7AA', // naranja suave
        'comprado_otra':      'FFD7AA',
        'publicado':          'BDD7EE',
        'no_disponible':      'FFC7CE'
    };

    if (statusColIdx !== undefined && statusRawFn) {
        for (let ri = 1; ri <= numDataRows; ri++) {
            const addr = XLSX.utils.encode_cell({ r: ri, c: statusColIdx });
            if (!ws[addr]) continue;
            const rawStatus = statusRawFn(ws[addr].v);
            const rgb = STATUS_COLORS[rawStatus];
            if (rgb) {
                ws[addr].s = {
                    fill: { patternType: 'solid', fgColor: { rgb } },
                    font: { bold: true },
                    alignment: { horizontal: 'center' }
                };
            }
        }
    }
}

// =============================================
// CLIENTES COMPRADORES — Import / Export
// =============================================

function exportClientsCSV() {
    if (!clients || clients.length === 0) { alert('No hay clientes para exportar.'); return; }
    const headers = ['Nombre', 'Teléfono', 'Email', 'Precio Máx.(€)', 'Zona', 'Hipoteca', 'Estado', 'Habitaciones', 'Ascensor', 'm² Min', 'm² Max', 'Fecha', 'Comentarios'];
    const rows = clients.map(c => [
        c.name || '', c.phone || '', c.email || '',
        c.priceMax || '', c.zone || '',
        getStatusText(c.mortgageApproved, 'mortgage'),
        getStatusText(c.status, 'clientStatus'), c.numRooms || '',
        getStatusText(c.elevator, 'elevator'), c.minSqMeters || '', c.maxSqMeters || '',
        c.fecha || '', c.comments || ''
    ]);
    const csvContent = [headers, ...rows]
        .map(row => row.map(cell => `"${String(cell).replace(/"/g, '""')}"`).join(','))
        .join('\r\n');
    const blob = new Blob(['\uFEFF' + csvContent], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a'); a.href = url;
    a.download = `clientes_compradores_${new Date().toISOString().split('T')[0]}.csv`;
    document.body.appendChild(a); a.click(); document.body.removeChild(a);
    setTimeout(() => URL.revokeObjectURL(url), 1000);
    alert(`Exportados ${clients.length} clientes a CSV. (${AGENT_INFO.companyName})`);
}

function exportClientsXLSX() {
    if (!clients || clients.length === 0) { alert('No hay clientes para exportar.'); return; }

    const headers = [
        'Nombre', 'Teléfono', 'Email', 'Estado',
        'Precio Máx.(€)', 'Zona', 'Habitaciones', 'Ascensor',
        'm² Min', 'm² Max', 'Hipoteca', 'Ref. Cartera',
        'Fecha Alta', 'Comentarios'
    ];
    const colWidths  = [28, 14, 30, 20, 14, 25, 13, 28, 9, 9, 18, 14, 14, 40];
    // Status column index (base 0): 'Estado' → posición 3
    const STATUS_COL = 3;

    const statusRawMap = {};
    const clientStatusMap = { 'activo': 'activo', 'no_activo': 'no_activo', 'seguimiento': 'seguimiento', 'descartado': 'descartado', 'comprado_nosotros': 'comprado_nosotros', 'comprado_otra': 'comprado_otra' };
    // Invertir: texto → clave
    Object.entries(clientStatusMap).forEach(([k]) => { statusRawMap[getStatusText(k, 'clientStatus')] = k; });

    const sheetData = clients.map(c => ({
        'Nombre':           c.name       || '',
        'Teléfono':         c.phone      || '',
        'Email':            c.email      || '',
        'Estado':           getStatusText(c.status, 'clientStatus'),
        'Precio Máx.(€)':  c.priceMax   || '',
        'Zona':             c.zone       || '',
        'Habitaciones':     c.numRooms   || '',
        'Ascensor':         getStatusText(c.elevator, 'elevator'),
        'm² Min':           c.minSqMeters  || '',
        'm² Max':           c.maxSqMeters  || '',
        'Hipoteca':         getStatusText(c.mortgageApproved, 'mortgage'),
        'Ref. Cartera':     c.interestedRef || '',
        'Fecha Alta':       c.fecha      || '',
        'Comentarios':      c.comments   || ''
    }));

    const ws = XLSX.utils.json_to_sheet(sheetData, { header: headers });
    _styleXLSXSheet(ws, headers, sheetData.length, colWidths, STATUS_COL,
        cellVal => statusRawMap[cellVal] || cellVal
    );

    const wb = XLSX.utils.book_new();
    XLSX.utils.book_append_sheet(wb, ws, 'Compradores');
    XLSX.writeFile(wb, `clientes_compradores_${new Date().toISOString().split('T')[0]}.xlsx`, { cellStyles: true });
    alert(`Exportados ${clients.length} clientes a XLSX. (${AGENT_INFO.companyName})`);
}

// Formato 1: CSV de Demandas del CRM (Idealista/agencia)
// Columnas: ID, interno, estado, fecha(DD/MM/YYYY), nombre, apellido, ref, tipo, ..., telefono, email,
//           tipo_inmueble, operacion, provincia, ciudad, zona, precio, agencia, origen, ..., hab, banos, m2, ...
function importClientsFromDemandCSV(event) {
    const file = event.target.files[0];
    if (!file) return;
    const reader = new FileReader();
    reader.onload = async (e) => {
        try {
            const wb = XLSX.read(e.target.result, { type: 'string' });
            const ws = wb.Sheets[wb.SheetNames[0]];
            const rows = XLSX.utils.sheet_to_json(ws, { header: 1, defval: '' });
            await processImportedDemandas(rows, file.name);
        } catch (err) {
            alert('Error al leer el archivo: ' + err.message);
        } finally { event.target.value = ''; }
    };
    reader.readAsText(file, 'UTF-8');
}

async function processImportedDemandas(rows, filename) {
    if (!rows || rows.length < 1) { alert('El archivo no contiene datos válidos.'); return; }

    // Detect header: demandas CSV has no header row — first cell is a numeric ID.
    // Only skip row 0 if it looks like a text header (non-numeric first cell with label words).
    const firstRow = rows[0].map(c => String(c).toLowerCase().trim());
    const firstCellIsNumeric = /^\d+$/.test(firstRow[0].replace(/\s/g,''));
    const hasHeader = !firstCellIsNumeric && firstRow.some(c => ['nombre', 'id', 'ref', 'email', 'telefono', 'fecha'].includes(c));
    const dataRows = hasHeader ? rows.slice(1) : rows;

    let imported = 0, skipped = 0;
    const newClients = [];

    for (const row of dataRows) {
        if (!row || row.length < 10) { skipped++; continue; }
        // Skip blank rows
        if (row.every(c => String(c).trim() === '')) { skipped++; continue; }

        const name = String(row[4] || '').trim();
        // Phone can be in col 9 (normal) or col 8 (international prefix rows where col 9 is empty)
        const phoneCol9 = String(row[9] || '').trim().replace(/\s+/g, '');
        const phoneCol8 = String(row[8] || '').trim().replace(/\s+/g, '');
        const phone = phoneCol9 || phoneCol8;
        const email = String(row[10] || '').trim();

        if (!name && !phone && !email) { skipped++; continue; }

        // Parse date DD/MM/YYYY → YYYY-MM-DD
        let fecha = null;
        const rawDate = String(row[3] || '').replace(/[^\d/]/g, '').trim();
        if (rawDate) {
            const parts = rawDate.split('/');
            if (parts.length === 3) {
                const [d, m, y] = parts;
                fecha = `${y}-${m.padStart(2,'0')}-${d.padStart(2,'0')}`;
            }
        }

        const zone = String(row[15] || '').trim();
        const price = parseFloat(String(row[16] || '').replace(/[^\d.]/g, '')) || 0;
        const rooms = String(row[21] || '').trim();
        const sqMeters = parseInt(String(row[23] || '').replace(/[^\d]/g, '')) || null;

        // Check duplicate by phone or email
        const isDup = clients.some(c =>
            (phone && c.phone && c.phone.replace(/\s+/g,'') === phone) ||
            (email && c.email && c.email.toLowerCase() === email.toLowerCase())
        );
        if (isDup) { skipped++; continue; }

        newClients.push({
            id: Date.now().toString() + Math.random().toString(16).slice(2),
            name, phone, email,
            priceMax: price,
            zone,
            mortgageApproved: 'no',
            contribution: 0,
            status: 'seguimiento',
            comments: '',
            numRooms: rooms || null,
            elevator: 'indiferente',
            minSqMeters: null,
            maxSqMeters: sqMeters,
            fecha,
            pdfData: null, pdfName: null
        });
        imported++;
    }

    if (newClients.length === 0) {
        alert(`No se encontraron registros nuevos para importar (${skipped} omitidos por duplicado o vacíos).`);
        return;
    }

    if (!confirm(`Se van a importar ${imported} clientes nuevos (${skipped} omitidos). ¿Continuar?`)) return;

    // Batch upsert — strip pdf fields que no existen como columnas en Supabase
    const dbRows = newClients.map(client => {
        const row = { ...client };
        delete row.pdfData;
        delete row.pdfName;
        return row;
    });
    const { error: batchError } = await supabaseClient
        .from('clients')
        .upsert(dbRows, { onConflict: 'id' });

    if (batchError) {
        console.error('Import clients (demandas) error:', JSON.stringify(batchError, null, 2));
        const detail = batchError.details || batchError.hint || batchError.message || JSON.stringify(batchError);
        alert(`Error al guardar en Supabase:\n\n${batchError.message}\n${detail}\n\n(Revisa F12 → Consola para el detalle completo)`);
        return;
    }

    await loadClientsFromDB();
    updateClientsTable();
    alert(`Importados ${imported} clientes desde "${filename}". (${AGENT_INFO.companyName})`);
}

// Formato 2: Hoja Clientes Calificados (Excel/CSV manual)
// Columnas: nombre, telefono, precio($xxx,xxx.xx), habitaciones, ascensor, balcon, ficha/fecha, hipoteca, entrada, comentario, zona
// Formato 3: pegado directo desde Excel (contenido tab-separado copiado de XLSX)
async function importClientsFromPaste() {
    const raw = (document.getElementById('clientPasteArea').value || '').trim();
    if (!raw) { alert('El área de pegado está vacía. Copia las filas desde Excel y pégalas aquí.'); return; }

    let rows;
    // If any line has a tab → Excel cell copy (TSV). Otherwise parse as CSV.
    if (raw.includes('\t')) {
        rows = raw.split(/\r?\n/).filter(l => l.trim()).map(line => line.split('\t'));
    } else {
        // Parse comma-separated using XLSX (handles quoted fields correctly)
        try {
            const wb = XLSX.read(raw, { type: 'string' });
            const ws = wb.Sheets[wb.SheetNames[0]];
            rows = XLSX.utils.sheet_to_json(ws, { header: 1, defval: '' });
        } catch (err) {
            alert('Error al parsear el texto pegado: ' + err.message);
            return;
        }
    }

    if (!rows || rows.length === 0) { alert('No se detectaron filas válidas.'); return; }

    // Auto-detect format:
    // Demandas CRM → first cell is a large numeric ID (e.g. 6225592)
    // Calificados  → first cell is a name (text)
    const firstCell = String((rows.find(r => r && r.some(c => String(c).trim()))  || rows[0])[0] || '').trim();
    const isDemandas = /^\d{5,}$/.test(firstCell.replace(/\s/g,''));

    if (isDemandas) {
        await processImportedDemandas(rows, 'pegado desde Excel/CSV');
    } else {
        await processImportedCalificados(rows, 'pegado desde Excel/CSV');
    }
    document.getElementById('clientPasteArea').value = '';
}

function importClientsFromCalifFile(event) {
    const file = event.target.files[0];
    if (!file) return;
    const isXLSX = file.name.match(/\.xlsx?$/i);
    const reader = new FileReader();
    reader.onload = async (e) => {
        try {
            const wb = isXLSX
                ? XLSX.read(e.target.result, { type: 'binary' })
                : XLSX.read(e.target.result, { type: 'string' });
            const ws = wb.Sheets[wb.SheetNames[0]];
            const rows = XLSX.utils.sheet_to_json(ws, { header: 1, defval: '' });
            await processImportedCalificados(rows, file.name);
        } catch (err) {
            alert('Error al leer el archivo: ' + err.message);
        } finally { event.target.value = ''; }
    };
    isXLSX ? reader.readAsBinaryString(file) : reader.readAsText(file, 'UTF-8');
}

async function processImportedCalificados(rows, filename) {
    if (!rows || rows.length < 1) { alert('El archivo no contiene datos válidos.'); return; }

    // Detect header row: check if first col of row[0] looks like a header
    const firstRow = rows[0].map(c => String(c).toLowerCase().trim());
    const hasHeader = firstRow.some(c => ['nombre', 'telefono', 'name', 'valor'].includes(c));
    const dataRows = hasHeader ? rows.slice(1) : rows;

    let imported = 0, skipped = 0;
    const newClients = [];

    for (const row of dataRows) {
        if (!row || row.length < 2) { skipped++; continue; }
        if (row.every(c => String(c).trim() === '')) { skipped++; continue; }

        const name = String(row[0] || '').trim();
        const phone = String(row[1] || '').trim().replace(/[\s\-]/g, '');
        const email = '';

        if (!name) { skipped++; continue; }

        // Parse price: $310,000.00 or 170/190 or $200.00 → take max number
        let price = 0;
        const rawPrice = String(row[2] || '').replace(/\$|\s/g, '').replace(/,(?=\d{3})/g, '').replace('.00','');
        const priceNums = rawPrice.match(/[\d]+/g);
        if (priceNums && priceNums.length > 0) {
            price = Math.max(...priceNums.map(Number));
            // If looks like a small number like "200" assume it came from "$200.00" was actually $200,000
            if (price < 1000 && price > 0) price *= 1000;
        }

        // Rooms: "2/3" → keep as text
        const rooms = String(row[3] || '').trim() || null;

        // Elevator
        const elevRaw = String(row[4] || '').toLowerCase().trim();
        let elevator = 'indiferente';
        if (elevRaw === 'si' || elevRaw === 'sí') elevator = 'si';
        else if (elevRaw === 'no') elevator = 'no';
        else if (elevRaw.startsWith('op')) elevator = 'indiferente';

        // Mortgage
        const mortRaw = String(row[7] || '').toLowerCase().trim();
        let mortgage = 'no';
        if (mortRaw === 'si' || mortRaw === 'sí') mortgage = 'si';

        // Contribution
        const contribRaw = String(row[8] || '').replace(/[^\d]/g, '');
        const contribution = parseInt(contribRaw) || 0;

        // Comments
        const comments = String(row[9] || '').trim();

        // Zone
        const zone = String(row[10] || '').trim();

        // Fecha: column 6 "ficha" - can be a date like "20/01/26", "02/02/2026", or just "24/02" (DD/MM)
        let fecha = null;
        const rawFicha = String(row[6] || '').trim();
        // Only parse if it looks like a date (contains /)
        if (rawFicha.includes('/')) {
            const parts = rawFicha.split('/');
            if (parts.length === 3) {
                let [d, m, y] = parts;
                if (y.length === 2) y = '20' + y;
                fecha = `${y}-${m.padStart(2,'0')}-${d.padStart(2,'0')}`;
            } else if (parts.length === 2) {
                // DD/MM — assume current year
                const [d, m] = parts;
                const year = new Date().getFullYear();
                fecha = `${year}-${m.padStart(2,'0')}-${d.padStart(2,'0')}`;
            }
        }

        // Duplicate check by phone
        const isDup = phone && clients.some(c => c.phone && c.phone.replace(/[\s\-]/g,'') === phone);
        if (isDup) { skipped++; continue; }

        newClients.push({
            id: Date.now().toString() + Math.random().toString(16).slice(2),
            name, phone, email,
            priceMax: price,
            zone,
            mortgageApproved: mortgage,
            contribution,
            status: 'activo',
            comments,
            numRooms: rooms,
            elevator,
            minSqMeters: null,
            maxSqMeters: null,
            fecha,
            pdfData: null, pdfName: null
        });
        imported++;
    }

    if (newClients.length === 0) {
        alert(`No se encontraron registros nuevos (${skipped} omitidos por duplicado o vacíos).`);
        return;
    }

    if (!confirm(`Se van a importar ${imported} clientes nuevos (${skipped} omitidos). ¿Continuar?`)) return;

    // Batch upsert — strip pdf fields que no existen como columnas en Supabase
    const dbRowsCalif = newClients.map(client => {
        const row = { ...client };
        delete row.pdfData;
        delete row.pdfName;
        return row;
    });
    const { error: califError } = await supabaseClient
        .from('clients')
        .upsert(dbRowsCalif, { onConflict: 'id' });

    if (califError) {
        console.error('Import clients (calificados) error:', JSON.stringify(califError, null, 2));
        const detail = califError.details || califError.hint || califError.message || JSON.stringify(califError);
        alert(`Error al guardar en Supabase:\n\n${califError.message}\n${detail}\n\n(Revisa F12 → Consola para el detalle completo)`);
        return;
    }

    await loadClientsFromDB();
    updateClientsTable();
    alert(`Importados ${imported} clientes desde "${filename}". (${AGENT_INFO.companyName})`);
}

// =============================================
// CARTERA — Supabase CRUD
// =============================================

async function loadCarteraFromDB() {
    const { data, error } = await _assignedToFilter(
        supabaseClient.from('cartera').select('*')
    );
    if (error) {
        console.error('Loading cartera error', error);
        cartera = [];
    } else {
        cartera = (data || []).map(dbToJS);
    }
}

async function upsertCarteraInDB(entry) {
    const dbEntry = { ...entry };
    // Strip Supabase auto-generated timestamp fields (avoid schema cache errors)
    delete dbEntry.createdAt;
    delete dbEntry.updatedAt;
    delete dbEntry.created_at;
    delete dbEntry.updated_at;
    const error = await safeUpsert('cartera', dbEntry);
    if (error) console.error('Upsert cartera error', error);
    return error;
}

async function deleteCarteraInDB(id) {
    const { error } = await supabaseClient.from('cartera').delete().eq('id', id);
    if (error) console.error('Delete cartera error', error);
}

// =============================================
// CARTERA — Form / CRUD helpers
// =============================================

function prepareNewCarteraForm() {
    document.getElementById('carteraFormTitle').textContent = 'Añadir Registro a Cartera';
    document.getElementById('carteraForm').reset();
    document.getElementById('carteraId').value = '';
    const authCheck = document.getElementById('carteraSaleAuthorization');
    if (authCheck) authCheck.checked = false;
    const psIdField = document.getElementById('carteraConvertedFromPsId');
    if (psIdField) psIdField.value = '';
    const psInfo = document.getElementById('carteraConvertedFromPsInfo');
    if (psInfo) psInfo.classList.add('hidden');
    toggleCarteraClosingPanel('no_contactado');
    currentEditingCarteraId = null;
}

async function saveCarteraEntry() {
    const phone   = document.getElementById('carteraOwnerPhone').value.trim();
    const name    = document.getElementById('carteraOwnerName').value.trim();
    const url     = document.getElementById('carteraPropertyUrl').value.trim();
    const zone    = document.getElementById('carteraPropertyZone').value.trim();
    const price   = document.getElementById('carteraPrice').value.trim();
    const status  = document.getElementById('carteraStatus').value;
    const comments = document.getElementById('carteraComments').value.trim();

    const entry = {
        id: currentEditingCarteraId || (Date.now().toString(36) + Math.random().toString(36).slice(2)),
        assigned_to: currentUserEmail,
        propertyRef: document.getElementById('carteraPropertyRef').value.trim() || null,
        ownerPhone: phone,
        ownerName: name,
        propertyUrl: url || null,
        propertyZone: zone,
        price: price,
        status: status,
        fecha: document.getElementById('carteraFecha').value || null,
        comments: comments,
        saleAuthorization: document.getElementById('carteraSaleAuthorization').checked,
        convertedFromPsId: document.getElementById('carteraConvertedFromPsId').value || null,
        closingDate: document.getElementById('carteraClosingDate').value || null,
        notary: document.getElementById('carteraNotary').value.trim() || null,
        commission: parseFloat(document.getElementById('carteraCommission').value) || null,
        commissionPct: parseFloat(document.getElementById('carteraCommissionPct').value) || null,
        bankName: document.getElementById('carteraBankName').value.trim() || null,
        closingNotes: document.getElementById('carteraClosingNotes').value.trim() || null,
        honorarios: parseFloat(document.getElementById('carteraHonorarios').value) || null,
        rooms: document.getElementById('carteraRooms').value.trim() || null,
        elevator: document.getElementById('carteraElevator').value || 'indiferente'
    };

    const err = await upsertCarteraInDB(entry);
    if (err) {
        alert('Error al guardar en Supabase: ' + err.message);
        return;
    }

    await loadCarteraFromDB();
    updateCarteraTable();
    logActivity(currentEditingCarteraId ? 'update_cartera' : 'save_cartera', 'cartera', entry.id);
    prepareNewCarteraForm();
    syncTeamStats();
    alert(`Registro guardado en Cartera. (${AGENT_INFO.companyName})`);
}

function editCarteraEntry(id) {
    const entry = cartera.find(c => c.id === id);
    if (!entry) return;
    currentEditingCarteraId = id;
    document.getElementById('carteraFormTitle').textContent = 'Editar Registro de Cartera';
    document.getElementById('carteraId').value = id;
    document.getElementById('carteraPropertyRef').value  = entry.propertyRef || '';
    document.getElementById('carteraOwnerPhone').value   = entry.ownerPhone  || '';
    document.getElementById('carteraOwnerName').value    = entry.ownerName   || '';
    document.getElementById('carteraPropertyUrl').value  = entry.propertyUrl || '';
    document.getElementById('carteraPropertyZone').value = entry.propertyZone || '';
    document.getElementById('carteraPrice').value        = entry.price       || '';
    document.getElementById('carteraRooms').value        = entry.rooms       || '';
    document.getElementById('carteraElevator').value     = entry.elevator    || 'indiferente';
    document.getElementById('carteraStatus').value       = entry.status      || 'no_contactado';
    document.getElementById('carteraFecha').value        = entry.fecha       || '';
    document.getElementById('carteraComments').value     = entry.comments    || '';
    document.getElementById('carteraSaleAuthorization').checked = !!(entry.saleAuthorization);
    const psIdField = document.getElementById('carteraConvertedFromPsId');
    if (psIdField) psIdField.value = entry.convertedFromPsId || '';
    const psInfo = document.getElementById('carteraConvertedFromPsInfo');
    if (psInfo) { if (entry.convertedFromPsId) psInfo.classList.remove('hidden'); else psInfo.classList.add('hidden'); }
    // Closing panel fields
    document.getElementById('carteraClosingDate').value   = entry.closingDate   || '';
    document.getElementById('carteraNotary').value        = entry.notary        || '';
    document.getElementById('carteraCommission').value    = entry.commission    != null ? entry.commission    : '';
    document.getElementById('carteraCommissionPct').value = entry.commissionPct != null ? entry.commissionPct : '';
    document.getElementById('carteraBankName').value      = entry.bankName      || '';
    document.getElementById('carteraClosingNotes').value  = entry.closingNotes  || '';
    document.getElementById('carteraHonorarios').value    = entry.honorarios    != null ? entry.honorarios    : '';
    toggleCarteraClosingPanel(entry.status || 'no_contactado');
    const btn = document.querySelector('.tab-btn[data-tab="cartera"]');
    if (btn) btn.click();
    openFormPanel('carteraFormPanel', 'toggleCarteraFormBtn');
    document.getElementById('carteraOwnerPhone').focus();
}

// ─── Cartera delete with reason ──────────────────────────────────────────────
let _carteraDeletePendingId = null;
function deleteCarteraEntry(id) {
    const entry = cartera.find(c => c.id === id);
    const name = entry ? (entry.ownerName || entry.ownerPhone || 'este registro') : 'este registro';
    _carteraDeletePendingId = id;
    document.getElementById('carteraDeleteModalSubtitle').textContent = `"${name}" — ¿por qué se elimina?`;
    document.getElementById('carteraDeleteModal').classList.remove('hidden');
}
function closeCarteraDeleteModal() {
    _carteraDeletePendingId = null;
    document.getElementById('carteraDeleteModal').classList.add('hidden');
}
async function confirmDeleteCartera(reason) {
    const id = _carteraDeletePendingId;
    if (!id) return;
    closeCarteraDeleteModal();

    // If sold/removed for a reason, update status first instead of hard-delete
    const statusMap = {
        vendido_nosotros:  'vendido_nosotros',
        vendido_otra:      'vendido_otra',
        vendido_particular: 'vendido_otra',   // reuse existing status
        propietario_baja:  'no_disponible',
        eliminar:          null
    };
    const newStatus = statusMap[reason];
    if (newStatus) {
        const entry = cartera.find(c => c.id === id);
        if (entry) {
            entry.status = newStatus;
            await upsertCarteraInDB(entry);
            await loadCarteraFromDB();
            updateCarteraTable();
            syncTeamStats();
            const reasonLabel = {
                vendido_nosotros:   '✅ Marcado como vendido por nosotros',
                vendido_otra:       '🔀 Marcado como vendido por otra agencia',
                vendido_particular: '🤝 Marcado como vendido de manera particular',
                propietario_baja:   '🚫 Marcado como no disponible (propietario retirado)',
            }[reason] || 'Estado actualizado';
            alert(`${reasonLabel}. (${AGENT_INFO.companyName})`);
            closeModal('carteraDetailsModal');
            return;
        }
    }
    // Plain delete
    await deleteCarteraInDB(id);
    await loadCarteraFromDB();
    updateCarteraTable();
    syncTeamStats();
    closeModal('carteraDetailsModal');
}
// ─────────────────────────────────────────────────────────────────────────────

function showCarteraDetails(id) {
    const entry = cartera.find(c => c.id === id);
    if (!entry) return;

    document.getElementById('modalCarteraOwnerName').textContent  = entry.ownerName  || '(sin nombre)';
    document.getElementById('modalCarteraOwnerPhone').textContent = entry.ownerPhone || '-';
    document.getElementById('modalCarteraPropertyZone').textContent = entry.propertyZone || '-';
    document.getElementById('modalCarteraPrice').textContent      = entry.price  || '-';
    document.getElementById('modalCarteraStatus').textContent     = getStatusText(entry.status, 'carteraStatus');
    document.getElementById('modalCarteraComments').textContent   = entry.comments || '-';
    const honorariosEl = document.getElementById('modalCarteraHonorarios');
    if (honorariosEl) honorariosEl.textContent = entry.honorarios != null ? formatCurrency(entry.honorarios) : '-';

    // Closing section
    const closingSection = document.getElementById('modalCarteraClosingSection');
    const hasClosingData = entry.closingDate || entry.commission || entry.notary;
    if (closingSection) {
        if (hasClosingData) {
            closingSection.classList.remove('hidden');
            document.getElementById('modalCarteraClosingDate').textContent   = entry.closingDate   ? new Date(entry.closingDate + 'T00:00:00').toLocaleDateString('es-ES') : '-';
            document.getElementById('modalCarteraNotary').textContent        = entry.notary        || '-';
            document.getElementById('modalCarteraCommission').textContent    = entry.commission    != null ? formatCurrency(entry.commission) : '-';
            document.getElementById('modalCarteraCommissionPct').textContent = entry.commissionPct != null ? entry.commissionPct + '%' : '-';
            document.getElementById('modalCarteraBankName').textContent      = entry.bankName      || '-';
            document.getElementById('modalCarteraClosingNotes').textContent  = entry.closingNotes  || '-';
        } else {
            closingSection.classList.add('hidden');
        }
    }

    // Authorization badges
    const authBadge = document.getElementById('modalCarteraSaleAuthBadge');
    const noAuthBadge = document.getElementById('modalCarteraNoSaleAuthBadge');
    if (authBadge && noAuthBadge) {
        if (entry.saleAuthorization) {
            authBadge.classList.remove('hidden');
            noAuthBadge.classList.add('hidden');
        } else {
            authBadge.classList.add('hidden');
            noAuthBadge.classList.remove('hidden');
        }
    }
    // Converted from private seller
    const convertedInfo = document.getElementById('modalCarteraConvertedInfo');
    if (convertedInfo) {
        if (entry.convertedFromPsId) convertedInfo.classList.remove('hidden');
        else convertedInfo.classList.add('hidden');
    }

    const urlSpan = document.getElementById('modalCarteraPropertyUrl');
    if (entry.propertyUrl) {
        urlSpan.innerHTML = `<a href="${entry.propertyUrl}" target="_blank" rel="noopener noreferrer" class="text-blue-500 underline break-all">${entry.propertyUrl}</a>`;
    } else {
        urlSpan.textContent = '-';
    }

    const viewBtn  = document.getElementById('viewCarteraOnlineBtn');
    const editBtn  = document.getElementById('editCarteraModalBtn');
    const delBtn   = document.getElementById('deleteCarteraModalBtn');
    viewBtn.setAttribute('data-cartera-id', id);
    editBtn.setAttribute('data-cartera-id', id);
    delBtn.setAttribute('data-cartera-id', id);
    viewBtn.disabled = !entry.propertyUrl;

    document.getElementById('carteraDetailsModal').style.display = 'block';
}

// =============================================
// CARTERA — Table render
// =============================================

function updateCarteraTable() {
    const tbody = document.querySelector('#carteraTable tbody');
    const noMsg = document.getElementById('noCarteraMessage');
    if (!tbody || !noMsg) return;
    tbody.innerHTML = '';

    const statusFilter = document.getElementById('filterCarteraStatus').value;
    const zoneFilter   = document.getElementById('filterCarteraZone').value.toLowerCase();

    const filtered = cartera.filter(entry => {
        const statusOk = statusFilter === 'todos' || entry.status === statusFilter;
        const zoneOk   = !zoneFilter || (entry.propertyZone && entry.propertyZone.toLowerCase().includes(zoneFilter));
        return statusOk && zoneOk;
    });

    if (filtered.length === 0) {
        noMsg.style.display = 'block';
        return;
    }
    noMsg.style.display = 'none';

    const isDark = document.body.classList.contains('dark');
    filtered.forEach(entry => {
        const tr = document.createElement('tr');
        const statusColor = getStatusColorClass(entry.status);
        const _url = entry.propertyUrl || entry.propertyURL || '';
        const isValidUrl = _url && (_url.startsWith('http') || _url.startsWith('www.'));
        const urlHtml = isValidUrl
            ? `<a href="${_url.startsWith('http') ? _url : 'https://' + _url}" target="_blank" rel="noopener noreferrer" class="text-blue-500 underline text-xs">Ver enlace</a>`
            : '-';
        const shortComment = entry.comments ? entry.comments.slice(0, 60) + (entry.comments.length > 60 ? '…' : '') : '-';

        // Authorization badge
        const authBadge = entry.saleAuthorization
            ? `<span class="ml-1 text-xs font-bold" style="color:#10b981" title="Autorización de venta firmada">✅</span>`
            : `<span class="ml-1 text-xs" style="color:#9ca3af" title="Sin autorización aún">⏳</span>`;

        // Converted from private seller badge
        const convertedBadge = entry.convertedFromPsId
            ? `<span class="ml-1 text-xs" style="color:#3b82f6" title="Captado desde Seguimiento Particular">🔄</span>` : '';

        // Si ownerPhone parece una ref COR y no hay propertyRef, mostrarlo como ref
        const refDisplay = entry.propertyRef || (/^[A-Z]{2,4}-\d+-[A-Z]+/i.test(entry.ownerPhone || '') ? entry.ownerPhone : '-');
        const phoneDisplay = entry.propertyRef ? (entry.ownerPhone || '-') : (/^[A-Z]{2,4}-\d+-[A-Z]+/i.test(entry.ownerPhone || '') ? '-' : (entry.ownerPhone || '-'));

        tr.innerHTML = `
            <td class="text-xs font-mono editable-cell" onclick="inlineEditCartera(this,'${entry.id}','propertyRef',event)">${refDisplay}</td>
            <td class="editable-cell" onclick="inlineEditCartera(this,'${entry.id}','ownerPhone',event)">${phoneDisplay}</td>
            <td class="editable-cell" onclick="inlineEditCartera(this,'${entry.id}','ownerName',event)">${entry.ownerName  || '-'}${convertedBadge}</td>
            <td class="editable-cell" onclick="inlineEditCartera(this,'${entry.id}','propertyZone',event)">${entry.propertyZone || '-'}</td>
            <td class="editable-cell" onclick="inlineEditCartera(this,'${entry.id}','price',event)">${entry.price || '-'}</td>
            <td class="editable-cell" onclick="inlineEditCartera(this,'${entry.id}','status',event)"><span class="px-2 py-0.5 rounded-full text-xs font-semibold ${statusColor}">${getStatusText(entry.status, 'carteraStatus')}</span>${authBadge}</td>
            <td class="editable-cell" onclick="inlineEditCartera(this,'${entry.id}','comments',event)" title="${(entry.comments || '').replace(/"/g, '&quot;')}">${shortComment}</td>
            <td>${urlHtml}</td>
            <td class="editable-cell" onclick="inlineEditCartera(this,'${entry.id}','fecha',event)">${entry.fecha || '-'}</td>
            <td>
                <button onclick="showCarteraDetails('${entry.id}')" class="btn-secondary text-xs py-1 px-2 mr-1">Ver</button>
                <button onclick="editCarteraEntry('${entry.id}')" class="btn-primary text-xs py-1 px-2 mr-1">Editar</button>
                <button onclick="deleteCarteraEntry('${entry.id}')" class="bg-red-500 hover:bg-red-600 text-white text-xs py-1 px-2 rounded">Eliminar</button>
            </td>`;
        tbody.appendChild(tr);
    });
}

// =============================================
// CARTERA — Import / Export
// =============================================

function mapCarteraStatusToInternal(status) {
    if (!status) return 'no_contactado';
    const s = status.toLowerCase().trim();
    if (s === 'permiten_visitas' || s.includes('permiten') || s.includes('visita')) return 'permiten_visitas';
    if (s === 'vendido_nosotros' || (s.includes('vendido') && s.includes('nosotros'))) return 'vendido_nosotros';
    if (s === 'vendido_otra' || (s.includes('vendido') && s.includes('otra'))) return 'vendido_otra';
    if (s.includes('publicado')) return 'publicado';
    if (s.includes('no dis') || s.includes('no_dis') || s.includes('nondis')) return 'no_disponible';
    if (s.includes('disponible') || s.includes('colaborar')) return 'disponible';
    if (s.includes('seguimiento')) return 'seguimiento';
    if (s.includes('no con') || s.includes('no_con')) return 'no_contactado';
    if (s.includes('vendeo') || s.includes('vendido') || s.includes('quitado') || s.includes('quito')) return 'no_disponible';
    return 'no_contactado';
}

function getCarteraDeduped() {
    const seen = new Set();
    return cartera.filter(c => {
        const n = normalizePhone(c.ownerPhone);
        if (!n) return true;
        if (seen.has(n)) return false;
        seen.add(n);
        return true;
    });
}

// ─── Pegado formato interno COR ──────────────────────────────────────────────
async function importCarteraFromPaste() {
    const raw = (document.getElementById('carteraPasteArea').value || '').trim();
    if (!raw) { alert('El área de pegado está vacía.'); return; }

    const rows = raw.split(/\r?\n/).filter(l => l.trim()).map(line => line.split('\t'));
    if (!rows || rows.length === 0) { alert('No se detectaron filas válidas.'); return; }

    // Detectar formato: si la primera celda no vacía empieza con COR-/COO- etc.
    const nonEmpty = rows.find(r => r.some(c => c.trim()));
    const firstCell = String((nonEmpty || rows[0])[0] || '').trim();
    const isCORFormat = /^[A-Z]{2,4}-\d+-[A-Z]+/i.test(firstCell);

    if (isCORFormat) {
        await processImportedCarteraInternalFormat(rows, 'pegado');
    } else {
        // Fallback: añadir cabecera ficticia y usar el parser existente
        await processImportedCartera([
            ['Numero', 'Nome propietario', 'Enlace', 'Comentario', 'PRECIO', 'ZONA', 'Situacion'],
            ...rows
        ], 'pegado');
    }
    document.getElementById('carteraPasteArea').value = '';
}

async function processImportedCarteraInternalFormat(rows, filename) {
    // Columnas del formato interno:
    // 0:Ref  1:Op  2:Tipo  3:PrecioAgencia  4:PrecioOwner  5:PrecioMin
    // 6:Dirección  7:Zona  8:Hab  9:Baños  10:Ascensor  11-13:extras
    // 14:m²Min  15:m²Max  16:NombrePropietario  17:TelPropietario
    // 18:Fecha  19:Estado  20:Comentarios  21+:extras

    function parsePrice(str) {
        if (!str) return null;
        const clean = str.toString().replace(/[€\s]/g, '').replace(/\./g, '').replace(',', '.');
        const n = parseFloat(clean);
        return (!isNaN(n) && n > 100) ? n : null;
    }

    function parseDate(str) {
        if (!str) return null;
        const s = str.toString().trim().replace(/[^\d\/\-]/g, '');
        const m = s.match(/^(\d{1,2})[\/\-](\d{1,2})[\/\-](\d{2,4})$/);
        if (!m) return null;
        const d = m[1].padStart(2, '0'), mo = m[2].padStart(2, '0');
        let y = m[3]; if (y.length === 2) y = '20' + y;
        return `${y}-${mo}-${d}`;
    }

    const newEntries = [];
    let idx = 0;

    for (const row of rows) {
        if (!row || row.length < 3) continue;
        if (row.every(c => String(c).trim() === '')) continue;

        const ref = String(row[0] || '').trim();
        // Solo procesar filas que sean refs válidas (COR-xxxx-OA etc.)
        if (!/^[A-Z]{2,4}-\d+-[A-Z]+/i.test(ref)) continue;

        const address   = String(row[6]  || '').trim();
        const zone      = String(row[7]  || '').trim();
        const rooms     = String(row[8]  || '').trim();
        const baths     = String(row[9]  || '').trim();
        const sqMin     = String(row[14] || '').trim();
        const sqMax     = String(row[15] || '').trim();
        const ownerName = String(row[16] || '').trim();
        const ownerPhone = String(row[17] || '').trim().replace(/[\s\-]/g, '');
        const dateStr   = String(row[18] || '').trim();
        const statusRaw = String(row[19] || '').trim();
        const commentRaw = String(row[20] || '').trim();

        // Construir comentario: texto real primero, luego metadatos entre corchetes
        const metaDesc = [];
        if (rooms) metaDesc.push(`${rooms}hab`);
        if (baths) metaDesc.push(`${baths}baños`);
        if (sqMin || sqMax) metaDesc.push(`${sqMin || '?'}-${sqMax || '?'}m²`);

        const metaParts = [`[${ref}]`];
        if (address) metaParts.push(address);
        if (metaDesc.length) metaParts.push(metaDesc.join(' '));
        const meta = metaParts.join(' · ');

        const fullComment = commentRaw ? `${commentRaw} | ${meta}` : meta;

        // Precio: usar precio de agencia (col 3); si falla, precio mínimo (col 5)
        const price = parsePrice(String(row[3] || '').trim()) ||
                      parsePrice(String(row[5] || '').trim()) || null;

        newEntries.push({
            id: Date.now().toString(36) + (idx++).toString(36) + Math.random().toString(36).slice(2),
            propertyRef: ref,
            ownerPhone: ownerPhone || null,
            ownerName:  ownerName  || null,
            propertyUrl: null,
            propertyZone: zone,
            price: price,
            status: mapCarteraStatusToInternal(statusRaw),
            fecha: parseDate(dateStr),
            comments: fullComment
        });
    }

    if (newEntries.length === 0) {
        alert('No se encontraron registros válidos en el pegado.');
        return;
    }

    // Deduplicar por ref COR (extraída de comments) contra existentes y entre sí
    const existingRefs = new Set(
        cartera.map(c => { const m = (c.comments || '').match(/\[([A-Z]{2,4}-\d+-[A-Z]+)\]/i); return m ? m[1] : null; }).filter(Boolean)
    );
    const seenRefs = new Set();
    let skipped = 0;
    const toAdd = [];

    for (const entry of newEntries) {
        const m = (entry.comments || '').match(/\[([A-Z]{2,4}-\d+-[A-Z]+)\]/i);
        const ref = m ? m[1] : null;
        if (ref && (existingRefs.has(ref) || seenRefs.has(ref))) { skipped++; continue; }
        if (ref) seenRefs.add(ref);
        toAdd.push(entry);
    }

    if (toAdd.length === 0) {
        alert(`No hay registros nuevos (${skipped} ya existían en Cartera por referencia COR).`);
        return;
    }

    if (!confirm(`Se van a importar ${toAdd.length} registros nuevos a Cartera (${skipped} omitidos por duplicado). ¿Continuar?`)) return;

    const { error: batchError } = await supabaseClient
        .from('cartera')
        .upsert(toAdd, { onConflict: 'id' });

    if (batchError) {
        console.error('Cartera paste upsert error:', JSON.stringify(batchError, null, 2));
        const detail = batchError.details || batchError.hint || batchError.message;
        alert(`Error al guardar Cartera en Supabase:\n\n${batchError.message}\n${detail}`);
        return;
    }

    await loadCarteraFromDB();
    updateCarteraTable();
    alert(`Importados ${toAdd.length} registros a Cartera (${skipped} omitidos). (${AGENT_INFO.companyName})`);
}

// ─── PROPERTIES PASTE IMPORT (formato interno COR-XXXX-OA) ───────────────────

async function importPropertiesFromPaste() {
    const raw = (document.getElementById('propertiesPasteArea').value || '').trim();
    if (!raw) { alert('El área de pegado está vacía.'); return; }

    const rows = raw.split(/\r?\n/).filter(l => l.trim()).map(line => line.split('\t'));
    if (!rows || rows.length === 0) { alert('No se detectaron filas válidas.'); return; }

    const nonEmpty = rows.find(r => r.some(c => c.trim()));
    const firstCell = String((nonEmpty || rows[0])[0] || '').trim();
    const isCORFormat = /^[A-Z]{2,4}-\d+-[A-Z]+/i.test(firstCell);

    if (isCORFormat) {
        await processImportedPropertiesInternalFormat(rows);
    } else {
        alert('Formato no reconocido. Asegúrate de pegar filas que empiecen por la referencia COR-XXXX-OA.');
    }
    document.getElementById('propertiesPasteArea').value = '';
}

async function processImportedPropertiesInternalFormat(rows) {
    // Columnas del formato interno COR:
    // 0:Ref  1:Op  2:Tipo  3:PrecioAgencia  4:PrecioOwner  5:PrecioMin
    // 6:Dirección  7:Zona  8:Hab  9:Baños  10:Ascensor  11-13:extras
    // 14:m²Min  15:m²Max  16:NombrePropietario  17:TelPropietario
    // 18:Fecha  19:Estado  20:Comentarios

    function parsePrice(str) {
        if (!str) return null;
        const clean = str.toString().replace(/[€\s]/g, '').replace(/\./g, '').replace(',', '.');
        const n = parseFloat(clean);
        return (!isNaN(n) && n > 100) ? n : null;
    }

    function parseDate(str) {
        if (!str) return null;
        const s = str.toString().trim().replace(/[^\d\/\-]/g, '');
        const m = s.match(/^(\d{1,2})[\/\-](\d{1,2})[\/\-](\d{2,4})$/);
        if (!m) return null;
        const d = m[1].padStart(2, '0'), mo = m[2].padStart(2, '0');
        let y = m[3]; if (y.length === 2) y = '20' + y;
        return `${y}-${mo}-${d}`;
    }

    const newEntries = [];
    let idx = 0;

    for (const row of rows) {
        if (!row || row.length < 3) continue;
        if (row.every(c => String(c).trim() === '')) continue;

        const ref = String(row[0] || '').trim();
        if (!/^[A-Z]{2,4}-\d+-[A-Z]+/i.test(ref)) continue;

        const address    = String(row[6]  || '').trim();
        const zone       = String(row[7]  || '').trim();
        const rooms      = parseInt(String(row[8]  || '')) || 0;
        const baths      = parseInt(String(row[9]  || '')) || 0;
        const elevRaw    = String(row[10] || '').trim().toLowerCase();
        const elevator   = (elevRaw === 'si' || elevRaw === 'sí' || elevRaw === '1' || elevRaw === 'yes') ? 'si'
                         : (elevRaw === 'no' || elevRaw === '0') ? 'no' : 'indiferente';
        const sqMax      = parseFloat(String(row[15] || '')) || 0;
        const sellerName = String(row[16] || '').trim();
        const sellerPhone = String(row[17] || '').trim().replace(/[\s\-]/g, '');
        const dateStr    = String(row[18] || '').trim();
        const statusRaw  = String(row[19] || '').trim();
        const commentRaw = String(row[20] || '').trim();

        const price = parsePrice(String(row[3] || '').trim()) ||
                      parsePrice(String(row[5] || '').trim()) || 0;

        // Construir comentario con metadatos
        const metaParts = [`[${ref}]`];
        if (zone) metaParts.push(zone);
        const meta = metaParts.join(' · ');
        const fullComment = commentRaw ? `${commentRaw} | ${meta}` : meta;

        // Mapear estado a sellerType
        const statusLow = statusRaw.toLowerCase();
        let sellerType = 'particular';
        if (statusLow.includes('agencia') || statusLow.includes('agente')) sellerType = 'agencia';
        else if (statusLow.includes('colabor')) sellerType = 'colaborador';

        newEntries.push({
            id: Date.now().toString(36) + (idx++).toString(36) + Math.random().toString(36).slice(2),
            propertyRef: ref,
            address: address || ref,
            price: price,
            sellerName: sellerName || null,
            sellerPhone: sellerPhone || null,
            sellerType: sellerType,
            propertyFloor: '',
            sqMeters: sqMax || null,
            rooms: rooms,
            baths: baths,
            elevator: elevator,
            propertyURL: null,
            fecha: parseDate(dateStr),
            comments: fullComment,
            image: null,
            imageName: null
        });
    }

    if (newEntries.length === 0) {
        alert('No se encontraron registros válidos en el pegado.');
        return;
    }

    // Deduplicar por propertyRef contra existentes y entre sí
    const existingRefs = new Set(properties.map(p => p.propertyRef).filter(Boolean));
    const seenRefs = new Set();
    let skipped = 0;
    const toAdd = [];

    for (const entry of newEntries) {
        const ref = entry.propertyRef;
        if (ref && (existingRefs.has(ref) || seenRefs.has(ref))) { skipped++; continue; }
        if (ref) seenRefs.add(ref);
        toAdd.push(entry);
    }

    if (toAdd.length === 0) {
        alert(`No hay registros nuevos (${skipped} ya existían en Propiedades por referencia COR).`);
        return;
    }

    if (!confirm(`Se van a importar ${toAdd.length} registros nuevos a Propiedades (${skipped} omitidos por duplicado). ¿Continuar?`)) return;

    const { error: batchError } = await supabaseClient
        .from('properties')
        .upsert(toAdd, { onConflict: 'id' });

    if (batchError) {
        console.error('Properties paste upsert error:', JSON.stringify(batchError, null, 2));
        const detail = batchError.details || batchError.hint || batchError.message;
        alert(`Error al guardar Propiedades en Supabase:\n\n${batchError.message}\n${detail}`);
        return;
    }

    await loadPropertiesFromDB();
    updatePropertiesTable();
    alert(`Importados ${toAdd.length} registros a Propiedades (${skipped} omitidos). (${AGENT_INFO.companyName})`);
}

async function processImportedCartera(rows, filename) {
    if (!rows || rows.length < 2) {
        alert('El archivo no contiene datos válidos.');
        return;
    }

    const headers = rows[0].map(h => h.toString().trim().toLowerCase());
    const col = (aliases) => {
        const idx = headers.findIndex(h => aliases.some(a => h.includes(a)));
        return idx >= 0 ? idx : -1;
    };
    const iPhone   = col(['numero', 'teléfono', 'telefono', 'phone']);
    const iName    = col(['nome pro', 'nombre pro', 'nombre', 'name', 'propietario']);
    const iURL     = col(['enlace', 'url', 'link']);
    const iComment = col(['comentario']);
    const iPrice   = col(['precio', 'price']);
    const iZone    = col(['zona', 'zone']);
    const iStatus  = col(['situaci', 'estado', 'status']);

    const getCell = (row, idx, fallback) => idx >= 0 ? (row[idx] || '').toString().trim() : fallback;

    // Palabras que indican que una fila es una cabecera y debe saltarse
    const HEADER_WORDS = ['ref.', 'ref', 'oper.', 'oper', 'tipo', 'pre agencia', 'propietario', 'nombre', 'teléfono', 'telefono'];
    function isHeaderRow(row) {
        const first = (row[0] || '').toString().trim().toLowerCase();
        return HEADER_WORDS.some(w => first === w || first.startsWith('cartera'));
    }

    // Extrae el primer número válido de un string como "159000 1550 145.000" o "145.000 €"
    function parsePrice(str) {
        if (!str) return null;
        // Eliminar símbolo € y saltos de línea, luego buscar todos los números
        const clean = str.toString().replace(/[€\n\r]/g, ' ');
        const matches = clean.match(/\d[\d.,]*/g);
        if (!matches) return null;
        // Usar el último número válido de la lista (suele ser el precio más actualizado)
        for (let i = matches.length - 1; i >= 0; i--) {
            const n = parseFloat(matches[i].replace(/\./g, '').replace(',', '.'));
            if (!isNaN(n) && n > 100) return n; // precio mínimo 100€
        }
        return null;
    }

    let currentDateLabel = '';
    const newEntries = [];

    for (let i = 1; i < rows.length; i++) {
        const row = rows[i];

        // Saltar filas de cabecera (Ref., Oper., etc.)
        if (isHeaderRow(row)) continue;

        const phone   = getCell(row, iPhone,   row[0] || '');
        const name    = getCell(row, iName,    row[1] || '');
        const url     = getCell(row, iURL,     row[2] || '');
        const comment = getCell(row, iComment, row[3] || '');
        const priceRaw = getCell(row, iPrice,  row[4] || '');
        const zone    = getCell(row, iZone,    row[5] || '');
        const status  = getCell(row, iStatus,  row[6] || '');

        // Detect date-divider rows (e.g. "09/03", "16/03/26")
        if (/^\d{1,2}[\/\-]\d{2}/.test(phone.toString()) && !url && !name) {
            currentDateLabel = phone.toString().trim();
            continue;
        }
        if (!phone && !name && !url) continue;
        if (['chat', 'aitor', 'idealista'].includes(phone.toLowerCase())) continue;

        const dateNote  = currentDateLabel ? `[${currentDateLabel}] ` : '';
        const fullComment = (dateNote + comment).trim();
        const price = parsePrice(priceRaw);

        newEntries.push({
            id: Date.now().toString(36) + Math.random().toString(36).slice(2),
            ownerPhone: phone,
            ownerName: name,
            propertyUrl: url || null,
            comments: fullComment,
            price: price || null,
            propertyZone: zone,
            status: mapCarteraStatusToInternal(status)
        });
    }

    if (newEntries.length === 0) {
        alert('No se encontraron registros válidos en el archivo.');
        return;
    }

    // Deduplication against existing cartera
    const existingPhones = new Set(cartera.map(c => normalizePhone(c.ownerPhone)).filter(Boolean));
    let skipped = 0;
    const toAdd = [];
    const seenInBatch = new Set();

    for (const entry of newEntries) {
        const nPhone = normalizePhone(entry.ownerPhone);
        if (nPhone && (existingPhones.has(nPhone) || seenInBatch.has(nPhone))) {
            skipped++;
            continue;
        }
        if (nPhone) seenInBatch.add(nPhone);
        toAdd.push(entry);
    }

    if (toAdd.length === 0) {
        alert(`No hay registros nuevos para importar (todos eran duplicados por teléfono). (${AGENT_INFO.companyName})`);
        return;
    }

    const dbRows = toAdd.map(entry => ({ ...entry }));
    const { error: batchError } = await supabaseClient
        .from('cartera')
        .upsert(dbRows, { onConflict: 'id' });

    if (batchError) {
        console.error('Cartera batch upsert error:', JSON.stringify(batchError, null, 2));
        const detail = batchError.details || batchError.hint || batchError.message || JSON.stringify(batchError);
        alert(`Error al guardar Cartera en Supabase:\n\n${batchError.message}\n${detail}\n\n(Revisa F12 → Console para detalle completo)`);
        return;
    }

    await loadCarteraFromDB();
    updateCarteraTable();
    alert(`Importados ${toAdd.length} registros a Cartera desde "${filename}".\n${skipped} omitidos por teléfono duplicado. (${AGENT_INFO.companyName})`);
}

function importCarteraFromCSV(event) {
    const file = event.target.files[0];
    if (!file) return;
    const reader = new FileReader();
    reader.onload = async (e) => {
        try {
            const wb = XLSX.read(e.target.result, { type: 'string' });
            const ws = wb.Sheets[wb.SheetNames[0]];
            const rows = XLSX.utils.sheet_to_json(ws, { header: 1, defval: '' });
            await processImportedCartera(rows, file.name);
        } catch (err) {
            alert('Error al leer el CSV: ' + err.message);
        } finally {
            event.target.value = '';
        }
    };
    reader.readAsText(file, 'UTF-8');
}

function importCarteraFromXLSX(event) {
    const file = event.target.files[0];
    if (!file) return;
    const reader = new FileReader();
    reader.onload = async (e) => {
        try {
            const wb = XLSX.read(e.target.result, { type: 'binary' });
            const sheetName = wb.SheetNames.find(n =>
                n.toLowerCase().includes('cartera') ||
                n.toLowerCase().includes('particular') ||
                n.toLowerCase().includes('seguim')
            ) || wb.SheetNames[0];
            const ws = wb.Sheets[sheetName];
            const rows = XLSX.utils.sheet_to_json(ws, { header: 1, defval: '' });
            await processImportedCartera(rows, file.name);
        } catch (err) {
            alert('Error al leer el XLSX: ' + err.message);
        } finally {
            event.target.value = '';
        }
    };
    reader.readAsBinaryString(file);
}

function exportCarteraCSV() {
    const data = getCarteraDeduped();
    if (data.length === 0) { alert('No hay registros en Cartera para exportar.'); return; }

    const headers = ['Numero', 'Nome propietario', 'Enlace', 'Comentario', 'PRECIO', 'ZONA', 'Situacion'];
    const rows = data.map(c => [
        c.ownerPhone   || '',
        c.ownerName    || '',
        c.propertyUrl  || '',
        c.comments     || '',
        c.price        || '',
        c.propertyZone || '',
        getStatusText(c.status, 'carteraStatus') || c.status || ''
    ]);

    const csvContent = [headers, ...rows]
        .map(row => row.map(cell => `"${String(cell).replace(/"/g, '""')}"`).join(','))
        .join('\r\n');

    const blob = new Blob(['\uFEFF' + csvContent], { type: 'text/csv;charset=utf-8;' });
    const url  = URL.createObjectURL(blob);
    const a    = document.createElement('a');
    a.href = url;
    a.download = `cartera_${new Date().toISOString().split('T')[0]}.csv`;
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
    setTimeout(() => URL.revokeObjectURL(url), 1000);
    alert(`Exportados ${data.length} registros de Cartera a CSV (duplicados excluidos). (${AGENT_INFO.companyName})`);
}

function exportCarteraXLSX() {
    const data = getCarteraDeduped();
    if (data.length === 0) { alert('No hay registros en Cartera para exportar.'); return; }

    const headers = [
        'Estado', 'Ref.', 'Nombre Propietario', 'Teléfono',
        'Precio (€)', 'Zona', 'Habitaciones', 'Ascensor',
        'Aut. Venta', 'Fecha Alta', 'URL Anuncio',
        'Fecha Cierre', 'Notaría', 'Comisión (€)', 'Honorarios (€)',
        'Comentarios'
    ];
    const colWidths = [20, 10, 28, 14, 14, 25, 13, 28, 10, 12, 35, 14, 25, 14, 15, 40];
    const STATUS_COL = 0;

    const carteraStatusRawMap = {};
    ['no_contactado','seguimiento','disponible','publicado','permiten_visitas',
     'no_disponible','vendido_nosotros','vendido_otra'
    ].forEach(k => { carteraStatusRawMap[getStatusText(k, 'carteraStatus')] = k; });

    const sheetData = data.map(c => ({
        'Estado':           getStatusText(c.status, 'carteraStatus') || c.status || '',
        'Ref.':             c.propertyRef  || '',
        'Nombre Propietario': c.ownerName  || '',
        'Teléfono':         c.ownerPhone   || '',
        'Precio (€)':       c.price        || '',
        'Zona':             c.propertyZone || '',
        'Habitaciones':     c.rooms        || '',
        'Ascensor':         getStatusText(c.elevator, 'propertyElevator') || '',
        'Aut. Venta':       c.saleAuthorization ? 'Sí' : 'No',
        'Fecha Alta':       c.fecha        || '',
        'URL Anuncio':      c.propertyUrl  || '',
        'Fecha Cierre':     c.closingDate  || '',
        'Notaría':          c.notary       || '',
        'Comisión (€)':     c.commission   || '',
        'Honorarios (€)':   c.honorarios   || '',
        'Comentarios':      c.comments     || ''
    }));

    const ws = XLSX.utils.json_to_sheet(sheetData, { header: headers });
    _styleXLSXSheet(ws, headers, sheetData.length, colWidths, STATUS_COL,
        cellVal => carteraStatusRawMap[cellVal] || cellVal
    );

    const wb = XLSX.utils.book_new();
    XLSX.utils.book_append_sheet(wb, ws, 'Cartera');
    XLSX.writeFile(wb, `cartera_${new Date().toISOString().split('T')[0]}.xlsx`, { cellStyles: true });
    alert(`Exportados ${data.length} registros de Cartera a XLSX (duplicados excluidos). (${AGENT_INFO.companyName})`);
}


// PDF Exporting
async function exportClientDetailsToPDF(clientId) {
    const client = clients.find(c => c.id === clientId);
    if (!client) return;

    const { jsPDF } = window.jspdf;
    const doc = new jsPDF();
    
    // Header
    doc.setFontSize(20);
    doc.setFont("helvetica", "bold");
    doc.text(AGENT_INFO.companyName, 105, 20, { align: "center" });
    doc.setFontSize(12);
    doc.setFont("helvetica", "normal");
    doc.text(`Ficha de Cliente Comprador`, 105, 28, { align: "center" });
    doc.setLineWidth(0.5);
    doc.line(20, 35, 190, 35);
    
    // Client Info
    let y = 45;
    doc.setFontSize(14);
    doc.setFont("helvetica", "bold");
    doc.text(client.name, 20, y);
    y += 10;
    
    doc.setFontSize(11);
    doc.setFont("helvetica", "normal");

    const clientDetails = [
        { label: "Teléfono", value: client.phone },
        { label: "Email", value: client.email },
        { label: "Estado", value: getStatusText(client.status, 'clientStatus') },
        { label: "Precio Máximo", value: formatCurrency(client.priceMax) },
        { label: "Hipoteca", value: getStatusText(client.mortgageApproved, 'mortgage') },
        { label: "Zona(s) de Interés", value: client.zone, fullWidth: true },
        { label: "Habitaciones Indispensables", value: client.numRooms },
        { label: "Ascensor", value: getStatusText(client.elevator, 'elevator') },
        { label: "Metros Mínimos", value: client.minSqMeters ? `${client.minSqMeters} m²` : '-' },
        { label: "Metros Máximos", value: client.maxSqMeters ? `${client.maxSqMeters} m²` : '-' }
    ];

    let x = 20;
    for (const detail of clientDetails) {
        if (detail.fullWidth) {
            y += 10;
            doc.setFont("helvetica", "bold");
            doc.text(`${detail.label}:`, 20, y);
            doc.setFont("helvetica", "normal");
            doc.text(doc.splitTextToSize(detail.value || '-', 170), 20, y + 5);
            y += 10 + (doc.getTextDimensions(doc.splitTextToSize(detail.value || '-', 170)).h);
            x = 20;
            continue;
        }

        doc.setFont("helvetica", "bold");
        doc.text(`${detail.label}:`, x, y);
        doc.setFont("helvetica", "normal");
        doc.text(detail.value || '-', x + 40, y);
        
        if (x === 20) {
            x = 110;
        } else {
            x = 20;
            y += 8;
        }
    }
    y += 10;

    // Comments
    if(client.comments){
        doc.setFontSize(12);
        doc.setFont("helvetica", "bold");
        doc.text("Comentarios Adicionales:", 20, y);
        y += 7;
        doc.setFontSize(11);
        doc.setFont("helvetica", "normal");
        const commentsText = doc.splitTextToSize(client.comments, 170);
        doc.text(commentsText, 20, y);
        y += commentsText.length * 5 + 5;
    }

    // Footer
    doc.setLineWidth(0.2);
    doc.line(20, 270, 190, 270);
    doc.setFontSize(9);
    doc.setTextColor(150);
    doc.text(`${AGENT_INFO.name} - ${AGENT_INFO.phone} - ${AGENT_INFO.email}`, 105, 275, { align: "center" });

    doc.save(`Ficha_Cliente_${client.name.replace(/\s/g, '_')}.pdf`);
}

async function exportPropertyDetailsToPDF(propertyId){
    // Similar implementation to exportClientDetailsToPDF, but for properties
    alert("La exportación de fichas de propiedades a PDF aún no está implementada.");
}
async function exportCollaboratorDetailsToPDF(collaboratorId) {
    alert("La exportación de fichas de colaboradores a PDF aún no está implementada.");
}
async function exportPrivateSellerDetailsToPDF(privateSellerId) {
    alert("La exportación de fichas de vendedores particulares a PDF aún no está implementada.");
}


// GCal Link generator
function generateGoogleCalendarLink(privateSellerId) {
    const ps = privateSellers.find(p => p.id === privateSellerId);
    if (!ps) {
        alert("No se encontró el vendedor particular.");
        return;
    }

    const title = encodeURIComponent(`Seguimiento: ${ps.ownerName} - ${ps.propertyAddress}`);
    
    let details = `Realizar seguimiento al vendedor particular:

`;
    details += `Nombre: ${ps.ownerName}
`;
    details += `Teléfono: ${ps.ownerPhone}
`;
    details += `Email: ${ps.ownerEmail}
`;
    details += `Dirección: ${ps.propertyAddress}
`;
    if (ps.propertyURL) {
        details += `Anuncio: ${ps.propertyURL}
`;
    }
    details += `
Comentarios: ${ps.comments}`;
    
    const encodedDetails = encodeURIComponent(details);

    // Creates an event for "today" at a default time, user can then adjust it in GCal.
    const now = new Date();
    const startTime = new Date(now.getFullYear(), now.getMonth(), now.getDate(), 10, 0, 0); // Defaults to 10:00 AM today
    const endTime = new Date(startTime.getTime() + 60 * 60 * 1000); // 1 hour duration

    const formatDateForGCal = (date) => {
        return date.toISOString().replace(/-|:|\.\d+/g, '');
    };

    const dates = `${formatDateForGCal(startTime)}/${formatDateForGCal(endTime)}`;

    const gcalUrl = `https://www.google.com/calendar/render?action=TEMPLATE&text=${title}&dates=${dates}&details=${encodedDetails}`;

    window.open(gcalUrl, '_blank');
}

// =============================================
// WHATSAPP TEMPLATES & MODAL
// =============================================

const WA_TEMPLATES = {
    client: [
        {
            key: 'primera_toma_contacto',
            label: '👋 Primera toma de contacto',
            needsProp: false,
            text: `Hola {{nombre}}, me llamo {{agente}} y soy agente de {{empresa}}.\n\nMe gustaría ayudarte a encontrar la vivienda ideal en {{zona}} con un presupuesto de hasta {{precio_max}}€. Tenemos varias opciones que podrían interesarte.\n\n¿Tienes unos minutos para comentarlo?`
        },
        {
            key: 'presentacion_propiedad',
            label: '🏠 Presentación de propiedad',
            needsProp: true,
            text: `Hola {{nombre}}, soy {{agente}} de {{empresa}} 👋\n\nTe presento una propiedad que creo que encaja con lo que buscas:\n\n📍 Zona {{zona_prop}}\n💶 {{precio_prop}}€\n🏠 {{hab_prop}} hab. · {{m2_prop}} m²\n\nEnlace   {{enlace_prop}}\n\n¿Te puede cuadrar el inmueble?`
        },
        {
            key: 'seguimiento_comprador',
            label: '📞 Seguimiento comprador',
            needsProp: false,
            text: `Hola {{nombre}}, soy {{agente}} de {{empresa}} 👋\n\nTe escribo para ver cómo va tu búsqueda de piso en {{zona}}. ¿Sigues buscando? ¿Ha cambiado algo en tu presupuesto de {{precio_max}}€?\n\nEstoy aquí para lo que necesites.`
        },
        {
            key: 'actualizacion_busqueda',
            label: '🔍 Actualización de búsqueda',
            needsProp: false,
            text: `Hola {{nombre}}, {{agente}} de {{empresa}} por aquí 👋\n\nAcabo de revisar tu caso y tengo novedades sobre pisos en {{zona}}. ¿Podemos hablar hoy o mañana?`
        },
        {
            key: 'cierre_comprador',
            label: '✍️ Avance hacia cierre',
            needsProp: false,
            text: `Hola {{nombre}}, soy {{agente}} de {{empresa}}.\n\nQuería comentarte que podríamos cerrar el proceso pronto. ¿Cuándo te va bien para reunirnos y dar el siguiente paso?`
        }
    ],
    privateSeller: [
        {
            key: 'captacion_particular',
            label: '🎯 Captación – Primera llamada',
            needsProp: false,
            text: `Hola {{nombre}}, me llamo {{agente}} de {{empresa}} 👋\n\nHe visto que tienes en venta la propiedad en {{dir_prop}} y me gustaría ofrecerte nuestra ayuda para conseguir la venta más rápida al mejor precio, sin coste adicional hasta que se firme.\n\n¿Tienes un momento para hablar?`
        },
        {
            key: 'seguimiento_particular',
            label: '📞 Seguimiento / Recordatorio',
            needsProp: false,
            text: `Hola {{nombre}}, soy {{agente}} de {{empresa}} 👋\n\nTe escribo para hacer seguimiento de la propiedad en {{dir_prop}}. ¿Hay novedades? ¿Sigues con la venta?\n\nEstoy a tu disposición para lo que necesites.`
        },
        {
            key: 'propuesta_colaboracion',
            label: '🤝 Propuesta de colaboración',
            needsProp: false,
            text: `Hola {{nombre}}, {{agente}} de {{empresa}} de nuevo.\n\nMe gustaría presentarte una propuesta concreta para gestionar la venta de {{dir_prop}} con nosotros: valoración gratuita, plan de difusión y gestión completa.\n\n¿Podemos quedar esta semana?`
        },
        {
            key: 'oferta_comprador',
            label: '💶 Tengo un comprador interesado',
            needsProp: false,
            text: `Hola {{nombre}}, buenas noticias 🙌\n\nTengo un comprador muy interesado en la propiedad en {{dir_prop}}. ¿Podemos hablar hoy para comentar los detalles y dar el siguiente paso?`
        },
        {
            key: 'cierre_negociacion',
            label: '✍️ Cierre / Firma',
            needsProp: false,
            text: `Hola {{nombre}}, soy {{agente}} de {{empresa}}.\n\nTodo está listo para avanzar con la firma de la propiedad en {{dir_prop}}. ¿Confirmamos fecha para reunirnos con el comprador?`
        }
    ]
};

let _waModal = { entityType: null, entityId: null };

function openWhatsAppModal(entityType, entityId, propId = null) {
    _waModal = { entityType, entityId };
    const modal = document.getElementById('whatsappModal');
    const templateSelect = document.getElementById('waTemplateSelect');

    const templates = WA_TEMPLATES[entityType] || [];
    templateSelect.innerHTML = templates.map(t => `<option value="${t.key}">${t.label}</option>`).join('');

    let name, phone, subtitle;
    if (entityType === 'client') {
        const c = clients.find(x => x.id === entityId);
        if (!c || !c.phone) { alert('Este comprador no tiene teléfono registrado.'); return; }
        name = c.name; phone = c.phone;
        subtitle = `${c.phone} · Comprador`;
        // Populate property select (properties + cartera)
        const propSelect = document.getElementById('waPropertySelect');
        const propOptions = properties.map(p => `<option value="prop:${p.id}">${p.address}${p.price ? ' · ' + p.price.toLocaleString('es-ES') + '€' : ''}</option>`).join('');
        const cartOptions = cartera.length
            ? '<optgroup label="── Cartera ──">' + cartera.map(c => `<option value="cart:${c.id}">${c.propertyZone || c.ownerName || '—'}${c.price ? ' · ' + Number(c.price).toLocaleString('es-ES') + '€' : ''}${c.propertyRef ? ' [' + c.propertyRef + ']' : ''}</option>`).join('') + '</optgroup>'
            : '';
        propSelect.innerHTML = '<option value="">— Sin propiedad específica —</option>' + propOptions + cartOptions;
        if (propId) {
            propSelect.value = `prop:${propId}`;
            const tplWithProp = (WA_TEMPLATES.client || []).find(t => t.needsProp);
            if (tplWithProp) templateSelect.value = tplWithProp.key;
        }
    } else if (entityType === 'privateSeller') {
        const ps = privateSellers.find(x => x.id === entityId);
        if (!ps || !ps.ownerPhone) { alert('Este vendedor no tiene teléfono registrado.'); return; }
        name = ps.ownerName; phone = ps.ownerPhone;
        subtitle = `${ps.ownerPhone} · Vendedor particular`;
    }

    document.getElementById('waModalTitle').textContent = `WhatsApp a ${name}`;
    document.getElementById('waModalSubtitle').textContent = subtitle;

    onWaTemplateChange();
    modal.classList.remove('hidden');
}

function onWaTemplateChange() {
    const { entityType } = _waModal;
    const templateKey = document.getElementById('waTemplateSelect').value;
    const tpl = (WA_TEMPLATES[entityType] || []).find(t => t.key === templateKey);
    if (!tpl) return;
    const showPropSelector = entityType === 'client' && tpl.needsProp;
    document.getElementById('waPropertySelector').classList.toggle('hidden', !showPropSelector);
    _renderWaMessage();
}

function onWaPropertyChange() {
    _renderWaMessage();
}

function _renderWaMessage() {
    const { entityType, entityId } = _waModal;
    const templateKey = document.getElementById('waTemplateSelect').value;
    const tpl = (WA_TEMPLATES[entityType] || []).find(t => t.key === templateKey);
    if (!tpl) return;

    const vars = {
        agente: AGENT_INFO.name,
        empresa: AGENT_INFO.companyName,
        nombre: '', zona: '', precio_max: '',
        dir_prop: '', precio_prop: '', hab_prop: '', m2_prop: '', zona_prop: '', enlace_prop: ''
    };

    if (entityType === 'client') {
        const c = clients.find(x => x.id === entityId);
        if (c) {
            vars.nombre = c.name;
            vars.zona = c.zone || 'la zona deseada';
            vars.precio_max = c.priceMax ? c.priceMax.toLocaleString('es-ES') : '—';
        }
        const selVal = document.getElementById('waPropertySelect').value;
        if (selVal) {
            if (selVal.startsWith('prop:')) {
                const p = properties.find(x => x.id === selVal.slice(5));
                if (p) {
                    vars.dir_prop = p.address;
                    vars.zona_prop = p.propertyZone || p.address || '—';
                    vars.precio_prop = p.price ? p.price.toLocaleString('es-ES') : '—';
                    vars.hab_prop = p.rooms || '—';
                    vars.m2_prop = p.sqMeters || '—';
                    vars.enlace_prop = p.propertyURL || '';
                }
            } else if (selVal.startsWith('cart:')) {
                const ce = cartera.find(x => x.id === selVal.slice(5));
                if (ce) {
                    vars.dir_prop = ce.propertyZone || '—';
                    vars.zona_prop = ce.propertyZone || '—';
                    vars.precio_prop = ce.price ? Number(ce.price).toLocaleString('es-ES') : '—';
                    vars.hab_prop = '—';
                    vars.m2_prop = '—';
                    vars.enlace_prop = ce.propertyUrl || '';
                }
            }
        }
    } else if (entityType === 'privateSeller') {
        const ps = privateSellers.find(x => x.id === entityId);
        if (ps) {
            vars.nombre = ps.ownerName;
            vars.dir_prop = ps.propertyAddress || ps.propertyZone || 'su propiedad';
        }
    }

    let text = tpl.text;
    Object.entries(vars).forEach(([k, v]) => { text = text.split(`{{${k}}}`).join(v); });
    document.getElementById('waMessageText').value = text;
}

async function sendFromWaModal(shouldLog) {
    const { entityType, entityId } = _waModal;
    const message = document.getElementById('waMessageText').value.trim();
    if (!message) return;

    let phone = '';
    if (entityType === 'client') {
        const c = clients.find(x => x.id === entityId);
        phone = c ? c.phone : '';
    } else if (entityType === 'privateSeller') {
        const ps = privateSellers.find(x => x.id === entityId);
        phone = ps ? ps.ownerPhone : '';
    }

    const cleaned = phone.replace(/\s+/g, '').replace(/^\+/, '');
    const intlPhone = cleaned.startsWith('34') ? cleaned : `34${cleaned}`;
    window.open(`https://wa.me/${intlPhone}?text=${encodeURIComponent(message)}`, '_blank');

    if (shouldLog) {
        const templateKey = document.getElementById('waTemplateSelect').value;
        const tpl = (WA_TEMPLATES[entityType] || []).find(t => t.key === templateKey);
        const tplLabel = tpl ? tpl.label.replace(/^[^\w]+/, '').trim() : templateKey;
        const dateStr = new Date().toLocaleDateString('es-ES');
        const logEntry = `[${dateStr}] 📱 WhatsApp – ${tplLabel}`;

        if (entityType === 'client') {
            const c = clients.find(x => x.id === entityId);
            if (c) {
                c.comments = [c.comments, logEntry].filter(Boolean).join('\n');
                await upsertClientInDB(c);
                updateClientsTable();
            }
        } else if (entityType === 'privateSeller') {
            const ps = privateSellers.find(x => x.id === entityId);
            if (ps) {
                ps.comments = [ps.comments, logEntry].filter(Boolean).join('\n');
                ps.lastContact = new Date().toISOString().split('T')[0];
                await upsertPrivateSellerInDB(ps);
                updatePrivateSellersTable();
            }
        }
    }
    closeWaModal();
}

function closeWaModal() {
    document.getElementById('whatsappModal').classList.add('hidden');
}

// ─── CONFIGURACIÓN: agente, plantillas WA ───────────────────────────────────────────────────
function loadAgentInfo() {
    const s = localStorage.getItem('inmobase_agent_info');
    if (s) {
        try {
            const saved = JSON.parse(s);
            Object.assign(AGENT_INFO, saved);
            // Si el objeto guardado no tenía 'role' (guardado antes de esta versión),
            // dejarlo como 'comercial' por defecto para no dar acceso indebido.
            if (!saved.hasOwnProperty('role')) AGENT_INFO.role = 'comercial';
        } catch(e) {}
    }
    // Si el usuario acaba de entrar desde el Panel Responsable del login,
    // aplicar y persistir el rol pendiente.
    const pendingRole = localStorage.getItem('inmobase_pending_role');
    if (pendingRole) {
        AGENT_INFO.role = pendingRole;
        localStorage.removeItem('inmobase_pending_role');
        // Persistir el cambio de rol en la configuración guardada
        try {
            const stored = JSON.parse(localStorage.getItem('inmobase_agent_info') || '{}');
            stored.role = pendingRole;
            localStorage.setItem('inmobase_agent_info', JSON.stringify(stored));
        } catch(e) {}
    }
}

function loadWaTemplates() {
    const s = localStorage.getItem('inmobase_wa_templates');
    if (!s) return;
    try {
        const overrides = JSON.parse(s);
        for (const [entityType, tpls] of Object.entries(WA_TEMPLATES)) {
            tpls.forEach(tpl => {
                const saved = overrides[`${entityType}.${tpl.key}`];
                if (saved !== undefined) tpl.text = saved;
            });
        }
    } catch(e) {}
}

function loadAlertConfig() {
    const s = localStorage.getItem('inmobase_alert_config');
    if (!s) return;
    try {
        const saved = JSON.parse(s);
        ALERT_CONFIG.enabled       = saved.enabled !== undefined ? saved.enabled : ALERT_CONFIG.enabled;
        ALERT_CONFIG.intervalHours = saved.intervalHours || ALERT_CONFIG.intervalHours;
        ALERT_CONFIG.urgency       = saved.urgency || ALERT_CONFIG.urgency;
        if (saved.types) Object.assign(ALERT_CONFIG.types, saved.types);
    } catch(e) {}
}

function fillConfigForm() {
    const setVal = (id, v) => { const el = document.getElementById(id); if (el) el.value = v || ''; };
    setVal('cfg-agent-name',   AGENT_INFO.name);
    setVal('cfg-agent-title',  AGENT_INFO.title);
    setVal('cfg-agent-role',   AGENT_INFO.role || 'comercial');
    setVal('cfg-agent-phone',  AGENT_INFO.phone);
    setVal('cfg-agent-email',  AGENT_INFO.email);
    setVal('cfg-company-name', AGENT_INFO.companyName);
    renderWaTemplateEditor();
    fillAlertConfigForm();
}

function saveAgentSettings() {
    const get = id => { const el = document.getElementById(id); return el ? el.value.trim() : ''; };
    AGENT_INFO.name        = get('cfg-agent-name')   || AGENT_INFO.name;
    AGENT_INFO.title       = get('cfg-agent-title');
    AGENT_INFO.role        = get('cfg-agent-role') || 'comercial';
    AGENT_INFO.phone       = get('cfg-agent-phone');
    AGENT_INFO.email       = get('cfg-agent-email');
    AGENT_INFO.companyName = get('cfg-company-name') || AGENT_INFO.companyName;
    localStorage.setItem('inmobase_agent_info', JSON.stringify(AGENT_INFO));
    // Update Panel Supervisión visibility immediately
    const adminBtn = document.getElementById('adminNavBtn');
    if (adminBtn) {
        if (isAdmin || AGENT_INFO.role === 'responsable') adminBtn.classList.remove('hidden');
        else adminBtn.classList.add('hidden');
    }
    const msg = document.getElementById('cfg-agent-saved-msg');
    if (msg) { msg.classList.remove('hidden'); setTimeout(() => msg.classList.add('hidden'), 2500); }
}

function toggleCfgSection(id) {
    const el = document.getElementById(id);
    if (!el) return;
    el.classList.toggle('hidden');
    const chevron = document.getElementById(id + '-chev');
    if (chevron) chevron.style.transform = el.classList.contains('hidden') ? '' : 'rotate(180deg)';
}

function fillAlertConfigForm() {
    const setChk = (id, v) => { const el = document.getElementById(id); if (el) el.checked = !!v; };
    const setVal = (id, v) => { const el = document.getElementById(id); if (el) el.value = v; };
    setChk('cfg-alerts-enabled',          ALERT_CONFIG.enabled);
    setVal('cfg-alerts-interval',          ALERT_CONFIG.intervalHours);
    setVal('cfg-alerts-urgency',           ALERT_CONFIG.urgency || 'any');
    setChk('cfg-alert-seguimientos',       ALERT_CONFIG.types?.seguimientos ?? true);
    setChk('cfg-alert-ps-inactive',        ALERT_CONFIG.types?.psInactive ?? true);
    setChk('cfg-alert-clients-inactive',   ALERT_CONFIG.types?.clientsInactive ?? false);
    setChk('cfg-alert-ps-no-cita',         ALERT_CONFIG.types?.psNoCita ?? false);
}

function saveAlertConfig() {
    ALERT_CONFIG.enabled       = !!(document.getElementById('cfg-alerts-enabled')?.checked);
    ALERT_CONFIG.intervalHours = parseFloat(document.getElementById('cfg-alerts-interval')?.value) || 1;
    ALERT_CONFIG.urgency       = document.getElementById('cfg-alerts-urgency')?.value || 'any';
    ALERT_CONFIG.types = {
        seguimientos:    !!(document.getElementById('cfg-alert-seguimientos')?.checked),
        psInactive:      !!(document.getElementById('cfg-alert-ps-inactive')?.checked),
        clientsInactive: !!(document.getElementById('cfg-alert-clients-inactive')?.checked),
        psNoCita:        !!(document.getElementById('cfg-alert-ps-no-cita')?.checked)
    };
    localStorage.setItem('inmobase_alert_config', JSON.stringify(ALERT_CONFIG));
    restartAlertInterval();
    const msg = document.getElementById('cfg-alerts-saved-msg');
    if (msg) { msg.classList.remove('hidden'); setTimeout(() => msg.classList.add('hidden'), 2500); }
}

function testBrowserNotification() {
    if (!('Notification' in window)) { alert('Tu navegador no soporta notificaciones del sistema.'); return; }
    if (Notification.permission === 'denied') {
        alert('Las notificaciones están bloqueadas en tu navegador.\nActívalas en: Configuración del navegador → Privacidad → Notificaciones.');
        return;
    }
    Notification.requestPermission().then(perm => {
        if (perm === 'granted') {
            new Notification('🔔 INMOBASE — Notificación de prueba', {
                body: 'Las notificaciones funcionan correctamente. Recibirás avisos según tu configuración.',
                icon: '/favicon.ico',
                tag: 'inmobase-test'
            });
        } else {
            alert('No se pudo obtener permiso para mostrar notificaciones.');
        }
    });
}

function restartAlertInterval() {
    if (_alertIntervalId) { clearInterval(_alertIntervalId); _alertIntervalId = null; }
    if (!ALERT_CONFIG.enabled) return;
    const ms = (ALERT_CONFIG.intervalHours || 1) * 60 * 60 * 1000;
    _alertIntervalId = setInterval(checkAndFireBrowserNotifications, ms);
}

// =============================================
// CONVERTIR PARTICULAR A CARTERA
// =============================================
function convertToProperty(psId) {
    const ps = privateSellers.find(p => p.id === psId);
    if (!ps) return;

    const propBtn = document.querySelector('.tab-btn[data-tab="vendedores"]');
    if (propBtn) propBtn.click();

    setTimeout(() => {
        openFormPanel('propertyFormPanel', 'togglePropertyFormBtn');

        document.getElementById('propertyAddress').value    = ps.propertyAddress || '';
        document.getElementById('sellerName').value         = ps.ownerName       || '';
        document.getElementById('sellerPhone').value        = ps.ownerPhone      || '';
        document.getElementById('sellerType').value         = 'particular';
        document.getElementById('propertyFloor').value      = ps.propertyFloor   || '';
        document.getElementById('propertySqMeters').value   = ps.propertySqMeters || '';
        document.getElementById('propertyRooms').value      = ps.propertyRooms   || '';
        document.getElementById('propertyElevator').value   = ps.propertyElevator || 'indiferente';
        document.getElementById('propertyURL').value        = ps.propertyURL || ps.propertyUrl || '';
        document.getElementById('propertyComments').value   = ps.comments
            ? `[Importado desde Seguimiento Particular]\n${ps.comments}`
            : '[Importado desde Seguimiento Particular]';

        currentEditingPropertyId = null;
    }, 200);
}

function convertToCartera(psId) {
    const ps = privateSellers.find(p => p.id === psId);
    if (!ps) return;

    // Switch to cartera tab and open form
    const carteraBtn = document.querySelector('.tab-btn[data-tab="cartera"]');
    if (carteraBtn) carteraBtn.click();

    setTimeout(() => {
        openFormPanel('carteraFormPanel', 'toggleCarteraFormBtn');

        document.getElementById('carteraOwnerPhone').value  = ps.ownerPhone  || '';
        document.getElementById('carteraOwnerName').value   = ps.ownerName   || '';
        document.getElementById('carteraPropertyUrl').value = ps.propertyURL || ps.propertyUrl || '';
        document.getElementById('carteraPropertyZone').value = ps.propertyZone || '';
        document.getElementById('carteraPrice').value       = '';
        document.getElementById('carteraStatus').value      = 'seguimiento';
        document.getElementById('carteraComments').value    = ps.comments   ? `[Importado desde Seguimiento Particular]\n${ps.comments}` : '[Importado desde Seguimiento Particular]';
        document.getElementById('carteraSaleAuthorization').checked = false;

        const psIdField = document.getElementById('carteraConvertedFromPsId');
        if (psIdField) psIdField.value = psId;
        const psInfo = document.getElementById('carteraConvertedFromPsInfo');
        if (psInfo) psInfo.classList.remove('hidden');

        currentEditingCarteraId = null;
    }, 200);
}

// =============================================
// INLINE EDIT PROPIEDADES
// =============================================
function inlineEditProperty(td, propId, field, ev) {
    if (ev && (ev.target.closest('a') || ev.target.closest('input') || ev.target.closest('select') || ev.target.closest('[contenteditable]'))) return;
    if (td.querySelector('input,select,[contenteditable]')) return;
    const p = properties.find(x => x.id === propId);
    if (!p) return;
    const defs = {
        propertyRef:  { type:'text',   val: p.propertyRef  || '' },
        address:      { type:'text',   val: p.address      || '' },
        price:        { type:'number', val: p.price        !== null && p.price !== undefined ? p.price : '' },
        sellerName:   { type:'text',   val: p.sellerName   || '' },
        sellerPhone:  { type:'text',   val: p.sellerPhone  || '' },
        propertyFloor:{ type:'text',   val: p.propertyFloor || '' },
        sqMeters:     { type:'number', val: p.sqMeters     !== null && p.sqMeters !== undefined ? p.sqMeters : '' },
        rooms:        { type:'number', val: p.rooms        !== null && p.rooms !== undefined ? p.rooms : '' },
        baths:        { type:'number', val: p.baths        !== null && p.baths !== undefined ? p.baths : '' },
        fecha:        { type:'date',   val: p.fecha        || '' },
        sellerType: { type:'select', val: p.sellerType || 'particular',
            options:[['particular','Particular (Captación propia)'],['agencia','Agencia (Colaborador)']] },
        elevator: { type:'select', val: p.elevator || 'indiferente',
            options:[
                ['si','Sí Tiene'],
                ['sin_ascensor_1','1ª planta sin ascensor'],
                ['sin_ascensor_2','2ª planta sin ascensor'],
                ['sin_ascensor_3','3ª planta sin ascensor'],
                ['sin_ascensor_4','4ª planta sin ascensor'],
                ['no','Sin ascensor'],
                ['indiferente','Indiferente']
            ]},
    };
    const def = defs[field];
    if (!def) return;
    _attachInline(td, _buildInlineEl(def), def, async (val) => {
        await _inlineEditCommit(p, field, val, upsertPropertyInDB, () => {
            updatePropertiesTable();
        });
    });
}

// =============================================
// CONVERTIR PROPIEDAD A CARTERA
// =============================================
function convertPropertyToCartera(propId) {
    const prop = properties.find(x => x.id === propId);
    if (!prop) return;
    const carteraBtn = document.querySelector('.tab-btn[data-tab="cartera"]');
    if (carteraBtn) carteraBtn.click();
    setTimeout(() => {
        openFormPanel('carteraFormPanel', 'toggleCarteraFormBtn');
        document.getElementById('carteraOwnerName').value    = prop.sellerName  || '';
        document.getElementById('carteraOwnerPhone').value   = prop.sellerPhone || '';
        document.getElementById('carteraPropertyUrl').value  = prop.propertyURL  || '';
        document.getElementById('carteraPropertyZone').value = '';
        document.getElementById('carteraPrice').value        = prop.price || '';
        document.getElementById('carteraRooms').value        = prop.rooms != null ? String(prop.rooms) : '';
        document.getElementById('carteraElevator').value     = prop.elevator || 'indiferente';
        document.getElementById('carteraStatus').value       = 'disponible';
        document.getElementById('carteraComments').value     = prop.comments
            ? `[Importado desde Propiedades]\n${prop.comments}`
            : '[Importado desde Propiedades]';
        document.getElementById('carteraSaleAuthorization').checked = false;
        currentEditingCarteraId = null;
    }, 200);
}

// =============================================
// SYNC ESTADÍSTICAS DE EQUIPO (team_stats)
// =============================================
// NOTA SUPABASE: Crear la siguiente tabla para activar las métricas de equipo:
// CREATE TABLE IF NOT EXISTS public.team_stats (
//   user_id UUID PRIMARY KEY,
//   display_name TEXT, email TEXT,
//   clients_count INT DEFAULT 0, private_sellers_count INT DEFAULT 0,
//   cartera_count INT DEFAULT 0, converted_count INT DEFAULT 0,
//   authorized_count INT DEFAULT 0, updated_at TIMESTAMPTZ DEFAULT NOW()
// );
// ALTER TABLE public.team_stats ENABLE ROW LEVEL SECURITY;
// CREATE POLICY "read_team_stats" ON public.team_stats FOR SELECT TO authenticated USING (true);
// CREATE POLICY "write_own_stats" ON public.team_stats FOR ALL TO authenticated USING (auth.uid() = user_id) WITH CHECK (auth.uid() = user_id);

async function syncTeamStats() {
    if (!currentUserId) return;
    try {
        const authorizedCount = cartera.filter(c =>
            c.saleAuthorization === true || c.saleAuthorization === 'true' || c.saleAuthorization === 1
        ).length;
        const convertedCount = cartera.filter(c => c.convertedFromPsId).length;
        const stats = {
            user_id: currentUserId,
            display_name: AGENT_INFO.name || currentUserEmail,
            email: currentUserEmail || '',
            clients_count: clients.length,
            private_sellers_count: privateSellers.length,
            cartera_count: cartera.length,
            converted_count: convertedCount,
            authorized_count: authorizedCount,
            updated_at: new Date().toISOString()
        };
        await supabaseClient.from('team_stats').upsert(stats, { onConflict: 'user_id' });
    } catch (e) {
        console.warn('syncTeamStats:', e.message);
    }
}

// =============================================
// MÉTRICAS DE USUARIO
// =============================================
function renderUserMetrics() {
    const container = document.getElementById('metricasUserContainer');
    if (!container) return;

    const isDark = document.body.classList.contains('dark');
    const cardBg = isDark ? '#1f2937' : '#ffffff';
    const cardBorder = isDark ? '#374151' : '#e5e7eb';
    const textMuted = isDark ? '#9ca3af' : '#6b7280';

    const totalDemandas      = clients.length;
    const demandasActivas    = clients.filter(c => c.status === 'activo' || c.status === 'seguimiento').length;
    const totalParticulares  = privateSellers.length;
    const totalCartera       = cartera.length;
    const totalConvertidos   = cartera.filter(c => c.convertedFromPsId).length;
    const totalAutorizados   = cartera.filter(c =>
        c.saleAuthorization === true || c.saleAuthorization === 'true' || c.saleAuthorization === 1
    ).length;

    const conversionRate = totalParticulares > 0 ? Math.round((totalConvertidos / totalParticulares) * 100) : 0;
    const authRate       = totalCartera > 0       ? Math.round((totalAutorizados  / totalCartera)       * 100) : 0;

    registerStat('metr_allClients',    { title: '📋 Todas las demandas',                       type: 'client',   items: clients });
    registerStat('metr_allPS',         { title: '👀 Seguimientos de particulares',             type: 'ps',       items: privateSellers });
    registerStat('metr_psConverted',   { title: '🔄 Particulares → Cartera',                  type: 'cartera',  items: cartera.filter(c => c.convertedFromPsId) });
    registerStat('metr_carteraAuth',   { title: '✅ Con autorización de venta',                type: 'cartera',  items: cartera.filter(c => c.saleAuthorization === true || c.saleAuthorization === 'true' || c.saleAuthorization === 1) });
    registerStat('metr_clientsActive', { title: '👤 Compradores activos / en seguimiento',    type: 'client',   items: clients.filter(c => c.status === 'activo' || c.status === 'seguimiento') });

    const card = (value, label, sublabel, color, key) => `
        <div style="background:${cardBg};border:1px solid ${cardBorder};border-radius:0.75rem;padding:1.25rem;text-align:center;box-shadow:0 2px 8px rgba(0,0,0,0.1);${key ? 'cursor:pointer;transition:box-shadow 0.2s' : ''}" ${key ? `onclick="openStatDetailModal('${key}')" onmouseenter="this.style.boxShadow='0 4px 18px rgba(0,0,0,0.18)'" onmouseleave="this.style.boxShadow='0 2px 8px rgba(0,0,0,0.1)'"` : ''}>
            <div style="font-size:2.5rem;font-weight:800;color:${color};line-height:1">${value}</div>
            <div style="font-size:0.82rem;font-weight:600;color:inherit;margin-top:0.4rem">${label}</div>
            ${sublabel ? `<div style="font-size:0.72rem;color:${textMuted};margin-top:0.2rem">${sublabel}</div>` : ''}
        </div>`;

    container.innerHTML = `
        <div style="background:${cardBg};border:1px solid ${cardBorder};border-radius:0.75rem;padding:1.25rem;margin-bottom:1.25rem">
            <div style="font-weight:700;font-size:1rem;margin-bottom:0.25rem">${AGENT_INFO.name || 'Mi cuenta'}</div>
            <div style="font-size:0.78rem;color:${textMuted}">${currentUserEmail || ''} ${isAdmin ? '&nbsp;<span style="background:#7c3aed;color:#fff;font-size:0.65rem;padding:2px 8px;border-radius:999px;font-weight:700;vertical-align:middle">ADMIN</span>' : ''}</div>
        </div>
        <div style="display:grid;grid-template-columns:repeat(auto-fit,minmax(160px,1fr));gap:1rem">
            ${card(totalDemandas,     'Demandas creadas',              `${demandasActivas} activas / en seguimiento`, '#3b82f6', 'metr_allClients')}
            ${card(totalParticulares, 'Seguimientos de particulares',  'Propietarios en seguimiento activo',           '#f59e0b', 'metr_allPS')}
            ${card(totalConvertidos,  'Particulares → Cartera',        `${conversionRate}% de conversión`,             '#f97316', 'metr_psConverted')}
            ${card(totalAutorizados,  'Autorizaciones de venta',       `${authRate}% de la cartera autorizada`,         '#10b981', 'metr_carteraAuth')}
        </div>
        <div style="margin-top:1.25rem;background:${cardBg};border:1px solid ${cardBorder};border-radius:0.75rem;padding:1rem">
            <div style="font-weight:600;font-size:0.85rem;margin-bottom:0.75rem">Embudo de conversión</div>
            <div style="display:flex;flex-direction:column;gap:0.5rem">
                ${funnel('Demandas (compradores)', totalDemandas, totalDemandas, '#3b82f6', textMuted)}
                ${funnel('Seguimientos particulares', totalParticulares, totalDemandas, '#f59e0b', textMuted)}
                ${funnel('Captados a cartera', totalConvertidos, totalParticulares || 1, '#f97316', textMuted)}
                ${funnel('Con autorización de venta', totalAutorizados, totalCartera || 1, '#10b981', textMuted)}
            </div>
        </div>`;

    // Show admin section if admin
    const adminSection = document.getElementById('metricasAdminSection');
    if (adminSection) {
        if (isAdmin) {
            adminSection.classList.remove('hidden');
            loadTeamStatsForMetrics();
        } else {
            adminSection.classList.add('hidden');
        }
    }
    renderRevenueMetrics();
    renderCarteraStats();
    renderPipelineStats();
}

function funnel(label, value, total, color, textMuted) {
    const pct = total > 0 ? Math.min(100, Math.round((value / total) * 100)) : 0;
    return `
        <div>
            <div style="display:flex;justify-content:space-between;font-size:0.78rem;margin-bottom:3px">
                <span>${label}</span><span style="font-weight:700;color:${color}">${value} <span style="color:${textMuted};font-weight:400">(${pct}%)</span></span>
            </div>
            <div style="height:8px;background:rgba(0,0,0,0.1);border-radius:4px;overflow:hidden">
                <div style="width:${pct}%;height:100%;background:${color};border-radius:4px;transition:width 0.6s"></div>
            </div>
        </div>`;
}

async function loadTeamStatsForMetrics() {
    const container = document.getElementById('metricasTeamContainer');
    if (!container) return;
    container.innerHTML = '<div style="color:#94a3b8;font-size:0.875rem">Cargando datos del equipo...</div>';
    try {
        const { data, error } = await supabaseClient.from('team_stats').select('*').order('updated_at', { ascending: false });
        if (error) throw error;
        renderTeamMetricsTable(container, data || []);
    } catch (e) {
        container.innerHTML = `<div style="color:#ef4444;font-size:0.82rem;padding:0.75rem;background:rgba(239,68,68,0.08);border-radius:0.5rem;border:1px solid rgba(239,68,68,0.2)">
            ⚠️ No se pudieron cargar las métricas del equipo.<br>
            <span style="color:#9ca3af">Asegúrate de haber creado la tabla <code>team_stats</code> en Supabase con las políticas RLS indicadas en los comentarios del código.</span>
        </div>`;
    }
}

function renderTeamMetricsTable(container, teamData) {
    if (!teamData.length) {
        container.innerHTML = '<div style="color:#94a3b8;font-size:0.875rem">No hay datos de equipo aún. Los comerciales deben iniciar sesión y realizar actividad para que aparezcan aquí.</div>';
        return;
    }
    const isDark = document.body.classList.contains('dark');
    const headerBg = isDark ? '#374151' : '#f3f4f6';

    container.innerHTML = `
        <div style="overflow-x:auto">
            <table style="width:100%;border-collapse:collapse;font-size:0.82rem">
                <thead>
                    <tr style="background:${headerBg}">
                        <th style="padding:0.6rem 0.75rem;text-align:left;font-weight:600">Comercial</th>
                        <th style="padding:0.6rem 0.75rem;text-align:center;color:#3b82f6">Demandas</th>
                        <th style="padding:0.6rem 0.75rem;text-align:center;color:#f59e0b">Particulares</th>
                        <th style="padding:0.6rem 0.75rem;text-align:center;color:#f97316">→ Cartera</th>
                        <th style="padding:0.6rem 0.75rem;text-align:center;color:#10b981">Autorizados</th>
                        <th style="padding:0.6rem 0.75rem;text-align:center;color:#9ca3af">Total Cartera</th>
                        <th style="padding:0.6rem 0.75rem;text-align:right;color:#9ca3af">Actualizado</th>
                    </tr>
                </thead>
                <tbody>
                    ${teamData.map(u => {
                        const convPct = u.private_sellers_count > 0 ? Math.round((u.converted_count / u.private_sellers_count) * 100) : 0;
                        const authPct = u.cartera_count > 0 ? Math.round((u.authorized_count / u.cartera_count) * 100) : 0;
                        const isMe = u.user_id === currentUserId;
                        const updatedStr = u.updated_at ? new Date(u.updated_at).toLocaleDateString('es-ES', {day:'2-digit',month:'2-digit',hour:'2-digit',minute:'2-digit'}) : '-';
                        return `<tr style="${isMe ? 'background:rgba(59,130,246,0.06)' : ''}border-bottom:1px solid ${isDark ? '#374151' : '#e5e7eb'}">
                            <td style="padding:0.6rem 0.75rem;font-weight:600">${u.display_name || u.email || '—'} ${isMe ? '<span style="font-size:0.65rem;background:#3b82f6;color:#fff;padding:1px 6px;border-radius:999px">yo</span>' : ''}</td>
                            <td style="padding:0.6rem 0.75rem;text-align:center;font-weight:700;color:#3b82f6">${u.clients_count ?? 0}</td>
                            <td style="padding:0.6rem 0.75rem;text-align:center;font-weight:700;color:#f59e0b">${u.private_sellers_count ?? 0}</td>
                            <td style="padding:0.6rem 0.75rem;text-align:center;font-weight:700;color:#f97316">${u.converted_count ?? 0} <span style="color:#9ca3af;font-size:0.7rem">(${convPct}%)</span></td>
                            <td style="padding:0.6rem 0.75rem;text-align:center;font-weight:700;color:#10b981">${u.authorized_count ?? 0} <span style="color:#9ca3af;font-size:0.7rem">(${authPct}%)</span></td>
                            <td style="padding:0.6rem 0.75rem;text-align:center;color:#6b7280">${u.cartera_count ?? 0}</td>
                            <td style="padding:0.6rem 0.75rem;text-align:right;color:#9ca3af;font-size:0.72rem">${updatedStr}</td>
                        </tr>`;
                    }).join('')}
                </tbody>
            </table>
        </div>`;
}

// =============================================
// PANEL ADMIN
// =============================================
async function loadAndRenderAdminPanel() {
    if (!isAdmin) return;
    renderTeamMembersList();

    const container = document.getElementById('adminTeamMetrics');
    if (!container) return;
    container.innerHTML = '<div style="color:#94a3b8;font-size:0.875rem">Cargando...</div>';
    try {
        const { data, error } = await supabaseClient.from('team_stats').select('*').order('updated_at', { ascending: false });
        if (error) throw error;
        renderTeamMetricsTable(container, data || []);
    } catch (e) {
        container.innerHTML = `<div style="color:#ef4444;font-size:0.82rem;padding:0.75rem;background:rgba(239,68,68,0.08);border-radius:0.5rem;border:1px solid rgba(239,68,68,0.2)">
            ⚠️ No se pudieron cargar los datos. Crea la tabla <code>team_stats</code> en Supabase.<br>
            <a href="#" onclick="event.preventDefault();document.querySelector('.tab-btn[data-tab=\\'configuracion\\']').click()" style="color:#3b82f6">Ver SQL en comentarios del código (app.js)</a>
        </div>`;
    }
}

// Team member management (localStorage)
function getTeamMembers() {
    try { return JSON.parse(localStorage.getItem('inmobase_team_members') || '[]'); } catch { return []; }
}
function saveTeamMembers(arr) {
    localStorage.setItem('inmobase_team_members', JSON.stringify(arr));
}

function addTeamMember() {
    const email = (document.getElementById('newTeamMemberEmail')?.value || '').trim().toLowerCase();
    const name  = (document.getElementById('newTeamMemberName')?.value  || '').trim();
    if (!email) { alert('Introduce el email del comercial.'); return; }
    const members = getTeamMembers();
    if (members.find(m => m.email === email)) { alert('Este comercial ya está en la lista.'); return; }
    members.push({ email, name: name || email, addedAt: new Date().toISOString() });
    saveTeamMembers(members);
    document.getElementById('newTeamMemberEmail').value = '';
    document.getElementById('newTeamMemberName').value  = '';
    renderTeamMembersList();
}

function removeTeamMember(email) {
    if (!confirm(`¿Eliminar a "${email}" del equipo?`)) return;
    saveTeamMembers(getTeamMembers().filter(m => m.email !== email));
    renderTeamMembersList();
}

function renderTeamMembersList() {
    const container = document.getElementById('teamMembersList');
    if (!container) return;
    const members = getTeamMembers();
    if (!members.length) {
        container.innerHTML = '<p style="color:#9ca3af;font-size:0.82rem">No hay comerciales registrados aún. Añade su email y nombre arriba.</p>';
        return;
    }
    const isDark = document.body.classList.contains('dark');
    container.innerHTML = members.map(m => `
        <div style="display:flex;align-items:center;justify-content:space-between;padding:0.6rem 0.75rem;margin-bottom:0.5rem;background:${isDark ? '#374151' : '#f9fafb'};border-radius:0.5rem;border:1px solid ${isDark ? '#4b5563' : '#e5e7eb'}">
            <div>
                <span style="font-weight:600;font-size:0.875rem">${m.name}</span>
                <span style="color:#9ca3af;font-size:0.78rem;margin-left:0.5rem">${m.email}</span>
            </div>
            <div style="display:flex;gap:0.5rem">
                <button onclick="prefillImpersonate('${m.email}')" class="btn-secondary text-xs py-1 px-2" style="background:#7c3aed;color:#fff;border:none">🔍 Entrar como</button>
                <button onclick="removeTeamMember('${m.email}')" class="text-xs py-1 px-2 rounded" style="background:rgba(239,68,68,0.1);color:#ef4444;border:1px solid rgba(239,68,68,0.3)">✕</button>
            </div>
        </div>`).join('');
}

function prefillImpersonate(email) {
    const emailInput = document.getElementById('impersonateEmail');
    const pwdInput   = document.getElementById('impersonatePassword');
    if (emailInput) emailInput.value = email;
    if (pwdInput)   { pwdInput.value = ''; pwdInput.focus(); }
}

// =============================================
// MODO SUPERVISIÓN — Entrar / Salir
// =============================================
async function enterCommercialSession() {
    const email    = (document.getElementById('impersonateEmail')?.value    || '').trim();
    const password = (document.getElementById('impersonatePassword')?.value || '').trim();
    if (!email || !password) { alert('Introduce el email y la contraseña del comercial.'); return; }
    if (email.toLowerCase() === currentUserEmail?.toLowerCase()) { alert('Ya estás en tu propia cuenta.'); return; }

    // Save current admin session so we can restore it later
    const currentSession = (await supabaseClient.auth.getSession()).data.session;
    if (currentSession) {
        sessionStorage.setItem('_adminSession', JSON.stringify({
            access_token:  currentSession.access_token,
            refresh_token: currentSession.refresh_token
        }));
        sessionStorage.setItem('_adminEmail', currentUserEmail || '');
        sessionStorage.setItem('_adminName',  AGENT_INFO.name  || '');
    }

    const { error } = await supabaseClient.auth.signInWithPassword({ email, password });
    if (error) {
        // Restore admin session if login failed
        sessionStorage.removeItem('_adminSession');
        sessionStorage.removeItem('_adminEmail');
        sessionStorage.removeItem('_adminName');
        alert('Error al entrar en la cuenta: ' + error.message);
        return;
    }

    sessionStorage.setItem('_supervisionMode', 'true');
    sessionStorage.setItem('_supervisedEmail', email);
    window.location.reload();
}

async function exitSupervisionMode() {
    const adminSessionStr = sessionStorage.getItem('_adminSession');
    const adminEmail      = sessionStorage.getItem('_adminEmail') || '';

    sessionStorage.removeItem('_supervisionMode');
    sessionStorage.removeItem('_supervisedEmail');
    sessionStorage.removeItem('_adminSession');
    sessionStorage.removeItem('_adminEmail');
    sessionStorage.removeItem('_adminName');

    if (adminSessionStr) {
        try {
            const { access_token, refresh_token } = JSON.parse(adminSessionStr);
            const { error } = await supabaseClient.auth.setSession({ access_token, refresh_token });
            if (!error) { window.location.reload(); return; }
        } catch (e) { console.warn('Could not restore admin session:', e); }
    }
    // Fallback: sign out and go to login
    await supabaseClient.auth.signOut();
    window.location.href = 'login.html';
}

function checkSupervisionMode() {
    if (sessionStorage.getItem('_supervisionMode') !== 'true') return;
    const supervisedEmail = sessionStorage.getItem('_supervisedEmail') || '?';
    const adminName       = sessionStorage.getItem('_adminName')       || 'Admin';
    const banner = document.getElementById('supervisionBanner');
    const nameEl = document.getElementById('supervisionUserName');
    if (banner) banner.classList.remove('hidden');
    if (nameEl) nameEl.textContent = `${supervisedEmail}  (sesión supervisada por ${adminName})`;
}

function escHtml(s) {
    return String(s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
}

function renderWaTemplateEditor() {
    const container = document.getElementById('waTemplateEditor');
    if (!container) return;
    const sections = [
        { type: 'client',        label: '\uD83D\uDC64 Compradores' },
        { type: 'privateSeller', label: '\uD83C\uDFE0 Vendedores Particulares' }
    ];
    container.innerHTML = sections.map(({ type, label }) => `
        <div class="border dark:border-gray-700 rounded-lg overflow-hidden mb-3">
            <button onclick="this.nextElementSibling.classList.toggle('hidden')"
                    class="w-full flex items-center justify-between px-4 py-3 text-left font-semibold text-gray-800 dark:text-gray-100 hover:bg-gray-50 dark:hover:bg-gray-700 bg-gray-100 dark:bg-gray-700">
                <span>${label}</span>
                <span class="text-gray-400 text-xs font-normal">${WA_TEMPLATES[type].length} plantillas \u25be</span>
            </button>
            <div class="divide-y dark:divide-gray-700">
                ${WA_TEMPLATES[type].map(tpl => `
                <div class="p-4 bg-gray-50 dark:bg-gray-800/50">
                    <div class="flex items-center justify-between mb-2">
                        <span class="font-medium text-sm text-gray-800 dark:text-gray-200">${tpl.label}</span>
                        <div class="flex items-center gap-2">
                            <span id="wa-tpl-saved-${type}-${tpl.key}" class="text-xs text-green-500 hidden">\u2714 Guardado</span>
                            <button onclick="resetWaTemplate('${type}','${tpl.key}')" class="text-xs text-gray-400 hover:text-red-500 underline">\u21a9 Restaurar</button>
                            <button onclick="saveWaTemplateText('${type}','${tpl.key}')" class="btn-primary text-xs py-1 px-2">\uD83D\uDCBE Guardar</button>
                        </div>
                    </div>
                    <textarea id="wa-tpl-${type}-${tpl.key}" class="form-control text-xs font-mono leading-relaxed" rows="6">${escHtml(tpl.text)}</textarea>
                </div>
                `).join('')}
            </div>
        </div>
    `).join('');
}

function saveWaTemplateText(entityType, key) {
    const textarea = document.getElementById(`wa-tpl-${entityType}-${key}`);
    if (!textarea) return;
    const tpl = WA_TEMPLATES[entityType].find(t => t.key === key);
    if (tpl) tpl.text = textarea.value;
    const saved = JSON.parse(localStorage.getItem('inmobase_wa_templates') || '{}');
    saved[`${entityType}.${key}`] = textarea.value;
    localStorage.setItem('inmobase_wa_templates', JSON.stringify(saved));
    const msg = document.getElementById(`wa-tpl-saved-${entityType}-${key}`);
    if (msg) { msg.classList.remove('hidden'); setTimeout(() => msg.classList.add('hidden'), 2000); }
}

const _WA_DEFAULTS_TEXT = (() => {
    const d = {};
    for (const [type, tpls] of Object.entries(WA_TEMPLATES)) {
        tpls.forEach(t => { d[`${type}.${t.key}`] = t.text; });
    }
    return d;
})();

function resetWaTemplate(entityType, key) {
    const defaultText = _WA_DEFAULTS_TEXT[`${entityType}.${key}`];
    if (defaultText === undefined) return;
    const tpl = WA_TEMPLATES[entityType].find(t => t.key === key);
    if (tpl) tpl.text = defaultText;
    const textarea = document.getElementById(`wa-tpl-${entityType}-${key}`);
    if (textarea) textarea.value = defaultText;
    const saved = JSON.parse(localStorage.getItem('inmobase_wa_templates') || '{}');
    delete saved[`${entityType}.${key}`];
    localStorage.setItem('inmobase_wa_templates', JSON.stringify(saved));
    const msg = document.getElementById(`wa-tpl-saved-${entityType}-${key}`);
    if (msg) { msg.textContent = '\u21a9 Restaurado'; msg.classList.remove('hidden'); setTimeout(() => { msg.textContent = '\u2714 Guardado'; msg.classList.add('hidden'); }, 2000); }
}

// Inicializar ajustes al cargar script
loadAgentInfo();
loadWaTemplates();
loadAlertConfig();

// =============================================
// DASHBOARD (Bloques 4, 5, 6)
// =============================================

function _daysDiff(dateStr) {
    if (!dateStr) return null;
    const d = new Date(dateStr); d.setHours(0,0,0,0);
    const t = new Date(); t.setHours(0,0,0,0);
    return Math.round((t - d) / 86400000);
}

function _timeAgo(dateStr) {
    if (!dateStr) return '';
    const diff = _daysDiff(dateStr);
    if (diff === 0) return 'hoy';
    if (diff === 1) return 'ayer';
    if (diff < 7)  return `hace ${diff} días`;
    if (diff < 30) return `hace ${Math.round(diff/7)} sem.`;
    return `hace ${Math.round(diff/30)} meses`;
}

function renderDashboard() {
    const today = new Date(); today.setHours(0,0,0,0);
    const weekEnd = new Date(today); weekEnd.setDate(weekEnd.getDate() + 7);

    // --- BLOQUE 4: Agenda del día ---
    const allTracked = [...privateSellers]; // seguimiento particulares
    let overdue = [], thisWeek = [], doneToday = [];

    allTracked.forEach(ps => {
        if (ps.nextContact) {
            const d = new Date(ps.nextContact); d.setHours(0,0,0,0);
            if (d <= today) overdue.push(ps);
            else if (d <= weekEnd) thisWeek.push(ps);
        }
        if (ps.lastContact) {
            const lc = new Date(ps.lastContact); lc.setHours(0,0,0,0);
            if (lc.getTime() === today.getTime()) doneToday.push(ps);
        }
    });

    // Incluir compradores en seguimiento (fecha + 7 días = próximo contacto sugerido)
    clients.filter(c => c.status === 'seguimiento').forEach(c => {
        const baseDate = c.fecha ? new Date(c.fecha) : null;
        const nextDate = baseDate ? new Date(baseDate.getTime() + 7 * 24 * 60 * 60 * 1000) : new Date(0);
        nextDate.setHours(0, 0, 0, 0);
        const item = { ...c, _entityType: 'client', _nextContact: nextDate.toISOString().split('T')[0] };
        if (nextDate <= today) overdue.push(item);
        else if (nextDate <= weekEnd) thisWeek.push(item);
    });

    document.getElementById('dash-overdue-count').textContent = overdue.length;
    // Botón resumen semanal
    const rsbtn = document.getElementById('dashWeeklySummaryBtn');
    if (rsbtn) rsbtn.classList.remove('hidden');
    document.getElementById('dash-thisweek-count').textContent = thisWeek.length;
    document.getElementById('dash-done-today-count').textContent = doneToday.length;

    const agendaList = document.getElementById('dash-agenda-list');
    const agendaItems = [...overdue, ...thisWeek].slice(0, 10);
    if (agendaItems.length === 0) {
        agendaList.innerHTML = '<div class="p-4 text-sm text-gray-400 dark:text-gray-500">✅ Sin seguimientos pendientes</div>';
    } else {
        agendaList.innerHTML = agendaItems.map(item => {
            const isOverdue = overdue.includes(item);
            const badge = isOverdue
                ? '<span class="px-2 py-0.5 rounded text-xs font-bold bg-red-100 text-red-700">🔴 Vencido</span>'
                : '<span class="px-2 py-0.5 rounded text-xs font-bold bg-orange-100 text-orange-700">🟡 Esta semana</span>';
            if (item._entityType === 'client') {
                const phone = item.phone || '';
                const wLink = phone ? `<button onclick="event.stopPropagation();openWhatsAppModal('client','${item.id}')" class="ml-2 btn-whatsapp px-2 py-0.5 text-xs rounded">WhatsApp</button>` : '';
                return `<div class="flex items-center justify-between px-4 py-3 hover:bg-gray-50 dark:hover:bg-gray-750 cursor-pointer" onclick="showClientDetailsModal('${item.id}')">
                    <div>
                        <span class="font-medium text-sm text-gray-800 dark:text-gray-200">👤 ${item.name || '—'}</span>
                        <span class="text-xs text-gray-500 ml-2">${item.zone || ''}</span>
                        ${wLink}
                    </div>
                    <div class="flex items-center gap-3">
                        ${badge}
                        <span class="text-xs text-blue-500 font-medium">Comprador</span>
                        <span class="text-xs text-gray-500">${item._nextContact || ''}</span>
                        <span class="text-xs text-indigo-400">👁 ficha →</span>
                    </div>
                </div>`;
            }
            const ps = item;
            const phone = ps.ownerPhone || '';
            const wLink = phone ? `<button onclick="openWhatsAppModal('privateSeller','${ps.id}')" class="ml-2 btn-whatsapp px-2 py-0.5 text-xs rounded">WhatsApp</button>` : '';
            return `<div class="flex items-center justify-between px-4 py-3 hover:bg-gray-50 dark:hover:bg-gray-750">
                <div>
                    <span class="font-medium text-sm text-gray-800 dark:text-gray-200">${ps.ownerName || '—'}</span>
                    <span class="text-xs text-gray-500 ml-2">${ps.propertyZone || ''}</span>
                    ${wLink}
                </div>
                <div class="flex items-center gap-3">
                    ${badge}
                    <span class="text-xs text-gray-500">${ps.nextContact || ''}</span>
                    <button onclick="quickMarkContacted('${ps.id}')" class="btn-primary text-xs py-1 px-2">✓ Contactado hoy</button>
                </div>
            </div>`;
        }).join('');
    }

    // --- BLOQUE 5: Matches ---
    const activeClients = clients.filter(c => c.status === 'activo' || c.status === 'seguimiento');
    let totalMatches = 0;
    const propMatchCount = {};
    const clientMatchCount = {};

    properties.forEach(prop => { propMatchCount[prop.id] = { prop, count: 0 }; });
    activeClients.forEach(client => { clientMatchCount[client.id] = { client, count: 0 }; });

    activeClients.forEach(client => {
        properties.forEach(prop => {
            if (isMatch(client, prop)) {
                totalMatches++;
                if (propMatchCount[prop.id]) propMatchCount[prop.id].count++;
                if (clientMatchCount[client.id]) clientMatchCount[client.id].count++;
            }
        });
    });

    document.getElementById('dash-matches-total').textContent = totalMatches;

    const topProp = Object.values(propMatchCount).sort((a,b) => b.count - a.count)[0];
    const topClient = Object.values(clientMatchCount).sort((a,b) => b.count - a.count)[0];
    document.getElementById('dash-top-property-name').textContent = topProp && topProp.count > 0
        ? `${topProp.count} 🏠` : '—';
    document.getElementById('dash-top-client-name').textContent = topClient && topClient.count > 0
        ? `${topClient.count} 👤` : '—';

    const topProps = Object.values(propMatchCount).filter(x => x.count > 0).sort((a,b) => b.count - a.count).slice(0,5);
    const matchesList = document.getElementById('dash-matches-list');
    if (topProps.length === 0) {
        matchesList.innerHTML = '<div class="p-4 text-sm text-gray-400">Sin matches encontrados. Añade propiedades y compradores activos.</div>';
    } else {
        matchesList.innerHTML = `<div class="p-3 bg-gray-50 dark:bg-gray-750 text-xs text-gray-500 font-semibold uppercase tracking-wide">Top propiedades con más compradores compatibles — <span class="text-purple-500">haz clic para ver compradores</span></div>` +
        topProps.map(({prop, count}) => `
            <div class="flex items-center justify-between px-4 py-3 hover:bg-purple-50 dark:hover:bg-gray-700 cursor-pointer transition-colors" onclick="showMatchNotification('property', properties.find(p=>p.id==='${prop.id}'))">
                <div>
                    <span class="font-medium text-sm text-gray-800 dark:text-gray-200">${prop.address}</span>
                    <span class="text-xs text-gray-400 ml-2">${prop.propertyZone || prop.propertyRef || ''}</span>
                </div>
                <div class="flex items-center gap-3">
                    <span class="px-2 py-0.5 rounded-full text-xs font-bold bg-purple-100 text-purple-700">${count} compradores</span>
                    <span class="text-sm font-semibold text-green-600">${prop.price ? prop.price.toLocaleString('es-ES') + ' €' : '—'}</span>
                    <span class="text-purple-400 text-xs">👁 ver →</span>
                </div>
            </div>`).join('');
    }

    // --- BLOQUE 6: Feed de actividad ---
    const feed = [];
    const cutoff = new Date(); cutoff.setDate(cutoff.getDate() - 30);

    clients.slice(-15).reverse().forEach(c => {
        if (c.fecha) feed.push({ date: c.fecha, icon: '👤', text: `Cliente <strong>${c.name}</strong> añadido`, sub: c.phone || '' });
    });
    properties.slice(-15).reverse().forEach(p => {
        feed.push({ date: null, icon: '🏠', text: `Propiedad <strong>${p.address}</strong>`, sub: p.price ? p.price.toLocaleString('es-ES') + ' €' : '' });
    });
    privateSellers.filter(ps => ps.lastContact).slice(-10).reverse().forEach(ps => {
        feed.push({ date: ps.lastContact, icon: '📞', text: `Contactado <strong>${ps.ownerName}</strong>`, sub: ps.propertyZone || '' });
    });

    feed.sort((a,b) => {
        if (!a.date && !b.date) return 0;
        if (!a.date) return 1;
        if (!b.date) return -1;
        return new Date(b.date) - new Date(a.date);
    });

    const feedEl = document.getElementById('dash-activity-feed');
    if (feed.length === 0) {
        feedEl.innerHTML = '<div class="p-4 text-sm text-gray-400">Sin actividad registrada.</div>';
    } else {
        feedEl.innerHTML = feed.slice(0, 12).map(item => `
            <div class="flex items-center gap-3 px-4 py-3 hover:bg-gray-50 dark:hover:bg-gray-750">
                <span class="text-xl w-7 text-center">${item.icon}</span>
                <div class="flex-1 min-w-0">
                    <div class="text-sm text-gray-800 dark:text-gray-200">${item.text}</div>
                    <div class="text-xs text-gray-400">${item.sub}</div>
                </div>
                <span class="text-xs text-gray-400 whitespace-nowrap">${item.date ? _timeAgo(item.date) : ''}</span>
            </div>`).join('');
    }
}

async function quickMarkContacted(psId) {
    const ps = privateSellers.find(p => p.id === psId);
    if (!ps) return;
    const today = new Date().toISOString().split('T')[0];
    ps.lastContact = today;
    ps.contactCount = (ps.contactCount || 0) + 1;
    // Intervalos inteligentes según etapa
    const daysMap = {
        'sin_contactar': 2,
        'seguimiento': 5,
        'activo': 3,
        'permiten_visitas': 2,
        'negociando': 1,
        'firmado': 7,
        'vendido': 30
    };
    const daysAhead = daysMap[ps.status] ?? 7;
    const next = new Date(); next.setDate(next.getDate() + daysAhead);
    ps.nextContact = next.toISOString().split('T')[0];
    await upsertPrivateSellerInDB(ps);
    renderDashboard();

    // Feature 3: Auto-cambio de estado — tras 3 contactos sin avance
    const noAdvance = ['sin_contactar', 'seguimiento'];
    if (ps.contactCount >= 3 && noAdvance.includes(ps.status)) {
        const change = confirm(
            `Has contactado a "${ps.ownerName}" ${ps.contactCount} veces sin avance en el estado.\n\n` +
            `¿Quieres marcarlo como "No disponible" y dejarlo de lado?`
        );
        if (change) {
            ps.status = 'no_activo';
            await upsertPrivateSellerInDB(ps);
            updatePrivateSellersTable();
            renderDashboard();
        }
    }
}

// =============================================
// FEATURE: URL SCRAPER (Idealista / Fotocasa)
// =============================================
const PORTAL_PATTERNS = [
    { name: 'Idealista', re: /idealista\.com/i },
    { name: 'Fotocasa',  re: /fotocasa\.es/i },
    { name: 'Habitaclia',re: /habitaclia\.com/i },
    { name: 'Pisos.com', re: /pisos\.com/i },
    { name: 'Inmovirtual', re: /inmovirtual\.es/i },
    { name: 'Yaencontre', re: /yaencontre\.com/i },
];

function onPrivateSellerUrlInput(val) {
    const btn   = document.getElementById('scrapeUrlBtn');
    const label = document.getElementById('scrapeUrlStatus');
    const portal = PORTAL_PATTERNS.find(p => p.re.test(val));
    if (portal && val.startsWith('http')) {
        btn.classList.remove('hidden');
        btn.textContent = `✨ Extraer de ${portal.name}`;
        label.classList.add('hidden');
    } else {
        btn.classList.add('hidden');
        label.classList.add('hidden');
    }
}

async function scrapePropertyUrl() {
    const url    = document.getElementById('privateSellerPropertyURL').value.trim();
    const status = document.getElementById('scrapeUrlStatus');
    const btn    = document.getElementById('scrapeUrlBtn');
    if (!url) return;

    btn.disabled = true;
    btn.textContent = '⏳ Extrayendo...';
    status.className = 'mt-1 text-xs text-gray-500';
    status.textContent = 'Conectando al anuncio...';
    status.classList.remove('hidden');

    try {
        const proxyUrl = `https://api.allorigins.win/get?url=${encodeURIComponent(url)}`;
        const res = await fetch(proxyUrl, { signal: AbortSignal.timeout(10000) });
        if (!res.ok) throw new Error('No se pudo obtener la página');
        const data = await res.json();
        const html = data.contents || '';

        const found = _parsePortalHtml(html, url);
        if (!found || Object.keys(found).length === 0) {
            throw new Error('No se pudieron extraer datos automáticamente');
        }

        let filled = [];
        if (found.price) {
            document.getElementById('carteraPrice') && (document.getElementById('carteraPrice').value = found.price);
            filled.push(`precio: ${found.price}€`);
        }
        if (found.rooms) {
            const roomsEl = document.getElementById('privateSellerPropertyRooms');
            if (roomsEl && !roomsEl.value) { roomsEl.value = found.rooms; filled.push(`${found.rooms} hab.`); }
        }
        if (found.sqm) {
            const sqmEl = document.getElementById('privateSellerPropertySqMeters');
            if (sqmEl && !sqmEl.value) { sqmEl.value = found.sqm; filled.push(`${found.sqm} m²`); }
        }
        if (found.address) {
            const addrEl = document.getElementById('privateSellerPropertyAddress');
            if (addrEl && !addrEl.value) { addrEl.value = found.address; filled.push('dirección'); }
        }
        if (found.zone) {
            const zoneEl = document.getElementById('privateSellerPropertyZone');
            if (zoneEl && !zoneEl.value) { zoneEl.value = found.zone; filled.push('zona'); }
        }

        status.className = 'mt-1 text-xs text-green-600 font-medium';
        status.textContent = '✅ Datos extraídos: ' + (filled.length ? filled.join(' · ') : 'ninguno nuevo');
    } catch (e) {
        status.className = 'mt-1 text-xs text-red-500';
        status.textContent = '⚠️ ' + (e.message || 'Error al extraer datos. Rellena manualmente.');
    }
    btn.disabled = false;
    onPrivateSellerUrlInput(url);
}

function _parsePortalHtml(html, url) {
    const found = {};

    // ── Fotocasa JSON-LD (datos estructurados en <script type="application/ld+json">)
    const jsonLdMatches = [...html.matchAll(/<script[^>]+type=["']application\/ld\+json["'][^>]*>([\s\S]*?)<\/script>/gi)];
    for (const m of jsonLdMatches) {
        try {
            const obj = JSON.parse(m[1]);
            const item = Array.isArray(obj) ? obj[0] : obj;
            if (item.offers?.price)           found.price   = String(item.offers.price).replace(/\./g,'').replace(',','.');
            if (item.numberOfRooms)           found.rooms   = parseInt(item.numberOfRooms);
            if (item.floorSize?.value)        found.sqm     = parseInt(item.floorSize.value);
            if (item.name && !found.address)  found.address = item.name.replace(/\s*[-|].*$/,'').trim();
            if (item.address?.addressLocality) found.zone   = item.address.addressLocality;
            if (item.numberOfBathroomsTotal)  found.baths   = parseInt(item.numberOfBathroomsTotal);
            // floor & elevator from description
            if (item.description) {
                const desc = item.description;
                const floorM = desc.match(/(\d+)[ºª]\s*(planta|piso)/i);
                if (floorM) found.floor = floorM[1] + 'º';
                if (/ascensor/i.test(desc))     found.elevator = 'si';
                if (/sin\s+ascensor/i.test(desc)) found.elevator = 'no';
            }
        } catch(_) {}
    }

    // ── Fotocasa meta og:description: "4 hab. · 90 m² · 3 baños · 3ª planta con ascensor"
    const ogDesc = html.match(/<meta[^>]+(?:name|property)=["']og:description["'][^>]+content=["']([^"']+)/i)
        || html.match(/<meta[^>]+content=["']([^"']+)["'][^>]+(?:name|property)=["']og:description["']/i);
    if (ogDesc) {
        const desc = ogDesc[1];
        if (!found.rooms) {
            const rm = desc.match(/(\d+)\s*(?:hab|habitacion|dorm)/i); if (rm) found.rooms = parseInt(rm[1]);
        }
        if (!found.sqm) {
            const sm = desc.match(/(\d+)\s*m[²2]/i); if (sm) found.sqm = parseInt(sm[1]);
        }
        if (!found.baths) {
            const bm = desc.match(/(\d+)\s*ba[ñn]/i); if (bm) found.baths = parseInt(bm[1]);
        }
        if (!found.floor) {
            const fm = desc.match(/(\d+)[ºª]\s*planta/i); if (fm) found.floor = fm[1] + 'º';
        }
        if (!found.elevator) {
            if (/con\s+ascensor/i.test(desc)) found.elevator = 'si';
            else if (/sin\s+ascensor/i.test(desc)) found.elevator = 'no';
        }
        if (!found.zone) {
            const zm = desc.match(/en\s+([A-Za-záéíóúñÁÉÍÓÚÑ\s-]+?)(?:,|\.|·|$)/i);
            if (zm) found.zone = zm[1].trim();
        }
    }

    // ── Precio genérico
    if (!found.price) {
        const ogPrice = html.match(/<meta[^>]+property=["']og:price[^>]+content=["']([0-9.,]+)/i)
            || html.match(/["']price["']\s*:\s*["']?([0-9.,]+)/i)
            || html.match(/item-price[^>]*>[\s€]*([0-9.,]+)/i)
            || html.match(/([0-9]{3,7})\s*€/);
        if (ogPrice) found.price = ogPrice[1].replace(/\./g,'').replace(',','.');
    }

    // ── Título como dirección
    if (!found.address) {
        const ogTitle = html.match(/<meta[^>]+property=["']og:title["'][^>]+content=["']([^"']+)/i)
            || html.match(/<title[^>]*>([^<]+)<\/title>/i);
        if (ogTitle) {
            const t = ogTitle[1].replace(/\s*[-|].*$/,'').trim();
            if (t.length > 5 && t.length < 120) found.address = t;
        }
    }

    // ── Imagen OG
    const ogImg = html.match(/<meta[^>]+property=["']og:image["'][^>]+content=["']([^"']+)/i)
        || html.match(/<meta[^>]+content=["']([^"']+)["'][^>]+property=["']og:image["']/i);
    if (ogImg) found.image = ogImg[1];

    return found;
}

// =============================================
// FEATURE: RECORDATORIOS +14 DÍAS (Clientes)
// =============================================
function _clientOverdueBadge(client) {
    if (client.status !== 'activo' && client.status !== 'seguimiento') return '';
    const diff = _daysDiff(client.fecha);
    if (diff === null || diff < 14) return '';
    return `<span title="Sin actividad hace ${diff} días" class="ml-1 cursor-pointer px-1.5 py-0.5 rounded text-xs font-bold bg-orange-100 text-orange-700 dark:bg-orange-900 dark:text-orange-300" onclick="event.stopPropagation();openWhatsAppModal('client','${client.id}')">⏰ +${diff}d</span>`;
}

// =============================================
// FEATURE: RESUMEN SEMANAL
// =============================================
function checkWeeklySummary() {
    const today = new Date();
    if (today.getDay() !== 1) return; // Solo lunes
    const key = 'inmobase_last_weekly_summary';
    const lastShown = localStorage.getItem(key);
    const todayStr = today.toISOString().split('T')[0];
    if (lastShown === todayStr) return;
    localStorage.setItem(key, todayStr);
    setTimeout(() => generateWeeklySummary(), 1500); // pequeño delay tras carga
}

function generateWeeklySummary() {
    const today = new Date(); today.setHours(0,0,0,0);
    const weekAgo = new Date(today.getTime() - 7 * 24 * 60 * 60 * 1000);
    const fmt = d => d.toLocaleDateString('es-ES', { day:'2-digit', month:'short' });

    // Nuevos clientes esta semana
    const newClients = clients.filter(c => {
        if (!c.fecha) return false;
        const d = new Date(c.fecha); d.setHours(0,0,0,0);
        return d >= weekAgo && d <= today;
    });

    // Nuevas propiedades esta semana
    const newProps = properties.filter(p => {
        if (!p.fecha) return false;
        const d = new Date(p.fecha); d.setHours(0,0,0,0);
        return d >= weekAgo && d <= today;
    });

    // Seguimientos pendientes (vencidos)
    const overduePS = privateSellers.filter(ps => {
        if (!ps.nextContact) return false;
        const d = new Date(ps.nextContact); d.setHours(0,0,0,0);
        return d <= today && ps.status !== 'no_activo' && ps.status !== 'firmado';
    });
    const overdueClients = clients.filter(c => {
        const diff = _daysDiff(c.fecha);
        return (c.status === 'activo' || c.status === 'seguimiento') && diff !== null && diff >= 14;
    });

    // Total matches activos
    const activeClients = clients.filter(c => c.status === 'activo' || c.status === 'seguimiento');
    let totalMatches = 0;
    activeClients.forEach(cl => {
        properties.forEach(p => { if (isMatch(cl, p)) totalMatches++; });
    });

    const sections = [
        {
            icon: '👤', title: `${newClients.length} compradores nuevos esta semana`,
            color: 'blue',
            items: newClients.map(c => `${c.name} — hasta ${c.priceMax ? c.priceMax.toLocaleString('es-ES') + '€' : '—'} · ${c.zone || '—'}`)
        },
        {
            icon: '🏠', title: `${newProps.length} propiedades añadidas esta semana`,
            color: 'green',
            items: newProps.map(p => `${p.address} — ${p.price ? p.price.toLocaleString('es-ES') + '€' : '—'}`)
        },
        {
            icon: '🤝', title: `${totalMatches} matches activos totales`,
            color: 'purple',
            items: []
        },
        {
            icon: '🔴', title: `${overduePS.length} vendedores particulares con seguimiento vencido`,
            color: 'red',
            items: overduePS.slice(0,5).map(ps => `${ps.ownerName} — previsto: ${ps.nextContact}`)
        },
        {
            icon: '⏰', title: `${overdueClients.length} compradores sin contactar (+14 días)`,
            color: 'orange',
            items: overdueClients.slice(0,5).map(c => `${c.name} — ${c.zone || '—'}`)
        }
    ];

    const colorMap = { blue:'bg-blue-50 border-blue-200 text-blue-800 dark:bg-blue-900/30 dark:text-blue-200', green:'bg-green-50 border-green-200 text-green-800 dark:bg-green-900/30 dark:text-green-200', purple:'bg-purple-50 border-purple-200 text-purple-800 dark:bg-purple-900/30 dark:text-purple-200', red:'bg-red-50 border-red-200 text-red-800 dark:bg-red-900/30 dark:text-red-200', orange:'bg-orange-50 border-orange-200 text-orange-800 dark:bg-orange-900/30 dark:text-orange-200' };

    document.getElementById('weeklySummaryDate').textContent = `Semana del ${fmt(weekAgo)} al ${fmt(today)}`;
    document.getElementById('weeklySummaryBody').innerHTML = sections.map(s => {
        const bg = colorMap[s.color] || '';
        const itemsHtml = s.items.length
            ? `<ul class="mt-2 space-y-0.5">${s.items.map(i => `<li class="text-xs opacity-80">• ${i}</li>`).join('')}</ul>`
            : '';
        return `<div class="border rounded-xl p-4 ${bg}">
            <div class="font-semibold text-sm">${s.icon} ${s.title}</div>
            ${itemsHtml}
        </div>`;
    }).join('');

    document.getElementById('weeklySummaryModal').classList.remove('hidden');
}

function closeWeeklySummary() {
    document.getElementById('weeklySummaryModal').classList.add('hidden');
}

// =============================================
// NOTIFICATION BADGES & BELL
// =============================================
function refreshNotificationBadges() {
    const today = new Date(); today.setHours(0,0,0,0);

    // --- Seguimiento Particulares: sin contacto en 7+ días o vencidos ---
    const psAlerts = privateSellers.filter(ps => {
        if (ps.status === 'no_activo' || ps.status === 'firmado') return false;
        const diff = _daysDiff(ps.lastContact);
        const nextOverdue = ps.nextContact
            ? ((() => { const d = new Date(ps.nextContact); d.setHours(0,0,0,0); return d <= today; })())
            : false;
        return nextOverdue || diff === null || diff >= 7;
    });

    // --- Clientes Compradores: activo/seguimiento sin actividad 14+ días ---
    const clientAlerts = clients.filter(c => {
        if (c.status !== 'activo' && c.status !== 'seguimiento') return false;
        const diff = _daysDiff(c.fecha);
        return diff === null || diff >= 14;
    });

    const total = psAlerts.length + clientAlerts.length;

    // -- Sidebar badges --
    _setNavBadge('seguimientoParticulares', psAlerts.length, 'red');
    _setNavBadge('compradores', clientAlerts.length, 'orange');

    // -- Bell count --
    const bellCount = document.getElementById('notifBellCount');
    if (bellCount) {
        bellCount.textContent = total;
        bellCount.classList.toggle('hidden', total === 0);
    }

    // -- Panel body --
    const body = document.getElementById('notifPanelBody');
    if (!body) return;

    if (total === 0) {
        body.innerHTML = '<div class="px-4 py-8 text-center text-sm text-slate-500">✅ Sin alertas pendientes</div>';
        return;
    }

    const items = [];

    psAlerts.slice(0, 8).forEach(ps => {
        const diff = _daysDiff(ps.lastContact);
        const isOverdue = ps.nextContact && (() => { const d = new Date(ps.nextContact); d.setHours(0,0,0,0); return d <= today; })();
        const sub = isOverdue
            ? `⏰ Seguimiento vencido · previsto: ${ps.nextContact}`
            : diff === null
                ? '📵 Sin contacto registrado aún'
                : `📵 Sin contacto hace ${diff} días`;
        const details = [
            ps.ownerPhone   ? `📞 ${ps.ownerPhone}` : null,
            ps.propertyZone ? `📍 ${ps.propertyZone}` : (ps.propertyAddress ? `📍 ${ps.propertyAddress.substring(0,25)}` : null),
            ps.askingPrice  ? `💶 ${Number(ps.askingPrice).toLocaleString('es-ES')}€` : null,
        ].filter(Boolean).join('  ·  ');
        const psTitle = ps.ownerName || ps.ownerPhone || ps.propertyZone || ps.propertyAddress || '—';
        const waPhone = ps.ownerPhone ? ps.ownerPhone.replace(/[\s\-\.\(\)]/g,'') : '';
        items.push({
            icon: '🔴',
            title: psTitle,
            sub,
            details,
            waPhone,
            action: `toggleNotifPanel();editPrivateSeller('${ps.id}')`
        });
    });

    clientAlerts.slice(0, 8).forEach(c => {
        const diff = _daysDiff(c.fecha);
        const details = [
            c.phone    ? `📞 ${c.phone}` : null,
            c.zone     ? `📍 ${c.zone}` : null,
            c.priceMax ? `💶 ${Number(c.priceMax).toLocaleString('es-ES')}€ máx` : null,
        ].filter(Boolean).join('  ·  ');
        const clientTitle = c.name || c.phone || c.zone || '—';
        const waPhone = c.phone ? c.phone.replace(/[\s\-\.\(\)]/g,'') : '';
        items.push({
            icon: '🟡',
            title: clientTitle,
            sub: diff === null ? '📵 Comprador sin fecha de contacto' : `📵 Sin actividad hace ${diff} días`,
            details,
            waPhone,
            action: `toggleNotifPanel();editClient('${c.id}')`
        });
    });

    body.innerHTML = items.map(it => {
        const waBtn = it.waPhone
            ? `<a href="https://wa.me/${it.waPhone}" target="_blank" rel="noopener noreferrer"
                onclick="event.stopPropagation()"
                title="Abrir WhatsApp"
                style="display:inline-flex;align-items:center;justify-content:center;width:28px;height:28px;border-radius:50%;background:#25d366;color:#fff;flex-shrink:0;text-decoration:none">
                <svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24" fill="currentColor" style="width:14px;height:14px"><path d="M.057 24l1.687-6.163c-1.041-1.804-1.588-3.849-1.587-5.946.003-6.556 5.338-11.891 11.893-11.891 3.181.001 6.167 1.24 8.413 3.488 2.245 2.248 3.481 5.236 3.48 8.414-.003 6.557-5.338 11.892-11.893 11.892-1.99-.001-3.951-.5-5.688-1.448l-6.305 1.654zm6.597-3.807c1.676.995 3.276 1.591 5.392 1.592 5.448 0 9.886-4.434 9.889-9.885.002-5.462-4.415-9.89-9.881-9.892-5.452 0-9.887 4.434-9.889 9.884-.001 2.225.651 3.891 1.746 5.634l-.999 3.648 3.742-.981zm11.387-5.464c-.074-.124-.272-.198-.57-.347-.297-.149-1.758-.868-2.031-.967-.272-.099-.47-.149-.669.149-.198.297-.768.967-.941 1.165-.173.198-.347.223-.644.074-.297-.149-1.255-.462-2.39-1.475-.883-.788-1.48-1.761-1.653-2.059-.173-.297-.018-.458.13-.606.134-.133.297-.347.446-.521.151-.172.2-.296.3-.495.099-.198.05-.372-.025-.521-.075-.148-.669-1.611-.916-2.206-.242-.579-.487-.501-.669-.51l-.57-.01c-.198 0-.52.074-.792.372s-1.04 1.016-1.04 2.479 1.065 2.876 1.213 3.074c.149.198 2.095 3.2 5.076 4.487.709.306 1.263.489 1.694.626.712.226 1.36.194 1.872.118.571-.085 1.758-.719 2.006-1.413.248-.695.248-1.29.173-1.414z"/></svg>
              </a>`
            : `<span style="width:28px;flex-shrink:0"></span>`;
        return `<div class="notif-item" onclick="${it.action}" title="Abrir ficha" style="cursor:pointer">
            <span class="notif-icon">${it.icon}</span>
            <div class="notif-text" style="min-width:0;flex:1">
                <div class="notif-title">${it.title}</div>
                <div class="notif-sub">${it.sub}</div>
                ${it.details ? `<div style="font-size:0.68rem;color:#64748b;margin-top:2px;white-space:nowrap;overflow:hidden;text-overflow:ellipsis">${it.details}</div>` : ''}
            </div>
            ${waBtn}
        </div>`;
    }).join('');
}

function _setNavBadge(tab, count, color) {
    const el = document.getElementById(`badge-${tab}`);
    if (!el) return;
    if (count > 0) {
        el.textContent = count > 99 ? '99+' : count;
        el.className = `nav-badge${color ? ' ' + color : ''}`;
    } else {
        el.className = 'nav-badge hidden';
    }
}

let _notifPanelOpen = false;
function toggleNotifPanel() {
    refreshNotificationBadges();
    _notifPanelOpen = !_notifPanelOpen;
    document.getElementById('notifPanel').classList.toggle('hidden', !_notifPanelOpen);
}
// Close panel when clicking outside
document.addEventListener('click', e => {
    if (_notifPanelOpen) {
        const container = document.getElementById('notifBellContainer');
        if (container && !container.contains(e.target)) {
            _notifPanelOpen = false;
            document.getElementById('notifPanel').classList.add('hidden');
        }
    }
});



function copyWeeklySummary() {
    const body = document.getElementById('weeklySummaryBody');
    const text = body ? body.innerText : '';
    navigator.clipboard.writeText(text).then(() => {
        const btn = document.querySelector('#weeklySummaryModal button[onclick="copyWeeklySummary()"]');
        if (btn) { const orig = btn.textContent; btn.textContent = '✅ Copiado'; setTimeout(() => btn.textContent = orig, 2000); }
    });
}

// =============================================
// NOTIFICACIONES NATIVAS DEL NAVEGADOR
// =============================================
function initBrowserNotifications() {
    if (!('Notification' in window)) return;
    if (Notification.permission === 'default') {
        Notification.requestPermission();
    }
    checkAndFireBrowserNotifications();
    restartAlertInterval();
}

function checkAndFireBrowserNotifications() {
    if (!ALERT_CONFIG.enabled) return;
    if (!('Notification' in window) || Notification.permission !== 'granted') return;
    const today = new Date(); today.setHours(0,0,0,0);
    const types = ALERT_CONFIG.types || {};

    const messages = [];

    // Seguimientos vencidos
    if (types.seguimientos !== false) {
        const vencidos = privateSellers.filter(ps => {
            if (['no_activo', 'firmado', 'vendido', 'descartado'].includes(ps.status)) return false;
            if (!ps.nextContact) return false;
            const d = new Date(ps.nextContact); d.setHours(0,0,0,0);
            return d <= today;
        });
        if (vencidos.length) messages.push(`📋 ${vencidos.length} seguimiento(s) vencido(s)`);
    }

    // Particulares sin contacto +7d
    if (types.psInactive) {
        const inactive = privateSellers.filter(ps => {
            if (['no_activo','firmado','vendido','descartado'].includes(ps.status)) return false;
            const diff = _daysDiff(ps.lastContact);
            return diff === null || diff >= 7;
        });
        if (inactive.length) messages.push(`🔴 ${inactive.length} particular(es) sin contactar (+7d)`);
    }

    // Compradores inactivos +30d
    if (types.clientsInactive) {
        const inactive = clients.filter(c => {
            const diff = _daysDiff(c.fecha);
            return (c.status === 'activo' || c.status === 'seguimiento') && (diff === null || diff >= 30);
        });
        if (inactive.length) messages.push(`🟡 ${inactive.length} comprador(es) inactivo(s) (+30d)`);
    }

    // Particulares sin próxima cita
    if (types.psNoCita) {
        const noCita = privateSellers.filter(ps =>
            !['no_activo','firmado','vendido','descartado'].includes(ps.status) && !ps.nextContact
        );
        if (noCita.length) messages.push(`🟠 ${noCita.length} particular(es) sin próxima cita`);
    }

    if (!messages.length) return;

    const notif = new Notification('📋 INMOBASE — Acciones pendientes', {
        body: messages.join('\n'),
        icon: '/favicon.ico',
        tag: 'inmobase-seguimientos'
    });
    notif.onclick = () => {
        window.focus();
        const btn = document.querySelector('.tab-btn[data-tab="seguimientoParticulares"]');
        if (btn) btn.click();
        notif.close();
    };
}

// =============================================
// MODAL AGENDA DEL DÍA
// =============================================
function showAgendaModal() {
    const today = new Date(); today.setHours(0,0,0,0);

    const pending = privateSellers.filter(ps => {
        if (['no_activo', 'firmado', 'vendido', 'descartado'].includes(ps.status)) return false;
        if (!ps.nextContact) return false;
        const d = new Date(ps.nextContact); d.setHours(0,0,0,0);
        return d <= today;
    }).sort((a, b) => {
        const da = new Date(a.nextContact), db = new Date(b.nextContact);
        return da - db;
    });

    if (pending.length === 0) return;

    const modal = document.getElementById('agendaModal');
    const body  = document.getElementById('agendaModalBody');
    if (!modal || !body) return;

    body.innerHTML = pending.map(ps => {
        const daysOv = Math.floor((today - new Date(ps.nextContact).setHours(0,0,0,0)) / 86400000) || 0;
        const badge  = daysOv > 0
            ? `<span style="background:#fee2e2;color:#dc2626;font-size:10px;padding:1px 6px;border-radius:999px;font-weight:700;">Vencido hace ${daysOv}d</span>`
            : `<span style="background:#fef9c3;color:#92400e;font-size:10px;padding:1px 6px;border-radius:999px;font-weight:700;">Hoy</span>`;
        const phone  = ps.ownerPhone
            ? `<button onclick="openWhatsAppModal('privateSeller','${ps.id}');closeAgendaModal()" style="padding:4px 10px;font-size:11px;border-radius:6px;border:1px solid #25d366;background:#dcfce7;color:#15803d;cursor:pointer;font-weight:600;">💬 WhatsApp</button>`
            : '';
        return `<div style="display:flex;justify-content:space-between;align-items:center;padding:10px 0;border-bottom:1px solid #e5e7eb;gap:8px;flex-wrap:wrap;">
            <div style="flex:1;min-width:0;">
                <div style="font-weight:600;font-size:13px;white-space:nowrap;overflow:hidden;text-overflow:ellipsis;">${ps.ownerName || '—'}</div>
                <div style="font-size:11px;color:#6b7280;white-space:nowrap;overflow:hidden;text-overflow:ellipsis;">${ps.propertyAddress || ps.propertyZone || ''}</div>
                <div style="margin-top:3px;">${badge}</div>
            </div>
            <div style="display:flex;gap:6px;flex-shrink:0;">
                <button onclick="quickMarkContacted('${ps.id}');this.closest('[data-psid]')?.remove();refreshAgendaModal()" data-psid="${ps.id}" style="padding:4px 10px;font-size:11px;border-radius:6px;border:1px solid #6366f1;background:#eef2ff;color:#4338ca;cursor:pointer;font-weight:600;">✓ Contactado</button>
                ${phone}
                <button onclick="closeAgendaModal();editPrivateSeller('${ps.id}')" style="padding:4px 10px;font-size:11px;border-radius:6px;border:1px solid #d1d5db;background:#f9fafb;color:#374151;cursor:pointer;">Ver ficha</button>
            </div>
        </div>`;
    }).join('');

    document.getElementById('agendaModalCount').textContent = pending.length;
    modal.classList.remove('hidden');
}

function closeAgendaModal() {
    const modal = document.getElementById('agendaModal');
    if (modal) modal.classList.add('hidden');
}

function refreshAgendaModal() {
    // Re-render after marking contacted — if 0 left, close
    const today = new Date(); today.setHours(0,0,0,0);
    const remaining = privateSellers.filter(ps => {
        if (['no_activo', 'firmado', 'vendido', 'descartado'].includes(ps.status)) return false;
        if (!ps.nextContact) return false;
        const d = new Date(ps.nextContact); d.setHours(0,0,0,0);
        return d <= today;
    });
    if (remaining.length === 0) closeAgendaModal();
    else showAgendaModal();
}

// =============================================
// BÚSQUEDA GLOBAL
// =============================================
function runGlobalSearch(query) {
    const box = document.getElementById('globalSearchResults');
    if (!box) return;
    const q = (query || '').trim().toLowerCase();
    if (q.length < 2) { box.classList.add('hidden'); return; }

    const results = [];

    clients.forEach(c => {
        if ([c.name, c.phone, c.email, c.zone].some(f => f && f.toLowerCase().includes(q))) {
            results.push({ type: '👤 Comprador', label: c.name, sub: `${c.zone || ''} · ${formatCurrency(c.priceMax)}`, action: `closeGlobalSearch();editClient('${c.id}')` });
        }
    });
    privateSellers.forEach(ps => {
        if ([ps.ownerName, ps.ownerPhone, ps.propertyAddress, ps.propertyZone].some(f => f && f.toLowerCase().includes(q))) {
            results.push({ type: '🏠 Particular', label: ps.ownerName, sub: ps.propertyAddress || ps.propertyZone || '', action: `closeGlobalSearch();editPrivateSeller('${ps.id}')` });
        }
    });
    properties.forEach(p => {
        if ([p.address, p.sellerName, p.sellerPhone].some(f => f && f.toLowerCase().includes(q))) {
            results.push({ type: '🏢 Propiedad', label: p.address, sub: `${formatCurrency(p.price)} · ${p.rooms || 0} hab.`, action: `closeGlobalSearch();editProperty('${p.id}')` });
        }
    });
    cartera.forEach(c => {
        if ([c.ownerName, c.ownerPhone, c.propertyZone].some(f => f && f.toLowerCase().includes(q))) {
            results.push({ type: '📋 Cartera', label: c.ownerName || c.propertyZone, sub: `${c.propertyZone || ''} · ${c.price ? c.price+'€' : ''}`, action: `closeGlobalSearch();editCarteraEntry('${c.id}')` });
        }
    });

    if (results.length === 0) {
        box.innerHTML = `<div style="padding:16px;text-align:center;color:#94a3b8;font-size:13px;">Sin resultados para "<strong>${query}</strong>"</div>`;
    } else {
        box.innerHTML = results.slice(0, 12).map(r =>
            `<div onclick="${r.action}" style="display:flex;align-items:flex-start;gap:10px;padding:10px 14px;cursor:pointer;border-bottom:1px solid #1e3a5f;" onmouseover="this.style.background='#1e3a5f'" onmouseout="this.style.background=''">
                <span style="font-size:10px;background:#1e3a5f;color:#7dd3fc;padding:2px 7px;border-radius:999px;white-space:nowrap;flex-shrink:0;">${r.type}</span>
                <div>
                    <div style="color:#f1f5f9;font-size:13px;font-weight:600;">${r.label || '—'}</div>
                    <div style="color:#94a3b8;font-size:11px;">${r.sub}</div>
                </div>
            </div>`
        ).join('') + (results.length > 12 ? `<div style="padding:8px 14px;color:#94a3b8;font-size:11px;text-align:center;">+${results.length - 12} resultados más — afina la búsqueda</div>` : '');
    }
    box.classList.remove('hidden');
}

function closeGlobalSearch() {
    const box = document.getElementById('globalSearchResults');
    const inp = document.getElementById('globalSearchInput');
    if (box) box.classList.add('hidden');
    if (inp) inp.value = '';
}

// Cerrar al clicar fuera
document.addEventListener('click', e => {
    const container = document.getElementById('globalSearchContainer');
    if (container && !container.contains(e.target)) closeGlobalSearch();
});

// =============================================
// RECORDATORIO CON HORA — GOOGLE CALENDAR DESDE FORMULARIO
// =============================================
function openGCalFromForm() {
    const psId = document.getElementById('privateSellerId')?.value;
    const nextDate = document.getElementById('privateSellerNextContact')?.value;
    const nextTime = document.getElementById('privateSellerNextContactTime')?.value || '10:00';
    const name    = document.getElementById('privateSellerOwnerName')?.value || 'Particular';
    const addr    = document.getElementById('privateSellerPropertyAddress')?.value || '';
    const phone   = document.getElementById('privateSellerOwnerPhone')?.value || '';

    if (!nextDate) {
        alert('Introduce primero la fecha del próximo seguimiento.');
        return;
    }

    const [h, m] = nextTime.split(':').map(Number);
    const start  = new Date(`${nextDate}T${nextTime}:00`);
    const end    = new Date(start.getTime() + 60 * 60 * 1000);

    const fmt = d => d.toISOString().replace(/[-:]/g, '').split('.')[0] + 'Z';
    const title   = encodeURIComponent(`Seguimiento: ${name}${addr ? ' — ' + addr : ''}`);
    const details = encodeURIComponent(`Propietario: ${name}\nTeléfono: ${phone}\nDirección: ${addr}`);
    const url     = `https://www.google.com/calendar/render?action=TEMPLATE&text=${title}&dates=${fmt(start)}/${fmt(end)}&details=${details}`;
    window.open(url, '_blank');
}

// =============================================
// CARTERA CLOSING PANEL — toggle + commission helpers
// =============================================

function toggleCarteraClosingPanel(status) {
    const panel = document.getElementById('carteraClosingPanel');
    if (!panel) return;
    const closed = ['vendido_nosotros', 'vendido_otra'].includes(status);
    if (closed) {
        panel.classList.remove('hidden');
    } else {
        panel.classList.add('hidden');
    }
}

function updateCommissionPct() {
    const price = parseFloat(document.getElementById('carteraPrice')?.value) || 0;
    const comm  = parseFloat(document.getElementById('carteraCommission')?.value) || 0;
    const pctEl = document.getElementById('carteraCommissionPct');
    if (pctEl && price > 0 && comm > 0) pctEl.value = ((comm / price) * 100).toFixed(2);
}

function updateCommissionAmt() {
    const price = parseFloat(document.getElementById('carteraPrice')?.value) || 0;
    const pct   = parseFloat(document.getElementById('carteraCommissionPct')?.value) || 0;
    const commEl = document.getElementById('carteraCommission');
    if (commEl && price > 0 && pct > 0) commEl.value = ((price * pct) / 100).toFixed(2);
}

// =============================================
// REVENUE METRICS
// =============================================

function renderRevenueMetrics() {
    const container = document.getElementById('revenueMetricsContainer');
    if (!container) return;

    const isDark   = document.body.classList.contains('dark');
    const cardBg   = isDark ? '#1f2937' : '#ffffff';
    const cardBorder = isDark ? '#374151' : '#e5e7eb';
    const textMuted  = isDark ? '#9ca3af' : '#6b7280';

    const now       = new Date();
    const thisMonth = now.getMonth();
    const thisYear  = now.getFullYear();

    const closed = cartera.filter(c =>
        (c.status === 'vendido_nosotros' || c.status === 'vendido_otra') && c.commission != null
    );

    const totalRevenue     = closed.reduce((s, c) => s + (parseFloat(c.commission) || 0), 0);
    const avgRevenue       = closed.length > 0 ? totalRevenue / closed.length : 0;

    const thisMonthClosed  = closed.filter(c => {
        if (!c.closingDate) return false;
        const d = new Date(c.closingDate);
        return d.getMonth() === thisMonth && d.getFullYear() === thisYear;
    });
    const monthRevenue = thisMonthClosed.reduce((s, c) => s + (parseFloat(c.commission) || 0), 0);

    // Project annual based on current month
    const monthsPassed = thisMonth + 1;
    const annualProjection = monthsPassed > 0 ? (monthRevenue > 0 ? (monthRevenue / monthsPassed) * 12 : totalRevenue) : 0;

    const revc = (val, label, sub, color) => `
        <div style="background:${cardBg};border:1px solid ${cardBorder};border-radius:0.75rem;padding:1.25rem;text-align:center;box-shadow:0 2px 8px rgba(0,0,0,0.08)">
            <div style="font-size:1.8rem;font-weight:800;color:${color};line-height:1.1">${val}</div>
            <div style="font-size:0.82rem;font-weight:600;margin-top:0.4rem">${label}</div>
            ${sub ? `<div style="font-size:0.72rem;color:${textMuted};margin-top:0.2rem">${sub}</div>` : ''}
        </div>`;

    // Recent closed operations list
    const recentRows = closed
        .filter(c => c.closingDate)
        .sort((a, b) => new Date(b.closingDate) - new Date(a.closingDate))
        .slice(0, 5)
        .map(c => `
            <tr>
                <td style="padding:0.5rem 0.75rem;font-size:0.8rem">${c.ownerName || '—'}</td>
                <td style="padding:0.5rem 0.75rem;font-size:0.8rem">${c.propertyZone || '—'}</td>
                <td style="padding:0.5rem 0.75rem;font-size:0.8rem">${c.closingDate ? new Date(c.closingDate + 'T00:00:00').toLocaleDateString('es-ES') : '—'}</td>
                <td style="padding:0.5rem 0.75rem;font-size:0.8rem;font-weight:700;color:#10b981">${c.commission != null ? formatCurrency(c.commission) : '—'}</td>
            </tr>`
        ).join('');

    container.innerHTML = `
        <div style="font-weight:700;font-size:1rem;margin-bottom:1rem;display:flex;align-items:center;gap:0.5rem">
            💰 Facturación de operaciones cerradas
        </div>
        <div style="display:grid;grid-template-columns:repeat(auto-fit,minmax(140px,1fr));gap:1rem;margin-bottom:1.25rem">
            ${revc(formatCurrency(totalRevenue),    'Facturación total',          `${closed.length} op. cerradas con comisión`,      '#10b981')}
            ${revc(formatCurrency(avgRevenue),      'Media por operación',        closed.length > 0 ? `sobre ${closed.length} cierres registrados` : 'Sin datos', '#3b82f6')}
            ${revc(formatCurrency(monthRevenue),    'Ingresos este mes',          `${thisMonthClosed.length} cierres en ${now.toLocaleString('es-ES',{month:'long'})}`, '#f59e0b')}
            ${revc(formatCurrency(annualProjection),'Proyección anual',           'basado en ritmo mensual actual',                  '#8b5cf6')}
        </div>
        ${recentRows ? `
        <div style="background:${cardBg};border:1px solid ${cardBorder};border-radius:0.75rem;overflow:hidden">
            <div style="padding:0.75rem 1rem;font-weight:600;font-size:0.85rem;border-bottom:1px solid ${cardBorder}">📋 Últimas operaciones cerradas</div>
            <table style="width:100%;border-collapse:collapse">
                <thead><tr style="background:${isDark?'rgba(255,255,255,0.04)':'rgba(0,0,0,0.03)'}">
                    <th style="padding:0.5rem 0.75rem;font-size:0.75rem;text-align:left;font-weight:600;color:${textMuted}">Propietario</th>
                    <th style="padding:0.5rem 0.75rem;font-size:0.75rem;text-align:left;font-weight:600;color:${textMuted}">Zona</th>
                    <th style="padding:0.5rem 0.75rem;font-size:0.75rem;text-align:left;font-weight:600;color:${textMuted}">Fecha firma</th>
                    <th style="padding:0.5rem 0.75rem;font-size:0.75rem;text-align:left;font-weight:600;color:${textMuted}">Comisión</th>
                </tr></thead>
                <tbody>${recentRows}</tbody>
            </table>
        </div>` : `<div style="text-align:center;padding:1.5rem;color:${textMuted};font-size:0.85rem">Sin operaciones cerradas registradas aún</div>`}
    `;
}

// =============================================
// CARTERA STATS — estadísticas de la cartera de pisos
// =============================================

function renderCarteraStats() {
    const container = document.getElementById('carteraStatsContainer');
    if (!container) return;

    const isDark      = document.body.classList.contains('dark');
    const cardBg      = isDark ? '#1f2937' : '#ffffff';
    const cardBorder  = isDark ? '#374151' : '#e5e7eb';
    const textMuted   = isDark ? '#9ca3af' : '#6b7280';

    if (!cartera.length) {
        container.innerHTML = `<div style="text-align:center;padding:1.5rem;color:${textMuted};font-size:0.85rem">Sin pisos en cartera aún</div>`;
        return;
    }

    // ── Conteos por estado ──
    const total           = cartera.length;
    const disponibles     = cartera.filter(c => c.status === 'disponible').length;
    const publicados      = cartera.filter(c => c.status === 'publicado').length;
    const permitenVisitas = cartera.filter(c => c.status === 'permiten_visitas').length;
    const noDisponibles   = cartera.filter(c => c.status === 'no_disponible').length;
    const vendidosNosotros = cartera.filter(c => c.status === 'vendido_nosotros').length;
    const vendidosOtra    = cartera.filter(c => c.status === 'vendido_otra').length;
    const conAutorizacion = cartera.filter(c => c.saleAuthorization === true || c.saleAuthorization === 'true' || c.saleAuthorization === 1).length;
    const conHonorarios   = cartera.filter(c => c.honorarios != null && c.honorarios > 0).length;

    // ── Precios ──
    const precios = cartera
        .map(c => parseFloat(String(c.price).replace(/[^\d.]/g, '')))
        .filter(p => !isNaN(p) && p > 0);
    const precioMedio  = precios.length ? precios.reduce((a, b) => a + b, 0) / precios.length : 0;
    const precioMax    = precios.length ? Math.max(...precios) : 0;
    const precioMin    = precios.length ? Math.min(...precios) : 0;
    const valorTotal   = precios.reduce((a, b) => a + b, 0);

    // ── Tiempo hasta cierre (fecha entrada → closingDate) ──
    const cierres = cartera.filter(c => c.closingDate && c.fecha);
    const diasHastaCierre = cierres.map(c => {
        const entrada = new Date(c.fecha);
        const cierre  = new Date(c.closingDate);
        return Math.round((cierre - entrada) / (1000 * 60 * 60 * 24));
    }).filter(d => d >= 0);
    const mediaDiasCierre = diasHastaCierre.length
        ? Math.round(diasHastaCierre.reduce((a, b) => a + b, 0) / diasHastaCierre.length)
        : null;

    // ── Distribución por zona (top 5) ──
    const zonaCount = {};
    cartera.forEach(c => {
        const z = (c.propertyZone || 'Sin zona').trim();
        zonaCount[z] = (zonaCount[z] || 0) + 1;
    });
    const topZonas = Object.entries(zonaCount)
        .sort((a, b) => b[1] - a[1])
        .slice(0, 5);

    // ── Actividad reciente (última semana) ──
    const hace7dias = new Date(); hace7dias.setDate(hace7dias.getDate() - 7);
    const nuevosEstaSemana = cartera.filter(c => c.fecha && new Date(c.fecha) >= hace7dias).length;

    // ── Tasa de éxito ──
    const tasaExito = total > 0 ? Math.round((vendidosNosotros / total) * 100) : 0;

    const statCard = (val, label, sub, color) => `
        <div style="background:${cardBg};border:1px solid ${cardBorder};border-radius:0.75rem;padding:1rem;text-align:center">
            <div style="font-size:1.9rem;font-weight:800;color:${color};line-height:1.1">${val}</div>
            <div style="font-size:0.78rem;font-weight:600;margin-top:0.35rem">${label}</div>
            ${sub ? `<div style="font-size:0.7rem;color:${textMuted};margin-top:0.2rem">${sub}</div>` : ''}
        </div>`;

    const bar = (label, count, total, color) => {
        const pct = total > 0 ? Math.round((count / total) * 100) : 0;
        return `
        <div style="margin-bottom:0.5rem">
            <div style="display:flex;justify-content:space-between;font-size:0.75rem;margin-bottom:0.2rem">
                <span>${label}</span><span style="font-weight:600;color:${color}">${count} (${pct}%)</span>
            </div>
            <div style="background:${isDark?'#374151':'#e5e7eb'};border-radius:999px;height:6px">
                <div style="background:${color};width:${pct}%;height:6px;border-radius:999px;transition:width 0.4s"></div>
            </div>
        </div>`;
    };

    container.innerHTML = `
        <div style="font-weight:700;font-size:1rem;margin-bottom:1rem;display:flex;align-items:center;gap:0.5rem">
            🏘️ Estadísticas de Cartera
            <span style="margin-left:auto;font-size:0.75rem;font-weight:400;color:${textMuted}">${total} pisos en total</span>
        </div>

        <!-- KPI cards fila 1 -->
        <div style="display:grid;grid-template-columns:repeat(auto-fit,minmax(130px,1fr));gap:0.75rem;margin-bottom:1rem">
            ${statCard(disponibles + publicados + permitenVisitas, 'Pisos activos', `disponible · publicado · visitas`, '#3b82f6')}
            ${statCard(permitenVisitas, 'Permiten visitas', 'propietarios receptivos', '#f59e0b')}
            ${statCard(conAutorizacion, 'Con autorización', `${total > 0 ? Math.round(conAutorizacion/total*100) : 0}% de la cartera`, '#10b981')}
            ${statCard(conHonorarios,   'Con honorarios',   `${total > 0 ? Math.round(conHonorarios/total*100) : 0}% con fee acordado`, '#8b5cf6')}
            ${statCard(vendidosNosotros,'Vendidos nuestros', `${tasaExito}% tasa de éxito`, '#f97316')}
            ${statCard(mediaDiasCierre != null ? mediaDiasCierre + ' días' : '—', 'Tiempo medio cierre', diasHastaCierre.length > 0 ? `sobre ${diasHastaCierre.length} cierres` : 'sin datos suficientes', '#ec4899')}
        </div>

        <!-- Precios y distribución de estados -->
        <div style="display:grid;grid-template-columns:1fr 1fr;gap:0.75rem;margin-bottom:1rem">
            <div style="background:${cardBg};border:1px solid ${cardBorder};border-radius:0.75rem;padding:1rem">
                <div style="font-weight:600;font-size:0.82rem;margin-bottom:0.75rem">💶 Precios de cartera</div>
                <div style="font-size:0.78rem;display:flex;flex-direction:column;gap:0.4rem">
                    <div style="display:flex;justify-content:space-between"><span style="color:${textMuted}">Precio medio</span><span style="font-weight:700;color:#3b82f6">${precioMedio > 0 ? formatCurrency(precioMedio) : '—'}</span></div>
                    <div style="display:flex;justify-content:space-between"><span style="color:${textMuted}">Precio máximo</span><span style="font-weight:600">${precioMax > 0 ? formatCurrency(precioMax) : '—'}</span></div>
                    <div style="display:flex;justify-content:space-between"><span style="color:${textMuted}">Precio mínimo</span><span style="font-weight:600">${precioMin > 0 ? formatCurrency(precioMin) : '—'}</span></div>
                    <div style="display:flex;justify-content:space-between;border-top:1px solid ${cardBorder};padding-top:0.4rem;margin-top:0.2rem"><span style="color:${textMuted}">Valor total cartera</span><span style="font-weight:700;color:#10b981">${valorTotal > 0 ? formatCurrency(valorTotal) : '—'}</span></div>
                    <div style="display:flex;justify-content:space-between"><span style="color:${textMuted}">Nuevos esta semana</span><span style="font-weight:600;color:#f59e0b">${nuevosEstaSemana}</span></div>
                </div>
            </div>
            <div style="background:${cardBg};border:1px solid ${cardBorder};border-radius:0.75rem;padding:1rem">
                <div style="font-weight:600;font-size:0.82rem;margin-bottom:0.75rem">📊 Estado de los pisos</div>
                ${bar('Disponible',         disponibles,      total, '#3b82f6')}
                ${bar('Publicado',          publicados,       total, '#6366f1')}
                ${bar('Permiten visitas',   permitenVisitas,  total, '#f59e0b')}
                ${bar('No disponible',      noDisponibles,    total, '#ef4444')}
                ${bar('Vendido (nosotros)', vendidosNosotros, total, '#10b981')}
                ${bar('Vendido (otra)',     vendidosOtra,     total, '#94a3b8')}
            </div>
        </div>

        <!-- Top zonas -->
        ${topZonas.length > 1 ? `
        <div style="background:${cardBg};border:1px solid ${cardBorder};border-radius:0.75rem;padding:1rem">
            <div style="font-weight:600;font-size:0.82rem;margin-bottom:0.75rem">📍 Zonas con más pisos</div>
            <div style="display:flex;flex-wrap:wrap;gap:0.5rem">
                ${topZonas.map(([zona, cnt], i) => {
                    const colors = ['#3b82f6','#f59e0b','#10b981','#f97316','#8b5cf6'];
                    return `<span style="background:${colors[i]}22;color:${colors[i]};border:1px solid ${colors[i]}55;border-radius:999px;padding:3px 12px;font-size:0.75rem;font-weight:600">${zona} (${cnt})</span>`;
                }).join('')}
            </div>
        </div>` : ''}
    `;
}

// =============================================
// PIPELINE STATS — captación, conversión, acceso y efectividad
// =============================================

function renderPipelineStats() {
    const container = document.getElementById('pipelineStatsContainer');
    if (!container) return;

    const isDark     = document.body.classList.contains('dark');
    const cardBg     = isDark ? '#1f2937' : '#ffffff';
    const cardBorder = isDark ? '#374151' : '#e5e7eb';
    const textMuted  = isDark ? '#9ca3af' : '#6b7280';

    const now       = new Date();
    const thisMonth = now.getMonth();
    const thisYear  = now.getFullYear();
    const prevMonth = thisMonth === 0 ? 11 : thisMonth - 1;
    const prevYear  = thisMonth === 0 ? thisYear - 1 : thisYear;

    // ── Helpers de fecha ──────────────────────────────────────────
    function daysSince(dateStr) {
        if (!dateStr) return null;
        const d = new Date(dateStr);
        return isNaN(d) ? null : Math.floor((now - d) / 86400000);
    }
    function inMonth(dateStr, m, y) {
        if (!dateStr) return false;
        const d = new Date(dateStr);
        return !isNaN(d) && d.getMonth() === m && d.getFullYear() === y;
    }
    function inLastNDays(dateStr, n) {
        const diff = daysSince(dateStr);
        return diff !== null && diff <= n;
    }

    // Usamos createdAt (Supabase) para PS; fecha para cartera
    const psDateOf = ps => ps.createdAt || ps.created_at || null;
    const ctDateOf = c  => c.fecha || c.createdAt || null;

    // ── CAPTACIÓN DE PARTICULARES ─────────────────────────────────
    const totalPS            = privateSellers.length;
    const psEstaSemana       = privateSellers.filter(ps => inLastNDays(psDateOf(ps), 7)).length;
    const psEsteMes          = privateSellers.filter(ps => inMonth(psDateOf(ps), thisMonth, thisYear)).length;
    const psMesPasado        = privateSellers.filter(ps => inMonth(psDateOf(ps), prevMonth, prevYear)).length;

    // Promedio semanal últimas 4 semanas (28 días)
    const ps28dias           = privateSellers.filter(ps => inLastNDays(psDateOf(ps), 28)).length;
    const promedioSemanalPS  = (ps28dias / 4).toFixed(1);

    // ── CAPTACIÓN DE CARTERA ────────────────────────────────────
    const totalCartera       = cartera.length;
    const carteraEstaSemana  = cartera.filter(c => inLastNDays(ctDateOf(c), 7)).length;
    const carteraEsteMes     = cartera.filter(c => inMonth(ctDateOf(c), thisMonth, thisYear)).length;
    const carteraMesPasado   = cartera.filter(c => inMonth(ctDateOf(c), prevMonth, prevYear)).length;

    // ── CONVERSIÓN PS → CARTERA ───────────────────────────────────
    const convertidos        = cartera.filter(c => c.convertedFromPsId).length;
    const tasaConversionPS   = totalPS > 0 ? Math.round((convertidos / totalPS) * 100) : 0;

    // ── ACCESO AL PISO (solo cartera activa, excl. vendidos/no disponibles) ──
    const activosCartera     = cartera.filter(c =>
        !['vendido_nosotros','vendido_otra','no_disponible'].includes(c.status)
    );
    const totalActivos       = activosCartera.length;
    const sinAcceso          = activosCartera.filter(c =>
        c.status === 'seguimiento' || c.status === 'no_contactado'
    ).length;
    const soloDisponibles    = activosCartera.filter(c => c.status === 'disponible').length;
    const publicados         = activosCartera.filter(c => c.status === 'publicado').length;
    const permitenVisitas    = activosCartera.filter(c => c.status === 'permiten_visitas').length;
    const conAutorizacion    = activosCartera.filter(c =>
        c.saleAuthorization === true || c.saleAuthorization === 'true' || c.saleAuthorization === 1
    ).length;
    // Sin autorización pero sí permiten entrar (permiten_visitas o disponible sin autorización)
    const accesoSinFirma     = permitenVisitas + activosCartera.filter(c =>
        c.status === 'disponible' && !(c.saleAuthorization === true || c.saleAuthorization === 'true' || c.saleAuthorization === 1)
    ).length;

    // ── EFECTIVIDAD ───────────────────────────────────────────────
    const vendidosNosotros   = cartera.filter(c => c.status === 'vendido_nosotros').length;
    const vendidosOtra       = cartera.filter(c => c.status === 'vendido_otra').length;
    const tasaEfectividad    = totalCartera > 0 ? Math.round((vendidosNosotros / totalCartera) * 100) : 0;
    // De los que llegaron a visitas o autorización, cuántos cerramos
    const llegadasAVenta     = permitenVisitas + conAutorizacion + vendidosNosotros + vendidosOtra;
    const tasaDesdeVisita    = llegadasAVenta > 0 ? Math.round((vendidosNosotros / llegadasAVenta) * 100) : 0;

    // ── Tendencia mes vs mes pasado ───────────────────────────────
    const trendPS = psMesPasado > 0
        ? ((psEsteMes - psMesPasado) / psMesPasado * 100).toFixed(0)
        : null;
    const trendCT = carteraMesPasado > 0
        ? ((carteraEsteMes - carteraMesPasado) / carteraMesPasado * 100).toFixed(0)
        : null;

    const trendBadge = (val) => {
        if (val === null) return '';
        const positive = Number(val) >= 0;
        return `<span style="font-size:0.68rem;font-weight:700;padding:1px 6px;border-radius:999px;background:${positive ? 'rgba(16,185,129,0.15)' : 'rgba(239,68,68,0.12)'};color:${positive ? '#10b981' : '#ef4444'};margin-left:4px">${positive ? '▲' : '▼'} ${Math.abs(val)}% vs mes ant.</span>`;
    };

    // ── Funnel stages para pipeline visual ────────────────────────
    const funnelStage = (label, n, total, color, sub, key) => {
        const pct = total > 0 ? Math.min(100, Math.round((n / total) * 100)) : 0;
        const clickable = key && n > 0;
        return `
        <div style="margin-bottom:0.7rem;${clickable ? 'cursor:pointer;transition:opacity 0.15s' : ''}" ${clickable ? `onclick="openStatDetailModal('${key}')" onmouseenter="this.style.opacity='0.72'" onmouseleave="this.style.opacity='1'"` : ''}>
            <div style="display:flex;justify-content:space-between;align-items:baseline;font-size:0.78rem;margin-bottom:0.25rem">
                <span style="font-weight:600">${label}</span>
                <div style="display:flex;align-items:center;gap:0.5rem">
                    ${sub ? `<span style="color:${textMuted};font-size:0.7rem">${sub}</span>` : ''}
                    <span style="font-weight:700;color:${color}">${n} <span style="color:${textMuted};font-weight:400">(${pct}%)</span></span>
                </div>
            </div>
            <div style="background:${isDark?'#374151':'#e5e7eb'};border-radius:999px;height:7px">
                <div style="background:${color};width:${pct}%;height:7px;border-radius:999px;transition:width 0.4s"></div>
            </div>
        </div>`;
    };

    const kpi = (val, label, sub, color, extra) => `
        <div style="background:${cardBg};border:1px solid ${cardBorder};border-radius:0.75rem;padding:1rem;text-align:center">
            <div style="font-size:2rem;font-weight:800;color:${color};line-height:1.1">${val}${extra || ''}</div>
            <div style="font-size:0.78rem;font-weight:600;margin-top:0.35rem">${label}</div>
            ${sub ? `<div style="font-size:0.7rem;color:${textMuted};margin-top:0.2rem">${sub}</div>` : ''}
        </div>`;

    registerStat('pipe_psEstaSemana',      { title: '📥 Particulares captados esta semana',   type: 'ps',      items: privateSellers.filter(ps => inLastNDays(psDateOf(ps), 7)) });
    registerStat('pipe_psEsteMes',         { title: '📥 Particulares captados este mes',      type: 'ps',      items: privateSellers.filter(ps => inMonth(psDateOf(ps), thisMonth, thisYear)) });
    registerStat('pipe_carteraEstaSemana', { title: '🏠 Cartera captada esta semana',         type: 'cartera', items: cartera.filter(c => inLastNDays(ctDateOf(c), 7)) });
    registerStat('pipe_carteraEsteMes',    { title: '🏠 Cartera captada este mes',            type: 'cartera', items: cartera.filter(c => inMonth(ctDateOf(c), thisMonth, thisYear)) });
    registerStat('pipe_sinAcceso',         { title: '⚪ Sin acceso al piso',                  type: 'cartera', items: activosCartera.filter(c => c.status === 'seguimiento' || c.status === 'no_contactado') });
    registerStat('pipe_disponibles',       { title: '🟣 Disponibles (sin publicar)',          type: 'cartera', items: activosCartera.filter(c => c.status === 'disponible') });
    registerStat('pipe_publicados',        { title: '🔵 Publicados en portales',              type: 'cartera', items: activosCartera.filter(c => c.status === 'publicado') });
    registerStat('pipe_permitenVisitas',   { title: '🟡 Permiten visitas (sin autorización)', type: 'cartera', items: activosCartera.filter(c => c.status === 'permiten_visitas') });
    registerStat('pipe_vendidosNosotros',  { title: '🏆 Vendidos por nosotros',               type: 'cartera', items: cartera.filter(c => c.status === 'vendido_nosotros') });
    registerStat('pipe_accesoSinFirma',    { title: '🔑 Con acceso pero sin firma',           type: 'cartera', items: activosCartera.filter(c => c.status === 'permiten_visitas' || (c.status === 'disponible' && !(c.saleAuthorization === true || c.saleAuthorization === 'true' || c.saleAuthorization === 1))) });

    container.innerHTML = `
        <div style="font-weight:700;font-size:1rem;margin-bottom:1.25rem;display:flex;align-items:center;gap:0.5rem">
            🔄 Pipeline de captación
        </div>

        <!-- SECCIÓN 1: Ritmo de captación -->
        <div style="background:${cardBg};border:1px solid ${cardBorder};border-radius:0.75rem;padding:1rem;margin-bottom:1rem">
            <div style="font-weight:600;font-size:0.85rem;margin-bottom:0.85rem;display:flex;align-items:center;gap:0.4rem">
                📥 Nuevos pisos captados
            </div>
            <div style="display:grid;grid-template-columns:1fr 1fr;gap:1rem;margin-bottom:1rem">
                <div style="background:${isDark?'#111827':'#f8fafc'};border-radius:0.6rem;padding:0.85rem">
                    <div style="font-size:0.72rem;font-weight:600;color:${textMuted};text-transform:uppercase;letter-spacing:0.05em;margin-bottom:0.5rem">Seguimiento de particulares</div>
                    <div style="display:flex;gap:0.5rem;flex-wrap:wrap">
                        <div style="flex:1;min-width:90px;text-align:center;background:${cardBg};border-radius:0.5rem;padding:0.6rem 0.3rem;cursor:pointer;transition:opacity 0.15s" onclick="openStatDetailModal('pipe_psEstaSemana')" onmouseenter="this.style.opacity='0.72'" onmouseleave="this.style.opacity='1'">
                            <div style="font-size:1.5rem;font-weight:800;color:#f59e0b">${psEstaSemana}</div>
                            <div style="font-size:0.7rem;color:${textMuted}">esta semana</div>
                        </div>
                        <div style="flex:1;min-width:90px;text-align:center;background:${cardBg};border-radius:0.5rem;padding:0.6rem 0.3rem;cursor:pointer;transition:opacity 0.15s" onclick="openStatDetailModal('pipe_psEsteMes')" onmouseenter="this.style.opacity='0.72'" onmouseleave="this.style.opacity='1'">
                            <div style="font-size:1.5rem;font-weight:800;color:#f59e0b">${psEsteMes}${trendBadge(trendPS)}</div>
                            <div style="font-size:0.7rem;color:${textMuted}">este mes</div>
                        </div>
                        <div style="flex:1;min-width:90px;text-align:center;background:${cardBg};border-radius:0.5rem;padding:0.6rem 0.3rem">
                            <div style="font-size:1.5rem;font-weight:800;color:${textMuted}">${psMesPasado}</div>
                            <div style="font-size:0.7rem;color:${textMuted}">mes pasado</div>
                        </div>
                        <div style="flex:1;min-width:90px;text-align:center;background:${cardBg};border-radius:0.5rem;padding:0.6rem 0.3rem">
                            <div style="font-size:1.5rem;font-weight:800;color:#f59e0b">~${promedioSemanalPS}</div>
                            <div style="font-size:0.7rem;color:${textMuted}">media/semana</div>
                        </div>
                    </div>
                </div>
                <div style="background:${isDark?'#111827':'#f8fafc'};border-radius:0.6rem;padding:0.85rem">
                    <div style="font-size:0.72rem;font-weight:600;color:${textMuted};text-transform:uppercase;letter-spacing:0.05em;margin-bottom:0.5rem">Pisos en cartera</div>
                    <div style="display:flex;gap:0.5rem;flex-wrap:wrap">
                        <div style="flex:1;min-width:90px;text-align:center;background:${cardBg};border-radius:0.5rem;padding:0.6rem 0.3rem;cursor:pointer;transition:opacity 0.15s" onclick="openStatDetailModal('pipe_carteraEstaSemana')" onmouseenter="this.style.opacity='0.72'" onmouseleave="this.style.opacity='1'">
                            <div style="font-size:1.5rem;font-weight:800;color:#3b82f6">${carteraEstaSemana}</div>
                            <div style="font-size:0.7rem;color:${textMuted}">esta semana</div>
                        </div>
                        <div style="flex:1;min-width:90px;text-align:center;background:${cardBg};border-radius:0.5rem;padding:0.6rem 0.3rem;cursor:pointer;transition:opacity 0.15s" onclick="openStatDetailModal('pipe_carteraEsteMes')" onmouseenter="this.style.opacity='0.72'" onmouseleave="this.style.opacity='1'">
                            <div style="font-size:1.5rem;font-weight:800;color:#3b82f6">${carteraEsteMes}${trendBadge(trendCT)}</div>
                            <div style="font-size:0.7rem;color:${textMuted}">este mes</div>
                        </div>
                        <div style="flex:1;min-width:90px;text-align:center;background:${cardBg};border-radius:0.5rem;padding:0.6rem 0.3rem">
                            <div style="font-size:1.5rem;font-weight:800;color:${textMuted}">${carteraMesPasado}</div>
                            <div style="font-size:0.7rem;color:${textMuted}">mes pasado</div>
                        </div>
                        <div style="flex:1;min-width:90px;text-align:center;background:${cardBg};border-radius:0.5rem;padding:0.6rem 0.3rem;cursor:pointer;transition:opacity 0.15s" onclick="openStatDetailModal('metr_psConverted')" onmouseenter="this.style.opacity='0.72'" onmouseleave="this.style.opacity='1'">
                            <div style="font-size:1.5rem;font-weight:800;color:#3b82f6">${convertidos}</div>
                            <div style="font-size:0.7rem;color:${textMuted}">desde Part.</div>
                        </div>
                    </div>
                </div>
            </div>
        </div>

        <!-- SECCIÓN 2: Funnel de acceso + autorización -->
        <div style="display:grid;grid-template-columns:1fr 1fr;gap:1rem;margin-bottom:1rem">
            <div style="background:${cardBg};border:1px solid ${cardBorder};border-radius:0.75rem;padding:1rem">
                <div style="font-weight:600;font-size:0.82rem;margin-bottom:0.85rem">📊 Estado del pipeline de cartera activa</div>
                ${funnelStage('En seguimiento / sin contacto', sinAcceso,       totalCartera, '#94a3b8', 'aún sin acceso',           'pipe_sinAcceso')}
                ${funnelStage('Disponible (sin publicar)',      soloDisponibles, totalCartera, '#6366f1', 'colabora pero sin anuncio','pipe_disponibles')}
                ${funnelStage('Publicado en portales',          publicados,      totalCartera, '#3b82f6', 'ya anunciado',             'pipe_publicados')}
                ${funnelStage('🏠 Permiten visitas',            permitenVisitas, totalCartera, '#f59e0b', 'sin autorización firmada',  'pipe_permitenVisitas')}
                ${funnelStage('✅ Con autorización firmada',    conAutorizacion, totalCartera, '#10b981', 'máximo acceso',            'metr_carteraAuth')}
                ${funnelStage('🏆 Vendido por nosotros',        vendidosNosotros,totalCartera, '#f97316', 'operación cerrada',        'pipe_vendidosNosotros')}
            </div>
            <div style="background:${cardBg};border:1px solid ${cardBorder};border-radius:0.75rem;padding:1rem">
                <div style="font-weight:600;font-size:0.82rem;margin-bottom:0.85rem">🎯 Tasas clave</div>
                <div style="display:flex;flex-direction:column;gap:0.75rem">
                    <div style="display:flex;justify-content:space-between;align-items:center;padding:0.65rem 0.75rem;border-radius:0.5rem;background:${isDark?'rgba(245,158,11,0.12)':'rgba(245,158,11,0.08)'};cursor:pointer;transition:opacity 0.15s" onclick="openStatDetailModal('metr_psConverted')" onmouseenter="this.style.opacity='0.72'" onmouseleave="this.style.opacity='1'">
                        <div>
                            <div style="font-weight:600;font-size:0.8rem">Particular → Cartera</div>
                            <div style="font-size:0.7rem;color:${textMuted}">${convertidos} de ${totalPS} particulares pasaron a cartera</div>
                        </div>
                        <div style="font-size:1.5rem;font-weight:800;color:#f59e0b">${tasaConversionPS}%</div>
                    </div>
                    <div style="display:flex;justify-content:space-between;align-items:center;padding:0.65rem 0.75rem;border-radius:0.5rem;background:${isDark?'rgba(59,130,246,0.12)':'rgba(59,130,246,0.08)'};cursor:pointer;transition:opacity 0.15s" onclick="openStatDetailModal('pipe_accesoSinFirma')" onmouseenter="this.style.opacity='0.72'" onmouseleave="this.style.opacity='1'">
                        <div>
                            <div style="font-weight:600;font-size:0.8rem">Pisos con acceso (sin firma)</div>
                            <div style="font-size:0.7rem;color:${textMuted}">${accesoSinFirma} perm. visitas / disponibles sin autorización</div>
                        </div>
                        <div style="font-size:1.5rem;font-weight:800;color:#3b82f6">${totalActivos > 0 ? Math.round(accesoSinFirma/totalCartera*100) : 0}%</div>
                    </div>
                    <div style="display:flex;justify-content:space-between;align-items:center;padding:0.65rem 0.75rem;border-radius:0.5rem;background:${isDark?'rgba(16,185,129,0.12)':'rgba(16,185,129,0.08)'};cursor:pointer;transition:opacity 0.15s" onclick="openStatDetailModal('metr_carteraAuth')" onmouseenter="this.style.opacity='0.72'" onmouseleave="this.style.opacity='1'">
                        <div>
                            <div style="font-weight:600;font-size:0.8rem">Con autorización firmada</div>
                            <div style="font-size:0.7rem;color:${textMuted}">${conAutorizacion} de ${totalCartera} pisos — máxima captación</div>
                        </div>
                        <div style="font-size:1.5rem;font-weight:800;color:#10b981">${totalCartera > 0 ? Math.round(conAutorizacion/totalCartera*100) : 0}%</div>
                    </div>
                    <div style="display:flex;justify-content:space-between;align-items:center;padding:0.65rem 0.75rem;border-radius:0.5rem;background:${isDark?'rgba(249,115,22,0.12)':'rgba(249,115,22,0.08)'};cursor:pointer;transition:opacity 0.15s" onclick="openStatDetailModal('pipe_vendidosNosotros')" onmouseenter="this.style.opacity='0.72'" onmouseleave="this.style.opacity='1'">
                        <div>
                            <div style="font-weight:600;font-size:0.8rem">Tasa de efectividad total</div>
                            <div style="font-size:0.7rem;color:${textMuted}">${vendidosNosotros} vendidos de ${totalCartera} en cartera</div>
                        </div>
                        <div style="font-size:1.5rem;font-weight:800;color:#f97316">${tasaEfectividad}%</div>
                    </div>
                    <div style="display:flex;justify-content:space-between;align-items:center;padding:0.65rem 0.75rem;border-radius:0.5rem;background:${isDark?'rgba(139,92,246,0.12)':'rgba(139,92,246,0.08)'};cursor:pointer;transition:opacity 0.15s" onclick="openStatDetailModal('pipe_vendidosNosotros')" onmouseenter="this.style.opacity='0.72'" onmouseleave="this.style.opacity='1'">
                        <div>
                            <div style="font-weight:600;font-size:0.8rem">Cierre desde visita/autorización</div>
                            <div style="font-size:0.7rem;color:${textMuted}">De los que llegaron a acceso, ${vendidosNosotros} cerrados</div>
                        </div>
                        <div style="font-size:1.5rem;font-weight:800;color:#8b5cf6">${tasaDesdeVisita}%</div>
                    </div>
                </div>
            </div>
        </div>
    `;
}


// =============================================
// STAT DETAIL MODAL — modal click-through desde métricas y analytics
// =============================================

function registerStat(key, data) {
    if (!window._sdreg) window._sdreg = {};
    window._sdreg[key] = typeof data === 'function' ? data : () => data;
}

function openStatDetailModal(key) {
    if (!window._sdreg || !window._sdreg[key]) return;
    const d = window._sdreg[key]();
    const { title, type, items } = d;
    document.getElementById('sdmTitle').textContent = title;
    document.getElementById('sdmSubtitle').textContent = `${items.length} registro${items.length !== 1 ? 's' : ''}`;
    const listEl    = document.getElementById('sdmList');
    const waSection = document.getElementById('sdmWASection');
    const emptyEl   = document.getElementById('sdmEmpty');
    listEl.dataset.type = type;
    listEl.dataset.key  = key;
    const hasPhones = items.some(it => it.ownerPhone || it.phone);
    const tplType = type === 'ps' ? 'privateSeller' : type === 'client' ? 'client' : null;
    if (hasPhones && tplType && WA_TEMPLATES[tplType]) {
        document.getElementById('sdmWATemplate').innerHTML =
            WA_TEMPLATES[tplType].map(t => `<option value="${t.key}">${t.label}</option>`).join('');
        waSection.classList.remove('hidden');
    } else {
        waSection.classList.add('hidden');
    }
    if (!items.length) {
        listEl.innerHTML = '';
        emptyEl.classList.remove('hidden');
    } else {
        emptyEl.classList.add('hidden');
        listEl.innerHTML = items.map(it => renderSDMItem(it, type)).join('');
    }
    document.getElementById('statDetailModal').style.display = 'block';
}

function renderSDMItem(item, type) {
    const isDark  = document.body.classList.contains('dark');
    const bg      = isDark ? '#1f2937' : '#f8fafc';
    const border  = isDark ? '#374151' : '#e5e7eb';
    let name = '', detail = '', phone = '', badge = '', editFn = '';
    if (type === 'ps') {
        name   = item.ownerName || '(sin nombre)';
        detail = [item.propertyAddress, item.propertyZone].filter(Boolean).join(' · ');
        phone  = item.ownerPhone || '';
        const stMap = {sin_contactar:'Sin contactar',seguimiento:'Seguimiento',activo:'Activo',permiten_visitas:'Permiten visitas',negociando:'Negociando',firmado:'Firmado ✓',vendido:'Vendido'};
        badge  = `<span style="font-size:0.66rem;padding:1px 7px;border-radius:999px;background:rgba(245,158,11,0.15);color:#f59e0b;border:1px solid rgba(245,158,11,0.3)">${stMap[item.status] || item.status || ''}</span>`;
        if (item.lastContact) badge += ` <span style="font-size:0.66rem;color:#94a3b8">Últ.: ${item.lastContact}</span>`;
        editFn = `editPrivateSeller('${item.id}')`;
    } else if (type === 'client') {
        name   = item.name || '(sin nombre)';
        detail = [item.zone, item.priceMax ? `${Number(item.priceMax).toLocaleString('es-ES')}€ máx` : ''].filter(Boolean).join(' · ');
        phone  = item.phone || '';
        badge  = `<span style="font-size:0.66rem;padding:1px 7px;border-radius:999px;background:rgba(59,130,246,0.15);color:#3b82f6;border:1px solid rgba(59,130,246,0.3)">${item.status || ''}</span>`;
        editFn = `editClient('${item.id}')`;
    } else if (type === 'property') {
        name   = item.address || item.propertyAddress || '(sin dirección)';
        detail = [item.propertyZone || item.zone, item.price ? `${Number(item.price).toLocaleString('es-ES')}€` : ''].filter(Boolean).join(' · ');
        phone  = item.sellerPhone || '';
        badge  = `<span style="font-size:0.66rem;padding:1px 7px;border-radius:999px;background:rgba(99,102,241,0.15);color:#6366f1;border:1px solid rgba(99,102,241,0.3)">${item.fecha || ''}</span>`;
        editFn = `editProperty('${item.id}')`;
    } else if (type === 'cartera') {
        name   = item.ownerName || '(sin nombre)';
        detail = [item.propertyZone, item.price ? `${item.price}€` : ''].filter(Boolean).join(' · ');
        phone  = item.ownerPhone || '';
        badge  = `<span style="font-size:0.66rem;padding:1px 7px;border-radius:999px;background:rgba(16,185,129,0.15);color:#10b981;border:1px solid rgba(16,185,129,0.3)">${item.status || ''}</span>`;
        editFn = `editCarteraEntry('${item.id}')`;
    } else if (type === 'collaborator') {
        name   = item.name || item.ownerName || '(sin nombre)';
        detail = [item.zone, item.specialty].filter(Boolean).join(' · ');
        phone  = item.phone || '';
        badge  = `<span style="font-size:0.66rem;padding:1px 7px;border-radius:999px;background:rgba(20,184,166,0.15);color:#14b8a6;border:1px solid rgba(20,184,166,0.3)">Colaborador</span>`;
        editFn = `editCollaborator('${item.id}')`;
    }
    const waBtn = phone ? `<button onclick="event.stopPropagation();sdmOpenWA('${type}','${item.id}')" title="WhatsApp" style="background:#25d366;border:none;border-radius:50%;width:32px;height:32px;display:flex;align-items:center;justify-content:center;cursor:pointer;flex-shrink:0"><svg xmlns='http://www.w3.org/2000/svg' width='16' height='16' viewBox='0 0 24 24' fill='white'><path d='M.057 24l1.687-6.163c-1.041-1.804-1.588-3.849-1.587-5.946.003-6.556 5.338-11.891 11.893-11.891 3.181.001 6.167 1.24 8.413 3.488 2.245 2.248 3.481 5.236 3.48 8.414-.003 6.557-5.338 11.892-11.893 11.892-1.99-.001-3.951-.5-5.688-1.448l-6.305 1.654zm6.597-3.807c1.676.995 3.276 1.591 5.392 1.592 5.448 0 9.886-4.434 9.889-9.885.002-5.462-4.415-9.89-9.881-9.892-5.452 0-9.887 4.434-9.889 9.882-.001 2.225.651 3.891 1.746 5.634l-.999 3.648 3.742-.979zm11.387-5.464c-.074-.124-.272-.198-.57-.347-.297-.149-1.758-.868-2.031-.967-.272-.099-.47-.149-.669.149-.198.297-.768.967-.941 1.165-.173.198-.347.223-.644.074-.297-.149-1.255-.462-2.39-1.475-.883-.788-1.48-1.761-1.653-2.059-.173-.297-.018-.458.13-.606.134-.133.297-.347.446-.521.151-.172.2-.296.3-.495.099-.198.05-.372-.025-.521-.075-.148-.669-1.611-.916-2.206-.242-.579-.487-.501-.669-.51l-.57-.01c-.198 0-.52.074-.792.372s-1.04 1.016-1.04 2.479 1.065 2.876 1.213 3.074c.149.198 2.095 3.2 5.076 4.487.709.306 1.263.489 1.694.626.712.226 1.36.194 1.872.118.571-.085 1.758-.719 2.006-1.413.248-.695.248-1.29.173-1.414z'/></svg></button>` : '';
    return `<div style="background:${bg};border:1px solid ${border};border-radius:0.65rem;padding:0.75rem 1rem;display:flex;align-items:center;gap:0.75rem;cursor:pointer;transition:box-shadow 0.15s" onmouseenter="this.style.boxShadow='0 2px 10px rgba(0,0,0,0.12)'" onmouseleave="this.style.boxShadow=''" onclick="${editFn};closeModal('statDetailModal')"><div style="flex:1;min-width:0"><div style="font-weight:600;font-size:0.85rem;white-space:nowrap;overflow:hidden;text-overflow:ellipsis">${name}</div><div style="font-size:0.72rem;color:#94a3b8;margin-top:0.15rem;white-space:nowrap;overflow:hidden;text-overflow:ellipsis">${detail || '—'}</div><div style="margin-top:0.3rem;display:flex;gap:0.4rem;flex-wrap:wrap;align-items:center">${badge}</div></div>${phone ? `<span style="font-size:0.72rem;color:#94a3b8;white-space:nowrap;flex-shrink:0">${phone}</span>` : ''}<div onclick="event.stopPropagation()">${waBtn}</div></div>`;
}

function sdmOpenWA(type, id) {
    const tplType = type === 'ps' ? 'privateSeller' : type === 'client' ? 'client' : null;
    if (tplType) {
        openWhatsAppModal(tplType, id);
    } else {
        const entry = type === 'cartera' ? cartera.find(c => c.id === id) : null;
        if (entry && entry.ownerPhone) {
            const ph = entry.ownerPhone.replace(/\s+/g, '').replace(/^\+/, '');
            window.open(`https://wa.me/${ph.startsWith('34') ? ph : '34' + ph}`, '_blank');
        }
    }
}

function sdmSendAll() {
    const listEl = document.getElementById('sdmList');
    const type   = listEl.dataset.type;
    const key    = listEl.dataset.key;
    const tplKey = document.getElementById('sdmWATemplate').value;
    const reg    = window._sdreg && window._sdreg[key];
    if (!reg) return;
    const { items } = reg();
    const tplType = type === 'ps' ? 'privateSeller' : 'client';
    const tpl = (WA_TEMPLATES[tplType] || []).find(t => t.key === tplKey);
    if (!tpl) return;
    const targets = items.filter(it => it.ownerPhone || it.phone);
    if (!targets.length) { alert('Ningún contacto tiene teléfono registrado.'); return; }
    if (!confirm(`Se abrirán ${targets.length} conversaciones de WhatsApp una a una. ¿Continuar?`)) return;
    targets.forEach((item, i) => {
        const ph = (item.ownerPhone || item.phone || '').replace(/\s+/g, '').replace(/^\+/, '');
        if (!ph) return;
        const intl = ph.startsWith('34') ? ph : '34' + ph;
        const msg  = _sdmFillTemplate(tpl.text, item, type);
        setTimeout(() => window.open(`https://wa.me/${intl}?text=${encodeURIComponent(msg)}`, '_blank'), i * 900);
    });
}

function _sdmFillTemplate(text, item, type) {
    const name  = item.ownerName || item.name || '';
    const zone  = item.propertyZone || item.zone || '';
    const addr  = item.propertyAddress || item.address || '';
    const price = item.askingPrice || item.price || item.priceMax || '';
    return text
        .replace(/\{\{nombre\}\}/g,     name)
        .replace(/\{\{agente\}\}/g,     AGENT_INFO.name)
        .replace(/\{\{empresa\}\}/g,    AGENT_INFO.companyName)
        .replace(/\{\{zona\}\}/g,       zone)
        .replace(/\{\{dir_prop\}\}/g,   addr)
        .replace(/\{\{precio_prop\}\}/g, String(price))
        .replace(/\{\{precio_max\}\}/g,  String(price));
}


function renderAnalytics() {
    const today = new Date(); today.setHours(0,0,0,0);
    const thisMonth = today.getMonth();
    const thisYear  = today.getFullYear();
    const prevMonth = thisMonth === 0 ? 11 : thisMonth - 1;
    const prevYear  = thisMonth === 0 ? thisYear - 1 : thisYear;

    function inMonth(dateStr, m, y) {
        if (!dateStr) return false;
        const d = new Date(dateStr);
        return d.getMonth() === m && d.getFullYear() === y;
    }

    // --- BLOQUE 1: Alertas ---
    const PS_INACTIVE_DAYS = 7;
    const CLIENT_INACTIVE_DAYS = 30;
    const PROP_OLD_DAYS = 60;

    const psInactive = privateSellers.filter(ps => {
        const diff = _daysDiff(ps.lastContact);
        return diff === null || diff >= PS_INACTIVE_DAYS;
    });
    const clientsInactive = clients.filter(c => {
        const diff = _daysDiff(c.fecha);
        return (c.status === 'activo' || c.status === 'seguimiento') && (diff === null || diff >= CLIENT_INACTIVE_DAYS);
    });
    const propsOld = properties.filter(p => {
        const diff = _daysDiff(p.fecha);
        return diff === null || diff >= PROP_OLD_DAYS;
    });
    const clientsHipoNoMatch = clients.filter(c =>
        c.mortgageApproved === 'si' && (c.status === 'activo' || c.status === 'seguimiento') &&
        !properties.some(p => isMatch(c, p))
    );
    const psNeverScheduled = privateSellers.filter(ps => !ps.nextContact && ps.status !== 'no_activo');

    // Register stat arrays for detail modal
    registerStat('anal_psInactive',         { title: '🔴 Particulares sin contacto (+7d)',               type: 'ps',       items: psInactive });
    registerStat('anal_clientsInactive',    { title: '🟡 Compradores sin actividad (+30d)',              type: 'client',   items: clientsInactive });
    registerStat('anal_propsOld',           { title: '⚫ Propiedades sin match (+60d)',                  type: 'property', items: propsOld });
    registerStat('anal_clientsHipoNoMatch', { title: '🔵 Compradores con hipoteca sin propiedad',        type: 'client',   items: clientsHipoNoMatch });
    registerStat('anal_psNeverScheduled',   { title: '🟠 Particulares sin próxima cita agendada',        type: 'ps',       items: psNeverScheduled });

    const alertDefs = [
        { count: psInactive.length,         color: 'red',    icon: '🔴', key: 'anal_psInactive',         label: 'particulares sin contacto', sub: `+${PS_INACTIVE_DAYS} días sin actividad`,     items: psInactive.slice(0,3).map(p => p.ownerName).join(', ') },
        { count: clientsInactive.length,    color: 'orange', icon: '🟡', key: 'anal_clientsInactive',    label: 'compradores sin actividad', sub: `+${CLIENT_INACTIVE_DAYS} días sin interacción`, items: clientsInactive.slice(0,3).map(c => c.name).join(', ') },
        { count: propsOld.length,           color: 'gray',   icon: '⚫', key: 'anal_propsOld',           label: 'propiedades sin match',     sub: `+${PROP_OLD_DAYS} días en cartera`,            items: propsOld.slice(0,3).map(p => p.address).join(', ') },
        { count: clientsHipoNoMatch.length, color: 'blue',   icon: '🔵', key: 'anal_clientsHipoNoMatch', label: 'compradores con hipo. aprobada sin propiedad', sub: 'hipoteca lista, sin match aún', items: clientsHipoNoMatch.slice(0,3).map(c => c.name).join(', ') },
        { count: psNeverScheduled.length,   color: 'yellow', icon: '🟠', key: 'anal_psNeverScheduled',   label: 'particulares sin próximo contacto', sub: 'nunca se agendó seguimiento', items: psNeverScheduled.slice(0,3).map(p => p.ownerName).join(', ') },
    ];

    const colorMap = {
        red:    { card: 'border-red-500',    num: 'text-red-500',    bg: 'bg-red-50 dark:bg-red-900/20' },
        orange: { card: 'border-orange-400', num: 'text-orange-400', bg: 'bg-orange-50 dark:bg-orange-900/20' },
        gray:   { card: 'border-gray-400',   num: 'text-gray-500',   bg: 'bg-gray-50 dark:bg-gray-700/30' },
        blue:   { card: 'border-blue-500',   num: 'text-blue-500',   bg: 'bg-blue-50 dark:bg-blue-900/20' },
        yellow: { card: 'border-yellow-500', num: 'text-yellow-500', bg: 'bg-yellow-50 dark:bg-yellow-900/20' },
    };

    document.getElementById('analytics-alerts').innerHTML = alertDefs.map(a => {
        const c = colorMap[a.color];
        const urgency   = a.count === 0 ? 'opacity-50' : '';
        const clickable = a.count > 0 ? 'cursor-pointer hover:shadow-lg transition-shadow' : '';
        const onclick   = a.count > 0 ? `onclick="openStatDetailModal('${a.key}')"` : '';
        return `<div class="bg-white dark:bg-gray-800 rounded-xl shadow p-5 border-l-4 ${c.card} ${urgency} ${clickable}" ${onclick}>
            <div class="flex items-start justify-between">
                <div>
                    <div class="text-3xl font-bold ${c.num}">${a.count}</div>
                    <div class="text-sm font-medium text-gray-700 dark:text-gray-200 mt-1">${a.icon} ${a.label}</div>
                    <div class="text-xs text-gray-400 mt-0.5">${a.sub}</div>
                </div>
                ${a.count > 0 ? `<span class="px-2 py-0.5 rounded-full text-xs font-bold ${c.bg} ${c.num}">!</span>` : '<span class="text-green-500 text-lg">✓</span>'}
            </div>
            ${a.count > 0 && a.items ? `<div class="mt-3 text-xs text-gray-500 border-t dark:border-gray-700 pt-2 truncate">${a.items}${a.count > 3 ? ` y ${a.count-3} más...` : ''}</div>` : ''}
        </div>`;
    }).join('');

    // --- BLOQUE 2: KPIs ---
    const propsThisMonth = properties.filter(p => inMonth(p.fecha, thisMonth, thisYear)).length;
    const propsPrevMonth = properties.filter(p => inMonth(p.fecha, prevMonth, prevYear)).length;
    const propTrend = propsPrevMonth === 0 ? null : Math.round(((propsThisMonth - propsPrevMonth) / propsPrevMonth) * 100);

    const cActive   = clients.filter(c => c.status === 'activo').length;
    const cSeguim   = clients.filter(c => c.status === 'seguimiento').length;
    const cClosed   = clients.filter(c => c.status === 'cerrado' || c.status === 'firmado').length;
    const cTotal    = clients.length;

    const psContacted = privateSellers.filter(ps => {
        const diff = _daysDiff(ps.lastContact);
        return diff !== null && diff <= 7;
    }).length;

    const psFirmed = privateSellers.filter(ps => ps.status === 'firmado' || ps.status === 'vendido').length;
    const convRate = privateSellers.length > 0 ? Math.round((psFirmed / privateSellers.length) * 100) : 0;

    // Register KPI stat groups
    registerStat('anal_propsThisMonth',  { title: '🏠 Propiedades captadas este mes',           type: 'property', items: properties.filter(p => inMonth(p.fecha, thisMonth, thisYear)) });
    registerStat('anal_clientsActive',   { title: '👤 Compradores activos',                      type: 'client',   items: clients.filter(c => c.status === 'activo') });
    registerStat('anal_psContacted7d',   { title: '📞 Particulares contactados (últimos 7 días)',type: 'ps',       items: privateSellers.filter(ps => { const d = _daysDiff(ps.lastContact); return d !== null && d <= 7; }) });
    registerStat('anal_psFirmed',        { title: '🎯 Particulares firmados / vendidos',         type: 'ps',       items: privateSellers.filter(ps => ps.status === 'firmado' || ps.status === 'vendido') });
    registerStat('anal_allClients',      { title: '📋 Todos los compradores',                    type: 'client',   items: clients });
    registerStat('anal_allProperties',   { title: '💰 Todas las propiedades',                    type: 'property', items: properties });
    registerStat('anal_allCollaborators',{ title: '🤝 Todos los colaboradores',                  type: 'collaborator', items: collaborators });

    const kpiDefs = [
        { label: 'Propiedades este mes',   value: propsThisMonth, sub: propTrend !== null ? (propTrend >= 0 ? `▲ ${propTrend}% vs mes ant.` : `▼ ${Math.abs(propTrend)}% vs mes ant.`) : `Mes ant.: ${propsPrevMonth}`, color: propTrend >= 0 ? 'text-green-500' : 'text-red-500', icon: '🏠', key: 'anal_propsThisMonth' },
        { label: 'Compradores activos',    value: cActive,        sub: `${cSeguim} en seguimiento · ${cClosed} cerrados`, color: 'text-blue-500',   icon: '👤', key: 'anal_clientsActive' },
        { label: 'Part. contactados (7d)', value: psContacted,    sub: `de ${privateSellers.length} totales`,              color: 'text-purple-500', icon: '📞', key: 'anal_psContacted7d' },
        { label: 'Tasa conversión',        value: convRate + '%', sub: `${psFirmed} firmados de ${privateSellers.length}`, color: 'text-green-500',  icon: '🎯', key: 'anal_psFirmed' },
        { label: 'Total compradores',      value: cTotal,         sub: `Alta: ${clients.filter(c=>inMonth(c.fecha,thisMonth,thisYear)).length} este mes`, color: 'text-indigo-500', icon: '📋', key: 'anal_allClients' },
        { label: 'Propiedades en cartera', value: properties.length, sub: `Valor total: ${(properties.reduce((s,p)=>s+(p.price||0),0)/1000000).toFixed(1)}M €`, color: 'text-yellow-500', icon: '💰', key: 'anal_allProperties' },
        { label: 'Sin match activo',       value: propsOld.length,   sub: `+${PROP_OLD_DAYS} días sin comprador`, color: 'text-red-400', icon: '⚠️', key: 'anal_propsOld' },
        { label: 'Colabo. registrados',    value: collaborators.length, sub: 'Total en base de datos', color: 'text-teal-500', icon: '🤝', key: 'anal_allCollaborators' },
    ];

    document.getElementById('analytics-kpis').innerHTML = kpiDefs.map(k => `
        <div class="bg-white dark:bg-gray-800 rounded-xl shadow p-4${k.key ? ' cursor-pointer hover:shadow-lg transition-shadow' : ''}"${k.key ? ` onclick="openStatDetailModal('${k.key}')"` : ''}>
            <div class="text-2xl mb-1">${k.icon}</div>
            <div class="text-2xl font-bold ${k.color}">${k.value}</div>
            <div class="text-xs font-medium text-gray-600 dark:text-gray-300 mt-1">${k.label}</div>
            <div class="text-xs text-gray-400 mt-0.5">${k.sub}</div>
        </div>`).join('');

    // --- BLOQUE 3: Mapa de zonas ---
    const demandZones = {};
    clients.filter(c => c.status === 'activo' || c.status === 'seguimiento').forEach(c => {
        if (!c.zone) return;
        c.zone.split(/,|\/|y |;/).map(z => z.trim().toLowerCase()).filter(Boolean).forEach(z => {
            demandZones[z] = (demandZones[z] || 0) + 1;
        });
    });

    const supplyZones = {};
    properties.forEach(p => {
        const z = (p.propertyZone || p.zone || '').trim().toLowerCase();
        if (z) supplyZones[z] = (supplyZones[z] || 0) + 1;
    });

    const allZones = [...new Set([...Object.keys(demandZones), ...Object.keys(supplyZones)])];
    allZones.sort((a,b) => ((demandZones[b]||0) + (supplyZones[b]||0)) - ((demandZones[a]||0) + (supplyZones[a]||0)));

    const zoneRows = allZones.slice(0, 15).map(zone => {
        const dem = demandZones[zone] || 0;
        const sup = supplyZones[zone] || 0;
        const maxBar = Math.max(...allZones.slice(0,15).map(z => Math.max(demandZones[z]||0, supplyZones[z]||0)), 1);
        const demW = Math.round((dem / maxBar) * 100);
        const supW = Math.round((sup / maxBar) * 100);
        let signal = '';
        if (dem > 0 && sup === 0) signal = '<span class="text-xs text-orange-500 font-bold ml-2">↑ Alta demanda</span>';
        else if (sup > 0 && dem === 0) signal = '<span class="text-xs text-blue-500 font-bold ml-2">↓ Sin demanda</span>';
        else if (dem > sup * 1.5) signal = '<span class="text-xs text-green-500 font-bold ml-2">🔥 Captar aquí</span>';
        return `<tr class="hover:bg-gray-50 dark:hover:bg-gray-750 border-b dark:border-gray-700">
            <td class="px-4 py-2 text-sm capitalize font-medium w-48">${zone}${signal}</td>
            <td class="px-4 py-2 w-32">
                <div class="flex items-center gap-2">
                    <div class="flex-1 bg-gray-100 dark:bg-gray-700 rounded h-3">
                        <div class="h-3 rounded bg-blue-500" style="width:${demW}%"></div>
                    </div>
                    <span class="text-xs font-bold text-blue-500 w-5">${dem}</span>
                </div>
            </td>
            <td class="px-4 py-2 w-32">
                <div class="flex items-center gap-2">
                    <div class="flex-1 bg-gray-100 dark:bg-gray-700 rounded h-3">
                        <div class="h-3 rounded bg-green-500" style="width:${supW}%"></div>
                    </div>
                    <span class="text-xs font-bold text-green-500 w-5">${sup}</span>
                </div>
            </td>
        </tr>`;
    }).join('');

    document.getElementById('analytics-zones').innerHTML = `
        <table class="w-full text-left">
            <thead class="bg-gray-50 dark:bg-gray-750 border-b dark:border-gray-700">
                <tr>
                    <th class="px-4 py-3 text-xs font-semibold text-gray-500 uppercase">Zona</th>
                    <th class="px-4 py-3 text-xs font-semibold text-blue-500 uppercase">🔵 Demanda (compradores)</th>
                    <th class="px-4 py-3 text-xs font-semibold text-green-600 uppercase">🟢 Oferta (propiedades)</th>
                </tr>
            </thead>
            <tbody>${zoneRows || '<tr><td colspan="3" class="p-4 text-sm text-gray-400">Sin datos de zonas suficientes.</td></tr>'}</tbody>
        </table>`;
}

// --- PIPELINE KANBAN DE PARTICULARES ---

const KANBAN_COLS = [
    { key: 'sin_contactar',   label: 'Sin contactar',    color: '#6b7280', bg: '#f3f4f6', border: '#d1d5db' },
    { key: 'seguimiento',     label: 'Contactado',       color: '#2563eb', bg: '#eff6ff', border: '#bfdbfe' },
    { key: 'activo',          label: 'Interesado',       color: '#d97706', bg: '#fffbeb', border: '#fde68a' },
    { key: 'permiten_visitas',label: 'Permiten visitas', color: '#0f766e', bg: '#f0fdfa', border: '#99f6e4' },
    { key: 'negociando',      label: 'Negociando',       color: '#ea580c', bg: '#fff7ed', border: '#fed7aa' },
    { key: 'firmado',         label: 'Firmado ✓',        color: '#16a34a', bg: '#f0fdf4', border: '#bbf7d0' },
    { key: 'vendido',         label: 'Vendido ✅',       color: '#1e40af', bg: '#eff6ff', border: '#93c5fd' },
];

function renderKanban() {
    const board = document.getElementById('kanban-board');
    if (!board) return;

    const today = new Date(); today.setHours(0,0,0,0);

    // Agrupa los particulares por su columna Kanban
    const colMap = {};
    KANBAN_COLS.forEach(col => colMap[col.key] = []);

    privateSellers.forEach(ps => {
        if (ps.status === 'no_activo' || ps.status === 'descartado' || ps.status === 'no_disponible') return;
        let col = ps.status;
        if (col === 'disponible' || col === 'publicado') col = 'activo';
        if (col === 'no_contactado' || !colMap[col]) col = 'sin_contactar';
        colMap[col].push(ps);
    });

    // --- Barra resumen económico ---
    const activeKeys = ['activo', 'permiten_visitas', 'negociando', 'firmado', 'vendido'];
    const activeCards = activeKeys.flatMap(k => colMap[k] || []);
    const totalOps    = activeCards.length;
    const totalValue  = activeCards.reduce((sum, ps) => {
        const p = parseFloat(ps.askingPrice || ps.propertySqMeters * 2000 || 0);
        return sum + p;
    }, 0);
    const negCards    = colMap['negociando'] || [];
    const negValue    = negCards.reduce((sum, ps) => sum + parseFloat(ps.askingPrice || 0), 0);
    const summaryBar  = document.getElementById('kanban-summary-bar');
    if (summaryBar) {
        const fmtK = v => v >= 1000000
            ? (v/1000000).toFixed(2).replace('.',',') + 'M€'
            : v >= 1000 ? Math.round(v/1000) + 'K€' : v + '€';
        summaryBar.innerHTML = `
            <span style="display:inline-flex;align-items:center;gap:5px;background:#f0fdf4;border:1px solid #bbf7d0;color:#15803d;padding:4px 12px;border-radius:999px;font-size:12px;font-weight:700;">
                📊 ${totalOps} operaciones activas
            </span>
            ${totalValue > 0 ? `<span style="display:inline-flex;align-items:center;gap:5px;background:#eff6ff;border:1px solid #bfdbfe;color:#1d4ed8;padding:4px 12px;border-radius:999px;font-size:12px;font-weight:700;">
                💰 Valor estimado: ${fmtK(totalValue)}
            </span>` : ''}
            ${negCards.length > 0 ? `<span style="display:inline-flex;align-items:center;gap:5px;background:#fff7ed;border:1px solid #fed7aa;color:#c2410c;padding:4px 12px;border-radius:999px;font-size:12px;font-weight:700;">
                🔥 Negociando: ${negCards.length}${negValue > 0 ? ' · ' + fmtK(negValue) : ''}
            </span>` : ''}
        `;
    }

    board.innerHTML = KANBAN_COLS.map(col => {
        const cards = colMap[col.key] || [];
        // Suma de precios de esa columna
        const colTotal = cards.reduce((s, ps) => s + parseFloat(ps.askingPrice || 0), 0);
        const colTotalBadge = colTotal > 0
            ? `<span style="font-size:10px;font-weight:600;color:${col.color};opacity:.8;">${colTotal >= 1000000 ? (colTotal/1000000).toFixed(2).replace('.',',')+'M€' : colTotal >= 1000 ? Math.round(colTotal/1000)+'K€' : colTotal+'€'}</span>`
            : '';

        const cardsHtml = cards.length === 0
            ? `<div style="padding:12px 8px;text-align:center;color:#9ca3af;font-size:12px;">Sin registros</div>`
            : cards.map(ps => {
                const lastContactDate = ps.lastContact ? new Date(ps.lastContact) : null;
                const daysSince = lastContactDate ? Math.floor((today - lastContactDate) / 86400000) : null;
                let inactivityBadge = '';
                if (daysSince === null) {
                    inactivityBadge = `<span style="background:#fee2e2;color:#dc2626;padding:2px 6px;border-radius:999px;font-size:10px;font-weight:600;">Sin contacto registrado</span>`;
                } else if (daysSince >= 14) {
                    inactivityBadge = `<span style="background:#fee2e2;color:#dc2626;padding:2px 6px;border-radius:999px;font-size:10px;font-weight:600;">⚠ ${daysSince}d sin contacto</span>`;
                } else if (daysSince >= 7) {
                    inactivityBadge = `<span style="background:#fef3c7;color:#b45309;padding:2px 6px;border-radius:999px;font-size:10px;font-weight:600;">${daysSince}d sin contacto</span>`;
                } else {
                    inactivityBadge = `<span style="background:#dcfce7;color:#15803d;padding:2px 6px;border-radius:999px;font-size:10px;font-weight:600;">Contactado hace ${daysSince}d</span>`;
                }

                const priceBadge = ps.askingPrice
                    ? `<div style="font-size:12px;font-weight:700;color:#1d4ed8;margin-bottom:4px;">💰 ${parseFloat(ps.askingPrice).toLocaleString('es-ES')}€</div>`
                    : '';

                const colIndex = KANBAN_COLS.findIndex(c => c.key === col.key);
                const prevCol = colIndex > 0 ? KANBAN_COLS[colIndex - 1] : null;
                const nextCol = colIndex < KANBAN_COLS.length - 1 ? KANBAN_COLS[colIndex + 1] : null;
                const prevBtn = prevCol ? `<button onclick="moveKanbanCard('${ps.id}','${prevCol.key}')" title="Mover a ${prevCol.label}" style="padding:3px 7px;font-size:11px;border-radius:5px;border:1px solid #d1d5db;background:#fff;cursor:pointer;color:#374151;">◀</button>` : '';
                const nextBtn = nextCol ? `<button onclick="moveKanbanCard('${ps.id}','${nextCol.key}')" title="Mover a ${nextCol.label}" style="padding:3px 7px;font-size:11px;border-radius:5px;border:1px solid #d1d5db;background:#fff;cursor:pointer;color:#374151;">▶</button>` : '';
                const waLink = ps.ownerPhone ? `<button onclick="openWhatsAppModal('privateSeller','${ps.id}')" style="padding:3px 8px;font-size:11px;border-radius:5px;border:1px solid #22c55e;background:#dcfce7;color:#15803d;cursor:pointer;">WhatsApp</button>` : '';
                const contactBtn = `<button onclick="quickMarkContacted('${ps.id}')" style="padding:3px 8px;font-size:11px;border-radius:5px;border:1px solid #6366f1;background:#eef2ff;color:#4338ca;cursor:pointer;">✓ Contactado hoy</button>`;
                const editBtn = `<button onclick="editPrivateSeller('${ps.id}')" title="Ver ficha" style="padding:3px 7px;font-size:11px;border-radius:5px;border:1px solid #d1d5db;background:#f9fafb;cursor:pointer;color:#374151;">✏</button>`;

                return `<div style="background:#fff;border:1px solid #e5e7eb;border-radius:10px;padding:12px;margin-bottom:8px;box-shadow:0 1px 3px rgba(0,0,0,.07);">
                    <div style="font-weight:600;font-size:13px;color:#1f2937;margin-bottom:2px;">${ps.ownerName || 'Sin nombre'}</div>
                    <div style="font-size:11px;color:#6b7280;margin-bottom:4px;">${ps.propertyAddress || ps.propertyZone || '—'}</div>
                    ${priceBadge}
                    <div style="margin-bottom:8px;">${inactivityBadge}</div>
                    <div style="display:flex;flex-wrap:wrap;gap:4px;align-items:center;">
                        ${prevBtn}${nextBtn}${editBtn}${waLink}${contactBtn}
                    </div>
                </div>`;
            }).join('');

        return `<div style="flex:0 0 220px;background:${col.bg};border:1.5px solid ${col.border};border-radius:14px;padding:12px;display:flex;flex-direction:column;">
            <div style="font-weight:700;font-size:13px;color:${col.color};margin-bottom:2px;display:flex;justify-content:space-between;align-items:center;">
                <span>${col.label}</span>
                <span style="background:${col.border};color:${col.color};border-radius:999px;padding:1px 8px;font-size:11px;font-weight:700;">${cards.length}</span>
            </div>
            <div style="margin-bottom:8px;min-height:14px;">${colTotalBadge}</div>
            <div style="flex:1;overflow-y:auto;max-height:600px;">${cardsHtml}</div>
        </div>`;
    }).join('');
}

async function moveKanbanCard(psId, newStatus) {
    const ps = privateSellers.find(p => p.id === psId);
    if (!ps) return;
    const prevStatus = ps.status;
    ps.status = newStatus;
    if (['seguimiento', 'activo', 'permiten_visitas', 'negociando', 'firmado', 'vendido'].includes(newStatus)) {
        if (!ps.lastContact) ps.lastContact = new Date().toISOString().split('T')[0];
    }
    // Auto-log del cambio de etapa en comentarios
    if (prevStatus !== newStatus) {
        const stageLabel = KANBAN_COLS.find(c => c.key === newStatus)?.label || newStatus;
        const prevLabel  = KANBAN_COLS.find(c => c.key === prevStatus)?.label  || prevStatus;
        const dateStr = new Date().toLocaleDateString('es-ES', { day:'2-digit', month:'2-digit', year:'numeric' });
        const logLine = `[${dateStr}] 📋 Etapa: ${prevLabel} → ${stageLabel}`;
        ps.comments = ps.comments ? `${logLine}\n${ps.comments}` : logLine;
    }
    await upsertPrivateSellerInDB(ps);
    await loadPrivateSellersFromDB();
    renderKanban();
}

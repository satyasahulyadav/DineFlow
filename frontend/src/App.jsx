import { useEffect, useMemo, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import api from './api.jsx';
import './App.css';

const formatPrice = value =>
    new Intl.NumberFormat('en-IN', {
        style: 'currency',
        currency: 'INR'
    }).format(Number(value) || 0);

const maxQuantityPerItem = 5;

const errorMessage = (error, fallback) =>
    error.response?.data?.message || error.message || fallback;

const getCategoryName = category =>
    typeof category === 'string' ? category : category?.name;

const getFoodTypeName = item =>
    typeof item.foodType === 'string' ? item.foodType.trim() : '';

const getFoodSubcategoryName = item =>
    typeof item.foodSubcategory === 'string' ? item.foodSubcategory.trim() : '';

const getOrderStatusLabel = status =>
    status === 'pending_confirmation' ? 'Awaiting confirmation' : status;

const getRoleLabel = role => ({
    admin: 'Platform Admin',
    restaurant_owner: 'Restaurant Owner',
    customer: 'Customer'
}[role] || 'Account');

const getStatusPillClass = status => ({
    pending: 'status-pill status-pending',
    pending_confirmation: 'status-pill status-pending',
    placed: 'status-pill status-placed',
    delivered: 'status-pill status-delivered',
    confirmed: 'status-pill status-confirmed',
    cancelled: 'status-pill status-cancelled',
    completed: 'status-pill status-completed'
}[status] || 'status-pill');

const menuCategoryOptions = [
    { id: 'all', label: 'All' },
    { id: 'veg', label: 'Veg' },
    { id: 'non-veg', label: 'Non-Veg' },
    { id: 'veg-snacks', label: 'Veg Snacks' },
    { id: 'starters', label: 'Starters' },
    { id: 'soups', label: 'Soups' },
    { id: 'rice-biryani', label: 'Rice & Biryani' },
    { id: 'south-indian', label: 'South Indian' },
    { id: 'pizza-burgers', label: 'Pizza & Burgers' },
    { id: 'noodles-pasta', label: 'Noodles & Pasta' },
    { id: 'breads', label: 'Breads' },
    { id: 'main-course', label: 'Main Course' },
    { id: 'desserts', label: 'Desserts & Confectionery' },
    { id: 'beverages', label: 'Beverages' }
];

function getFoodProfile(item) {
    const name = typeof item.name === 'string' ? item.name.toLowerCase() : '';
    const details = `${name} ${item.description || ''}`.toLowerCase();
    const explicitType = getFoodTypeName(item).toLowerCase().replace(/[^a-z]/g, '');
    const isNonVeg = explicitType
        ? explicitType.includes('nonveg')
        : /\b(chicken|mutton|lamb|fish|prawns?|shrimp|crab|seafood|egg|keema|pork|beef|duck)\b/i.test(details);
    const categoryText = [
        getFoodSubcategoryName(item),
        getCategoryName(item.category)
    ].filter(Boolean).join(' ').toLowerCase();
    const matchText = `${categoryText} ${details}`;

    if (/\bsoup\b/.test(matchText)) {
        return { diet: isNonVeg ? 'Non-Veg' : 'Veg', categoryId: 'soups', category: 'Soups' };
    }
    if (/\b(cake|dessert|confection(?:ery|ary|aries)|ice cream|gulab jamun|brownie|kulfi|falooda|kunafa|tukda|cheesecake)\b/.test(matchText)) {
        return { diet: isNonVeg ? 'Non-Veg' : 'Veg', categoryId: 'desserts', category: 'Desserts & Confectionery' };
    }
    if (/\b(coffee|milkshake|juice|soda|mastani|drink|beverage)\b/.test(matchText)) {
        return { diet: isNonVeg ? 'Non-Veg' : 'Veg', categoryId: 'beverages', category: 'Beverages' };
    }
    if (/\b(pizza|burger)\b/.test(matchText)) {
        return { diet: isNonVeg ? 'Non-Veg' : 'Veg', categoryId: 'pizza-burgers', category: 'Pizza & Burgers' };
    }
    if (/\b(noodles?|pasta)\b/.test(matchText)) {
        return { diet: isNonVeg ? 'Non-Veg' : 'Veg', categoryId: 'noodles-pasta', category: 'Noodles & Pasta' };
    }
    if (/\b(biryani|pulao|fried rice|rice)\b/.test(matchText)) {
        return { diet: isNonVeg ? 'Non-Veg' : 'Veg', categoryId: 'rice-biryani', category: 'Rice & Biryani' };
    }
    if (/\b(dosa|idli|pesarattu|sangati)\b/.test(matchText)) {
        return { diet: isNonVeg ? 'Non-Veg' : 'Veg', categoryId: 'south-indian', category: 'South Indian' };
    }
    if (/\b(starters?|tikka|tandoori|65|manchurian|lollipop|fry|momos?)\b/.test(matchText)) {
        return { diet: isNonVeg ? 'Non-Veg' : 'Veg', categoryId: 'starters', category: 'Starters' };
    }
    if (/\b(snacks?|fries|samosa|sandwich|wrap)\b/.test(matchText)) {
        return { diet: isNonVeg ? 'Non-Veg' : 'Veg', categoryId: 'snacks', category: 'Snacks' };
    }
    if (/\b(naan|roti|paratha|bread)\b/.test(matchText)) {
        return { diet: isNonVeg ? 'Non-Veg' : 'Veg', categoryId: 'breads', category: 'Breads' };
    }

    return { diet: isNonVeg ? 'Non-Veg' : 'Veg', categoryId: 'main-course', category: 'Main Course' };
}

function matchesMenuCategory(item, categoryId) {
    const profile = getFoodProfile(item);
    if (categoryId === 'all') return true;
    const itemCategoryId = typeof item.category === 'object'
        ? String(item.category?._id || '')
        : String(item.category || '');
    if (itemCategoryId && itemCategoryId === categoryId) return true;
    if (categoryId === 'veg') return profile.diet === 'Veg';
    if (categoryId === 'non-veg') return profile.diet === 'Non-Veg';
    if (categoryId === 'veg-snacks') return profile.diet === 'Veg' && profile.categoryId === 'snacks';
    return profile.categoryId === categoryId;
}

const correctedMenuImages = new Map([
    ['masala dosa', 'https://images.unsplash.com/photo-1668236543090-82eba5ee5976'],
    ['chicken 65', 'https://images.unsplash.com/photo-1599487488170-d11ec9c172f0'],
    ['chicken lollipop', 'https://images.unsplash.com/photo-1599487488170-d11ec9c172f0'],
    ['paneer 65', 'https://images.unsplash.com/photo-1567188040759-fb8a883dc6d8'],
    ['butter naan', 'https://images.unsplash.com/photo-1626074353765-517a681e40be'],
    ['plain naan', 'https://images.unsplash.com/photo-1626074353765-517a681e40be'],
    ['garlic naan', 'https://images.unsplash.com/photo-1613292443284-8d9d07b5b7e3'],
    ['tandoori roti', 'https://images.unsplash.com/photo-1626500155537-93690c24099e'],
    ['plain dosa', 'https://images.unsplash.com/photo-1668236543090-82eba5ee5976'],
    ['pesarattu', 'https://images.unsplash.com/photo-1668236543090-82eba5ee5976'],
    ['paneer biryani', 'https://images.unsplash.com/photo-1512058564366-18510be2db19'],
    ['cheese burger', 'https://images.unsplash.com/photo-1520072959219-c595dc870360'],
    ['royal shahi tukda', 'https://images.unsplash.com/photo-1666190092159-2f8b6a0a1d4c'],
    ['kunafa with pistachio', 'https://images.unsplash.com/photo-1563805042-7684c019e1cb'],
    ['ragi sangati', 'https://images.unsplash.com/photo-1596797038530-2c107229654b'],
    ['prawn biryani', 'https://images.unsplash.com/photo-1563379091339-03246963d96c']
]);

function getMenuImage(item) {
    const correctedImage = correctedMenuImages.get(
        typeof item.name === 'string' ? item.name.trim().toLowerCase() : ''
    );
    return item.imageUrl || correctedImage || item.image;
}

const toLocalDateTime = date => {
    const localDate = new Date(date.getTime() - date.getTimezoneOffset() * 60000);
    return localDate.toISOString().slice(0, 16);
};

function MenuPhoto({ url, name }) {
    const [failed, setFailed] = useState(false);
    const [previewVisible, setPreviewVisible] = useState(false);
    const previewTimer = useRef(null);

    useEffect(() => () => window.clearTimeout(previewTimer.current), []);

    if (!url || failed) {
        return <span aria-hidden="true">🍲</span>;
    }

    function startPreview() {
        window.clearTimeout(previewTimer.current);
        previewTimer.current = window.setTimeout(() => setPreviewVisible(true), 2000);
    }

    function stopPreview() {
        window.clearTimeout(previewTimer.current);
        setPreviewVisible(false);
    }

    return (
        <>
            <span
                className="menu-photo-trigger"
                tabIndex={0}
                aria-label={`${name}. Hover or focus for two seconds to preview.`}
                onMouseEnter={startPreview}
                onMouseLeave={stopPreview}
                onFocus={startPreview}
                onBlur={stopPreview}
            >
                <img src={url} alt={name} onError={() => setFailed(true)} />
            </span>
            {previewVisible && createPortal(
                <div className="image-preview-overlay" aria-hidden="true">
                    <figure className="image-preview-card">
                        <img src={url} alt="" />
                        <figcaption>{name}</figcaption>
                    </figure>
                </div>,
                document.body
            )}
        </>
    );
}

function DineFlowMark({ className = '' }) {
    return (
        <span className={`brand-mark ${className}`} aria-hidden="true">
            <svg viewBox="0 0 48 48" focusable="false">
                <path d="M17 20c1.1-2.2.9-4.1-.1-6.1M24 19c1.1-2.2.9-4.1-.1-6.1M31 20c1.1-2.2.9-4.1-.1-6.1" />
                <path d="M11 25h26l-1.6 4.2A12.2 12.2 0 0 1 24 37a12.2 12.2 0 0 1-11.4-7.8L11 25Z" />
                <path d="M15 25a9 9 0 0 1 18 0" />
            </svg>
        </span>
    );
}

function loadRazorpayCheckout() {
    if (window.Razorpay) return Promise.resolve();

    return new Promise((resolve, reject) => {
        const script = document.createElement('script');
        script.src = 'https://checkout.razorpay.com/v1/checkout.js';
        script.onload = () => window.Razorpay
            ? resolve()
            : reject(new Error('Razorpay Checkout did not initialize.'));
        script.onerror = () => reject(new Error('Could not load Razorpay Checkout.'));
        document.body.appendChild(script);
    });
}

function App() {
    const [token, setToken] = useState(() => localStorage.getItem('dineflow-token'));
    const [darkTheme, setDarkTheme] = useState(() => localStorage.getItem('dineflow-theme') === 'dark');
    const [user, setUser] = useState(null);
    const [checkingSession, setCheckingSession] = useState(
        () => Boolean(localStorage.getItem('dineflow-token'))
    );
    const [activeView, setActiveView] = useState('menu');
    const [restaurants, setRestaurants] = useState([]);
    const [restaurantsLoaded, setRestaurantsLoaded] = useState(false);
    const [selectedRestaurantId, setSelectedRestaurantId] = useState(() =>
        localStorage.getItem('dineflow-restaurant') || ''
    );
    const [restaurantSelectionError, setRestaurantSelectionError] = useState('');
    const [menu, setMenu] = useState([]);
    const [menuLoading, setMenuLoading] = useState(true);
    const [menuError, setMenuError] = useState('');
    const [menuCategory, setMenuCategory] = useState('all');
    const [cart, setCart] = useState({});
    const [cartOpen, setCartOpen] = useState(false);
    const [checkoutOpen, setCheckoutOpen] = useState(false);
    const [deliveryAddress, setDeliveryAddress] = useState('');
    const [addressDialogOpen, setAddressDialogOpen] = useState(false);
    const [addressDraft, setAddressDraft] = useState('');
    const [addressSaving, setAddressSaving] = useState(false);
    const [addressError, setAddressError] = useState('');
    const [paymentMethod, setPaymentMethod] = useState('cash');
    const [paymentLoading, setPaymentLoading] = useState(false);
    const [checkoutError, setCheckoutError] = useState('');
    const [pendingPaymentResponse, setPendingPaymentResponse] = useState(null);
    const [pendingPaymentAddress, setPendingPaymentAddress] = useState('');
    const [orders, setOrders] = useState([]);
    const [profileOrders, setProfileOrders] = useState([]);
    const [profileOrdersLoading, setProfileOrdersLoading] = useState(false);
    const [profileOrdersError, setProfileOrdersError] = useState('');
    const [reservations, setReservations] = useState([]);
    const [invoices, setInvoices] = useState([]);
    const [activeInvoice, setActiveInvoice] = useState(null);
    const [invoicePrintRequested, setInvoicePrintRequested] = useState(false);
    const [customerStatusNotifications, setCustomerStatusNotifications] = useState([]);
    const [paymentRecords, setPaymentRecords] = useState({ orders: [], attempts: [] });
    const [inventoryItems, setInventoryItems] = useState([]);
    const [inventoryDraft, setInventoryDraft] = useState({
        name: '',
        unit: 'kg',
        quantity: '',
        lowStockAt: '0',
        unitCost: '0',
        supplier: ''
    });
    const [editingInventoryId, setEditingInventoryId] = useState('');
    const [inventoryError, setInventoryError] = useState('');
    const [inventorySaving, setInventorySaving] = useState(false);
    const [restaurantProfile, setRestaurantProfile] = useState(null);
    const [restaurantNameDraft, setRestaurantNameDraft] = useState('');
    const [platformUsers, setPlatformUsers] = useState([]);
    const [platformSummary, setPlatformSummary] = useState(null);
    const [platformCategories, setPlatformCategories] = useState([]);
    const [platformCategoryName, setPlatformCategoryName] = useState('');
    const [editingCategoryId, setEditingCategoryId] = useState('');
    const [editingCategoryName, setEditingCategoryName] = useState('');
    const [platformCategoryError, setPlatformCategoryError] = useState('');
    const [platformUserError, setPlatformUserError] = useState('');
    const [menuDraft, setMenuDraft] = useState({
        name: '',
        description: '',
        price: '',
        category: '',
        foodType: '',
        foodSubcategory: '',
        imageUrl: '',
        available: true
    });
    const [editingMenuItemId, setEditingMenuItemId] = useState('');
    const [menuSaving, setMenuSaving] = useState(false);
    const [menuManagementError, setMenuManagementError] = useState('');
    const [reservationTables, setReservationTables] = useState([]);
    const [reservationTablesLoading, setReservationTablesLoading] = useState(false);
    const [reservationTablesError, setReservationTablesError] = useState('');
    const [selectedReservationTableId, setSelectedReservationTableId] = useState('');
    const [inspectedReservationTableId, setInspectedReservationTableId] = useState('');
    const [reservationAvailabilityRefresh, setReservationAvailabilityRefresh] = useState(0);
    const [adminNotifications, setAdminNotifications] = useState([]);
    const [adminPollingError, setAdminPollingError] = useState('');
    const [tables, setTables] = useState([]);
    const [tableForm, setTableForm] = useState({ number: '', seats: '4' });
    const [tableSaving, setTableSaving] = useState(false);
    const [tableError, setTableError] = useState('');
    const [todaySummary, setTodaySummary] = useState(null);
    const [adminDashboardError, setAdminDashboardError] = useState('');
    const [dashboardRefresh, setDashboardRefresh] = useState(0);
    const [pageLoading, setPageLoading] = useState(false);
    const [notice, setNotice] = useState('');
    const [authMode, setAuthMode] = useState(() =>
        new URLSearchParams(window.location.search).has('resetToken') ? 'reset' : ''
    );
    const [resetToken] = useState(() =>
        new URLSearchParams(window.location.search).get('resetToken') || ''
    );
    const [authError, setAuthError] = useState('');
    const [authMessage, setAuthMessage] = useState('');
    const [developmentResetUrl, setDevelopmentResetUrl] = useState('');
    const [authAccountType, setAuthAccountType] = useState('customer');
    const [ownerRestaurantName, setOwnerRestaurantName] = useState('');
    const [accountMenuOpen, setAccountMenuOpen] = useState(false);
    const [accountPanel, setAccountPanel] = useState('');
    const accountMenuRef = useRef(null);
    const adminRequestIdsRef = useRef({ orders: new Set(), reservations: new Set() });
    const adminRequestBaselineReadyRef = useRef(false);
    const customerOrderStatusesRef = useRef({
        customerId: '',
        initialized: false,
        statuses: new Map()
    });
    const [authForm, setAuthForm] = useState({
        name: '',
        email: '',
        password: '',
        confirmPassword: ''
    });
    const [reservationForm, setReservationForm] = useState({
        date: toLocalDateTime(new Date(Date.now() + 60 * 60 * 1000)),
        partySize: '2',
        durationHours: '2',
        notes: ''
    });

    useEffect(() => {
        localStorage.setItem('dineflow-theme', darkTheme ? 'dark' : 'light');
    }, [darkTheme]);

    useEffect(() => {
        if (!accountMenuOpen) return undefined;

        function closeMenuOnOutsideClick(event) {
            if (!accountMenuRef.current?.contains(event.target)) {
                setAccountMenuOpen(false);
            }
        }

        function closeMenuOnEscape(event) {
            if (event.key === 'Escape') setAccountMenuOpen(false);
        }

        document.addEventListener('mousedown', closeMenuOnOutsideClick);
        document.addEventListener('keydown', closeMenuOnEscape);
        return () => {
            document.removeEventListener('mousedown', closeMenuOnOutsideClick);
            document.removeEventListener('keydown', closeMenuOnEscape);
        };
    }, [accountMenuOpen]);

    useEffect(() => {
        let active = true;
        api.get('/restaurants')
            .then(({ data }) => {
                if (active) setRestaurants(Array.isArray(data) ? data : []);
            })
            .catch(error => {
                if (active) setRestaurantSelectionError(errorMessage(error, 'Could not load restaurants.'));
            })
            .finally(() => {
                if (active) setRestaurantsLoaded(true);
            });
        return () => {
            active = false;
        };
    }, []);

    useEffect(() => {
        if (!restaurantsLoaded) return;
        setSelectedRestaurantId(current => {
            if (user?.role === 'restaurant_owner' && user.restaurantId) {
                return String(user.restaurantId);
            }
            if (current && restaurants.some(restaurant => String(restaurant._id) === current)) {
                return current;
            }
            const savedRestaurantId = localStorage.getItem('dineflow-restaurant');
            if (savedRestaurantId && restaurants.some(restaurant => String(restaurant._id) === savedRestaurantId)) {
                return savedRestaurantId;
            }
            return restaurants.length ? String(restaurants[0]._id) : '';
        });
    }, [restaurants, restaurantsLoaded, user]);

    useEffect(() => {
        if (selectedRestaurantId) {
            localStorage.setItem('dineflow-restaurant', selectedRestaurantId);
        } else {
            localStorage.removeItem('dineflow-restaurant');
        }
    }, [selectedRestaurantId]);

    useEffect(() => {
        let active = true;
        if (!selectedRestaurantId || user?.role === 'admin') {
            setMenu([]);
            setMenuLoading(false);
            return undefined;
        }

        setMenuLoading(true);
        setMenuError('');
        const request = user?.role === 'restaurant_owner'
            ? api.get('/menu/manage')
            : api.get('/menu', { params: { restaurantId: selectedRestaurantId } });
        request
            .then(({ data }) => {
                if (active) setMenu(Array.isArray(data) ? data : []);
            })
            .catch(error => {
                if (active) setMenuError(errorMessage(error, 'Could not load the menu.'));
            })
            .finally(() => {
                if (active) setMenuLoading(false);
            });
        return () => {
            active = false;
        };
    }, [selectedRestaurantId, user]);

    useEffect(() => {
        let active = true;
        api.get('/menu/categories')
            .then(({ data }) => {
                if (active && Array.isArray(data)) setPlatformCategories(data);
            })
            .catch(error => {
                if (active) setMenuError(errorMessage(error, 'Could not load menu categories.'));
            });
        return () => {
            active = false;
        };
    }, []);

    useEffect(() => {
        if (!token) {
            setCheckingSession(false);
            return undefined;
        }

        let active = true;
        setCheckingSession(true);

        api.get('/auth/me')
            .then(({ data }) => {
                if (active) {
                    setUser(data);
                    setDeliveryAddress(data.deliveryAddress || '');
                    if (data.role === 'admin' || data.role === 'restaurant_owner') {
                        setActiveView('dashboard');
                    }
                }
            })
            .catch(error => {
                if (!active) return;

                if (error.response?.status === 401) {
                    localStorage.removeItem('dineflow-token');
                    setToken(null);
                    setUser(null);
                    setDeliveryAddress('');
                    setNotice('Your session expired. Please sign in again.');
                } else {
                    setNotice(errorMessage(error, 'Could not verify your session.'));
                }
            })
            .finally(() => {
                if (active) setCheckingSession(false);
            });

        return () => {
            active = false;
        };
    }, [token]);

    useEffect(() => {
        const isAdminDashboard = activeView === 'dashboard' && user?.role === 'admin';
        const isOwnerDashboard = activeView === 'dashboard' && user?.role === 'restaurant_owner';
        if (!user || (!isAdminDashboard && !isOwnerDashboard && !['orders', 'reservations'].includes(activeView))) {
            return undefined;
        }

        let active = true;
        const resource = activeView;
        setPageLoading(true);
        if (isAdminDashboard) {
            setAdminDashboardError('');
            setPlatformUserError('');
        }

        const request = isAdminDashboard
            ? Promise.all([
                api.get('/platform/users'),
                api.get('/platform/summary'),
                api.get('/menu/categories'),
                api.get('/payments')
            ]).then(([usersResponse, summaryResponse, categoriesResponse, paymentsResponse]) => {
                if (!active) return;
                setPlatformUsers(usersResponse.data);
                setPlatformSummary(summaryResponse.data);
                setPlatformCategories(categoriesResponse.data);
                setPaymentRecords(paymentsResponse.data);
            })
            : isOwnerDashboard
                ? Promise.all([
                    api.get('/orders'),
                    api.get('/reservations'),
                    api.get('/orders/today-summary'),
                    api.get('/tables'),
                    api.get('/menu/manage'),
                    api.get('/menu/categories'),
                    api.get('/inventory'),
                    api.get('/invoices'),
                    api.get('/payments'),
                    api.get('/restaurants/mine')
                ]).then(([ordersResponse, reservationsResponse, summaryResponse, tablesResponse, menuResponse, categoriesResponse, inventoryResponse, invoicesResponse, paymentsResponse, restaurantResponse]) => {
                    if (!active) return;
                    setOrders(ordersResponse.data);
                    setReservations(reservationsResponse.data);
                    setTodaySummary(summaryResponse.data);
                    setTables(tablesResponse.data);
                    setMenu(menuResponse.data);
                    setPlatformCategories(categoriesResponse.data);
                    setInventoryItems(inventoryResponse.data);
                    setInvoices(invoicesResponse.data);
                    setPaymentRecords(paymentsResponse.data);
                    setRestaurantProfile(restaurantResponse.data);
                    setRestaurantNameDraft(restaurantResponse.data.name || '');
                    if (!adminRequestBaselineReadyRef.current) {
                        adminRequestIdsRef.current.orders = new Set(
                            ordersResponse.data
                                .filter(order => order.status === 'pending_confirmation')
                                .map(order => String(order._id))
                        );
                        adminRequestIdsRef.current.reservations = new Set(
                            reservationsResponse.data
                                .filter(reservation => reservation.status === 'pending')
                                .map(reservation => String(reservation._id))
                        );
                        adminRequestBaselineReadyRef.current = true;
                    }
                })
                : api.get(`/${resource}`).then(({ data }) => {
                if (!active) return;
                if (resource === 'orders') setOrders(data);
                else setReservations(data);
            });

        request
            .catch(error => {
                if (!active) return;
                const message = errorMessage(error, `Could not load ${resource}.`);
                if (isAdminDashboard) {
                    setAdminDashboardError(message);
                    setPlatformUserError(message);
                }
                else setNotice(message);
            })
            .finally(() => {
                if (active) setPageLoading(false);
            });

        return () => {
            active = false;
        };
    }, [activeView, dashboardRefresh, user]);

    useEffect(() => {
        if (activeView !== 'reservations' || user?.role !== 'customer') return undefined;
        if (!selectedRestaurantId) {
            setReservationTables([]);
            setReservationTablesLoading(false);
            setSelectedReservationTableId('');
            setInspectedReservationTableId('');
            return undefined;
        }

        const reservationDate = new Date(reservationForm.date);
        const durationHours = Number(reservationForm.durationHours);
        const partySize = Number(reservationForm.partySize);
        if (
            !Number.isFinite(reservationDate.getTime()) ||
            reservationDate <= new Date() ||
            !Number.isFinite(durationHours) ||
            durationHours < 0.5 ||
            durationHours > 12 ||
            !Number.isInteger(durationHours * 2) ||
            !Number.isInteger(partySize) ||
            partySize < 1
        ) {
            setReservationTables([]);
            setReservationTablesError('');
            setReservationTablesLoading(false);
            setSelectedReservationTableId('');
            setInspectedReservationTableId('');
            return undefined;
        }

        let active = true;
        setReservationTablesLoading(true);
        setReservationTablesError('');

        api.get('/reservations/table-status', {
            params: {
                date: reservationDate.toISOString(),
                durationHours,
                partySize,
                restaurantId: selectedRestaurantId
            }
        })
            .then(({ data }) => {
                if (!active) return;
                if (!Array.isArray(data)) {
                    setReservationTablesError('Could not load table availability.');
                    return;
                }
                setReservationTables(data);
                setSelectedReservationTableId(current => {
                    const stillAvailable = data.some(table =>
                        String(table._id) === current &&
                        table.availability === 'available' &&
                        table.fitsPartySize
                    );
                    return stillAvailable ? current : '';
                });
            })
            .catch(error => {
                if (active) {
                    setReservationTablesError(errorMessage(error, 'Could not load table availability.'));
                    setReservationTables([]);
                    setSelectedReservationTableId('');
                }
            })
            .finally(() => {
                if (active) setReservationTablesLoading(false);
            });

        return () => {
            active = false;
        };
    }, [
        activeView,
        selectedRestaurantId,
        reservationForm.date,
        reservationForm.durationHours,
        reservationForm.partySize,
        reservationAvailabilityRefresh,
        user
    ]);

    useEffect(() => {
        if (activeView !== 'dashboard' || user?.role !== 'restaurant_owner') return undefined;

        let active = true;
        const checkForRequests = async () => {
            try {
                const [ordersResponse, reservationsResponse, summaryResponse] = await Promise.all([
                    api.get('/orders'),
                    api.get('/reservations'),
                    api.get('/orders/today-summary')
                ]);
                if (!active) return;

                const pendingOrders = ordersResponse.data.filter(order =>
                    order.status === 'pending_confirmation'
                );
                const pendingReservations = reservationsResponse.data.filter(reservation =>
                    reservation.status === 'pending'
                );
                const newNotifications = [];
                const shouldNotify = adminRequestBaselineReadyRef.current;

                for (const order of pendingOrders) {
                    const id = String(order._id);
                    if (!adminRequestIdsRef.current.orders.has(id)) {
                        if (shouldNotify) {
                            newNotifications.push({
                                id: `order-${id}`,
                                type: 'order',
                                title: 'New order request',
                                message: `${order.customer?.name || 'A customer'} sent an order for ${formatPrice(order.total)}.`
                            });
                        }
                    }
                    adminRequestIdsRef.current.orders.add(id);
                }

                for (const reservation of pendingReservations) {
                    const id = String(reservation._id);
                    if (!adminRequestIdsRef.current.reservations.has(id)) {
                        if (shouldNotify) {
                            newNotifications.push({
                                id: `reservation-${id}`,
                                type: 'reservation',
                                title: 'New table reservation',
                                message: `${reservation.customer?.name || 'A customer'} requested a table for ${reservation.partySize} guests.`
                            });
                        }
                    }
                    adminRequestIdsRef.current.reservations.add(id);
                }
                adminRequestBaselineReadyRef.current = true;

                setOrders(ordersResponse.data);
                setReservations(reservationsResponse.data);
                setTodaySummary(summaryResponse.data);
                setAdminPollingError('');
                if (newNotifications.length) {
                    setAdminNotifications(current => [...newNotifications, ...current].slice(0, 4));
                }
            } catch (error) {
                if (active) {
                    setAdminPollingError(errorMessage(error, 'Could not check for new requests.'));
                }
            }
        };

        const intervalId = window.setInterval(checkForRequests, 10000);
        return () => {
            active = false;
            window.clearInterval(intervalId);
        };
    }, [activeView, user]);

    useEffect(() => {
        if (!adminNotifications.length) return undefined;

        const notificationIds = new Set(adminNotifications.map(notification => notification.id));
        const timeoutId = window.setTimeout(() => {
            setAdminNotifications(current =>
                current.filter(notification => !notificationIds.has(notification.id))
            );
        }, 9000);
        return () => window.clearTimeout(timeoutId);
    }, [adminNotifications]);

    useEffect(() => {
        if (user?.role !== 'customer') return undefined;

        let active = true;
        const customerId = String(user._id);
        if (customerOrderStatusesRef.current.customerId !== customerId) {
            customerOrderStatusesRef.current = {
                customerId,
                initialized: false,
                statuses: new Map()
            };
        }

        const refreshCustomerOrders = async () => {
            try {
                const { data } = await api.get('/orders');
                if (!active || !Array.isArray(data)) return;

                const tracker = customerOrderStatusesRef.current;
                const statusChanges = tracker.initialized
                    ? data.flatMap(order => {
                        const orderId = String(order._id);
                        const previousStatus = tracker.statuses.get(orderId);
                        return previousStatus && previousStatus !== order.status
                            ? [{ orderId, status: order.status }]
                            : [];
                    })
                    : [];
                const nextStatuses = new Map(
                    data.map(order => [String(order._id), order.status])
                );
                tracker.statuses = nextStatuses;
                tracker.initialized = true;
                setOrders(data);
                if (statusChanges.length) setCustomerStatusNotifications(statusChanges);
            } catch (error) {
                if (active) setNotice(errorMessage(error, 'Could not refresh your orders.'));
            }
        };
        refreshCustomerOrders();
        const intervalId = window.setInterval(refreshCustomerOrders, 15000);

        return () => {
            active = false;
            window.clearInterval(intervalId);
        };
    }, [user]);

    useEffect(() => {
        if (!customerStatusNotifications.length) return undefined;
        const timeoutId = window.setTimeout(() => setCustomerStatusNotifications([]), 6000);
        return () => window.clearTimeout(timeoutId);
    }, [customerStatusNotifications]);

    useEffect(() => {
        if (activeView !== 'orders' || user?.role !== 'customer') return undefined;

        let active = true;
        api.get('/invoices')
            .then(({ data }) => {
                if (active && Array.isArray(data)) setInvoices(data);
            })
            .catch(error => {
                if (active) setNotice(errorMessage(error, 'Could not load your invoices.'));
            });
        return () => {
            active = false;
        };
    }, [activeView, user]);

    useEffect(() => {
        if (!activeInvoice || !invoicePrintRequested) return undefined;
        const timeoutId = window.setTimeout(() => {
            window.print();
            setInvoicePrintRequested(false);
        }, 100);
        return () => window.clearTimeout(timeoutId);
    }, [activeInvoice, invoicePrintRequested]);

    useEffect(() => {
        if (!user || user.role !== 'customer' || accountPanel !== 'profile') return undefined;

        let active = true;
        setProfileOrdersLoading(true);
        setProfileOrdersError('');

        api.get('/orders')
            .then(({ data }) => {
                if (!active) return;
                if (Array.isArray(data)) setProfileOrders(data);
                else setProfileOrdersError('Could not load your previous orders.');
            })
            .catch(error => {
                if (active) {
                    setProfileOrdersError(errorMessage(error, 'Could not load your previous orders.'));
                }
            })
            .finally(() => {
                if (active) setProfileOrdersLoading(false);
            });

        return () => {
            active = false;
        };
    }, [accountPanel, user]);

    const menuNavCategories = useMemo(() => {
        const fixed = menuCategoryOptions.filter(option =>
            option.id === 'all' || menu.some(item => matchesMenuCategory(item, option.id))
        );
        const fixedLabels = new Set(fixed.map(option => option.label.toLowerCase()));
        const managed = platformCategories
            .filter(category => !fixedLabels.has(category.name.toLowerCase()))
            .map(category => ({ id: String(category._id), label: category.name }))
            .filter(option => menu.some(item => matchesMenuCategory(item, option.id)));
        return [...fixed, ...managed];
    }, [menu, platformCategories]);

    const visibleMenu = useMemo(
        () => menu.filter(item => matchesMenuCategory(item, menuCategory)),
        [menu, menuCategory]
    );

    const groupedMenu = useMemo(() => {
        const groups = new Map();
        visibleMenu.forEach(item => {
            const categoryName = getCategoryName(item.category) || getFoodProfile(item).category || 'Uncategorized';
            if (!groups.has(categoryName)) groups.set(categoryName, []);
            groups.get(categoryName).push(item);
        });
        return [...groups.entries()]
            .sort(([left], [right]) => left.localeCompare(right))
            .map(([name, items]) => ({ name, items }));
    }, [visibleMenu]);

    const cartItems = useMemo(
        () => menu
            .filter(item => cart[String(item._id)] > 0)
            .map(item => ({ ...item, quantity: cart[String(item._id)] })),
        [cart, menu]
    );

    const cartTotal = cartItems.reduce(
        (total, item) => total + item.price * item.quantity,
        0
    );
    const isRestaurantOwner = user?.role === 'restaurant_owner';
    const isPlatformAdmin = user?.role === 'admin';
    const isReservationStaff = isRestaurantOwner;
    const isOrderStaff = isRestaurantOwner;

    function updateQuantity(itemId, change) {
        setCart(current => {
            const nextQuantity = (current[itemId] || 0) + change;
            if (nextQuantity > maxQuantityPerItem) return current;
            const next = { ...current };
            if (nextQuantity < 1) delete next[itemId];
            else next[itemId] = nextQuantity;
            return next;
        });
    }

    function addToCart(itemId) {
        updateQuantity(itemId, 1);
        setCartOpen(true);
    }

    function requireSignIn() {
        setAuthError('Please sign in or create an account to continue.');
        setAuthMessage('');
        setAuthMode('login');
    }

    async function submitAuth(event) {
        event.preventDefault();
        setAuthError('');
        setAuthMessage('');
        setDevelopmentResetUrl('');

        try {
            if (authMode === 'forgot') {
                const { data } = await api.post('/auth/forgot-password', {
                    email: authForm.email
                });
                setAuthMessage(data.message);
                setDevelopmentResetUrl(data.developmentResetUrl || '');
                return;
            }

            if (authMode === 'reset') {
                if (!resetToken) {
                    setAuthError('This reset link is missing its token. Request a new one.');
                    return;
                }

                if (authForm.password !== authForm.confirmPassword) {
                    setAuthError('The passwords do not match.');
                    return;
                }

                const { data } = await api.post('/auth/reset-password', {
                    token: resetToken,
                    password: authForm.password
                });
                const currentUrl = new URL(window.location.href);
                currentUrl.searchParams.delete('resetToken');
                window.history.replaceState(
                    {},
                    '',
                    `${currentUrl.pathname}${currentUrl.search}${currentUrl.hash}`
                );
                setAuthMode('login');
                setAuthForm(current => ({
                    ...current,
                    password: '',
                    confirmPassword: ''
                }));
                setAuthMessage(data.message);
                return;
            }

            if (authMode === 'register') {
                const { data: registration } = await api.post('/auth/register', {
                    name: authForm.name,
                    email: authForm.email,
                    password: authForm.password,
                    ownerApplication: authAccountType === 'restaurant_owner',
                    restaurantName: ownerRestaurantName
                });
                if (authAccountType === 'restaurant_owner') {
                    setAuthMessage(registration.message);
                    setAuthForm({ name: '', email: '', password: '', confirmPassword: '' });
                    setOwnerRestaurantName('');
                    setAuthAccountType('customer');
                    setAuthMode('login');
                    return;
                }
            }

            const { data } = await api.post('/auth/login', {
                email: authForm.email,
                password: authForm.password
            });

            localStorage.setItem('dineflow-token', data.token);
            setToken(data.token);
            setUser(data.user);
            setDeliveryAddress(data.user.deliveryAddress || '');
            setActiveView(
                ['admin', 'restaurant_owner'].includes(data.user.role)
                    ? 'dashboard'
                    : 'menu'
            );
            setAuthMode('');
            setAuthForm({ name: '', email: '', password: '', confirmPassword: '' });
            setNotice(`Welcome, ${data.user.name}.`);
        } catch (error) {
            setAuthError(errorMessage(error, 'Could not sign in. Please try again.'));
        }
    }

    function signOut() {
        localStorage.removeItem('dineflow-token');
        setToken(null);
        setUser(null);
        setActiveView('menu');
        setDeliveryAddress('');
        setAddressDialogOpen(false);
        setAccountMenuOpen(false);
        setAccountPanel('');
        setCartOpen(false);
        setCart({});
        setOrders([]);
        setProfileOrders([]);
        setReservations([]);
        setPlatformUsers([]);
        setPlatformSummary(null);
        setAdminNotifications([]);
        adminRequestIdsRef.current = { orders: new Set(), reservations: new Set() };
        adminRequestBaselineReadyRef.current = false;
        setTables([]);
        setEditingCategoryId('');
        setPlatformCategoryName('');
        setAuthMode('');
        setAuthError('');
        setAuthMessage('');
        setNotice('You have signed out.');
    }

    function openAddressEditor() {
        setAddressDraft(deliveryAddress);
        setAddressError('');
        setAddressDialogOpen(true);
    }

    async function saveDeliveryAddress(event) {
        event.preventDefault();
        const address = addressDraft.trim();
        if (address.length < 5 || address.length > 300) {
            setAddressError('Enter an address between 5 and 300 characters.');
            return;
        }

        setAddressSaving(true);
        setAddressError('');
        try {
            const { data } = await api.patch('/auth/address', { deliveryAddress: address });
            setDeliveryAddress(data.deliveryAddress);
            setUser(current => current
                ? { ...current, deliveryAddress: data.deliveryAddress }
                : current);
            setAddressDialogOpen(false);
            setNotice('Delivery address saved to your profile.');
        } catch (error) {
            setAddressError(errorMessage(error, 'Could not save your delivery address.'));
        } finally {
            setAddressSaving(false);
        }
    }

    function placeOrder() {
        if (!user) {
            requireSignIn();
            return;
        }
        if (!selectedRestaurantId) {
            setNotice('Choose an active restaurant before placing an order.');
            return;
        }

        if (deliveryAddress.trim().length < 5) {
            setNotice('Add your delivery address below the DineFlow name before ordering.');
            openAddressEditor();
            return;
        }

        setPaymentMethod(pendingPaymentResponse ? 'upi' : 'cash');
        setCheckoutError('');
        setCheckoutOpen(true);
    }

    async function submitCashOrder() {
        const address = deliveryAddress.trim();
        if (address.length < 5 || address.length > 300) {
            setCheckoutError('Enter a delivery address between 5 and 300 characters.');
            return;
        }

        setCheckoutError('');
        setPaymentLoading(true);
        try {
            const { data } = await api.post('/orders', {
                restaurantId: selectedRestaurantId,
                items: cartItems.map(item => ({
                    menuItem: item._id,
                    quantity: item.quantity
                })),
                paymentMethod: 'cash',
                deliveryAddress: address
            });
            setOrders(current => [data, ...current]);
            setCart({});
            setCartOpen(false);
            setCheckoutOpen(false);
            setActiveView('orders');
            setNotice(data.status === 'pending_confirmation'
                ? 'Your order request was sent to the restaurant. It will show as placed after owner confirmation.'
                : 'Order placed. Please pay cash on delivery.');
        } catch (error) {
            setCheckoutError(errorMessage(error, 'Could not place your order.'));
        } finally {
            setPaymentLoading(false);
        }
    }

    async function payWithUpi() {
        if (pendingPaymentResponse) {
            await verifyUpiPayment(pendingPaymentResponse);
            return;
        }

        const address = deliveryAddress.trim();
        if (address.length < 5 || address.length > 300) {
            setCheckoutError('Enter a delivery address between 5 and 300 characters.');
            return;
        }

        setCheckoutError('');
        setPaymentLoading(true);
        setPendingPaymentAddress(address);

        try {
            const { data: paymentOrder } = await api.post('/orders/upi/create-order', {
                restaurantId: selectedRestaurantId,
                items: cartItems.map(item => ({
                    menuItem: item._id,
                    quantity: item.quantity
                })),
                deliveryAddress: address
            });
            await loadRazorpayCheckout();
            let paymentResponseReceived = false;

            const checkout = new window.Razorpay({
                key: paymentOrder.keyId,
                amount: paymentOrder.amount,
                currency: paymentOrder.currency,
                name: 'DineFlow',
                description: 'Food order payment',
                order_id: paymentOrder.razorpayOrderId,
                prefill: {
                    name: user.name,
                    email: user.email
                },
                theme: { color: '#e75b35' },
                config: {
                    display: {
                        blocks: {
                            upi: {
                                name: 'Pay by UPI',
                                instruments: [{ method: 'upi' }]
                            }
                        },
                        sequence: ['block.upi'],
                        preferences: { show_default_blocks: false }
                    }
                },
                handler: response => {
                    paymentResponseReceived = true;
                    setPendingPaymentResponse(response);
                    verifyUpiPayment(response);
                },
                modal: {
                    ondismiss: () => {
                        if (!paymentResponseReceived) {
                            setPaymentLoading(false);
                            setPendingPaymentAddress('');
                            setCheckoutError('Payment was cancelled. Your cart is unchanged.');
                        }
                    }
                }
            });

            checkout.on('payment.failed', response => {
                setPaymentLoading(false);
                setPendingPaymentAddress('');
                setCheckoutError(
                    response.error?.description || 'UPI payment failed. Your cart is unchanged.'
                );
            });
            checkout.open();
            setPaymentLoading(false);
        } catch (error) {
            setPendingPaymentAddress('');
            setCheckoutError(errorMessage(error, 'Could not start UPI checkout.'));
            setPaymentLoading(false);
        }
    }

    async function verifyUpiPayment(response) {
        setCheckoutError('');
        setPaymentLoading(true);

        try {
            const { data } = await api.post('/orders/upi/verify', response);
            setPendingPaymentResponse(null);
            setPendingPaymentAddress('');
            setOrders(current => [
                data.order,
                ...current.filter(order => order._id !== data.order._id)
            ]);
            setCart({});
            setCartOpen(false);
            setCheckoutOpen(false);
            setActiveView('orders');
            setNotice(data.order.status === 'pending_confirmation'
                ? 'UPI payment confirmed. Your order will show as placed after owner confirmation.'
                : 'UPI payment confirmed. Your order has been placed.');
        } catch (error) {
            setCheckoutError(errorMessage(error, 'Could not verify the UPI payment.'));
        } finally {
            setPaymentLoading(false);
        }
    }

    async function submitReservation(event) {
        event.preventDefault();
        if (!user) {
            requireSignIn();
            return;
        }

        const selectedTable = reservationTables.find(table =>
            String(table._id) === selectedReservationTableId &&
            table.availability === 'available' &&
            table.fitsPartySize
        );
        if (!selectedTable) {
            setNotice('Select an available table with enough seats for your party.');
            return;
        }
        if (!selectedRestaurantId) {
            setNotice('Choose a restaurant before requesting a reservation.');
            return;
        }

        try {
            const { data } = await api.post('/reservations', {
                restaurantId: selectedRestaurantId,
                date: new Date(reservationForm.date).toISOString(),
                durationHours: Number(reservationForm.durationHours),
                partySize: Number(reservationForm.partySize),
                table: selectedReservationTableId,
                notes: reservationForm.notes
            });
            setReservations(current => [data, ...current]);
            setNotice('Your reservation request has been sent.');
            setActiveView('reservations');
        } catch (error) {
            if (error.response?.status === 409) {
                setSelectedReservationTableId('');
                setReservationAvailabilityRefresh(current => current + 1);
            }
            setNotice(errorMessage(error, 'Could not create your reservation.'));
        }
    }

    async function updateOrderStatus(orderId, status) {
        try {
            const { data } = await api.patch(`/orders/${orderId}/status`, { status });
            setOrders(current => current.map(order =>
                order._id === orderId ? { ...order, status: data.status } : order
            ));
            if (user?.role === 'restaurant_owner' && activeView === 'dashboard') {
                setDashboardRefresh(current => current + 1);
            }
            setNotice(status === 'placed'
                ? 'Order confirmed and marked as placed.'
                : `Order marked ${status}.`);
        } catch (error) {
            setNotice(errorMessage(error, 'Could not update the order.'));
        }
    }

    async function markOrderPaid(orderId) {
        try {
            const { data } = await api.patch(`/orders/${orderId}/payment`, { paymentStatus: 'paid' });
            setOrders(current => current.map(order =>
                order._id === orderId ? { ...order, paymentStatus: data.paymentStatus } : order
            ));
            setPaymentRecords(current => ({
                ...current,
                orders: current.orders.map(order =>
                    String(order._id) === String(orderId)
                        ? { ...order, paymentStatus: data.paymentStatus }
                        : order
                )
            }));
            if (user?.role === 'restaurant_owner' && activeView === 'dashboard') {
                setDashboardRefresh(current => current + 1);
            }
            setNotice('Order payment marked as collected.');
        } catch (error) {
            setNotice(errorMessage(error, 'Could not update the order payment.'));
        }
    }

    async function addRestaurantTable(event) {
        event.preventDefault();
        const number = Number(tableForm.number);
        const seats = Number(tableForm.seats);
        if (!Number.isInteger(number) || number < 1 || !Number.isInteger(seats) || seats < 1) {
            setTableError('Enter a valid table number and seat count.');
            return;
        }

        setTableSaving(true);
        setTableError('');
        try {
            const { data } = await api.post('/tables', { number, seats, status: 'available' });
            setTables(current => [...current, data].sort((left, right) => left.number - right.number));
            setTableForm(current => ({ ...current, number: '' }));
            setNotice(`Table ${data.number} added and is available for reservations.`);
        } catch (error) {
            setTableError(errorMessage(error, 'Could not add the table.'));
        } finally {
            setTableSaving(false);
        }
    }

    async function updateRestaurantTableStatus(tableId, status) {
        try {
            const { data } = await api.patch(`/tables/${tableId}`, { status });
            setTables(current => current.map(table =>
                table._id === tableId ? data : table
            ));
        } catch (error) {
            setTableError(errorMessage(error, 'Could not update table status.'));
        }
    }

    async function deleteRestaurantTable(tableId) {
        if (!window.confirm('Delete this table from the restaurant?')) return;
        try {
            await api.delete(`/tables/${tableId}`);
            setTables(current => current.filter(table => table._id !== tableId));
        } catch (error) {
            setTableError(errorMessage(error, 'Could not delete the table.'));
        }
    }

    async function updateReservationStatus(reservationId, status) {
        try {
            const { data } = await api.patch(`/reservations/${reservationId}`, { status });
            setReservations(current => current.map(reservation =>
                reservation._id === reservationId
                    ? { ...reservation, ...data }
                    : reservation
            ));
            if (user?.role === 'restaurant_owner' && activeView === 'dashboard') {
                setDashboardRefresh(current => current + 1);
            }
            setNotice(`Reservation ${status}.`);
        } catch (error) {
            setNotice(errorMessage(error, 'Could not update the reservation.'));
        }
    }

    async function updatePlatformUser(userId, action) {
        setPlatformUserError('');
        try {
            const { data } = await api.patch(`/platform/users/${userId}/status`, { action });
            setPlatformUsers(current => current.map(user =>
                String(user._id) === String(userId) ? { ...user, ...data } : user
            ));
            setDashboardRefresh(current => current + 1);
            setNotice(action === 'approve-owner'
                ? `${data.name} is now an approved restaurant owner.`
                : action === 'reject-owner'
                    ? 'Owner application rejected.'
                    : `Account ${data.accountStatus}.`);
        } catch (error) {
            setPlatformUserError(errorMessage(error, 'Could not update this account.'));
        }
    }

    async function addMasterCategory(event) {
        event.preventDefault();
        const name = platformCategoryName.trim();
        if (!name) return;

        setPlatformCategoryError('');
        try {
            const { data } = await api.post('/menu/categories', { name });
            setPlatformCategories(current =>
                [...current, data].sort((left, right) => left.name.localeCompare(right.name))
            );
            setPlatformCategoryName('');
            setNotice(`Master category "${data.name}" added.`);
        } catch (error) {
            setPlatformCategoryError(errorMessage(error, 'Could not add the category.'));
        }
    }

    async function deleteMasterCategory(categoryId) {
        if (!window.confirm('Delete this master category? Menu items using it may no longer be categorized.')) return;
        try {
            await api.delete(`/menu/categories/${categoryId}`);
            setPlatformCategories(current => current.filter(category => category._id !== categoryId));
        } catch (error) {
            setPlatformCategoryError(errorMessage(error, 'Could not delete the category.'));
        }
    }

    async function saveMasterCategory(category) {
        const name = editingCategoryName.trim();
        if (!name) {
            setPlatformCategoryError('Category name cannot be empty.');
            return;
        }
        try {
            const { data } = await api.patch(`/menu/categories/${category._id}`, {
                name,
                description: category.description || ''
            });
            setPlatformCategories(current => current
                .map(item => item._id === data._id ? data : item)
                .sort((left, right) => left.name.localeCompare(right.name)));
            setEditingCategoryId('');
            setEditingCategoryName('');
            setPlatformCategoryError('');
        } catch (error) {
            setPlatformCategoryError(errorMessage(error, 'Could not update the category.'));
        }
    }

    function startMenuItemEdit(item) {
        setEditingMenuItemId(String(item._id));
        setMenuDraft({
            name: item.name || '',
            description: item.description || '',
            price: String(item.price ?? ''),
            category: item.category?._id || item.category || '',
            foodType: item.foodType || '',
            foodSubcategory: item.foodSubcategory || '',
            imageUrl: item.imageUrl || '',
            available: item.available !== false
        });
        setMenuManagementError('');
    }

    function resetMenuItemDraft() {
        setEditingMenuItemId('');
        setMenuDraft({
            name: '',
            description: '',
            price: '',
            category: '',
            foodType: '',
            foodSubcategory: '',
            imageUrl: '',
            available: true
        });
    }

    async function saveMenuItem(event) {
        event.preventDefault();
        const payload = {
            ...menuDraft,
            name: menuDraft.name.trim(),
            price: Number(menuDraft.price),
            category: menuDraft.category || undefined,
            available: menuDraft.available
        };
        if (!payload.name || !Number.isFinite(payload.price) || payload.price < 0) {
            setMenuManagementError('Enter an item name and a valid non-negative price.');
            return;
        }

        setMenuSaving(true);
        setMenuManagementError('');
        try {
            const { data } = editingMenuItemId
                ? await api.patch(`/menu/${editingMenuItemId}`, payload)
                : await api.post('/menu', payload);
            setMenu(current => {
                const next = editingMenuItemId
                    ? current.map(item => item._id === data._id ? data : item)
                    : [...current, data];
                return next.sort((left, right) => left.name.localeCompare(right.name));
            });
            resetMenuItemDraft();
            setNotice(editingMenuItemId ? 'Menu item updated.' : 'Menu item added.');
        } catch (error) {
            setMenuManagementError(errorMessage(error, 'Could not save this menu item.'));
        } finally {
            setMenuSaving(false);
        }
    }

    async function deleteMenuItem(itemId) {
        if (!window.confirm('Delete this menu item?')) return;
        setMenuManagementError('');
        try {
            await api.delete(`/menu/${itemId}`);
            setMenu(current => current.filter(item => String(item._id) !== String(itemId)));
            setCart(current => {
                const next = { ...current };
                delete next[itemId];
                return next;
            });
            if (editingMenuItemId === itemId) resetMenuItemDraft();
            setNotice('Menu item deleted.');
        } catch (error) {
            setMenuManagementError(errorMessage(error, 'Could not delete this menu item.'));
        }
    }

    function changeSelectedRestaurant(restaurantId) {
        if (restaurantId === selectedRestaurantId) return;
        setSelectedRestaurantId(restaurantId);
        setMenuCategory('all');
        setCart({});
        setCartOpen(false);
        setReservationTables([]);
        setSelectedReservationTableId('');
        setInspectedReservationTableId('');
        setNotice('');
    }

    function startInventoryEdit(item) {
        setEditingInventoryId(String(item._id));
        setInventoryDraft({
            name: item.name,
            unit: item.unit,
            quantity: String(item.quantity),
            lowStockAt: String(item.lowStockAt),
            unitCost: String(item.unitCost),
            supplier: item.supplier || ''
        });
        setInventoryError('');
    }

    function resetInventoryDraft() {
        setEditingInventoryId('');
        setInventoryDraft({
            name: '',
            unit: 'kg',
            quantity: '',
            lowStockAt: '0',
            unitCost: '0',
            supplier: ''
        });
    }

    async function saveInventoryItem(event) {
        event.preventDefault();
        const payload = {
            ...inventoryDraft,
            name: inventoryDraft.name.trim(),
            unit: inventoryDraft.unit.trim(),
            quantity: Number(inventoryDraft.quantity),
            lowStockAt: Number(inventoryDraft.lowStockAt),
            unitCost: Number(inventoryDraft.unitCost),
            supplier: inventoryDraft.supplier.trim()
        };
        if (
            !payload.name ||
            !payload.unit ||
            !Number.isFinite(payload.quantity) ||
            payload.quantity < 0 ||
            !Number.isFinite(payload.lowStockAt) ||
            payload.lowStockAt < 0 ||
            !Number.isFinite(payload.unitCost) ||
            payload.unitCost < 0
        ) {
            setInventoryError('Enter valid inventory details and non-negative quantities and costs.');
            return;
        }

        setInventorySaving(true);
        setInventoryError('');
        try {
            const { data } = editingInventoryId
                ? await api.patch(`/inventory/${editingInventoryId}`, payload)
                : await api.post('/inventory', payload);
            setInventoryItems(current => {
                const next = editingInventoryId
                    ? current.map(item => item._id === data._id ? data : item)
                    : [...current, data];
                return next.sort((left, right) => left.name.localeCompare(right.name));
            });
            resetInventoryDraft();
        } catch (error) {
            setInventoryError(errorMessage(error, 'Could not save this inventory item.'));
        } finally {
            setInventorySaving(false);
        }
    }

    async function deleteInventoryItem(itemId) {
        if (!window.confirm('Delete this inventory item?')) return;
        try {
            await api.delete(`/inventory/${itemId}`);
            setInventoryItems(current => current.filter(item => String(item._id) !== String(itemId)));
        } catch (error) {
            setInventoryError(errorMessage(error, 'Could not delete this inventory item.'));
        }
    }

    async function updateRestaurantProfile(event) {
        event.preventDefault();
        try {
            const { data } = await api.patch('/restaurants/mine', { name: restaurantNameDraft });
            setRestaurantProfile(data);
            setUser(current => current ? { ...current, restaurantName: data.name } : current);
            setRestaurants(current => current.map(restaurant =>
                String(restaurant._id) === String(data._id)
                    ? { ...restaurant, name: data.name }
                    : restaurant
            ));
            setNotice('Restaurant profile updated.');
        } catch (error) {
            setNotice(errorMessage(error, 'Could not update restaurant profile.'));
        }
    }

    async function createInvoice(orderId) {
        try {
            const { data } = await api.post(`/invoices/orders/${orderId}`);
            setInvoices(current => [
                data,
                ...current.filter(invoice => String(invoice.order?._id || invoice.order) !== String(orderId))
            ]);
            setActiveInvoice(data);
            setNotice('Invoice is ready to print or save as PDF.');
        } catch (error) {
            setNotice(errorMessage(error, 'Could not create the invoice.'));
        }
    }

    function getInvoiceForOrder(orderId) {
        return invoices.find(invoice =>
            String(invoice.order?._id || invoice.order) === String(orderId)
        );
    }

    function openView(view) {
        if (['orders', 'reservations'].includes(view) && !user) {
            requireSignIn();
            return;
        }
        const allowedViews = user?.role === 'admin'
            ? ['dashboard']
            : user?.role === 'restaurant_owner'
                ? ['dashboard', 'menu', 'orders', 'reservations']
                : user?.role === 'customer'
                    ? ['menu', 'orders', 'reservations']
                    : [];
        if (!allowedViews.includes(view)) {
            setNotice('This page is not available for your account role.');
            return;
        }
        if (view === 'menu') setMenuCategory('all');
        setCartOpen(false);
        setNotice('');
        setActiveView(view);
    }

    function openCart() {
        setAccountMenuOpen(false);
        const shouldOpenCart = activeView !== 'menu' || !cartOpen;
        openView('menu');
        setCartOpen(shouldOpenCart);
        if (shouldOpenCart && cartItems.length === 0) {
            setNotice('Your cart is empty. Add a food item from the menu first.');
        }
    }

    const inspectedReservationTable = reservationTables.find(table =>
        String(table._id) === inspectedReservationTableId
    );
    const isPendingOwnerApplication = account =>
        account.accountStatus === 'pending' && Boolean(account.restaurantName);
    const ownerAccountsAndApplications = platformUsers.filter(account =>
        account.role === 'restaurant_owner' || isPendingOwnerApplication(account)
    );
    const customerAccounts = platformUsers.filter(account =>
        account.role === 'customer' && !isPendingOwnerApplication(account)
    );

    return (
        <div className={darkTheme ? 'dineflow-app theme-dark' : 'dineflow-app'}>
            <header className="app-header">
                <div className="brand-group">
                    <button className="brand-button" onClick={() => openView('menu')} aria-label="DineFlow home">
                        <DineFlowMark />
                        <span className="brand-copy">
                            <span className="brand-name"><span>Dine</span><span>Flow</span></span>
                            <span className="brand-tagline">FRESH FOOD, DELIVERED</span>
                        </span>
                    </button>
                    {!checkingSession && user?.role === 'customer' && (
                        <button
                            className="delivery-address-trigger"
                            onClick={openAddressEditor}
                            disabled={addressSaving || paymentLoading || Boolean(pendingPaymentAddress)}
                            aria-label={deliveryAddress ? `Delivery address: ${deliveryAddress}. Change address` : 'Add your delivery address'}
                        >
                            <svg viewBox="0 0 20 20" aria-hidden="true">
                                <path d="M16 8.3c0 4.2-6 9-6 9s-6-4.8-6-9a6 6 0 1 1 12 0Z" />
                                <circle cx="10" cy="8" r="2" />
                            </svg>
                            <span className="delivery-address-copy">
                                <strong>{deliveryAddress ? 'Deliver to' : 'Delivery address'}</strong>
                                <span>{deliveryAddress || 'Add your address'}</span>
                            </span>
                            <span className="address-edit-label">{deliveryAddress ? 'Change' : 'Add'}</span>
                        </button>
                    )}
                </div>

                {!checkingSession && user && (
                    <nav className="app-nav" aria-label="Main navigation">
                        {isPlatformAdmin && (
                            <button
                                className={activeView === 'dashboard' ? 'nav-link active' : 'nav-link'}
                                onClick={() => openView('dashboard')}
                            >
                                Platform admin
                            </button>
                        )}
                        {isRestaurantOwner && (
                            <button
                                className={activeView === 'dashboard' ? 'nav-link active' : 'nav-link'}
                                onClick={() => openView('dashboard')}
                            >
                                Restaurant dashboard
                            </button>
                        )}
                        {(user.role === 'customer' || isRestaurantOwner) && (
                            <>
                                <button className={activeView === 'menu' ? 'nav-link active' : 'nav-link'} onClick={() => openView('menu')}>
                                    {isRestaurantOwner ? 'Manage menu' : 'Menu'}
                                </button>
                                <button className={activeView === 'reservations' ? 'nav-link active' : 'nav-link'} onClick={() => openView('reservations')}>Reservations</button>
                                <button className={activeView === 'orders' ? 'nav-link active' : 'nav-link'} onClick={() => openView('orders')}>
                                    {isRestaurantOwner ? 'Kitchen orders' : 'My orders'}
                                </button>
                            </>
                        )}
                    </nav>
                )}

                <div className="account-actions">
                    {checkingSession ? (
                        <span className="muted">Checking session…</span>
                    ) : user ? (
                        <>
                            <div className="account-identity">
                                <span className="account-name">Hi, {user.name}</span>
                                <span className="account-role">{getRoleLabel(user.role)}</span>
                            </div>
                            <button
                                className="theme-toggle"
                                type="button"
                                aria-label={darkTheme ? 'Switch to light theme' : 'Switch to dark theme'}
                                title={darkTheme ? 'Switch to light theme' : 'Switch to dark theme'}
                                aria-pressed={darkTheme}
                                onClick={() => setDarkTheme(theme => !theme)}
                            >
                                {darkTheme ? (
                                    <svg viewBox="0 0 24 24" aria-hidden="true">
                                        <circle cx="12" cy="12" r="4" />
                                        <path d="M12 2v2m0 16v2M4.93 4.93l1.42 1.42m11.3 11.3 1.42 1.42M2 12h2m16 0h2M4.93 19.07l1.42-1.42m11.3-11.3 1.42-1.42" />
                                    </svg>
                                ) : (
                                    <svg viewBox="0 0 24 24" aria-hidden="true">
                                        <path d="M20.2 15.4A8.5 8.5 0 0 1 8.6 3.8 8.5 8.5 0 1 0 20.2 15.4Z" />
                                    </svg>
                                )}
                            </button>
                            <div className="account-action-stack">
                                <div className="account-menu-wrap" ref={accountMenuRef}>
                                    <button
                                        className="account-menu-trigger"
                                        type="button"
                                        aria-label="Open account menu"
                                        aria-haspopup="menu"
                                        aria-expanded={accountMenuOpen}
                                        onClick={() => setAccountMenuOpen(open => !open)}
                                    >
                                        <svg viewBox="0 0 24 24" aria-hidden="true">
                                            <circle cx="12" cy="5" r="1.7" />
                                            <circle cx="12" cy="12" r="1.7" />
                                            <circle cx="12" cy="19" r="1.7" />
                                        </svg>
                                    </button>
                                    {accountMenuOpen && (
                                        <div className="account-menu" role="menu" aria-label="Account options">
                                            <button
                                                type="button"
                                                role="menuitem"
                                                onClick={() => {
                                                    setAccountPanel('profile');
                                                    setAccountMenuOpen(false);
                                                }}
                                            >
                                                <span className="account-menu-icon" aria-hidden="true">◎</span>
                                                Profile
                                            </button>
                                            <button
                                                type="button"
                                                role="menuitem"
                                                onClick={() => {
                                                    setAccountPanel('help');
                                                    setAccountMenuOpen(false);
                                                }}
                                            >
                                                <span className="account-menu-icon" aria-hidden="true">?</span>
                                                Help
                                            </button>
                                            <div className="account-menu-divider" />
                                            <button className="account-menu-signout" type="button" role="menuitem" onClick={signOut}>
                                                <span className="account-menu-icon sign-out-icon" aria-hidden="true">↪</span>
                                                Sign out
                                            </button>
                                        </div>
                                    )}
                                </div>
                            </div>
                        </>
                    ) : (
                        <button className="button button-primary" onClick={() => { setAuthError(''); setAuthMode('login'); }}>
                            Sign in
                        </button>
                    )}
                </div>
            </header>

            <main className="app-main">
                {!checkingSession && user?.role === 'customer' && (
                    <div className="cart-corner-action">
                        <button
                            className="corner-cart-button"
                            type="button"
                            onClick={openCart}
                            aria-expanded={cartOpen}
                        >
                            <svg viewBox="0 0 24 24" aria-hidden="true">
                                <path d="M3 4h2l2.2 11.2a2 2 0 0 0 2 1.6h8.5a2 2 0 0 0 1.9-1.4L22 8H6" />
                                <circle cx="10" cy="20" r="1.2" />
                                <circle cx="18" cy="20" r="1.2" />
                            </svg>
                            <span>{cartOpen ? 'Hide Cart' : 'Add to Cart'}</span>
                            {cartItems.length > 0 && (
                                <span className="header-cart-count">
                                    {cartItems.reduce((count, item) => count + item.quantity, 0)}
                                </span>
                            )}
                        </button>
                    </div>
                )}
                {notice && (
                    <div className="app-notice" role="status">
                        <span>{notice}</span>
                        <button className="notice-dismiss" onClick={() => setNotice('')} aria-label="Dismiss message">×</button>
                    </div>
                )}

                {checkingSession && !user && (
                    <div className="empty-panel">Checking your sign-in…</div>
                )}

                {!checkingSession && !user && (
                    <section className="content-card auth-gate">
                        <span className="eyebrow">WELCOME TO DINEFLOW</span>
                        <h1>Sign in to continue</h1>
                        <p>Sign in or create an account to see the menu, place orders, and make reservations.</p>
                        <div className="auth-gate-actions">
                            <button
                                className="button button-primary"
                                onClick={() => {
                                    setAuthError('');
                                    setAuthMessage('');
                                    setNotice('');
                                    setAuthMode('login');
                                }}
                            >
                                Sign in
                            </button>
                            <button
                                className="button button-outline"
                                onClick={() => {
                                    setAuthError('');
                                    setAuthMessage('');
                                    setNotice('');
                                    setAuthAccountType('customer');
                                    setAuthMode('register');
                                }}
                            >
                                Create account
                            </button>
                        </div>
                    </section>
                )}

                {user?.role === 'admin' && activeView === 'dashboard' && (
                    <section className="admin-dashboard platform-dashboard">
                        <div className="admin-dashboard-heading">
                            <div>
                                <span className="eyebrow">DINEFLOW PLATFORM</span>
                                <h1>Platform administration</h1>
                                <p className="page-intro">Approve restaurant owners, manage customer accounts and master categories, and review global sales.</p>
                            </div>
                            <button
                                className="button button-outline"
                                type="button"
                                onClick={() => setDashboardRefresh(current => current + 1)}
                                disabled={pageLoading}
                            >
                                {pageLoading ? 'Refreshing…' : 'Refresh'}
                            </button>
                        </div>
                        {adminDashboardError && (
                            <div className="admin-dashboard-error" role="alert">{adminDashboardError}</div>
                        )}
                        {platformUserError && (
                            <div className="admin-dashboard-error" role="alert">{platformUserError}</div>
                        )}
                        <div className="admin-stats-grid">
                            <article className="admin-stat-card admin-stat-orders">
                                <span>Global orders today</span>
                                <strong>{platformSummary ? platformSummary.orderCount : '—'}</strong>
                                <small>All restaurant activity</small>
                            </article>
                            <article className="admin-stat-card admin-stat-collected">
                                <span>Global collections today</span>
                                <strong>{platformSummary ? formatPrice(platformSummary.amountCollected) : '—'}</strong>
                                <small>Paid orders only</small>
                            </article>
                            <article className="admin-stat-card admin-stat-pending">
                                <span>Owner applications</span>
                                <strong>{platformSummary ? platformSummary.pendingOwners : '—'}</strong>
                                <small>Awaiting review</small>
                            </article>
                            <article className="admin-stat-card admin-stat-reservations">
                                <span>Platform accounts</span>
                                <strong>{platformSummary ? platformSummary.customers + platformSummary.owners : '—'}</strong>
                                <small>{platformSummary?.customers || 0} customers · {platformSummary?.owners || 0} owners</small>
                            </article>
                            <article className="admin-stat-card admin-stat-orders">
                                <span>Global orders · 30 days</span>
                                <strong>{platformSummary ? platformSummary.ordersLast30Days : '—'}</strong>
                                <small>Excludes cancelled orders</small>
                            </article>
                            <article className="admin-stat-card admin-stat-collected">
                                <span>Collections · 30 days</span>
                                <strong>{platformSummary ? formatPrice(platformSummary.amountCollectedLast30Days) : '—'}</strong>
                                <small>Paid orders only</small>
                            </article>
                        </div>

                        <div className="admin-workspace-grid">
                            <section className="content-card admin-queue">
                                <div className="admin-section-heading">
                                    <div>
                                        <span className="eyebrow">ACCOUNT CONTROL</span>
                                        <h2>User accounts</h2>
                                    </div>
                                    <span className="admin-table-count">{customerAccounts.length} accounts</span>
                                </div>
                                {pageLoading && platformUsers.length === 0 ? (
                                    <p className="muted">Loading platform accounts…</p>
                                ) : customerAccounts.length === 0 ? (
                                    <p className="muted">No customer accounts found.</p>
                                ) : (
                                    <div className="platform-user-list">
                                        {customerAccounts.map(account => (
                                            <article className="platform-user-row" key={account._id}>
                                                <div className="platform-user-main">
                                                    <strong>{account.name}</strong>
                                                    <span>{account.email}</span>
                                                    <span>Customer</span>
                                                </div>
                                                <div className="platform-user-controls">
                                                    <span className={`status-pill ${account.accountStatus === 'suspended' ? 'status-cancelled' : 'status-delivered'}`}>
                                                        {account.accountStatus}
                                                    </span>
                                                    {account.accountStatus === 'suspended' ? (
                                                        <button className="button button-outline button-small" type="button" onClick={() => updatePlatformUser(account._id, 'activate')}>Reactivate</button>
                                                    ) : (
                                                        <button className="button button-outline button-small" type="button" onClick={() => updatePlatformUser(account._id, 'suspend')}>Suspend</button>
                                                    )}
                                                </div>
                                            </article>
                                        ))}
                                    </div>
                                )}
                            </section>

                            <section className="content-card admin-queue">
                                <div className="admin-section-heading">
                                    <div>
                                        <span className="eyebrow">RESTAURANT OWNERS</span>
                                        <h2>Owners and applications</h2>
                                    </div>
                                    <span className="admin-table-count">{ownerAccountsAndApplications.length} owners</span>
                                </div>
                                {pageLoading && platformUsers.length === 0 ? (
                                    <p className="muted">Loading owner applications…</p>
                                ) : ownerAccountsAndApplications.length === 0 ? (
                                    <p className="muted">No restaurant owners or applications found.</p>
                                ) : (
                                    <div className="platform-user-list">
                                        {ownerAccountsAndApplications.map(account => {
                                            const pendingApplication = isPendingOwnerApplication(account);
                                            return (
                                                <article className="platform-user-row" key={account._id}>
                                                    <div className="platform-user-main">
                                                        <strong>{account.name}</strong>
                                                        <span>{account.email}</span>
                                                        <span>
                                                            {pendingApplication
                                                                ? `Restaurant application: ${account.restaurantName}`
                                                                : getRoleLabel(account.role)}
                                                        </span>
                                                    </div>
                                                    <div className="platform-user-controls">
                                                        <span className={`status-pill ${pendingApplication ? 'status-pending' : account.accountStatus === 'suspended' ? 'status-cancelled' : 'status-delivered'}`}>
                                                            {pendingApplication ? 'Awaiting review' : account.accountStatus}
                                                        </span>
                                                        {pendingApplication ? (
                                                            <>
                                                                <button className="button button-primary button-small" type="button" onClick={() => updatePlatformUser(account._id, 'approve-owner')}>Approve owner</button>
                                                                <button className="button button-outline button-small" type="button" onClick={() => updatePlatformUser(account._id, 'reject-owner')}>Reject</button>
                                                            </>
                                                        ) : account.accountStatus === 'suspended' ? (
                                                            <button className="button button-outline button-small" type="button" onClick={() => updatePlatformUser(account._id, 'activate')}>Reactivate</button>
                                                        ) : (
                                                            <button className="button button-outline button-small" type="button" onClick={() => updatePlatformUser(account._id, 'suspend')}>Suspend</button>
                                                        )}
                                                    </div>
                                                </article>
                                            );
                                        })}
                                    </div>
                                )}
                            </section>

                            <section className="content-card admin-queue">
                                <div className="admin-section-heading">
                                    <div>
                                        <span className="eyebrow">MASTER DATA</span>
                                        <h2>Menu categories</h2>
                                    </div>
                                    <span className="admin-table-count">{platformCategories.length} categories</span>
                                </div>
                                <form className="platform-category-form" onSubmit={addMasterCategory}>
                                    <label>
                                        New master category
                                        <input
                                            value={platformCategoryName}
                                            onChange={event => setPlatformCategoryName(event.target.value)}
                                            maxLength="80"
                                            placeholder="e.g. South Indian"
                                            required
                                        />
                                    </label>
                                    <button className="button button-primary button-small" type="submit">Add category</button>
                                </form>
                                {platformCategoryError && <p className="admin-table-error" role="alert">{platformCategoryError}</p>}
                                <div className="platform-category-list">
                                    {platformCategories.map(category => (
                                        <div className="platform-category-row" key={category._id}>
                                            {editingCategoryId === category._id ? (
                                                <input
                                                    value={editingCategoryName}
                                                    onChange={event => setEditingCategoryName(event.target.value)}
                                                    maxLength="80"
                                                    aria-label={`Edit ${category.name}`}
                                                />
                                            ) : <span>{category.name}</span>}
                                            <div className="owner-menu-row-actions">
                                                {editingCategoryId === category._id ? (
                                                    <>
                                                        <button className="link-button" type="button" onClick={() => saveMasterCategory(category)}>Save</button>
                                                        <button className="link-button" type="button" onClick={() => setEditingCategoryId('')}>Cancel</button>
                                                    </>
                                                ) : (
                                                    <>
                                                        <button
                                                            className="link-button"
                                                            type="button"
                                                            onClick={() => {
                                                                setEditingCategoryId(category._id);
                                                                setEditingCategoryName(category.name);
                                                            }}
                                                        >
                                                            Edit
                                                        </button>
                                                        <button className="link-button" type="button" onClick={() => deleteMasterCategory(category._id)}>Delete</button>
                                                    </>
                                                )}
                                            </div>
                                        </div>
                                    ))}
                                    {platformCategories.length === 0 && <p className="muted">No master categories created yet.</p>}
                                </div>
                            </section>
                        </div>

                    </section>
                )}

                {user?.role === 'restaurant_owner' && activeView === 'dashboard' && (
                    <section className="admin-dashboard">
                        <div className="admin-dashboard-heading">
                            <div>
                                <span className="eyebrow">RESTAURANT OWNER</span>
                                <h1>{user.restaurantName || 'Restaurant dashboard'}</h1>
                                <p className="page-intro">Manage today’s sales, kitchen orders, reservations, tables, and your digital menu.</p>
                            </div>
                            <button
                                className="button button-outline"
                                type="button"
                                onClick={() => setDashboardRefresh(current => current + 1)}
                                disabled={pageLoading}
                            >
                                {pageLoading ? 'Refreshing…' : 'Refresh'}
                            </button>
                        </div>

                        {adminDashboardError && (
                            <div className="admin-dashboard-error" role="alert">
                                <span>{adminDashboardError}</span>
                                <button
                                    className="button button-outline button-small"
                                    type="button"
                                    onClick={() => setDashboardRefresh(current => current + 1)}
                                >
                                    Try again
                                </button>
                            </div>
                        )}
                        {adminPollingError && (
                            <p className="admin-polling-error" role="status">
                                Live request updates paused: {adminPollingError}
                            </p>
                        )}

                        <div className="admin-stats-grid">
                            <article className="admin-stat-card admin-stat-orders">
                                <span>Orders today</span>
                                <strong>{todaySummary ? todaySummary.orderCount : '—'}</strong>
                                <small>Excludes cancelled orders</small>
                            </article>
                            <article className="admin-stat-card admin-stat-collected">
                                <span>Collected today</span>
                                <strong>{todaySummary ? formatPrice(todaySummary.amountCollected) : '—'}</strong>
                                <small>Paid orders only</small>
                            </article>
                            <article className="admin-stat-card admin-stat-pending">
                                <span>Open orders</span>
                                <strong>{orders.filter(order => !['delivered', 'cancelled'].includes(order.status)).length}</strong>
                                <small>Awaiting completion</small>
                            </article>
                            <article className="admin-stat-card admin-stat-reservations">
                                <span>Pending reservations</span>
                                <strong>{reservations.filter(reservation => reservation.status === 'pending').length}</strong>
                                <small>Need your review</small>
                            </article>
                            <article className="admin-stat-card admin-stat-orders">
                                <span>Orders · 30 days</span>
                                <strong>{todaySummary ? todaySummary.ordersLast30Days : '—'}</strong>
                                <small>Excludes cancelled orders</small>
                            </article>
                            <article className="admin-stat-card admin-stat-collected">
                                <span>Collections · 30 days</span>
                                <strong>{todaySummary ? formatPrice(todaySummary.amountCollectedLast30Days) : '—'}</strong>
                                <small>Paid orders only</small>
                            </article>
                        </div>

                        {pageLoading && !todaySummary && <div className="empty-panel">Loading admin dashboard…</div>}

                        <div className="admin-workspace-grid">
                            <section className="content-card admin-queue">
                                <div className="admin-section-heading">
                                    <div>
                                        <span className="eyebrow">ORDER QUEUE</span>
                                        <h2>Incoming orders</h2>
                                    </div>
                                    <button className="link-button" type="button" onClick={() => openView('orders')}>View all</button>
                                </div>
                                {pageLoading && orders.length === 0 ? (
                                    <p className="muted">Loading orders…</p>
                                ) : orders.length === 0 ? (
                                    <p className="muted">No order requests yet.</p>
                                ) : (
                                    <div className="admin-request-list">
                                        {orders.slice(0, 6).map(order => (
                                            <article className="admin-request-card" key={order._id}>
                                                <div className="admin-request-heading">
                                                    <div>
                                                        <strong>Order #{String(order._id).slice(-6).toUpperCase()}</strong>
                                                        <span>{order.customer?.name || 'Customer'} · {new Date(order.createdAt).toLocaleString()}</span>
                                                    </div>
                                                    <span className={getStatusPillClass(order.status)}>
                                                        {getOrderStatusLabel(order.status)}
                                                    </span>
                                                </div>
                                                <p>{(order.items || []).map(item => `${item.quantity} × ${item.name}`).join(', ')}</p>
                                                <div className="admin-request-footer">
                                                    <span>{order.paymentStatus} · {order.paymentMethod}</span>
                                                    <strong>{formatPrice(order.total)}</strong>
                                                </div>
                                                {order.deliveryAddress && <p className="admin-request-address">{order.deliveryAddress}</p>}
                                                {(order.status === 'pending_confirmation' ||
                                                    (!['delivered', 'cancelled'].includes(order.status)) ||
                                                    (user.role === 'restaurant_owner' && order.paymentStatus !== 'paid')) && (
                                                    <div className="admin-request-actions">
                                                        {order.status === 'pending_confirmation' && user.role === 'restaurant_owner' && (
                                                            <button
                                                                className="button button-primary button-small"
                                                                type="button"
                                                                onClick={() => updateOrderStatus(order._id, 'placed')}
                                                            >
                                                                Confirm order
                                                            </button>
                                                        )}
                                                        {order.status !== 'pending_confirmation' &&
                                                            !['delivered', 'cancelled'].includes(order.status) && (
                                                            <select
                                                                className="owner-order-status-select"
                                                                aria-label={`Update order ${String(order._id).slice(-6)} status`}
                                                                value={order.status}
                                                                onChange={event => updateOrderStatus(order._id, event.target.value)}
                                                            >
                                                                {['placed', 'accepted', 'preparing', 'ready', 'served', 'delivered', 'cancelled'].map(status => (
                                                                    <option value={status} key={status}>{status}</option>
                                                                ))}
                                                            </select>
                                                        )}
                                                        {user.role === 'restaurant_owner' &&
                                                            order.status !== 'pending_confirmation' &&
                                                            order.paymentStatus !== 'paid' && (
                                                            <button
                                                                className="button button-outline button-small"
                                                                type="button"
                                                                onClick={() => markOrderPaid(order._id)}
                                                            >
                                                                Mark paid
                                                            </button>
                                                        )}
                                                    </div>
                                                )}
                                                <div className="owner-billing-actions">
                                                    {getInvoiceForOrder(order._id) ? (
                                                        <button className="button button-outline button-small" type="button" onClick={() => setActiveInvoice(getInvoiceForOrder(order._id))}>
                                                            View invoice
                                                        </button>
                                                    ) : (
                                                        <button className="button button-outline button-small" type="button" onClick={() => createInvoice(order._id)}>
                                                            Create invoice
                                                        </button>
                                                    )}
                                                </div>
                                            </article>
                                        ))}
                                    </div>
                                )}
                            </section>

                            <section className="content-card admin-queue">
                                <div className="admin-section-heading">
                                    <div>
                                        <span className="eyebrow">TABLE BOOKINGS</span>
                                        <h2>Reservation requests</h2>
                                    </div>
                                    <button className="link-button" type="button" onClick={() => openView('reservations')}>View all</button>
                                </div>
                                {pageLoading && reservations.length === 0 ? (
                                    <p className="muted">Loading reservations…</p>
                                ) : reservations.length === 0 ? (
                                    <p className="muted">No reservation requests yet.</p>
                                ) : (
                                    <div className="admin-request-list">
                                        {reservations.slice(0, 6).map(reservation => (
                                            <article className="admin-request-card" key={reservation._id}>
                                                <div className="admin-request-heading">
                                                    <div>
                                                        <strong>{reservation.customer?.name || 'Customer'} · {reservation.partySize} guests</strong>
                                                        <span>{new Date(reservation.date).toLocaleString()} · {reservation.durationHours || 2}h</span>
                                                    </div>
                                                    <span className={getStatusPillClass(reservation.status)}>{reservation.status}</span>
                                                </div>
                                                {reservation.notes && <p>{reservation.notes}</p>}
                                                {reservation.table?.number && (
                                                    <p className="admin-request-address">Table {reservation.table.number}</p>
                                                )}
                                                {reservation.status === 'pending' && (
                                                    <>
                                                        {!tables.some(table =>
                                                            table.status === 'available' && table.seats >= reservation.partySize
                                                        ) && (
                                                            <p className="admin-table-warning">
                                                                Add an available table with at least {reservation.partySize} seats before confirming.
                                                            </p>
                                                        )}
                                                        <div className="reservation-actions">
                                                            <button
                                                                className="button button-primary button-small"
                                                                type="button"
                                                                disabled={!tables.some(table =>
                                                                    table.status === 'available' && table.seats >= reservation.partySize
                                                                )}
                                                                onClick={() => updateReservationStatus(reservation._id, 'confirmed')}
                                                            >
                                                                Confirm &amp; assign table
                                                            </button>
                                                            <button
                                                                className="button button-outline button-small"
                                                                type="button"
                                                                onClick={() => updateReservationStatus(reservation._id, 'cancelled')}
                                                            >
                                                                Decline
                                                            </button>
                                                        </div>
                                                    </>
                                                )}
                                                {reservation.status === 'confirmed' && (
                                                    <button
                                                        className="button button-outline button-small"
                                                        type="button"
                                                        onClick={() => updateReservationStatus(reservation._id, 'completed')}
                                                    >
                                                        Mark completed
                                                    </button>
                                                )}
                                            </article>
                                        ))}
                                    </div>
                                )}
                            </section>
                        </div>

                        <section className="content-card admin-table-management">
                            <div className="admin-section-heading">
                                <div>
                                    <span className="eyebrow">RESTAURANT SETUP</span>
                                    <h2>Table inventory</h2>
                                </div>
                                <span className="admin-table-count">{tables.length} {tables.length === 1 ? 'table' : 'tables'}</span>
                            </div>
                            <p className="admin-table-help">
                                Reservation confirmation automatically assigns an available table with enough seats. Add tables here before approving requests.
                            </p>
                            {tableError && <p className="admin-table-error" role="alert">{tableError}</p>}
                            <div className="admin-table-content">
                                <div className="admin-table-list">
                                    {tables.length === 0 ? (
                                        <p className="muted">No tables are configured yet. Add at least one table to confirm reservations.</p>
                                    ) : tables.map(table => (
                                        <div className="admin-table-item" key={table._id}>
                                            <strong>Table {table.number}</strong>
                                            <span>{table.seats} seats</span>
                                            <select
                                                aria-label={`Table ${table.number} status`}
                                                value={table.status}
                                                onChange={event => updateRestaurantTableStatus(table._id, event.target.value)}
                                            >
                                                <option value="available">Available</option>
                                                <option value="occupied">Occupied</option>
                                                <option value="reserved">Reserved</option>
                                            </select>
                                            <button className="link-button" type="button" onClick={() => deleteRestaurantTable(table._id)}>
                                                Remove
                                            </button>
                                        </div>
                                    ))}
                                </div>
                                <form className="admin-table-form" onSubmit={addRestaurantTable}>
                                    <label>
                                        Table number
                                        <input
                                            type="number"
                                            min="1"
                                            step="1"
                                            value={tableForm.number}
                                            onChange={event => setTableForm(current => ({ ...current, number: event.target.value }))}
                                            disabled={tableSaving}
                                            required
                                        />
                                    </label>
                                    <label>
                                        Seats
                                        <input
                                            type="number"
                                            min="1"
                                            max="100"
                                            step="1"
                                            value={tableForm.seats}
                                            onChange={event => setTableForm(current => ({ ...current, seats: event.target.value }))}
                                            disabled={tableSaving}
                                            required
                                        />
                                    </label>
                                    <button className="button button-primary" type="submit" disabled={tableSaving}>
                                        {tableSaving ? 'Adding…' : 'Add table'}
                                    </button>
                                </form>
                            </div>
                        </section>

                        <div className="owner-management-grid">
                            <section className="content-card owner-management-card">
                                <div className="admin-section-heading">
                                    <div>
                                        <span className="eyebrow">STOCK CONTROL</span>
                                        <h2>Inventory</h2>
                                    </div>
                                    <span className="admin-table-count">{inventoryItems.length} items</span>
                                </div>
                                {inventoryError && <p className="admin-table-error" role="alert">{inventoryError}</p>}
                                <div className="owner-inventory-list">
                                    {inventoryItems.length === 0 ? <p className="muted">Add ingredients and supplies to start tracking stock.</p> : inventoryItems.map(item => (
                                        <article className="owner-inventory-row" key={item._id}>
                                            <div>
                                                <strong>{item.name}</strong>
                                                <span>{item.quantity} {item.unit} · {formatPrice(item.unitCost)} per {item.unit}</span>
                                                {item.supplier && <span>Supplier: {item.supplier}</span>}
                                            </div>
                                            <div className="owner-inventory-actions">
                                                <span className={`inventory-stock-pill${item.quantity <= item.lowStockAt ? ' low' : ''}`}>
                                                    {item.quantity <= item.lowStockAt ? 'Low stock' : 'In stock'}
                                                </span>
                                                <button className="button button-outline button-small" type="button" onClick={() => startInventoryEdit(item)}>Edit</button>
                                                <button className="link-button" type="button" onClick={() => deleteInventoryItem(item._id)}>Delete</button>
                                            </div>
                                        </article>
                                    ))}
                                </div>
                                <form className="owner-inventory-form" onSubmit={saveInventoryItem}>
                                    <label>
                                        Item
                                        <input value={inventoryDraft.name} onChange={event => setInventoryDraft(current => ({ ...current, name: event.target.value }))} maxLength="120" required />
                                    </label>
                                    <label>
                                        Unit
                                        <input value={inventoryDraft.unit} onChange={event => setInventoryDraft(current => ({ ...current, unit: event.target.value }))} maxLength="24" placeholder="kg, litre, piece" required />
                                    </label>
                                    <label>
                                        On hand
                                        <input type="number" min="0" step="0.01" value={inventoryDraft.quantity} onChange={event => setInventoryDraft(current => ({ ...current, quantity: event.target.value }))} required />
                                    </label>
                                    <label>
                                        Low-stock threshold
                                        <input type="number" min="0" step="0.01" value={inventoryDraft.lowStockAt} onChange={event => setInventoryDraft(current => ({ ...current, lowStockAt: event.target.value }))} required />
                                    </label>
                                    <label>
                                        Unit cost (INR)
                                        <input type="number" min="0" step="0.01" value={inventoryDraft.unitCost} onChange={event => setInventoryDraft(current => ({ ...current, unitCost: event.target.value }))} required />
                                    </label>
                                    <label>
                                        Supplier
                                        <input value={inventoryDraft.supplier} onChange={event => setInventoryDraft(current => ({ ...current, supplier: event.target.value }))} maxLength="120" />
                                    </label>
                                    <div className="owner-menu-form-actions owner-menu-wide">
                                        {editingInventoryId && <button className="button button-outline" type="button" onClick={resetInventoryDraft}>Cancel</button>}
                                        <button className="button button-primary" type="submit" disabled={inventorySaving}>
                                            {inventorySaving ? 'Saving…' : editingInventoryId ? 'Save inventory' : 'Add stock item'}
                                        </button>
                                    </div>
                                </form>
                            </section>

                            <section className="content-card owner-management-card">
                                <div className="admin-section-heading">
                                    <div>
                                        <span className="eyebrow">BILLING</span>
                                        <h2>Invoices</h2>
                                    </div>
                                    <span className="admin-table-count">{invoices.length} invoices</span>
                                </div>
                                <div className="owner-inventory-list">
                                    {invoices.length === 0 ? <p className="muted">Create an invoice from an order in your kitchen queue.</p> : invoices.map(invoice => (
                                        <article className="owner-inventory-row" key={invoice._id}>
                                            <div>
                                                <strong>{invoice.invoiceNumber}</strong>
                                                <span>{invoice.customerName} · {new Date(invoice.createdAt).toLocaleDateString()}</span>
                                                <span>{invoice.paymentStatus} · {formatPrice(invoice.total)}</span>
                                            </div>
                                            <button className="button button-outline button-small" type="button" onClick={() => setActiveInvoice(invoice)}>View / print</button>
                                        </article>
                                    ))}
                                </div>
                            </section>

                            <section className="content-card owner-management-card owner-payments-card">
                                <div className="admin-section-heading">
                                    <div>
                                        <span className="eyebrow">RESTAURANT FINANCE</span>
                                        <h2>Payments</h2>
                                    </div>
                                    <span className="admin-table-count">{paymentRecords.orders.length + paymentRecords.attempts.length} records</span>
                                </div>
                                <div className="owner-inventory-list">
                                    {paymentRecords.orders.map(order => (
                                        <article className="payment-record-row" key={`order-payment-${order._id}`}>
                                            <div className="payment-record-main">
                                                <div className="payment-record-heading">
                                                    <strong>Order #{String(order._id).slice(-6).toUpperCase()}</strong>
                                                    <span>{order.customer?.name || 'Customer'}</span>
                                                </div>
                                                <div className="payment-record-meta">
                                                    <span className="payment-record-method">{order.paymentMethod}</span>
                                                    <span className={`payment-record-status payment-record-status-${order.paymentStatus}`}>{order.paymentStatus}</span>
                                                    <span>{new Date(order.createdAt).toLocaleString()}</span>
                                                </div>
                                            </div>
                                            <div className="payment-record-actions">
                                                <strong>{formatPrice(order.total)}</strong>
                                                {order.paymentMethod !== 'upi' && order.paymentStatus !== 'paid' && (
                                                    <button className="button button-outline button-small" type="button" onClick={() => markOrderPaid(order._id)}>Mark collected</button>
                                                )}
                                            </div>
                                        </article>
                                    ))}
                                    {paymentRecords.attempts.map(attempt => (
                                        <article className="payment-record-row" key={`payment-attempt-${attempt._id}`}>
                                            <div className="payment-record-main">
                                                <div className="payment-record-heading">
                                                    <strong>Online payment</strong>
                                                    <span>{attempt.customer?.name || 'Customer'}</span>
                                                </div>
                                                <div className="payment-record-meta">
                                                    <span className="payment-record-method">UPI</span>
                                                    <span className={`payment-record-status payment-record-status-${attempt.status}`}>{attempt.status}</span>
                                                    <span>{new Date(attempt.createdAt).toLocaleString()}</span>
                                                </div>
                                            </div>
                                            <div className="payment-record-actions">
                                                <strong>{formatPrice(attempt.total)}</strong>
                                            </div>
                                        </article>
                                    ))}
                                    {!paymentRecords.orders.length && !paymentRecords.attempts.length && <p className="muted">No payment records yet.</p>}
                                </div>
                            </section>

                            <section className="content-card owner-management-card">
                                <div className="admin-section-heading">
                                    <div>
                                        <span className="eyebrow">RESTAURANT PROFILE</span>
                                        <h2>Business details</h2>
                                    </div>
                                </div>
                                <form className="owner-profile-form" onSubmit={updateRestaurantProfile}>
                                    <label>
                                        Restaurant name
                                        <input value={restaurantNameDraft} onChange={event => setRestaurantNameDraft(event.target.value)} maxLength="120" required />
                                    </label>
                                    <button className="button button-primary" type="submit">Save details</button>
                                </form>
                            </section>
                        </div>
                    </section>
                )}

                {user && activeView === 'menu' && (
                    <>
                        {isRestaurantOwner && (
                            <section className="content-card owner-menu-management">
                                <span className="eyebrow">RESTAURANT OPERATIONS</span>
                                <h1>Manage digital menu</h1>
                                <p className="page-intro">Add, edit, publish, or remove menu items. Categories are managed centrally by the platform admin.</p>
                                {menuManagementError && <p className="admin-table-error" role="alert">{menuManagementError}</p>}
                                <form className="owner-menu-form" onSubmit={saveMenuItem}>
                                    <label>
                                        Item name
                                        <input value={menuDraft.name} onChange={event => setMenuDraft(current => ({ ...current, name: event.target.value }))} maxLength="120" required />
                                    </label>
                                    <label>
                                        Price (INR)
                                        <input type="number" min="0" step="0.01" value={menuDraft.price} onChange={event => setMenuDraft(current => ({ ...current, price: event.target.value }))} required />
                                    </label>
                                    <label>
                                        Category
                                        <select value={menuDraft.category} onChange={event => setMenuDraft(current => ({ ...current, category: event.target.value }))}>
                                            <option value="">Uncategorized</option>
                                            {platformCategories.map(category => <option value={category._id} key={category._id}>{category.name}</option>)}
                                        </select>
                                    </label>
                                    <label>
                                        Food type
                                        <select value={menuDraft.foodType} onChange={event => setMenuDraft(current => ({ ...current, foodType: event.target.value }))}>
                                            <option value="">Choose type</option>
                                            <option value="Veg">Veg</option>
                                            <option value="Non-Veg">Non-Veg</option>
                                        </select>
                                    </label>
                                    <label className="owner-menu-wide">
                                        Description
                                        <textarea rows="2" value={menuDraft.description} onChange={event => setMenuDraft(current => ({ ...current, description: event.target.value }))} maxLength="500" />
                                    </label>
                                    <label>
                                        Subcategory
                                        <input value={menuDraft.foodSubcategory} onChange={event => setMenuDraft(current => ({ ...current, foodSubcategory: event.target.value }))} maxLength="80" />
                                    </label>
                                    <label>
                                        Image URL
                                        <input type="url" value={menuDraft.imageUrl} onChange={event => setMenuDraft(current => ({ ...current, imageUrl: event.target.value }))} />
                                    </label>
                                    <label className="owner-menu-availability">
                                        <input type="checkbox" checked={menuDraft.available} onChange={event => setMenuDraft(current => ({ ...current, available: event.target.checked }))} />
                                        Visible to customers
                                    </label>
                                    <div className="owner-menu-form-actions owner-menu-wide">
                                        {editingMenuItemId && <button className="button button-outline" type="button" onClick={resetMenuItemDraft}>Cancel edit</button>}
                                        <button className="button button-primary" type="submit" disabled={menuSaving}>
                                            {menuSaving ? 'Saving…' : editingMenuItemId ? 'Save changes' : 'Add menu item'}
                                        </button>
                                    </div>
                                </form>
                                <div className="owner-menu-list">
                                    {menu.length === 0 ? <p className="muted">No menu items have been added.</p> : menu.map(item => (
                                        <article className="owner-menu-row" key={item._id}>
                                            <div>
                                                <strong>{item.name}</strong>
                                                <span>{getCategoryName(item.category) || 'Uncategorized'} · {formatPrice(item.price)} · {item.available === false ? 'Hidden' : 'Visible'}</span>
                                            </div>
                                            <div className="owner-menu-row-actions">
                                                <button className="button button-outline button-small" type="button" onClick={() => startMenuItemEdit(item)}>Edit</button>
                                                <button className="button button-outline button-small" type="button" onClick={() => deleteMenuItem(item._id)}>Delete</button>
                                            </div>
                                        </article>
                                    ))}
                                </div>
                            </section>
                        )}
                        <section className="welcome-banner">
                            <div>
                                <span className="eyebrow">{isRestaurantOwner ? 'YOUR RESTAURANT MENU' : 'FRESHLY PREPARED, JUST FOR YOU'}</span>
                                <h1>{isRestaurantOwner ? 'Digital menu preview' : 'Forget the world find ur happiness'}</h1>
                                <p>{isRestaurantOwner ? 'Preview the items your customers can order.' : 'Explore the menu and order your favorites from DineFlow.'}</p>
                            </div>
                            <span className="banner-illustration" aria-hidden="true">🍽️</span>
                        </section>

                        <div className="menu-layout">
                            <section className="menu-section">
                                <div className="section-heading">
                                    <div>
                                        <span className="eyebrow">OUR KITCHEN</span>
                                        <h2>Popular menu</h2>
                                    </div>
                                </div>
                                <nav className="menu-category-nav" aria-label="Menu categories">
                                    {menuNavCategories.map(option => (
                                        <button
                                            type="button"
                                            className={menuCategory === option.id ? 'menu-category-link active' : 'menu-category-link'}
                                            aria-pressed={menuCategory === option.id}
                                            key={option.id}
                                            onClick={() => setMenuCategory(option.id)}
                                        >
                                            {option.label}
                                        </button>
                                    ))}
                                </nav>

                                {menuLoading ? (
                                    <div className="empty-panel">Loading the menu…</div>
                                ) : menuError ? (
                                    <div className="empty-panel error-panel">{menuError}</div>
                                ) : visibleMenu.length === 0 ? (
                                    <div className="empty-panel">
                                        <span className="empty-icon">🥗</span>
                                        <h3>The menu is being prepared</h3>
                                        <p>There are no available menu items yet. Please check back soon.</p>
                                    </div>
                                ) : (
                                    <div className="menu-category-groups">
                                        {groupedMenu.map(group => (
                                            <section className="menu-category-group" key={group.name}>
                                                <div className="menu-category-group-heading">
                                                    <h3>{group.name}</h3>
                                                    <span>{group.items.length} {group.items.length === 1 ? 'item' : 'items'}</span>
                                                </div>
                                                <div className="menu-grid">
                                                    {group.items.map(item => {
                                                        const imageUrl = getMenuImage(item);
                                                        const foodProfile = getFoodProfile(item);
                                                        const quantity = cart[String(item._id)] || 0;

                                                        return (
                                                            <article className="menu-card" key={item._id}>
                                                                <div className="menu-image">
                                                                    <MenuPhoto url={imageUrl} name={item.name} />
                                                                </div>
                                                                <div className="menu-card-body">
                                                                    <div className="menu-card-title">
                                                                        <h3>{item.name}</h3>
                                                                        <span className="price">{formatPrice(item.price)}</span>
                                                                    </div>
                                                                    <div className="product-tags" aria-label={`${foodProfile.diet}, ${foodProfile.category}`}>
                                                                        <span className={`product-tag ${foodProfile.diet === 'Veg' ? 'product-tag-veg' : 'product-tag-non-veg'}`}>
                                                                            {foodProfile.diet}
                                                                        </span>
                                                                        <span className="product-tag product-tag-category">{foodProfile.category}</span>
                                                                    </div>
                                                                    <p>{item.description || 'Made fresh in our kitchen.'}</p>
                                                                    {user.role === 'customer' && <button
                                                                        className="button button-primary add-button"
                                                                        onClick={() => addToCart(String(item._id))}
                                                                        disabled={quantity >= maxQuantityPerItem}
                                                                    >
                                                                        {quantity >= maxQuantityPerItem
                                                                            ? 'Maximum 5 in cart'
                                                                            : quantity
                                                                                ? <>Add another <span className="add-button-count">{quantity}</span> in cart</>
                                                                                : 'Add to cart'}
                                                                    </button>}
                                                                </div>
                                                            </article>
                                                        );
                                                    })}
                                                </div>
                                            </section>
                                        ))}
                                    </div>
                                )}
                            </section>

                        </div>
                    </>
                )}

                {user && activeView === 'reservations' && (
                    <section className="content-card reservation-page">
                        <span className="eyebrow">{isReservationStaff ? 'STAFF MANAGEMENT' : 'SAVE YOUR SEAT'}</span>
                        <h1>{isReservationStaff ? 'Reservation requests' : 'Make a reservation'}</h1>
                        <p className="page-intro">
                            {isReservationStaff
                                ? 'Review incoming requests and confirm or decline each reservation.'
                                : 'Choose a time and party size. We’ll send your request to the restaurant.'}
                        </p>
                        {!isReservationStaff && (
                            <form className="reservation-form" onSubmit={submitReservation}>
                                <label>
                                    Date and time
                                    <input
                                        type="datetime-local"
                                        min={toLocalDateTime(new Date())}
                                        value={reservationForm.date}
                                        onChange={event => {
                                            setReservationForm({ ...reservationForm, date: event.target.value });
                                            setSelectedReservationTableId('');
                                            setInspectedReservationTableId('');
                                        }}
                                        required
                                    />
                                </label>
                                <label>
                                    Number of guests
                                    <input
                                        type="number"
                                        min="1"
                                        max="20"
                                        value={reservationForm.partySize}
                                        onChange={event => {
                                            setReservationForm({ ...reservationForm, partySize: event.target.value });
                                            setSelectedReservationTableId('');
                                            setInspectedReservationTableId('');
                                        }}
                                        required
                                    />
                                </label>
                                <label>
                                    Booking duration (hours)
                                    <input
                                        type="number"
                                        min="0.5"
                                        max="12"
                                        step="0.5"
                                        value={reservationForm.durationHours}
                                        onChange={event => {
                                            setReservationForm({ ...reservationForm, durationHours: event.target.value });
                                            setSelectedReservationTableId('');
                                            setInspectedReservationTableId('');
                                        }}
                                        required
                                    />
                                </label>
                                <fieldset className="reservation-table-picker full-width">
                                    <legend>Choose a table</legend>
                                    <p className="reservation-table-intro">
                                        Select an available table for {reservationForm.partySize || 0} guests. Click any table to see its details.
                                    </p>
                                    {reservationTablesError ? (
                                        <p className="admin-table-error" role="alert">{reservationTablesError}</p>
                                    ) : reservationTablesLoading ? (
                                        <p className="muted">Checking table availability…</p>
                                    ) : reservationTables.length === 0 ? (
                                        <p className="muted">No tables are configured yet.</p>
                                    ) : (
                                        <div className="reservation-table-grid">
                                            {reservationTables.map(table => {
                                                const isBookable =
                                                    table.availability === 'available' && table.fitsPartySize;
                                                const isChosen = String(table._id) === selectedReservationTableId;
                                                const statusLabel = table.availability === 'booked'
                                                    ? 'Booked'
                                                    : table.availability === 'unavailable'
                                                        ? 'Unavailable'
                                                        : table.fitsPartySize
                                                            ? 'Available'
                                                            : 'Too small';

                                                return (
                                                    <button
                                                        className={`reservation-table-card ${table.availability}${table.availability === 'available' && !table.fitsPartySize ? ' too-small' : ''}${isChosen ? ' selected' : ''}`}
                                                        type="button"
                                                        key={table._id}
                                                        aria-pressed={isChosen}
                                                        onClick={() => {
                                                            setInspectedReservationTableId(String(table._id));
                                                            setSelectedReservationTableId(isBookable ? String(table._id) : '');
                                                        }}
                                                    >
                                                        <strong>Table {table.number}</strong>
                                                        <span>{table.seats} seats</span>
                                                        <span className="reservation-table-status">{statusLabel}</span>
                                                    </button>
                                                );
                                            })}
                                        </div>
                                    )}
                                    {inspectedReservationTable && (
                                        <div className="reservation-table-details" aria-live="polite">
                                            <strong>Table {inspectedReservationTable.number}</strong>
                                            <span>{inspectedReservationTable.seats} seats</span>
                                            <span>
                                                {inspectedReservationTable.availability === 'booked'
                                                    ? 'Booked for this time'
                                                    : inspectedReservationTable.availability === 'unavailable'
                                                        ? 'Currently unavailable'
                                                        : inspectedReservationTable.fitsPartySize
                                                            ? 'Available for your reservation'
                                                            : `Available, but seats ${inspectedReservationTable.seats} (need ${reservationForm.partySize})`}
                                            </span>
                                        </div>
                                    )}
                                </fieldset>
                                <label className="full-width">
                                    Notes <span className="optional-label">(optional)</span>
                                    <textarea
                                        rows="3"
                                        value={reservationForm.notes}
                                        onChange={event => setReservationForm({ ...reservationForm, notes: event.target.value })}
                                        placeholder="Allergies, seating preferences, or special occasions"
                                    />
                                </label>
                                <button
                                    className="button button-primary"
                                    type="submit"
                                    disabled={!selectedReservationTableId || reservationTablesLoading}
                                >
                                    {selectedReservationTableId ? 'Request selected table' : 'Select a table to continue'}
                                </button>
                            </form>
                        )}

                        <div className="history-section">
                            <h2>{isReservationStaff ? 'Incoming requests' : 'Your reservations'}</h2>
                            {pageLoading ? <p className="muted">Loading reservations…</p> : reservations.length === 0 ? (
                                <p className="muted">
                                    {isReservationStaff
                                        ? 'There are no reservation requests to review.'
                                        : 'Your reservation requests will appear here.'}
                                </p>
                            ) : reservations.map(reservation => (
                                <div className="history-row" key={reservation._id}>
                                    <div>
                                        <strong>{new Date(reservation.date).toLocaleString()}</strong>
                                        <span>
                                            {reservation.partySize} guests · {reservation.durationHours || 2}h
                                            {reservation.table?.number ? ` · Table ${reservation.table.number}` : ''}
                                            {!reservation.table && reservation.status === 'pending' ? ' · Table assigned on confirmation' : ''}
                                            {reservation.notes ? ` · ${reservation.notes}` : ''}
                                        </span>
                                        {isReservationStaff && (
                                            <span>Requested by {reservation.customer?.name || 'Customer'}</span>
                                        )}
                                    </div>
                                    <div className="reservation-status">
                                        <span className={getStatusPillClass(reservation.status)}>{reservation.status}</span>
                                        {isReservationStaff && reservation.status === 'pending' && (
                                            <div className="reservation-actions">
                                                <button
                                                    className="button button-primary button-small"
                                                    onClick={() => updateReservationStatus(reservation._id, 'confirmed')}
                                                >
                                                    Confirm
                                                </button>
                                                <button
                                                    className="button button-outline button-small"
                                                    onClick={() => updateReservationStatus(reservation._id, 'cancelled')}
                                                >
                                                    Decline
                                                </button>
                                            </div>
                                        )}
                                        {isReservationStaff && reservation.status === 'confirmed' && (
                                            <button
                                                className="button button-outline button-small"
                                                onClick={() => updateReservationStatus(reservation._id, 'completed')}
                                            >
                                                Mark completed
                                            </button>
                                        )}
                                    </div>
                                </div>
                            ))}
                        </div>
                    </section>
                )}

                {user && activeView === 'orders' && (
                    <section className="content-card orders-page">
                        <span className="eyebrow">YOUR DINEFLOW ACTIVITY</span>
                        <h1>{isOrderStaff ? 'Order management' : 'My orders'}</h1>
                        <p className="page-intro">
                            {isOrderStaff
                                ? 'Update each order after it has been delivered.'
                                : 'Order requests show as awaiting confirmation until the restaurant approves them.'}
                        </p>
                        {pageLoading ? <div className="empty-panel">Loading your orders…</div> : orders.length === 0 ? (
                            <div className="empty-panel">
                                <span className="empty-icon">🍴</span>
                                <h3>{isOrderStaff ? 'No orders to manage' : 'No orders yet'}</h3>
                                {!isOrderStaff && <p>When you place an order, it will show up here.</p>}
                                {!isOrderStaff && <button className="button button-primary" onClick={() => openView('menu')}>Browse menu</button>}
                            </div>
                        ) : (
                            <div className="order-list">
                                {orders.map(order => (
                                    <article className="order-card" key={order._id}>
                                        <div className="order-card-heading">
                                            <div>
                                                <strong>Order #{String(order._id).slice(-6).toUpperCase()}</strong>
                                                <span>{new Date(order.createdAt).toLocaleString()}</span>
                                            </div>
                                            <div className="order-status-area">
                                                <span className={getStatusPillClass(order.status)}>
                                                    {getOrderStatusLabel(order.status)}
                                                </span>
                                                {isRestaurantOwner && order.status === 'pending_confirmation' && (
                                                    <button
                                                        className="button button-primary button-small"
                                                        onClick={() => updateOrderStatus(order._id, 'placed')}
                                                    >
                                                        Confirm order
                                                    </button>
                                                )}
                                                {isOrderStaff &&
                                                    order.status !== 'pending_confirmation' &&
                                                    !['delivered', 'cancelled'].includes(order.status) && (
                                                    <select
                                                        className="owner-order-status-select"
                                                        aria-label={`Update order ${String(order._id).slice(-6)} status`}
                                                        value={order.status}
                                                        onChange={event => updateOrderStatus(order._id, event.target.value)}
                                                    >
                                                        {['placed', 'accepted', 'preparing', 'ready', 'served', 'delivered', 'cancelled'].map(status => (
                                                            <option value={status} key={status}>{status}</option>
                                                        ))}
                                                    </select>
                                                )}
                                            </div>
                                        </div>
                                        <div className="order-lines">
                                            {order.items.map((item, index) => (
                                                <div key={`${order._id}-${index}`}>
                                                    <span>{item.quantity} × {item.name}</span>
                                                    <span>{formatPrice(item.quantity * item.unitPrice)}</span>
                                                </div>
                                            ))}
                                        </div>
                                        <div className="order-card-total">
                                            <span>{order.paymentStatus} · {order.paymentMethod}</span>
                                            <strong>{formatPrice(order.total)}</strong>
                                        </div>
                                        {order.deliveryAddress && (
                                            <p className="order-address">
                                                <strong>Deliver to:</strong> {order.deliveryAddress}
                                            </p>
                                        )}
                                        {isRestaurantOwner &&
                                            order.status !== 'pending_confirmation' &&
                                            order.paymentStatus !== 'paid' && (
                                            <button
                                                className="button button-outline button-small"
                                                type="button"
                                                onClick={() => markOrderPaid(order._id)}
                                            >
                                                Mark payment collected
                                            </button>
                                        )}
                                    </article>
                                ))}
                            </div>
                        )}
                        {!isOrderStaff && (
                            <section className="customer-invoices" aria-labelledby="customer-invoices-title">
                                <div className="customer-invoices-heading">
                                    <div>
                                        <span className="eyebrow">BILLING</span>
                                        <h2 id="customer-invoices-title">My invoices</h2>
                                    </div>
                                    <span className="admin-table-count">{invoices.length} invoices</span>
                                </div>
                                {invoices.length === 0 ? (
                                    <p className="muted">Invoices from your restaurant orders will appear here when available.</p>
                                ) : (
                                    <div className="customer-invoice-list">
                                        {invoices.map(invoice => (
                                            <article className="customer-invoice-row" key={invoice._id}>
                                                <div>
                                                    <strong>{invoice.invoiceNumber}</strong>
                                                    <span>{invoice.restaurantName} · {new Date(invoice.createdAt).toLocaleDateString()}</span>
                                                    <span>{invoice.paymentStatus} · {formatPrice(invoice.total)}</span>
                                                </div>
                                                <div className="customer-invoice-actions">
                                                    <button
                                                        className="button button-outline button-small"
                                                        type="button"
                                                        onClick={() => {
                                                            setInvoicePrintRequested(false);
                                                            setActiveInvoice(invoice);
                                                        }}
                                                    >
                                                        View
                                                    </button>
                                                    <button
                                                        className="button button-primary button-small"
                                                        type="button"
                                                        onClick={() => {
                                                            setActiveInvoice(invoice);
                                                            setInvoicePrintRequested(true);
                                                        }}
                                                    >
                                                        Download PDF
                                                    </button>
                                                </div>
                                            </article>
                                        ))}
                                    </div>
                                )}
                            </section>
                        )}
                    </section>
                )}
            </main>

            {user?.role === 'customer' && customerStatusNotifications.length > 0 && (
                <div className="customer-status-toast-backdrop" aria-live="assertive">
                    <section className="customer-status-toast" role="status" aria-label="Order status update">
                        <button
                            className="customer-status-toast-close"
                            type="button"
                            onClick={() => setCustomerStatusNotifications([])}
                            aria-label="Dismiss order status updates"
                        >
                            ×
                        </button>
                        <span className="eyebrow">ORDER UPDATE</span>
                        <h2>Your order status changed</h2>
                        <div className="customer-status-toast-list">
                            {customerStatusNotifications.map(update => {
                                const statusLabel = getOrderStatusLabel(update.status);
                                return (
                                    <p key={update.orderId}>
                                        Order #{update.orderId.slice(-6).toUpperCase()} is now{' '}
                                        <strong>{statusLabel.charAt(0).toUpperCase() + statusLabel.slice(1)}</strong>
                                    </p>
                                );
                            })}
                        </div>
                    </section>
                </div>
            )}

            {isRestaurantOwner && adminNotifications.length > 0 && (
                <aside className="admin-notification-stack" aria-live="polite" aria-label="New restaurant requests">
                    {adminNotifications.map(notification => (
                        <article className={`admin-notification admin-notification-${notification.type}`} key={notification.id}>
                            <span className="admin-notification-icon" aria-hidden="true">
                                {notification.type === 'order' ? '🛍️' : '🪑'}
                            </span>
                            <div className="admin-notification-copy">
                                <strong>{notification.title}</strong>
                                <p>{notification.message}</p>
                                <button
                                    type="button"
                                    onClick={() => {
                                        setAdminNotifications(current =>
                                            current.filter(item => item.id !== notification.id)
                                        );
                                        openView(notification.type === 'order' ? 'orders' : 'reservations');
                                    }}
                                >
                                    View request
                                </button>
                            </div>
                            <button
                                className="admin-notification-close"
                                type="button"
                                aria-label="Dismiss notification"
                                onClick={() => setAdminNotifications(current =>
                                    current.filter(item => item.id !== notification.id)
                                )}
                            >
                                ×
                            </button>
                        </article>
                    ))}
                </aside>
            )}

            {cartOpen && (
                <div className="modal-backdrop" onMouseDown={event => {
                    if (event.target === event.currentTarget && !paymentLoading) setCartOpen(false);
                }}>
                    <section className="cart-dialog" role="dialog" aria-modal="true" aria-labelledby="cart-title">
                        <div className="cart-heading">
                            <div>
                                <span className="eyebrow">YOUR SELECTION</span>
                                <h2 id="cart-title">Your order</h2>
                            </div>
                            <span className="cart-count">{cartItems.reduce((sum, item) => sum + item.quantity, 0)}</span>
                            <button
                                className="cart-close"
                                type="button"
                                aria-label="Close cart"
                                onClick={() => setCartOpen(false)}
                            >
                                ×
                            </button>
                        </div>

                        {cartItems.length === 0 ? (
                            <div className="cart-empty">
                                <span aria-hidden="true">🛍️</span>
                                <p>Your cart is waiting for something delicious.</p>
                            </div>
                        ) : (
                            <>
                                <div className="cart-items">
                                    {cartItems.map(item => (
                                        <div className="cart-item" key={item._id}>
                                            <div className="cart-item-copy">
                                                <strong>{item.name}</strong>
                                                <span>{formatPrice(item.price)} each</span>
                                            </div>
                                            <div className="quantity-control">
                                                <button onClick={() => updateQuantity(String(item._id), -1)} aria-label={`Remove one ${item.name}`}>−</button>
                                                <span>{item.quantity}</span>
                                                <button
                                                    onClick={() => updateQuantity(String(item._id), 1)}
                                                    aria-label={`Add one ${item.name}`}
                                                    disabled={item.quantity >= maxQuantityPerItem}
                                                >
                                                    +
                                                </button>
                                            </div>
                                        </div>
                                    ))}
                                </div>
                                <div className="cart-total">
                                    <span>Total</span>
                                    <strong>{formatPrice(cartTotal)}</strong>
                                </div>
                                <button className="button button-primary checkout-button" onClick={placeOrder}>Place order</button>
                                {!user && <p className="cart-hint">You’ll be asked to sign in before ordering.</p>}
                            </>
                        )}
                    </section>
                </div>
            )}

            {checkoutOpen && (
                <div className="modal-backdrop" onMouseDown={event => {
                    if (event.target === event.currentTarget && !paymentLoading) setCheckoutOpen(false);
                }}>
                    <section className="checkout-dialog" role="dialog" aria-modal="true" aria-labelledby="checkout-title">
                        <button
                            className="dialog-close"
                            onClick={() => setCheckoutOpen(false)}
                            aria-label="Close checkout"
                            disabled={paymentLoading}
                        >
                            ×
                        </button>
                        <span className="eyebrow">SECURE CHECKOUT</span>
                        <h2 id="checkout-title">Delivery &amp; payment</h2>
                        <div className="checkout-summary">
                            {cartItems.map(item => (
                                <div key={item._id}>
                                    <span>{item.quantity} × {item.name}</span>
                                    <span>{formatPrice(item.quantity * item.price)}</span>
                                </div>
                            ))}
                            <strong>
                                <span>Total</span>
                                <span>{formatPrice(cartTotal)}</span>
                            </strong>
                        </div>
                        <div className="checkout-delivery-address">
                            <span className="eyebrow">DELIVERING TO</span>
                            <p>{deliveryAddress}</p>
                            <button
                                type="button"
                                className="link-button"
                                onClick={openAddressEditor}
                                disabled={paymentLoading || Boolean(pendingPaymentAddress)}
                            >
                                Change address
                            </button>
                        </div>
                        <div className="payment-methods" role="radiogroup" aria-label="Payment method">
                            <label className={paymentMethod === 'cash' ? 'payment-option selected' : 'payment-option'}>
                                <input
                                    type="radio"
                                    name="payment-method"
                                    value="cash"
                                    checked={paymentMethod === 'cash'}
                                    onChange={() => setPaymentMethod('cash')}
                                    disabled={paymentLoading || Boolean(pendingPaymentResponse)}
                                />
                                <span>
                                    <strong>Cash</strong>
                                    <small>Pay when your order arrives</small>
                                </span>
                            </label>
                            <label className={paymentMethod === 'upi' ? 'payment-option selected' : 'payment-option'}>
                                <input
                                    type="radio"
                                    name="payment-method"
                                    value="upi"
                                    checked={paymentMethod === 'upi'}
                                    onChange={() => setPaymentMethod('upi')}
                                    disabled={paymentLoading}
                                />
                                <span>
                                    <strong>UPI</strong>
                                    <small>Pay securely with Razorpay</small>
                                </span>
                            </label>
                        </div>
                        {paymentMethod === 'upi' && (
                            <p className="payment-note">Your order is confirmed only after Razorpay verifies the payment.</p>
                        )}
                        {checkoutError && <div className="form-error" role="alert">{checkoutError}</div>}
                        <button
                            className="button button-primary auth-submit"
                            onClick={paymentMethod === 'cash' ? submitCashOrder : payWithUpi}
                            disabled={paymentLoading || cartItems.length === 0 || deliveryAddress.trim().length < 5}
                        >
                            {paymentLoading
                                ? 'Processing…'
                                : pendingPaymentResponse
                                    ? 'Retry payment verification'
                                    : paymentMethod === 'cash'
                                    ? 'Place cash order'
                                    : `Pay ${formatPrice(cartTotal)} with UPI`}
                        </button>
                    </section>
                </div>
            )}

            {activeInvoice && (
                <div className="modal-backdrop invoice-modal-backdrop" onMouseDown={event => {
                    if (event.target === event.currentTarget) setActiveInvoice(null);
                }}>
                    <section className="invoice-dialog" role="dialog" aria-modal="true" aria-labelledby="invoice-title">
                        <div className="invoice-document">
                            <header className="invoice-heading">
                                <div>
                                    <span className="eyebrow">DINEFLOW INVOICE</span>
                                    <h2 id="invoice-title">{activeInvoice.restaurantName}</h2>
                                    <p>{activeInvoice.invoiceNumber}</p>
                                </div>
                                <div className="invoice-heading-meta">
                                    <span>{new Date(activeInvoice.createdAt).toLocaleDateString()}</span>
                                    <span className={getStatusPillClass(activeInvoice.paymentStatus)}>{activeInvoice.paymentStatus}</span>
                                </div>
                            </header>
                            <div className="invoice-customer">
                                <span>Bill to</span>
                                <strong>{activeInvoice.customerName}</strong>
                            </div>
                            <div className="invoice-items">
                                {activeInvoice.items.map((item, index) => (
                                    <div className="invoice-item" key={`${item.name}-${index}`}>
                                        <span>{item.quantity} × {item.name}</span>
                                        <strong>{formatPrice(item.lineTotal)}</strong>
                                    </div>
                                ))}
                            </div>
                            <div className="invoice-totals">
                                <div><span>Subtotal</span><strong>{formatPrice(activeInvoice.subtotal)}</strong></div>
                                <div><span>Tax</span><strong>{formatPrice(activeInvoice.taxAmount)}</strong></div>
                                <div className="invoice-grand-total"><span>Total</span><strong>{formatPrice(activeInvoice.total)}</strong></div>
                                <small>Payment: {activeInvoice.paymentMethod}</small>
                            </div>
                        </div>
                        <footer className="invoice-dialog-actions">
                            <button className="button button-outline" type="button" onClick={() => setActiveInvoice(null)}>Close</button>
                            <button className="button button-primary" type="button" onClick={() => window.print()}>Download PDF</button>
                        </footer>
                    </section>
                </div>
            )}

            {addressDialogOpen && (
                <div className="modal-backdrop" onMouseDown={event => {
                    if (event.target === event.currentTarget && !addressSaving) setAddressDialogOpen(false);
                }}>
                    <section className="address-dialog" role="dialog" aria-modal="true" aria-labelledby="address-title">
                        <button
                            className="dialog-close"
                            onClick={() => setAddressDialogOpen(false)}
                            aria-label="Close address editor"
                            disabled={addressSaving}
                        >
                            ×
                        </button>
                        <span className="eyebrow">DELIVERY DETAILS</span>
                        <h2 id="address-title">Your delivery address</h2>
                        <p>This address is saved to your profile and used for your food orders.</p>
                        {addressError && <div className="form-error" role="alert">{addressError}</div>}
                        <form className="delivery-address-form" onSubmit={saveDeliveryAddress}>
                            <label className="delivery-address-field">
                                Full address
                                <textarea
                                    rows="4"
                                    maxLength={300}
                                    autoComplete="street-address"
                                    placeholder="House/flat, street, area, city, PIN code"
                                    value={addressDraft}
                                    onChange={event => setAddressDraft(event.target.value)}
                                    disabled={addressSaving}
                                    required
                                    autoFocus
                                />
                                <small>Include your house or flat number, street, area, city, and PIN code.</small>
                            </label>
                            <div className="address-dialog-actions">
                                <button
                                    type="button"
                                    className="button button-outline"
                                    onClick={() => setAddressDialogOpen(false)}
                                    disabled={addressSaving}
                                >
                                    Cancel
                                </button>
                                <button
                                    type="submit"
                                    className="button button-primary"
                                    disabled={addressSaving || addressDraft.trim().length < 5}
                                >
                                    {addressSaving ? 'Saving…' : 'Save address'}
                                </button>
                            </div>
                        </form>
                    </section>
                </div>
            )}

            {accountPanel && (
                <div className="modal-backdrop" onMouseDown={event => {
                    if (event.target === event.currentTarget) setAccountPanel('');
                }}>
                    <section
                        className="account-dialog"
                        role="dialog"
                        aria-modal="true"
                        aria-labelledby="account-panel-title"
                    >
                        <button
                            className="dialog-close"
                            onClick={() => setAccountPanel('')}
                            aria-label="Close account panel"
                        >
                            ×
                        </button>
                        {accountPanel === 'profile' ? (
                            <>
                                <span className="eyebrow">YOUR ACCOUNT</span>
                                <h2 id="account-panel-title">Profile</h2>
                                <div className="profile-details">
                                    <div><span>Name</span><strong>{user?.name}</strong></div>
                                    <div><span>Email</span><strong>{user?.email}</strong></div>
                                    <div><span>Account type</span><strong>{user?.role === 'restaurant_owner' ? 'Restaurant owner' : user?.role === 'admin' ? 'Platform admin' : 'Customer'}</strong></div>
                                    {user?.role === 'customer' && <div className="profile-address">
                                        <span>Delivery address</span>
                                        <strong>{deliveryAddress || 'No address saved yet.'}</strong>
                                    </div>}
                                </div>
                                <section className="profile-orders" aria-labelledby="profile-orders-title">
                                    <h3 id="profile-orders-title">Recent orders</h3>
                                    {user?.role !== 'customer' ? (
                                        <p className="profile-orders-message">
                                            {user?.role === 'restaurant_owner'
                                                ? 'Manage kitchen orders from your restaurant dashboard.'
                                                : 'Customer order details are not part of platform admin access.'}
                                        </p>
                                    ) : profileOrdersLoading ? (
                                        <p className="profile-orders-message">Loading your order history…</p>
                                    ) : profileOrdersError ? (
                                        <p className="profile-orders-message error-panel">{profileOrdersError}</p>
                                    ) : profileOrders.length === 0 ? (
                                        <p className="profile-orders-message">You have not placed an order yet.</p>
                                    ) : (
                                        <div className="profile-order-list">
                                            {profileOrders.slice(0, 3).map(order => (
                                                <article className="profile-order" key={order._id}>
                                                    <div className="profile-order-heading">
                                                        <strong>Order #{String(order._id).slice(-6).toUpperCase()}</strong>
                                                        <span className={getStatusPillClass(order.status)}>
                                                            {getOrderStatusLabel(order.status)}
                                                        </span>
                                                    </div>
                                                    <p>{(order.items || []).map(item => `${item.quantity} × ${item.name}`).join(', ')}</p>
                                                    <div className="profile-order-meta">
                                                        <span>{new Date(order.createdAt).toLocaleDateString()}</span>
                                                        <strong>{formatPrice(order.total)}</strong>
                                                    </div>
                                                </article>
                                            ))}
                                        </div>
                                    )}
                                </section>
                                <div className="account-dialog-actions">
                                    <button
                                        className="button button-outline"
                                        onClick={() => setAccountPanel('')}
                                    >
                                        Close
                                    </button>
                                    {user?.role === 'customer' && <button
                                        className="button button-primary"
                                        onClick={() => {
                                            setAccountPanel('');
                                            openAddressEditor();
                                        }}
                                    >
                                        {deliveryAddress ? 'Change address' : 'Add address'}
                                    </button>}
                                    {(user?.role === 'customer' || user?.role === 'restaurant_owner') && <button
                                        className="button button-primary"
                                        onClick={() => {
                                            setAccountPanel('');
                                            openView('orders');
                                        }}
                                    >
                                        {user?.role === 'restaurant_owner' ? 'Kitchen orders' : 'View orders'}
                                    </button>}
                                    <button
                                        className="button button-signout"
                                        onClick={signOut}
                                    >
                                        Sign out
                                    </button>
                                </div>
                            </>
                        ) : (
                            <>
                                <span className="eyebrow">DINEFLOW SUPPORT</span>
                                <h2 id="account-panel-title">Help</h2>
                                <p className="help-intro">A few quick tips for using DineFlow:</p>
                                <ul className="help-list">
                                    <li><strong>Orders:</strong> Track your order and delivery status in <em>My orders</em>.</li>
                                    <li><strong>Delivery address:</strong> Update it using the address link below the DineFlow name before ordering.</li>
                                    <li><strong>Payments:</strong> UPI orders are confirmed after payment verification; cash is paid on delivery.</li>
                                </ul>
                                <p className="help-note">For help with a specific order, contact the restaurant directly.</p>
                                <div className="account-dialog-actions">
                                    <button
                                        className="button button-primary"
                                        onClick={() => setAccountPanel('')}
                                    >
                                        Got it
                                    </button>
                                </div>
                            </>
                        )}
                    </section>
                </div>
            )}

            {authMode && (
                <div className="modal-backdrop" onMouseDown={event => { if (event.target === event.currentTarget) setAuthMode(''); }}>
                    <section className="auth-dialog" role="dialog" aria-modal="true" aria-labelledby="auth-title">
                        <button className="dialog-close" onClick={() => setAuthMode('')} aria-label="Close sign in">×</button>
                        <DineFlowMark className="dialog-brand" />
                        <span className="eyebrow">WELCOME TO DINEFLOW</span>
                        <h2 id="auth-title">
                            {authMode === 'register'
                                ? 'Create your account'
                                : authMode === 'forgot'
                                    ? 'Forgot your password?'
                                    : authMode === 'reset'
                                        ? 'Choose a new password'
                                        : 'Welcome back'}
                        </h2>
                        <p>
                            {authMode === 'register'
                                ? 'Create an account to order and reserve a table.'
                                : authMode === 'forgot'
                                    ? 'Enter your email and we’ll send a password reset link.'
                                    : authMode === 'reset'
                                        ? 'Choose a new password for your DineFlow account.'
                                        : 'Sign in to place orders and manage reservations.'}
                        </p>
                        {authError && <div className="form-error" role="alert">{authError}</div>}
                        {authMessage && <div className="form-success" role="status">{authMessage}</div>}
                        {authMode === 'forgot' && developmentResetUrl && (
                            <a className="development-reset-link" href={developmentResetUrl}>
                                Open development reset link
                            </a>
                        )}
                        <form className="auth-form" onSubmit={submitAuth}>
                            {authMode === 'register' && (
                                <label>
                                    Name
                                    <input
                                        autoComplete="name"
                                        value={authForm.name}
                                        onChange={event => setAuthForm({ ...authForm, name: event.target.value })}
                                        required
                                    />
                                </label>
                            )}
                            {authMode === 'register' && (
                                <>
                                    <label>
                                        Account type
                                        <select
                                            value={authAccountType}
                                            onChange={event => setAuthAccountType(event.target.value)}
                                        >
                                            <option value="customer">Customer</option>
                                            <option value="restaurant_owner">Apply as restaurant owner</option>
                                        </select>
                                    </label>
                                    {authAccountType === 'restaurant_owner' && (
                                        <label>
                                            Restaurant name
                                            <input
                                                value={ownerRestaurantName}
                                                onChange={event => setOwnerRestaurantName(event.target.value)}
                                                maxLength="120"
                                                required
                                            />
                                            <small>Owner access starts after platform admin approval.</small>
                                        </label>
                                    )}
                                </>
                            )}
                            {authMode !== 'reset' && (
                                <label>
                                    Email
                                    <input
                                        type="email"
                                        autoComplete="email"
                                        value={authForm.email}
                                        onChange={event => setAuthForm({ ...authForm, email: event.target.value })}
                                        required
                                    />
                                </label>
                            )}
                            {authMode !== 'forgot' && (
                                <label>
                                    {authMode === 'reset' ? 'New password' : 'Password'}
                                    <input
                                        type="password"
                                        autoComplete={authMode === 'register' || authMode === 'reset' ? 'new-password' : 'current-password'}
                                        minLength={authMode === 'register' || authMode === 'reset' ? 8 : undefined}
                                        value={authForm.password}
                                        onChange={event => setAuthForm({ ...authForm, password: event.target.value })}
                                        required
                                    />
                                    {(authMode === 'register' || authMode === 'reset') && <small>Use at least 8 characters.</small>}
                                </label>
                            )}
                            {authMode === 'reset' && (
                                <label>
                                    Confirm new password
                                    <input
                                        type="password"
                                        autoComplete="new-password"
                                        minLength={8}
                                        value={authForm.confirmPassword}
                                        onChange={event => setAuthForm({ ...authForm, confirmPassword: event.target.value })}
                                        required
                                    />
                                </label>
                            )}
                            {authMode === 'login' && (
                                <div className="forgot-link-row">
                                    <button
                                        className="link-button"
                                        type="button"
                                        onClick={() => {
                                            setAuthError('');
                                            setAuthMessage('');
                                            setDevelopmentResetUrl('');
                                            setAuthMode('forgot');
                                        }}
                                    >
                                        Forgot password?
                                    </button>
                                </div>
                            )}
                            <button className="button button-primary auth-submit" type="submit">
                                {authMode === 'register'
                                    ? 'Create account'
                                    : authMode === 'forgot'
                                        ? 'Send reset link'
                                        : authMode === 'reset'
                                            ? 'Set new password'
                                            : 'Sign in'}
                            </button>
                        </form>
                        <p className="auth-switch">
                            {authMode === 'register'
                                ? 'Already have an account?'
                                : authMode === 'login'
                                    ? 'New to DineFlow?'
                                    : 'Want to return to sign in?'}
                            {' '}
                            <button
                                className="link-button"
                                type="button"
                                onClick={() => {
                                    setAuthError('');
                                    setAuthMessage('');
                                    setDevelopmentResetUrl('');
                                    if (authMode === 'login') setAuthAccountType('customer');
                                    setAuthMode(authMode === 'login' ? 'register' : 'login');
                                }}
                            >
                                {authMode === 'login' ? 'Create an account' : 'Sign in'}
                            </button>
                        </p>
                    </section>
                </div>
            )}
        </div>
    );
}

export default App;
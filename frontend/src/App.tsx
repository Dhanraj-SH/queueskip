import { useEffect, useState } from 'react';
import type { FormEvent } from 'react';
import './App.css';

const API = import.meta.env.VITE_API_URL || '/api';

type Movie = {
    _id: string;
    title: string;
    synopsis: string;
    runtimeMin: number;
    language: string;
    releaseDate: string;
    certification: string;
    posterUrl?: string | null;
    status: string;
    genres: string[];
    cast?: Array<{ personId: string; name: string; characterName: string }>;
    ratingAvg: number;
};

type User = { id?: string; _id?: string; name: string; email: string; role: string; status: string; emailVerified: boolean };
type Review = { _id: string; userName: string; rating: number; title?: string; body?: string; helpfulCount: number; verifiedViewer: boolean };
type ShowSlot = { _id: string; startsAt: string; status: string; priceTiers: Array<{ tier: string; priceMinor: number }> };
type Seat = { _id: string; seatLabel: string; tier: string; priceMinor: number; status: 'AVAILABLE' | 'SOLD' };
type Order = { _id: string; status: string; totalMinor: number; expiresAt: string; snapshot: { movieTitle: string; theatreName: string; startsAt: string }; items: Array<{ seatLabel: string }> };
type Ticket = { _id: string; seatLabel: string; ticketCode: string; usedAt: string | null; qrCodeDataUrl?: string };
type Offer = { _id: string; title: string; description: string; couponId?: { code: string } | null; endsAt: string };
type PersonPageData = {
    person: { name: string; bio?: string; photoUrl?: string | null; birthDate?: string | null };
    movies: Array<{ _id: string; title: string; status: string; releaseDate: string }>;
};

function App() {
    const [accessToken, setAccessToken] = useState('');
    const [user, setUser] = useState<User | null>(null);
    const [movies, setMovies] = useState<Movie[]>([]);
    const [selected, setSelected] = useState<Movie | null>(null);
    const [reviews, setReviews] = useState<Review[]>([]);
    const [watchlist, setWatchlist] = useState<Movie[]>([]);
    const [myOrders, setMyOrders] = useState<Order[]>([]);
    const [view, setView] = useState<'home' | 'search' | 'watchlist' | 'auth' | 'profile' | 'staff' | 'person' | 'verify' | 'forgot' | 'reset'>(() => {
        if (window.location.pathname === '/verify-email') return 'verify';
        if (window.location.pathname === '/forgot-password') return 'forgot';
        if (window.location.pathname === '/reset-password') return 'reset';
        return 'home';
    });
    const [authMode, setAuthMode] = useState<'login' | 'register'>('login');
    const [search, setSearch] = useState('');
    const [loading, setLoading] = useState(true);
    const [error, setError] = useState('');
    const [notice, setNotice] = useState('');
    const [page, setPage] = useState(1);
    const [total, setTotal] = useState(0);
    const [genreFilter, setGenreFilter] = useState('');
    const [languageFilter, setLanguageFilter] = useState('');
    const [reviewSort, setReviewSort] = useState('recent');
    const [showDate, setShowDate] = useState(new Date().toISOString().slice(0, 10));
    const [showCity, setShowCity] = useState('');
    const [shows, setShows] = useState<ShowSlot[]>([]);
    const [activeShow, setActiveShow] = useState<ShowSlot | null>(null);
    const [seats, setSeats] = useState<Seat[]>([]);
    const [selectedSeatIds, setSelectedSeatIds] = useState<string[]>([]);
    const [order, setOrder] = useState<Order | null>(null);
    const [tickets, setTickets] = useState<Ticket[]>([]);
    const [staffTab, setStaffTab] = useState('stats');
    const [staffData, setStaffData] = useState<unknown>(null);
    const [offers, setOffers] = useState<Offer[]>([]);
    const [recommendations, setRecommendations] = useState<Movie[]>([]);
    const [similarMovies, setSimilarMovies] = useState<Movie[]>([]);
    const [personData, setPersonData] = useState<PersonPageData | null>(null);

    const api = async (path: string, options: RequestInit = {}) => {
        let response = await fetch(`${API}${path}`, {
            ...options,
            credentials: 'include',
            headers: {
                'Content-Type': 'application/json',
                ...(accessToken ? { Authorization: `Bearer ${accessToken}` } : {}),
                ...(options.headers || {}),
            },
        });
        if (response.status === 401 && accessToken) {
            const refresh = await fetch(`${API}/auth/refresh`, { method: 'POST', credentials: 'include' });
            if (refresh.ok) {
                const refreshed = await refresh.json();
                setAccessToken(refreshed.accessToken);
                response = await fetch(`${API}${path}`, {
                    ...options,
                    credentials: 'include',
                    headers: {
                        'Content-Type': 'application/json',
                        Authorization: `Bearer ${refreshed.accessToken}`,
                        ...(options.headers || {}),
                    },
                });
            } else {
                setAccessToken('');
                setUser(null);
                setView('auth');
            }
        }
        const body = await response.json().catch(() => ({}));
        if (!response.ok) throw new Error(body.message || 'Something went wrong');
        return body;
    };

    const loadMovies = async (query = '', targetPage = 1) => {
        setLoading(true);
        setError('');
        try {
            const params = new URLSearchParams({ page: String(targetPage), limit: '20' });
            if (query) params.set('q', query);
            if (genreFilter) params.set('genre', genreFilter);
            if (languageFilter) params.set('language', languageFilter);
            const path = `/movies?${params}`;
            const body = await api(path);
            setMovies(body.movies || []);
            setPage(targetPage);
            setTotal(body.meta?.total || 0);
        } catch (err) {
            setError(err instanceof Error ? err.message : 'Could not load movies');
        } finally {
            setLoading(false);
        }
    };

    const openPerson = async (personId: string) => {
        setLoading(true);
        try {
            const body = await api(`/people/${personId}`);
            setPersonData(body);
            setSelected(null);
            setView('person');
        } catch (err) {
            setError(err instanceof Error ? err.message : 'Could not open person');
        } finally {
            setLoading(false);
        }
    };

    const loadUser = async (token: string) => {
        const response = await fetch(`${API}/auth/me`, {
            credentials: 'include',
            headers: { Authorization: `Bearer ${token}` },
        });
        if (response.ok) setUser((await response.json()).user);
    };

    useEffect(() => {
        void loadMovies();
        api('/offers')
            .then((body) => setOffers(body.data || []))
            .catch((err: unknown) => setError(err instanceof Error ? err.message : 'Could not load offers'));
        if (window.location.pathname === '/verify-email') {
            const token = new URLSearchParams(window.location.search).get('token');
            if (token) {
                api('/auth/verify-email', { method: 'POST', body: JSON.stringify({ token }) })
                    .then(() => { setNotice('Email verified. You can now write reviews and book tickets.'); setView('home'); })
                    .catch((err: unknown) => setError(err instanceof Error ? err.message : 'Email verification failed'));
            } else {
                setError('Verification link is missing its token.');
            }
        }
        fetch(`${API}/auth/refresh`, { method: 'POST', credentials: 'include' })
            .then(async (response) => {
                if (!response.ok) return;
                const body = await response.json();
                setAccessToken(body.accessToken);
                await loadUser(body.accessToken);
            })
            .catch(() => undefined);
    }, []);

    useEffect(() => {
        if (!accessToken) {
            setRecommendations([]);
            return;
        }
        api('/me/recommendations')
            .then((body) => setRecommendations(body.data || []))
            .catch((err: unknown) => setError(err instanceof Error ? err.message : 'Could not load recommendations'));
    }, [accessToken]);

    const openMovie = async (movieId: string) => {
        setLoading(true);
        setError('');
        try {
            const [movieBody, reviewBody] = await Promise.all([
                api(`/movies/${movieId}`),
                api(`/movies/${movieId}/reviews?limit=20&sort=${reviewSort}`),
            ]);
            setSelected(movieBody.movie);
            setReviews(reviewBody.reviews || []);
            setShows([]);
            setActiveShow(null);
            setSeats([]);
            setSelectedSeatIds([]);
            setOrder(null);
            setTickets([]);
            setPersonData(null);
            api(`/movies/${movieId}/similar`)
                .then((body) => setSimilarMovies(body.data || []))
                .catch((err: unknown) => setError(err instanceof Error ? err.message : 'Could not load similar movies'));
        } catch (err) {
            setError(err instanceof Error ? err.message : 'Could not open movie');
        } finally {
            setLoading(false);
        }
    };

    const submitAuth = async (event: FormEvent<HTMLFormElement>) => {
        event.preventDefault();
        const form = new FormData(event.currentTarget);
        const payload = {
            name: String(form.get('name') || ''),
            email: String(form.get('email')),
            password: String(form.get('password')),
        };
        setError('');
        try {
            if (authMode === 'register') {
                await api('/auth/register', { method: 'POST', body: JSON.stringify(payload) });
                setNotice('Account created. Check your email and verify it before reviewing or booking.');
                setAuthMode('login');
                return;
            }
            const body = await api('/auth/login', {
                method: 'POST',
                body: JSON.stringify({ email: payload.email, password: payload.password }),
            });
            setAccessToken(body.data.accessToken);
            await loadUser(body.data.accessToken);
            setView('home');
            setNotice('Welcome back.');
        } catch (err) {
            setError(err instanceof Error ? err.message : 'Authentication failed');
        }
    };

    const logout = async () => {
        await api('/auth/logout', { method: 'POST', body: '{}' }).catch(() => undefined);
        setAccessToken('');
        setUser(null);
        setView('home');
        setNotice('Logged out.');
    };

    const toggleWatchlist = async (movieId: string) => {
        if (!accessToken) {
            setView('auth');
            setAuthMode('login');
            return;
        }
        try {
            const status = await api(`/watchlist/${movieId}/status`);
            if (status.data.inWatchlist) await api(`/watchlist/${movieId}`, { method: 'DELETE', body: '{}' });
            else await api('/watchlist', { method: 'POST', body: JSON.stringify({ movieId }) });
            setNotice(status.data.inWatchlist ? 'Removed from watchlist.' : 'Added to watchlist.');
        } catch (err) {
            setError(err instanceof Error ? err.message : 'Could not update watchlist');
        }
    };

    const sortMovieReviews = async (sort: string) => {
        if (!selected) return;
        setReviewSort(sort);
        try {
            const body = await api(`/movies/${selected._id}/reviews?limit=20&sort=${sort}`);
            setReviews(body.reviews || []);
        } catch (err) {
            setError(err instanceof Error ? err.message : 'Could not load reviews');
        }
    };

    const toggleHelpful = async (reviewId: string) => {
        try {
            const body = await api(`/reviews/${reviewId}/helpful`, { method: 'POST', body: '{}' });
            setReviews((current) => current.map((review) => review._id === reviewId
                ? { ...review, helpfulCount: body.helpfulCount }
                : review));
        } catch (err) {
            setError(err instanceof Error ? err.message : 'Could not vote on review');
        }
    };

    const reportReview = async (reviewId: string) => {
        try {
            await api(`/reviews/${reviewId}/report`, {
                method: 'POST',
                body: JSON.stringify({ reason: 'Inappropriate content' }),
            });
            setNotice('Review reported to moderators.');
        } catch (err) {
            setError(err instanceof Error ? err.message : 'Could not report review');
        }
    };

    const loadWatchlist = async () => {
        if (!accessToken) {
            setView('auth');
            return;
        }
        setLoading(true);
        try {
            const body = await api('/watchlist');
            setWatchlist(body.data || []);
            setView('watchlist');
        } catch (err) {
            setError(err instanceof Error ? err.message : 'Could not load watchlist');
        } finally {
            setLoading(false);
        }
    };

    const loadShowtimes = async () => {
        if (!selected) return;
        try {
            const params = new URLSearchParams({ date: showDate });
            if (showCity.trim()) params.set('city', showCity.trim());
            const body = await api(`/movies/${selected._id}/shows?${params}`);
            setShows((body.data || []).flatMap((group: { shows: ShowSlot[] }) => group.shows));
        } catch (err) {
            setError(err instanceof Error ? err.message : 'Could not load showtimes');
        }
    };

    const chooseShow = async (show: ShowSlot) => {
        setActiveShow(show);
        setOrder(null);
        setTickets([]);
        setSelectedSeatIds([]);
        try {
            const body = await api(`/shows/${show._id}/seats`);
            setSeats(body.data || []);
        } catch (err) {
            setError(err instanceof Error ? err.message : 'Could not load the seat map');
        }
    };

    const toggleSeat = (seat: Seat) => {
        if (seat.status !== 'AVAILABLE' || order) return;
        setSelectedSeatIds((current) => current.includes(seat._id)
            ? current.filter((id) => id !== seat._id)
            : current.length < 6 ? [...current, seat._id] : current);
    };

    const holdSelectedSeats = async () => {
        if (!activeShow || selectedSeatIds.length === 0) return;
        try {
            const held = await api('/holds', {
                method: 'POST',
                body: JSON.stringify({ showId: activeShow._id, seatIds: selectedSeatIds }),
            });
            const orderBody = await api('/orders', {
                method: 'POST',
                headers: { 'Idempotency-Key': crypto.randomUUID() },
                body: JSON.stringify({ holdId: held.data.holdId }),
            });
            setOrder(orderBody.data);
        } catch (err) {
            setError(err instanceof Error ? err.message : 'Could not reserve seats');
            setSelectedSeatIds([]);
            if (activeShow) void chooseShow(activeShow);
        }
    };

    const payForOrder = async () => {
        if (!order) return;
        try {
            const body = await api(`/orders/${order._id}/pay`, { method: 'POST', body: '{}' });
            setOrder(body.data);
            const ticketBody = await api(`/orders/${order._id}/tickets`);
            setTickets(ticketBody.data || []);
            setNotice(ticketBody.data?.length ? 'Payment complete. Your tickets are ready.' : 'Payment complete. Tickets are being issued.');
        } catch (err) {
            setError(err instanceof Error ? err.message : 'Payment failed');
        }
    };

    const refreshTickets = async () => {
        if (!order) return;
        try {
            const body = await api(`/orders/${order._id}/tickets`);
            setTickets(body.data || []);
        } catch (err) {
            setError(err instanceof Error ? err.message : 'Could not refresh tickets');
        }
    };

    const applyOrderCoupon = async (event: FormEvent<HTMLFormElement>) => {
        event.preventDefault();
        if (!order) return;
        const code = String(new FormData(event.currentTarget).get('code') || '');
        try {
            const body = await api(`/orders/${order._id}/coupon`, { method: 'POST', body: JSON.stringify({ code }) });
            setOrder(body.data);
            setNotice('Coupon applied.');
        } catch (err) {
            setError(err instanceof Error ? err.message : 'Coupon could not be applied');
        }
    };

    const updateProfile = async (event: FormEvent<HTMLFormElement>) => {
        event.preventDefault();
        const name = String(new FormData(event.currentTarget).get('name') || '');
        try {
            await api('/me', { method: 'PATCH', body: JSON.stringify({ name }) });
            if (user) setUser({ ...user, name });
            setNotice('Profile updated.');
        } catch (err) {
            setError(err instanceof Error ? err.message : 'Could not update profile');
        }
    };

    const loadMyOrders = async () => {
        try {
            const body = await api('/orders?limit=100');
            setMyOrders(body.data || []);
        } catch (err) {
            setError(err instanceof Error ? err.message : 'Could not load your orders');
        }
    };

    const cancelOrder = async (orderId: string) => {
        try {
            await api(`/orders/${orderId}/cancel`, { method: 'POST', body: '{}' });
            await loadMyOrders();
            setNotice('Order cancelled.');
        } catch (err) {
            setError(err instanceof Error ? err.message : 'Could not cancel order');
        }
    };

    const removeAccount = async () => {
        if (!window.confirm('Delete your account and anonymize its profile? Orders will be retained.')) return;
        try {
            await api('/me', { method: 'DELETE' });
            setAccessToken('');
            setUser(null);
            setView('home');
            setNotice('Your account has been deleted.');
        } catch (err) {
            setError(err instanceof Error ? err.message : 'Could not delete account');
        }
    };

    const changePassword = async (event: FormEvent<HTMLFormElement>) => {
        event.preventDefault();
        const form = new FormData(event.currentTarget);
        try {
            const body = await api('/me/changePassword', {
                method: 'POST',
                body: JSON.stringify({
                    oldPassword: String(form.get('currentPassword')),
                    newPassword: String(form.get('newPassword')),
                }),
            });
            setAccessToken(body.data.accessToken);
            setNotice('Password changed.');
            event.currentTarget.reset();
        } catch (err) {
            setError(err instanceof Error ? err.message : 'Could not change password');
        }
    };

    const forgotPassword = async (event: FormEvent<HTMLFormElement>) => {
        event.preventDefault();
        const email = String(new FormData(event.currentTarget).get('email') || '');
        try {
            const body = await api('/auth/forgot-password', { method: 'POST', body: JSON.stringify({ email }) });
            setNotice(body.message || 'Check your email for reset instructions.');
            setView('auth');
        } catch (err) {
            setError(err instanceof Error ? err.message : 'Could not request a password reset');
        }
    };

    const resetPassword = async (event: FormEvent<HTMLFormElement>) => {
        event.preventDefault();
        const token = new URLSearchParams(window.location.search).get('token');
        const password = String(new FormData(event.currentTarget).get('password') || '');
        if (!token) {
            setError('Password reset link is missing its token.');
            return;
        }
        try {
            await api('/auth/reset-password', { method: 'POST', body: JSON.stringify({ token, password }) });
            setNotice('Password reset. Log in with your new password.');
            setView('auth');
        } catch (err) {
            setError(err instanceof Error ? err.message : 'Could not reset your password');
        }
    };

    const resendVerification = async () => {
        if (!user?.email) return;
        try {
            const body = await api('/auth/resend-verification', { method: 'POST', body: JSON.stringify({ email: user.email }) });
            setNotice(body.message);
        } catch (err) {
            setError(err instanceof Error ? err.message : 'Could not resend verification email');
        }
    };

    const loadStaffTab = async (tab: string) => {
        setStaffTab(tab);
        setLoading(true);
        try {
            const paths: Record<string, string> = {
                stats: '/admin/stats',
                users: '/admin/users?limit=100',
                movies: '/movies?limit=100',
                people: '/admin/people?limit=100',
                reviews: '/admin/reviews/reported',
                orders: '/admin/orders?limit=100',
                coupons: '/admin/coupons?limit=100',
                offers: '/admin/offers',
                theatres: '/admin/theatres?limit=100',
                shows: '/admin/shows?limit=100',
            };
            const path = paths[tab];
            if (!path) throw new Error('Unsupported staff view');
            const body = await api(path);
            setStaffData(body.data ?? body.users ?? body.movies ?? body.people ?? body);
        } catch (err) {
            setError(err instanceof Error ? err.message : 'Could not load staff data');
        } finally {
            setLoading(false);
        }
    };

    const updateStaffUser = async (target: User, changes: Partial<User>) => {
        const id = target._id || target.id;
        if (!id) return;
        try {
            await api(`/admin/users/${id}`, { method: 'PATCH', body: JSON.stringify(changes) });
            await loadStaffTab('users');
            setNotice('User updated.');
        } catch (err) {
            setError(err instanceof Error ? err.message : 'Could not update user');
        }
    };

    const createTheatre = async (event: FormEvent<HTMLFormElement>) => {
        event.preventDefault();
        const form = new FormData(event.currentTarget);
        try {
            await api('/admin/theatres', {
                method: 'POST',
                body: JSON.stringify({
                    name: String(form.get('name')),
                    city: String(form.get('city')),
                    address: String(form.get('address')),
                    ...(String(form.get('managerId') || '') ? { managerId: String(form.get('managerId')) } : {}),
                }),
            });
            await loadStaffTab('theatres');
            setNotice('Theatre created.');
        } catch (err) {
            setError(err instanceof Error ? err.message : 'Could not create theatre');
        }
    };

    const createStaffMovie = async (event: FormEvent<HTMLFormElement>) => {
        event.preventDefault();
        const form = new FormData(event.currentTarget);
        try {
            await api('/admin/movies', {
                method: 'POST',
                body: JSON.stringify({
                    title: String(form.get('title')),
                    synopsis: String(form.get('synopsis')),
                    runtimeMin: Number(form.get('runtimeMin')),
                    language: String(form.get('language')),
                    releaseDate: String(form.get('releaseDate')),
                    certification: String(form.get('certification')),
                    status: String(form.get('status')),
                    genres: String(form.get('genres')).split(',').map((item) => item.trim()).filter(Boolean),
                }),
            });
            await loadStaffTab('movies');
            setNotice('Movie created.');
        } catch (err) {
            setError(err instanceof Error ? err.message : 'Could not create movie');
        }
    };

    const createStaffPerson = async (event: FormEvent<HTMLFormElement>) => {
        event.preventDefault();
        const form = new FormData(event.currentTarget);
        try {
            await api('/admin/people', {
                method: 'POST',
                body: JSON.stringify({
                    name: String(form.get('name')),
                    ...(String(form.get('bio') || '').trim() ? { bio: String(form.get('bio')).trim() } : {}),
                }),
            });
            await loadStaffTab('people');
            setNotice('Person created.');
        } catch (err) {
            setError(err instanceof Error ? err.message : 'Could not create person');
        }
    };

    const moderateStaffReview = async (reviewId: string, status: 'HIDDEN' | 'VISIBLE' | 'DELETE') => {
        try {
            await api(`/admin/reviews/${reviewId}`, status === 'DELETE'
                ? { method: 'DELETE' }
                : { method: 'PATCH', body: JSON.stringify({ status }) });
            await loadStaffTab('reviews');
            setNotice(status === 'DELETE' ? 'Review deleted.' : 'Review moderated.');
        } catch (err) {
            setError(err instanceof Error ? err.message : 'Could not moderate review');
        }
    };

    const createStaffCoupon = async (event: FormEvent<HTMLFormElement>) => {
        event.preventDefault();
        const form = new FormData(event.currentTarget);
        try {
            await api('/admin/coupons', {
                method: 'POST',
                body: JSON.stringify({
                    code: String(form.get('code')),
                    type: String(form.get('type')),
                    value: Number(form.get('value')),
                    validFrom: String(form.get('validFrom')),
                    validTo: String(form.get('validTo')),
                    minOrderMinor: Number(form.get('minOrderMinor') || 0),
                }),
            });
            await loadStaffTab('coupons');
            setNotice('Coupon created.');
        } catch (err) {
            setError(err instanceof Error ? err.message : 'Could not create coupon');
        }
    };

    const createStaffOffer = async (event: FormEvent<HTMLFormElement>) => {
        event.preventDefault();
        const form = new FormData(event.currentTarget);
        try {
            await api('/admin/offers', {
                method: 'POST',
                body: JSON.stringify({
                    title: String(form.get('title')),
                    description: String(form.get('description') || ''),
                    startsAt: String(form.get('startsAt')),
                    endsAt: String(form.get('endsAt')),
                }),
            });
            await loadStaffTab('offers');
            setNotice('Offer created.');
        } catch (err) {
            setError(err instanceof Error ? err.message : 'Could not create offer');
        }
    };

    const createStaffScreen = async (event: FormEvent<HTMLFormElement>) => {
        event.preventDefault();
        const form = new FormData(event.currentTarget);
        try {
            const layout = JSON.parse(String(form.get('layout')));
            await api(`/admin/theatres/${String(form.get('theatreId'))}/screens`, {
                method: 'POST',
                body: JSON.stringify({ name: String(form.get('name')), layout }),
            });
            await loadStaffTab('theatres');
            setNotice('Screen created.');
        } catch (err) {
            setError(err instanceof Error ? err.message : 'Could not create screen; check the layout JSON');
        }
    };

    const createStaffShow = async (event: FormEvent<HTMLFormElement>) => {
        event.preventDefault();
        const form = new FormData(event.currentTarget);
        try {
            const priceTiers = JSON.parse(String(form.get('priceTiers')));
            await api('/admin/shows', {
                method: 'POST',
                body: JSON.stringify({
                    movieId: String(form.get('movieId')),
                    screenId: String(form.get('screenId')),
                    startsAt: String(form.get('startsAt')),
                    priceTiers,
                }),
            });
            await loadStaffTab('shows');
            setNotice('Show created.');
        } catch (err) {
            setError(err instanceof Error ? err.message : 'Could not create show; check price tier JSON');
        }
    };

    const scanStaffTicket = async (event: FormEvent<HTMLFormElement>) => {
        event.preventDefault();
        const form = new FormData(event.currentTarget);
        try {
            const showId = String(form.get('showId'));
            const body = await api(`/shows/${showId}/scan`, {
                method: 'POST',
                body: JSON.stringify({ ticketCode: String(form.get('ticketCode')) }),
            });
            setNotice(`Ticket accepted: ${body.data.seatLabel}`);
        } catch (err) {
            setError(err instanceof Error ? err.message : 'Ticket scan failed');
        }
    };

    const submitReview = async (event: FormEvent<HTMLFormElement>) => {
        event.preventDefault();
        if (!selected || !accessToken) return;
        const form = new FormData(event.currentTarget);
        try {
            await api(`/movies/${selected._id}/reviews/me`, {
                method: 'PUT',
                body: JSON.stringify({
                    rating: Number(form.get('rating')),
                    title: String(form.get('title')),
                    body: String(form.get('body')),
                }),
            });
            setNotice('Review saved.');
            await openMovie(selected._id);
            event.currentTarget.reset();
        } catch (err) {
            setError(err instanceof Error ? err.message : 'Could not save review');
        }
    };

    const poster = (movie: Movie) => (
        <div className="poster" style={{ background: `linear-gradient(135deg, #1d304d, #7c3f5c)` }}>
            <span>{movie.title}</span>
        </div>
    );

    return (
        <div className="app">
            <nav className="navbar">
                <button className="brand" onClick={() => { setSelected(null); setView('home'); void loadMovies(); }}>QueueSkip</button>
                <form className="nav-search" onSubmit={(event) => { event.preventDefault(); setSelected(null); setView('search'); void loadMovies(search); }}>
                    <input value={search} onChange={(event) => setSearch(event.target.value)} placeholder="Search movies or actors" />
                    <button type="submit">Search</button>
                </form>
                <div className="nav-actions">
                    {accessToken && <><button onClick={loadWatchlist}>Watchlist</button><button onClick={() => setView('profile')}>Profile</button>{(user?.role === 'ADMIN' || user?.role === 'MANAGER') && <button onClick={() => { setView('staff'); void loadStaffTab(user.role === 'ADMIN' ? 'stats' : 'theatres'); }}>Staff</button>}</>}
                    {user ? <><span>{user.name}</span><button onClick={logout}>Log out</button></> :
                        <button onClick={() => setView('auth')}>Log in</button>}
                </div>
            </nav>
            {user && !user.emailVerified && <div className="verification-banner">Verify your email to write reviews and book tickets. <button onClick={() => void resendVerification()}>Resend verification email</button></div>}

            {(notice || error) && (
                <div className={`notice ${error ? 'error' : ''}`}>
                    {error || notice}
                    <button aria-label="Dismiss" onClick={() => { setError(''); setNotice(''); }}>×</button>
                </div>
            )}

            {view === 'verify' ? (
                <main className="auth-page"><div className="auth-card"><h1>Verifying email</h1><p>Follow the link in your inbox to verify your account.</p></div></main>
            ) : view === 'forgot' ? (
                <main className="auth-page">
                    <form className="auth-card" onSubmit={forgotPassword}>
                        <h1>Reset your password</h1>
                        <label>Email<input name="email" type="email" required /></label>
                        <button type="submit">Send reset link</button>
                        <button type="button" className="link-button" onClick={() => setView('auth')}>Back to log in</button>
                    </form>
                </main>
            ) : view === 'reset' ? (
                <main className="auth-page">
                    <form className="auth-card" onSubmit={resetPassword}>
                        <h1>Choose a new password</h1>
                        <label>New password<input name="password" type="password" required minLength={8} maxLength={72} /></label>
                        <button type="submit">Reset password</button>
                    </form>
                </main>
            ) : view === 'auth' ? (
                <main className="auth-page">
                    <form className="auth-card" onSubmit={submitAuth}>
                        <h1>{authMode === 'login' ? 'Welcome back' : 'Create account'}</h1>
                        {authMode === 'register' && <label>Name<input name="name" required minLength={2} maxLength={60} /></label>}
                        <label>Email<input name="email" type="email" required /></label>
                        <label>Password<input name="password" type="password" required minLength={8} maxLength={72} /></label>
                        <button type="submit">{authMode === 'login' ? 'Log in' : 'Register'}</button>
                        <button type="button" className="link-button" onClick={() => setAuthMode(authMode === 'login' ? 'register' : 'login')}>
                            {authMode === 'login' ? 'New here? Create an account' : 'Already have an account? Log in'}
                        </button>
                        {authMode === 'login' && <button type="button" className="link-button" onClick={() => setView('forgot')}>Forgot password?</button>}
                    </form>
                </main>
            ) : view === 'staff' ? (
                <main className="staff-page">
                    <p className="eyebrow">{user?.role === 'ADMIN' ? 'Administration' : 'Venue management'}</p><h1>Staff tools</h1>
                    <div className="staff-tabs">
                        {(user?.role === 'ADMIN' ? ['stats', 'users', 'movies', 'people', 'reviews', 'orders', 'coupons', 'offers', 'theatres', 'shows'] : ['theatres', 'shows']).map((tab) =>
                            <button className={staffTab === tab ? 'active' : ''} key={tab} onClick={() => void loadStaffTab(tab)}>{tab}</button>)}
                    </div>
                    {staffTab === 'theatres' && <form className="theatre-form" onSubmit={createTheatre}>
                        <h2>Create a theatre</h2>
                        <input name="name" placeholder="Theatre name" required />
                        <input name="city" placeholder="City" required />
                        <input name="address" placeholder="Address" required />
                        {user?.role === 'ADMIN' && <input name="managerId" placeholder="Manager user ID" required />}
                        <button type="submit">Create theatre</button>
                    </form>}
                    {staffTab === 'theatres' && Array.isArray(staffData) && <form className="staff-form" onSubmit={createStaffScreen}>
                        <h2>Create a screen</h2>
                        <select name="theatreId" required defaultValue=""><option value="" disabled>Select theatre</option>
                            {staffData.map((item) => { const theatre = item as { _id: string; name: string }; return <option key={theatre._id} value={theatre._id}>{theatre.name}</option>; })}
                        </select>
                        <input name="name" placeholder="Screen name" required />
                        <textarea name="layout" defaultValue={'[{"tier":"Standard","rows":8,"seatsPerRow":12}]'} required />
                        <button type="submit">Create screen</button>
                    </form>}
                    {staffTab === 'shows' && <form className="staff-form" onSubmit={createStaffShow}>
                        <h2>Schedule a show</h2>
                        <input name="movieId" placeholder="Movie ID" required />
                        <input name="screenId" placeholder="Screen ID" required />
                        <label>Starts at<input name="startsAt" type="datetime-local" required /></label>
                        <textarea name="priceTiers" defaultValue={'[{"tier":"Standard","priceMinor":12000}]'} required />
                        <button type="submit">Create show</button>
                    </form>}
                    {(staffTab === 'shows' || staffTab === 'theatres') && <form className="staff-form" onSubmit={scanStaffTicket}>
                        <h2>Scan a ticket</h2>
                        <input name="showId" placeholder="Show ID" required />
                        <input name="ticketCode" placeholder="Ticket code" required />
                        <button type="submit">Scan ticket</button>
                    </form>}
                    {staffTab === 'movies' && <form className="staff-form" onSubmit={createStaffMovie}>
                        <h2>Add movie</h2>
                        <input name="title" placeholder="Title" required />
                        <textarea name="synopsis" placeholder="Synopsis" required />
                        <input name="runtimeMin" type="number" min="1" placeholder="Runtime minutes" required />
                        <input name="language" placeholder="Language (en)" defaultValue="en" required />
                        <input name="releaseDate" type="date" required />
                        <select name="certification"><option>U</option><option>UA</option><option>A</option><option>S</option></select>
                        <select name="status"><option value="NOW_SHOWING">Now showing</option><option value="UPCOMING">Upcoming</option><option value="ENDED">Ended</option></select>
                        <input name="genres" placeholder="Genres, comma separated" required />
                        <button type="submit">Create movie</button>
                    </form>}
                    {staffTab === 'people' && <form className="staff-form" onSubmit={createStaffPerson}>
                        <h2>Add cast or crew member</h2>
                        <input name="name" placeholder="Name" required minLength={2} maxLength={60} />
                        <textarea name="bio" placeholder="Biography" />
                        <button type="submit">Create person</button>
                    </form>}
                    {staffTab === 'coupons' && <form className="staff-form" onSubmit={createStaffCoupon}>
                        <h2>Create coupon</h2>
                        <input name="code" placeholder="Code" required />
                        <select name="type"><option value="PERCENT">Percent</option><option value="FLAT">Flat (minor units)</option></select>
                        <input name="value" type="number" min="1" placeholder="Value" required />
                        <label>Valid from<input name="validFrom" type="datetime-local" required /></label>
                        <label>Valid to<input name="validTo" type="datetime-local" required /></label>
                        <input name="minOrderMinor" type="number" min="0" placeholder="Minimum subtotal (paise)" defaultValue="0" />
                        <button type="submit">Create coupon</button>
                    </form>}
                    {staffTab === 'offers' && <form className="staff-form" onSubmit={createStaffOffer}>
                        <h2>Create offer</h2>
                        <input name="title" placeholder="Title" required />
                        <textarea name="description" placeholder="Description" />
                        <label>Starts<input name="startsAt" type="datetime-local" required /></label>
                        <label>Ends<input name="endsAt" type="datetime-local" required /></label>
                        <button type="submit">Create offer</button>
                    </form>}
                    {staffTab === 'users' && Array.isArray(staffData) && <div className="staff-users">
                        {staffData.map((item) => {
                            const target = item as User;
                            return <article key={target._id || target.id}><strong>{target.name}</strong><span>{target.email}</span>
                                <select value={target.role} onChange={(event) => void updateStaffUser(target, { role: event.target.value })}>
                                    {['USER', 'MANAGER', 'ADMIN'].map((role) => <option key={role}>{role}</option>)}
                                </select>
                                <select value={target.status} onChange={(event) => void updateStaffUser(target, { status: event.target.value })}>
                                    {['ACTIVE', 'SUSPENDED'].map((status) => <option key={status}>{status}</option>)}
                                </select>
                            </article>;
                        })}
                    </div>}
                    {staffTab === 'reviews' && Array.isArray(staffData) && <div className="staff-reviews">
                        {staffData.map((item) => {
                            const review = item as { _id: string; userName: string; title?: string; body?: string; status: string };
                            return <article className="review-card" key={review._id}>
                                <strong>{review.userName}</strong><span>{review.status}</span><h3>{review.title}</h3><p>{review.body}</p>
                                <button onClick={() => void moderateStaffReview(review._id, review.status === 'HIDDEN' ? 'VISIBLE' : 'HIDDEN')}>{review.status === 'HIDDEN' ? 'Restore' : 'Hide'}</button>
                                <button className="danger-button" onClick={() => void moderateStaffReview(review._id, 'DELETE')}>Delete</button>
                            </article>;
                        })}
                    </div>}
                    {staffData !== null && <pre className="staff-data">{JSON.stringify(staffData, null, 2)}</pre>}
                    {loading && <p className="loading">Loading…</p>}
                </main>
            ) : view === 'person' && personData ? (
                <main className="person-page">
                    <p className="eyebrow">Cast & crew</p>
                    <h1>{personData.person.name}</h1>
                    <p>{personData.person.bio || 'Biography not available.'}</p>
                    <h2>Filmography</h2>
                    <div className="movie-grid">
                        {personData.movies.map((movie) => <article className="movie-card" key={movie._id} onClick={() => void openMovie(movie._id)}>
                            <div className="movie-info"><h2>{movie.title}</h2><p>{movie.status} · {new Date(movie.releaseDate).getFullYear()}</p></div>
                        </article>)}
                    </div>
                    {personData.movies.length === 0 && <p className="empty">No films found.</p>}
                </main>
            ) : view === 'profile' ? (
                <main className="profile-page">
                    <p className="eyebrow">Account</p><h1>Your profile</h1>
                    <form className="auth-card" onSubmit={updateProfile}>
                        <label>Name<input name="name" defaultValue={user?.name || ''} required minLength={2} maxLength={60} /></label>
                        <button type="submit">Save name</button>
                    </form>
                    <form className="auth-card" onSubmit={changePassword}>
                        <h2>Change password</h2>
                        <label>Current password<input name="currentPassword" type="password" required /></label>
                        <label>New password<input name="newPassword" type="password" required minLength={8} maxLength={72} /></label>
                        <button type="submit">Change password</button>
                    </form>
                    <section className="profile-orders">
                        <div className="section-heading"><h2>My orders</h2><button onClick={() => void loadMyOrders()}>Refresh</button></div>
                        {myOrders.map((item) => <article className="review-card" key={item._id}>
                            <strong>{item.snapshot.movieTitle}</strong><p>{item.snapshot.theatreName} · {new Date(item.snapshot.startsAt).toLocaleString()}</p>
                            <p>{item.items.map((seat) => seat.seatLabel).join(', ')} · ₹{(item.totalMinor / 100).toFixed(2)} · {item.status}</p>
                            {item.status === 'PENDING_PAYMENT' && <button onClick={() => void cancelOrder(item._id)}>Cancel order</button>}
                            {['PAID', 'CONFIRMED'].includes(item.status) && <button onClick={() => void api(`/orders/${item._id}/tickets`).then((body) => setTickets(body.data || [])).catch((err) => setError(err.message))}>View tickets</button>}
                        </article>)}
                        {tickets.map((ticket) => <div className="ticket" key={ticket._id}><strong>{ticket.seatLabel}</strong>{ticket.qrCodeDataUrl && <img className="ticket-qr" src={ticket.qrCodeDataUrl} alt={`QR code for seat ${ticket.seatLabel}`} />}<code>{ticket.ticketCode}</code></div>)}
                    </section>
                    <button className="danger-button" onClick={() => void removeAccount()}>Delete my account</button>
                </main>
            ) : selected ? (
                <main className="detail">
                    <section className="detail-hero">
                        {poster(selected)}
                        <div>
                            <p className="eyebrow">{selected.status.replace('_', ' ')}</p>
                            <h1>{selected.title}</h1>
                            <p className="meta">{selected.certification} · {selected.runtimeMin} min · {selected.genres.join(' · ')}</p>
                            <p>{selected.synopsis}</p>
                            <div className="rating">★ {selected.ratingAvg?.toFixed(1) || '0.0'}</div>
                            <button className="primary" onClick={() => void toggleWatchlist(selected._id)}>♡ Watchlist</button>
                        </div>
                    </section>
                    <section>
                        <h2>Cast</h2>
                        <div className="cast-grid">{selected.cast?.map((member, index) => (
                            <article key={`${member.name}-${index}`}><div className="avatar">{member.name.charAt(0)}</div><button className="link-button" onClick={() => void openPerson(member.personId)}><strong>{member.name}</strong></button><small>{member.characterName}</small></article>
                        ))}</div>
                    </section>
                    {similarMovies.length > 0 && <section><h2>More like this</h2><div className="movie-grid compact-grid">
                        {similarMovies.map((movie) => <article className="movie-card" key={movie._id} onClick={() => void openMovie(movie._id)}>{poster(movie)}<div className="movie-info"><h2>{movie.title}</h2></div></article>)}
                    </div></section>}
                    <section className="showtimes">
                        <div className="section-heading"><h2>Showtimes</h2></div>
                        <div className="showtime-filters">
                            <label>City<input value={showCity} onChange={(event) => setShowCity(event.target.value)} placeholder="Any city" /></label>
                            <label>Date<input type="date" value={showDate} onChange={(event) => setShowDate(event.target.value)} /></label>
                            <button onClick={() => void loadShowtimes()}>Find showtimes</button>
                        </div>
                        <div className="showtime-list">
                            {shows.map((show) => <button key={show._id} onClick={() => void chooseShow(show)}>{new Date(show.startsAt).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}</button>)}
                            {shows.length === 0 && <p className="empty compact">Choose a showtime to select seats.</p>}
                        </div>
                        {activeShow && <>
                            <h3>Select seats <small>(up to 6)</small></h3>
                            <div className="seat-map">
                                {seats.map((seat) => (
                                    <button
                                        key={seat._id}
                                        disabled={seat.status !== 'AVAILABLE' || Boolean(order)}
                                        aria-pressed={selectedSeatIds.includes(seat._id)}
                                        className={`seat ${seat.status.toLowerCase()} ${selectedSeatIds.includes(seat._id) ? 'selected' : ''}`}
                                        onClick={() => toggleSeat(seat)}
                                    >{seat.seatLabel}</button>
                                ))}
                            </div>
                            {!order && <button className="primary" disabled={!selectedSeatIds.length} onClick={() => void holdSelectedSeats()}>Reserve selected seats</button>}
                        </>}
                        {order && <article className="checkout-card">
                            <h3>Order summary</h3>
                            <p>{order.snapshot.movieTitle} · {order.snapshot.theatreName}</p>
                            <p>Seats: {order.items.map((item) => item.seatLabel).join(', ')}</p>
                            <p>Total: ₹{(order.totalMinor / 100).toFixed(2)} · {order.status}</p>
                            {order.status === 'PENDING_PAYMENT' && <>
                                <form className="coupon-form" onSubmit={applyOrderCoupon}><input name="code" placeholder="Coupon code" /><button type="submit">Apply</button></form>
                                <button className="primary" onClick={() => void payForOrder()}>Pay securely (demo)</button>
                            </>}
                            {order.status !== 'PENDING_PAYMENT' && tickets.length === 0 && <button onClick={() => void refreshTickets()}>Refresh tickets</button>}
                            {tickets.map((ticket) => <div className="ticket" key={ticket._id}><strong>{ticket.seatLabel}</strong>{ticket.qrCodeDataUrl && <img className="ticket-qr" src={ticket.qrCodeDataUrl} alt={`QR code for seat ${ticket.seatLabel}`} />}<code>{ticket.ticketCode}</code></div>)}
                        </article>}
                    </section>
                    <section className="reviews">
                        <div className="section-heading"><h2>Reviews</h2><select value={reviewSort} onChange={(event) => void sortMovieReviews(event.target.value)} aria-label="Sort reviews"><option value="recent">Recent</option><option value="helpful">Most helpful</option><option value="rating">Top rated</option></select></div>
                        {accessToken ? (
                            <form className="review-form" onSubmit={submitReview}>
                                <input name="title" placeholder="Review title" maxLength={100} />
                                <select name="rating" defaultValue="8" aria-label="Rating">
                                    {Array.from({ length: 10 }, (_, i) => i + 1).map((rating) => <option key={rating} value={rating}>{rating}/10</option>)}
                                </select>
                                <textarea name="body" placeholder="Share your thoughts" maxLength={2000} required />
                                <button type="submit">Post review</button>
                            </form>
                        ) : <p><button className="link-button" onClick={() => setView('auth')}>Log in</button> to write a review.</p>}
                        {reviews.length === 0 ? <p className="empty">No reviews yet.</p> : reviews.map((review) => (
                            <article className="review-card" key={review._id}>
                                <strong>{review.userName}</strong><span className="review-rating">★ {review.rating}</span>
                                {review.verifiedViewer && <span className="verified-badge">Verified viewer</span>}
                                {review.title && <h3>{review.title}</h3>}
                                <p>{review.body}</p>
                                <small>{review.helpfulCount} found this helpful</small>
                                {accessToken && <div className="review-actions"><button onClick={() => void toggleHelpful(review._id)}>Helpful</button><button onClick={() => void reportReview(review._id)}>Report</button></div>}
                            </article>
                        ))}
                    </section>
                </main>
            ) : (
                <main>
                    <header className="page-header">
                        <p className="eyebrow">{view === 'watchlist' ? 'Saved' : view === 'search' ? 'Results' : 'Discover'}</p>
                        <h1>{view === 'watchlist' ? 'My Watchlist' : view === 'search' ? `Search: ${search || 'all movies'}` : 'Now showing'}</h1>
                    </header>
                    {view === 'home' && offers.length > 0 && <section className="offers-row"><h2>Offers</h2><div>{offers.map((offer) => <article key={offer._id}><strong>{offer.title}</strong><p>{offer.description}</p>{offer.couponId?.code && <code>{offer.couponId.code}</code>}</article>)}</div></section>}
                    {view === 'home' && recommendations.length > 0 && <section className="recommendations-row"><h2>Recommended for you</h2><div className="movie-grid compact-grid">
                        {recommendations.map((movie) => <article className="movie-card" key={movie._id} onClick={() => void openMovie(movie._id)}>{poster(movie)}<div className="movie-info"><h2>{movie.title}</h2></div></article>)}
                    </div></section>}
                    <section className="filters">
                        <select value={genreFilter} onChange={(event) => setGenreFilter(event.target.value)} aria-label="Filter by genre">
                            <option value="">All genres</option>
                            {['Action', 'Adventure', 'Animation', 'Comedy', 'Crime', 'Documentary', 'Drama', 'Family', 'Fantasy', 'History', 'Horror', 'Music', 'Mystery', 'Romance', 'Science Fiction', 'Thriller', 'War', 'Western'].map((genre) => <option key={genre}>{genre}</option>)}
                        </select>
                        <select value={languageFilter} onChange={(event) => setLanguageFilter(event.target.value)} aria-label="Filter by language">
                            <option value="">All languages</option>
                            {['en', 'hi', 'ta', 'te', 'ml', 'kn', 'bn'].map((language) => <option key={language} value={language}>{language.toUpperCase()}</option>)}
                        </select>
                        <button onClick={() => void loadMovies(search)}>Apply filters</button>
                    </section>
                    {loading ? <div className="loading">Loading movies…</div> : (
                        (view === 'watchlist' ? watchlist : movies).length === 0 ?
                            <div className="empty"><h2>Nothing here yet</h2><p>Try another search or add movies to your watchlist.</p></div> :
                            <section className="movie-grid">
                                {(view === 'watchlist' ? watchlist : movies).map((movie) => (
                                    <article className="movie-card" key={movie._id} onClick={() => void openMovie(movie._id)}>
                                        {poster(movie)}
                                        <div className="movie-info"><h2>{movie.title}</h2><p>{movie.genres.slice(0, 2).join(' · ')}</p><span>★ {movie.ratingAvg?.toFixed(1) || '0.0'}</span></div>
                                    </article>
                                ))}
                            </section>
                    )}
                    {total > 20 && <div className="pagination">
                        <button disabled={page <= 1} onClick={() => void loadMovies(search, page - 1)}>Previous</button>
                        <span>Page {page} of {Math.ceil(total / 20)}</span>
                        <button disabled={page >= Math.ceil(total / 20)} onClick={() => void loadMovies(search, page + 1)}>Next</button>
                    </div>}
                </main>
            )}
        </div>
    );
}

export default App;

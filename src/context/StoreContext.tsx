import React, { createContext, useCallback, useContext, useEffect, useMemo, useState } from 'react';
import { toast } from 'sonner';
import { dataService } from '@/src/lib/dataService';
import { getSupabaseClient } from '@/src/lib/supabase';
import type {
  AuthSessionState,
  CartItem,
  Category,
  ProductWithRelations,
  Vehicle,
} from '@/src/types/database';

const GARAGE_STORAGE_KEY = 'apexparts_active_vehicle_id_v1';
const CART_STORAGE_KEY = 'apexparts_cart_v1';

interface StoreContextValue {
  categories: Category[];
  vehicles: Vehicle[];
  products: ProductWithRelations[];
  isLoadingCatalog: boolean;
  catalogError: string | null;
  refreshCatalog: () => Promise<void>;

  activeVehicle: Vehicle | null;
  setActiveVehicle: (vehicle: Vehicle | null) => Promise<void>;

  cartItems: CartItem[];
  isCartOpen: boolean;
  setIsCartOpen: (open: boolean) => void;
  addToCart: (product: ProductWithRelations, quantity?: number) => void;
  updateCartQuantity: (productId: string, quantity: number) => void;
  removeFromCart: (productId: string) => void;
  clearCart: () => void;
  cartCount: number;
  subtotalUsd: number;
  coreTotalUsd: number;
  hasHazmatItems: boolean;
  totalWeightLbs: number;

  session: AuthSessionState;
  isLoadingSession: boolean;
  refreshSession: () => Promise<AuthSessionState>;
  signIn: (email: string, password: string) => Promise<AuthSessionState>;
  signInAdminPasscode: (password: string) => Promise<void>;
  claimAdminPasscode: (password: string) => Promise<void>;
  signOut: () => Promise<void>;
}

const StoreContext = createContext<StoreContextValue | null>(null);

interface PersistedCartEntry {
  productId: string;
  quantity: number;
}

export function StoreProvider({ children }: { children: React.ReactNode }): React.ReactElement {
  const [categories, setCategories] = useState<Category[]>([]);
  const [vehicles, setVehicles] = useState<Vehicle[]>([]);
  const [products, setProducts] = useState<ProductWithRelations[]>([]);
  const [isLoadingCatalog, setIsLoadingCatalog] = useState<boolean>(true);
  const [catalogError, setCatalogError] = useState<string | null>(null);

  const [activeVehicleId, setActiveVehicleId] = useState<string | null>(() => {
    try {
      return localStorage.getItem(GARAGE_STORAGE_KEY);
    } catch {
      return null;
    }
  });

  const [cartEntries, setCartEntries] = useState<PersistedCartEntry[]>(() => {
    try {
      const raw = localStorage.getItem(CART_STORAGE_KEY);
      if (raw) {
        return JSON.parse(raw) as PersistedCartEntry[];
      }
    } catch {
      // ignore storage errors
    }
    return [];
  });
  const [isCartOpen, setIsCartOpen] = useState<boolean>(false);

  // Admin bearer token kept strictly in JS/React memory (never localStorage/sessionStorage)
  const [adminBearerToken, setAdminBearerToken] = useState<string | null>(null);
  const [isLoadingSession, setIsLoadingSession] = useState<boolean>(true);
  const [session, setSession] = useState<AuthSessionState>({
    userId: null,
    email: null,
    role: null,
  });

  const refreshSession = useCallback(
    async (overrideToken?: string | null): Promise<AuthSessionState> => {
      try {
        const tokenToUse = overrideToken !== undefined ? overrideToken : adminBearerToken;
        const next = await dataService.getSessionState(tokenToUse);
        setSession(next);
        if (next.userId && next.userId !== 'operator') {
          const syncedVehicleId = await dataService.getUserActiveVehicleId(next.userId);
          if (syncedVehicleId) {
            setActiveVehicleId(syncedVehicleId);
            localStorage.setItem(GARAGE_STORAGE_KEY, syncedVehicleId);
          }
        }
        return next;
      } catch {
        return session;
      }
    },
    [adminBearerToken, session]
  );

  const refreshCatalog = useCallback(async (): Promise<void> => {
    setIsLoadingCatalog(true);
    setCatalogError(null);
    try {
      const [cats, vehs, prods] = await Promise.all([
        dataService.fetchCategories(),
        dataService.fetchVehicles(),
        dataService.fetchProductsWithRelations(),
      ]);
      setCategories(cats);
      setVehicles(vehs);
      setProducts(prods);
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Failed to load catalog data.';
      setCatalogError(msg);
    } finally {
      setIsLoadingCatalog(false);
    }
  }, []);

  useEffect(() => {
    try {
      localStorage.removeItem('apexparts_demo_admin');
    } catch {
      // ignore
    }
    void refreshCatalog();
    void refreshSession(null).finally(() => {
      setIsLoadingSession(false);
    });

    const supabase = getSupabaseClient();
    if (supabase) {
      const { data: listener } = supabase.auth.onAuthStateChange(() => {
        void refreshSession(null);
      });
      return () => {
        listener.subscription.unsubscribe();
      };
    }
    return undefined;
    // Bootstrap catalog and initial session once on mount
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  useEffect(() => {
    try {
      localStorage.setItem(CART_STORAGE_KEY, JSON.stringify(cartEntries));
    } catch {
      // ignore
    }
  }, [cartEntries]);

  const activeVehicle = useMemo(
    () => vehicles.find((v) => v.id === activeVehicleId) ?? null,
    [vehicles, activeVehicleId]
  );

  const setActiveVehicle = useCallback(
    async (vehicle: Vehicle | null): Promise<void> => {
      const nextId = vehicle?.id ?? null;
      setActiveVehicleId(nextId);
      try {
        if (nextId) {
          localStorage.setItem(GARAGE_STORAGE_KEY, nextId);
        } else {
          localStorage.removeItem(GARAGE_STORAGE_KEY);
        }
      } catch {
        // ignore
      }
      if (session.userId && session.userId !== 'operator') {
        try {
          await dataService.syncUserActiveVehicle(session.userId, nextId);
        } catch {
          // non-blocking sync
        }
      }
      if (vehicle) {
        toast.success(`Garage set to ${vehicle.year} ${vehicle.make} ${vehicle.model}`);
      } else {
        toast.info('Active garage vehicle cleared');
      }
    },
    [session.userId]
  );

  const cartItems = useMemo<CartItem[]>(() => {
    const productMap = new Map(products.map((p) => [p.id, p]));
    const resolved: CartItem[] = [];
    for (const entry of cartEntries) {
      const product = productMap.get(entry.productId);
      if (product && entry.quantity > 0) {
        resolved.push({ product, quantity: Math.min(entry.quantity, Math.max(1, product.stock_qty)) });
      }
    }
    return resolved;
  }, [cartEntries, products]);

  const addToCart = useCallback((product: ProductWithRelations, quantity = 1): void => {
    if (product.stock_qty <= 0) {
      toast.error(`${product.sku} is currently out of stock.`);
      return;
    }
    setCartEntries((prev) => {
      const existing = prev.find((e) => e.productId === product.id);
      if (existing) {
        const nextQty = Math.min(existing.quantity + quantity, product.stock_qty);
        return prev.map((e) => (e.productId === product.id ? { ...e, quantity: nextQty } : e));
      }
      return [...prev, { productId: product.id, quantity: Math.min(quantity, product.stock_qty) }];
    });
    toast.success(`Added ${product.sku} to cart`);
    setIsCartOpen(true);
  }, []);

  const updateCartQuantity = useCallback((productId: string, quantity: number): void => {
    if (quantity <= 0) {
      setCartEntries((prev) => prev.filter((e) => e.productId !== productId));
      return;
    }
    setCartEntries((prev) =>
      prev.map((e) => (e.productId === productId ? { ...e, quantity } : e))
    );
  }, []);

  const removeFromCart = useCallback((productId: string): void => {
    setCartEntries((prev) => prev.filter((e) => e.productId !== productId));
  }, []);

  const clearCart = useCallback((): void => {
    setCartEntries([]);
  }, []);

  const cartCount = useMemo(
    () => cartItems.reduce((sum, item) => sum + item.quantity, 0),
    [cartItems]
  );

  const subtotalUsd = useMemo(
    () => cartItems.reduce((sum, item) => sum + item.product.price_usd * item.quantity, 0),
    [cartItems]
  );

  const coreTotalUsd = useMemo(
    () => cartItems.reduce((sum, item) => sum + item.product.core_charge_usd * item.quantity, 0),
    [cartItems]
  );

  const hasHazmatItems = useMemo(
    () => cartItems.some((item) => item.product.is_hazmat),
    [cartItems]
  );

  const totalWeightLbs = useMemo(
    () => cartItems.reduce((sum, item) => sum + item.product.weight_lbs * item.quantity, 0),
    [cartItems]
  );

  const signIn = useCallback(
    async (email: string, password: string): Promise<AuthSessionState> => {
      await dataService.signInWithPassword(email, password);
      return await refreshSession();
    },
    [refreshSession]
  );

  const signInAdminPasscode = useCallback(
    async (password: string): Promise<void> => {
      const token = await dataService.loginAdminPasscode(password);
      setAdminBearerToken(token);
      await refreshSession(token);
    },
    [refreshSession]
  );

  const claimAdminPasscode = useCallback(
    async (password: string): Promise<void> => {
      const token = await dataService.claimAdminPasscode(password);
      setAdminBearerToken(token);
      await refreshSession(token);
    },
    [refreshSession]
  );

  const signOut = useCallback(async (): Promise<void> => {
    const token = adminBearerToken;
    setAdminBearerToken(null);
    await dataService.signOut(token);
    setSession({ userId: null, email: null, role: null });
  }, [adminBearerToken]);

  const value: StoreContextValue = {
    categories,
    vehicles,
    products,
    isLoadingCatalog,
    catalogError,
    refreshCatalog,
    activeVehicle,
    setActiveVehicle,
    cartItems,
    isCartOpen,
    setIsCartOpen,
    addToCart,
    updateCartQuantity,
    removeFromCart,
    clearCart,
    cartCount,
    subtotalUsd,
    coreTotalUsd,
    hasHazmatItems,
    totalWeightLbs,
    session,
    isLoadingSession,
    refreshSession,
    signIn,
    signInAdminPasscode,
    claimAdminPasscode,
    signOut,
  };

  return <StoreContext.Provider value={value}>{children}</StoreContext.Provider>;
}

export function useStore(): StoreContextValue {
  const ctx = useContext(StoreContext);
  if (!ctx) {
    throw new Error('useStore must be used within a StoreProvider');
  }
  return ctx;
}

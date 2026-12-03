import { getSupabaseClient, isSupabaseConfigured } from '@/src/lib/supabase';
import {
  SEED_CATEGORIES,
  SEED_CROSS_REFERENCES,
  SEED_FITMENTS,
  SEED_ORDER_ITEMS,
  SEED_ORDERS,
  SEED_PRODUCTS,
  SEED_VEHICLES,
} from '@/src/lib/seedData';
import type {
  AuthSessionState,
  Category,
  CheckoutPayload,
  CoreReturnStatus,
  NhtsaDecodedVehicle,
  Order,
  OrderItem,
  OrderStatus,
  OrderWithItems,
  PartCrossReference,
  Product,
  ProductFitment,
  ProductFormPayload,
  ProductWithRelations,
  TrackingCarrier,
  UserRoleType,
  Vehicle,
} from '@/src/types/database';

const LOCAL_DB_KEY = 'apexparts_local_db_v1';

interface LocalDatabase {
  categories: Category[];
  vehicles: Vehicle[];
  products: Product[];
  product_fitments: ProductFitment[];
  part_cross_references: PartCrossReference[];
  orders: Order[];
  order_items: OrderItem[];
  user_vehicles: Record<string, string>;
}

function loadLocalDb(): LocalDatabase {
  try {
    const raw = localStorage.getItem(LOCAL_DB_KEY);
    if (raw) {
      return JSON.parse(raw) as LocalDatabase;
    }
  } catch {
    // ignore storage errors and fall back to seed
  }
  const initial: LocalDatabase = {
    categories: [...SEED_CATEGORIES],
    vehicles: [...SEED_VEHICLES],
    products: [...SEED_PRODUCTS],
    product_fitments: [...SEED_FITMENTS],
    part_cross_references: [...SEED_CROSS_REFERENCES],
    orders: [...SEED_ORDERS],
    order_items: [...SEED_ORDER_ITEMS],
    user_vehicles: {},
  };
  saveLocalDb(initial);
  return initial;
}

function saveLocalDb(db: LocalDatabase): void {
  try {
    localStorage.setItem(LOCAL_DB_KEY, JSON.stringify(db));
  } catch {
    // ignore quota errors
  }
}

function generateUuid(): string {
  if (typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function') {
    return crypto.randomUUID();
  }
  return 'xxxxxxxx-xxxx-4xxx-yxxx-xxxxxxxxxxxx'.replace(/[xy]/g, (c) => {
    const r = (Math.random() * 16) | 0;
    const v = c === 'x' ? r : (r & 0x3) | 0x8;
    return v.toString(16);
  });
}

function hydrateProducts(db: LocalDatabase): ProductWithRelations[] {
  const categoryMap = new Map(db.categories.map((c) => [c.id, c]));
  const vehicleMap = new Map(db.vehicles.map((v) => [v.id, v]));

  return db.products.map((product) => {
    const fitments = db.product_fitments
      .filter((f) => f.product_id === product.id)
      .map((f) => ({ ...f, vehicle: vehicleMap.get(f.vehicle_id) }));

    const cross_references = db.part_cross_references.filter((cr) => cr.product_id === product.id);

    return {
      ...product,
      category: categoryMap.get(product.category_id),
      fitments,
      cross_references,
    };
  });
}

function hydrateOrders(db: LocalDatabase): OrderWithItems[] {
  const productMap = new Map(db.products.map((p) => [p.id, p]));
  return [...db.orders]
    .sort((a, b) => new Date(b.created_at).getTime() - new Date(a.created_at).getTime())
    .map((order) => ({
      ...order,
      items: db.order_items
        .filter((item) => item.order_id === order.id)
        .map((item) => ({ ...item, product: productMap.get(item.product_id) })),
    }));
}

export const dataService = {
  isLiveSupabase(): boolean {
    return isSupabaseConfigured;
  },

  async fetchCategories(): Promise<Category[]> {
    const supabase = getSupabaseClient();
    if (supabase) {
      const { data, error } = await supabase.from('categories').select('*').order('name');
      if (error) throw new Error(error.message);
      return (data ?? []) as Category[];
    }
    return loadLocalDb().categories;
  },

  async fetchVehicles(): Promise<Vehicle[]> {
    const supabase = getSupabaseClient();
    if (supabase) {
      const { data, error } = await supabase
        .from('vehicles')
        .select('*')
        .order('year', { ascending: false })
        .order('make')
        .order('model');
      if (error) throw new Error(error.message);
      return (data ?? []) as Vehicle[];
    }
    return [...loadLocalDb().vehicles].sort((a, b) => b.year - a.year || a.make.localeCompare(b.make));
  },

  async fetchProductsWithRelations(): Promise<ProductWithRelations[]> {
    const supabase = getSupabaseClient();
    if (supabase) {
      const [catRes, vehRes, prodRes, fitRes, refRes] = await Promise.all([
        supabase.from('categories').select('*'),
        supabase.from('vehicles').select('*'),
        supabase.from('products').select('*').order('created_at', { ascending: false }),
        supabase.from('product_fitments').select('*'),
        supabase.from('part_cross_references').select('*'),
      ]);
      if (prodRes.error) throw new Error(prodRes.error.message);
      const db: LocalDatabase = {
        categories: (catRes.data ?? []) as Category[],
        vehicles: (vehRes.data ?? []) as Vehicle[],
        products: (prodRes.data ?? []) as Product[],
        product_fitments: (fitRes.data ?? []) as ProductFitment[],
        part_cross_references: (refRes.data ?? []) as PartCrossReference[],
        orders: [],
        order_items: [],
        user_vehicles: {},
      };
      return hydrateProducts(db);
    }
    return hydrateProducts(loadLocalDb());
  },

  async fetchProductBySlug(slug: string): Promise<ProductWithRelations | null> {
    const all = await this.fetchProductsWithRelations();
    return all.find((p) => p.slug === slug) ?? null;
  },

  async decodeVinAndMatchVehicle(
    vin: string,
    vehicles: Vehicle[]
  ): Promise<{ decoded: NhtsaDecodedVehicle; matchedVehicle: Vehicle | null }> {
    const cleanVin = vin.trim().toUpperCase();
    const res = await fetch(`/api/vin/${encodeURIComponent(cleanVin)}`);
    const payload = (await res.json()) as NhtsaDecodedVehicle & { error?: string };

    if (!res.ok) {
      throw new Error(payload.error || 'Failed to decode VIN.');
    }

    const matched =
      vehicles.find(
        (v) =>
          v.year === payload.year &&
          v.make.toLowerCase() === payload.make.toLowerCase() &&
          v.model.toLowerCase().includes(payload.model.toLowerCase())
      ) ??
      vehicles.find(
        (v) =>
          v.year === payload.year && v.make.toLowerCase() === payload.make.toLowerCase()
      ) ??
      null;

    return { decoded: payload, matchedVehicle: matched };
  },

  async syncUserActiveVehicle(userId: string, vehicleId: string | null): Promise<void> {
    const supabase = getSupabaseClient();
    if (supabase) {
      await supabase.from('user_vehicles').delete().eq('user_id', userId);
      if (vehicleId) {
        const { error } = await supabase.from('user_vehicles').insert({
          user_id: userId,
          vehicle_id: vehicleId,
          is_primary: true,
        });
        if (error) throw new Error(error.message);
      }
      return;
    }
    const db = loadLocalDb();
    if (vehicleId) {
      db.user_vehicles[userId] = vehicleId;
    } else {
      delete db.user_vehicles[userId];
    }
    saveLocalDb(db);
  },

  async getUserActiveVehicleId(userId: string): Promise<string | null> {
    const supabase = getSupabaseClient();
    if (supabase) {
      const { data } = await supabase
        .from('user_vehicles')
        .select('vehicle_id')
        .eq('user_id', userId)
        .eq('is_primary', true)
        .maybeSingle();
      return (data as { vehicle_id?: string } | null)?.vehicle_id ?? null;
    }
    return loadLocalDb().user_vehicles[userId] ?? null;
  },

  async placeOrder(payload: CheckoutPayload): Promise<Order> {
    const supabase = getSupabaseClient();
    if (supabase) {
      const { data, error } = await supabase.rpc('place_order', {
        p_customer_email: payload.customer_email,
        p_customer_name: payload.customer_name,
        p_shipping_address: payload.shipping_address,
        p_shipping_carrier: payload.shipping_carrier,
        p_shipping_usd: payload.shipping_usd,
        p_tax_usd: payload.tax_usd,
        p_items: payload.items,
      });
      if (error) throw new Error(error.message);
      return data as Order;
    }

    // Atomic local mode simulation
    const db = loadLocalDb();
    if (payload.items.length === 0) {
      throw new Error('Cart cannot be empty.');
    }

    let subtotal = 0;
    let coreTotal = 0;
    let hasCore = false;
    const orderItems: OrderItem[] = [];
    const orderId = generateUuid();

    for (const item of payload.items) {
      const product = db.products.find((p) => p.id === item.product_id);
      if (!product) {
        throw new Error(`Product ${item.product_id} not found.`);
      }
      if (product.stock_qty < item.quantity) {
        throw new Error(
          `Insufficient stock for SKU ${product.sku} (available: ${product.stock_qty}, requested: ${item.quantity}).`
        );
      }
      product.stock_qty -= item.quantity;
      subtotal += product.price_usd * item.quantity;
      coreTotal += product.core_charge_usd * item.quantity;
      if (product.core_charge_usd > 0) {
        hasCore = true;
      }
      orderItems.push({
        id: generateUuid(),
        order_id: orderId,
        product_id: product.id,
        quantity: item.quantity,
        unit_price_usd: product.price_usd,
        unit_core_charge_usd: product.core_charge_usd,
      });
    }

    const total = Number((subtotal + coreTotal + payload.tax_usd + payload.shipping_usd).toFixed(2));
    const randomCode = Math.random().toString(36).substring(2, 8).toUpperCase();
    const order: Order = {
      id: orderId,
      order_number: `APV-261127-${randomCode}`,
      user_id: null,
      customer_email: payload.customer_email,
      customer_name: payload.customer_name,
      shipping_address: payload.shipping_address,
      subtotal_usd: Number(subtotal.toFixed(2)),
      core_total_usd: Number(coreTotal.toFixed(2)),
      tax_usd: Number(payload.tax_usd.toFixed(2)),
      shipping_usd: Number(payload.shipping_usd.toFixed(2)),
      total_usd: total,
      status: 'pending',
      tracking_carrier: payload.shipping_carrier,
      tracking_number: null,
      core_return_status: hasCore ? 'awaiting_return' : 'not_applicable',
      created_at: new Date().toISOString(),
    };

    db.orders.unshift(order);
    db.order_items.push(...orderItems);
    saveLocalDb(db);
    return order;
  },

  async createStripeCheckoutSession(
    payload: CheckoutPayload
  ): Promise<{ url: string; sessionId: string; orderId: string; orderNumber: string }> {
    const supabase = getSupabaseClient();
    if (!supabase) {
      throw new Error('Live Supabase configuration is required for Stripe Checkout.');
    }
    const { data, error } = await supabase.functions.invoke('create-checkout', {
      body: {
        customer_name: payload.customer_name,
        customer_email: payload.customer_email,
        shipping_address: payload.shipping_address,
        shipping_carrier: payload.shipping_carrier,
        items: payload.items,
      },
    });
    if (error) {
      throw new Error(error.message || 'Unable to start Stripe Checkout session.');
    }
    const result = data as {
      url?: string;
      sessionId?: string;
      orderId?: string;
      orderNumber?: string;
      error?: string;
    } | null;
    if (!result?.url || !result.sessionId || !result.orderId || !result.orderNumber) {
      throw new Error(result?.error ?? 'Stripe Checkout did not return a hosted session URL.');
    }
    return {
      url: result.url,
      sessionId: result.sessionId,
      orderId: result.orderId,
      orderNumber: result.orderNumber,
    };
  },

  async lookupOrderByStripeSession(sessionId: string): Promise<OrderWithItems | null> {
    const supabase = getSupabaseClient();
    if (!supabase) {
      return null;
    }
    const { data, error } = await supabase.rpc('lookup_order_by_stripe_session', {
      p_stripe_session_id: sessionId.trim(),
    });
    if (error) throw new Error(error.message);
    return (data as OrderWithItems | null) ?? null;
  },

  saveCompletedOrderSnapshot(order: OrderWithItems): void {
    const KEY = 'apexparts_completed_orders_v1';
    try {
      const existingRaw = localStorage.getItem(KEY);
      const existing = existingRaw ? (JSON.parse(existingRaw) as OrderWithItems[]) : [];
      const deduped = [
        order,
        ...existing.filter((o) => o.order_number.toUpperCase() !== order.order_number.toUpperCase()),
      ].slice(0, 25);
      localStorage.setItem(KEY, JSON.stringify(deduped));
    } catch {
      // ignore storage quota errors
    }

    // Also update local DB stock & orders when running in local mode
    if (!getSupabaseClient()) {
      const db = loadLocalDb();
      if (!db.orders.some((o) => o.order_number.toUpperCase() === order.order_number.toUpperCase())) {
        for (const item of order.items) {
          const prod = db.products.find((p) => p.id === item.product_id);
          if (prod) {
            prod.stock_qty = Math.max(0, prod.stock_qty - item.quantity);
          }
        }
        const { items, ...orderRecord } = order;
        db.orders.unshift(orderRecord);
        for (const item of items) {
          db.order_items.push({
            id: item.id,
            order_id: orderRecord.id,
            product_id: item.product_id,
            quantity: item.quantity,
            unit_price_usd: item.unit_price_usd,
            unit_core_charge_usd: item.unit_core_charge_usd,
          });
        }
        saveLocalDb(db);
      }
    }
  },

  getSavedCompletedOrders(): OrderWithItems[] {
    try {
      const raw = localStorage.getItem('apexparts_completed_orders_v1');
      return raw ? (JSON.parse(raw) as OrderWithItems[]) : [];
    } catch {
      return [];
    }
  },

  getSavedOrderByReference(reference: string): OrderWithItems | null {
    const cleanRef = reference.trim().toUpperCase();
    return (
      this.getSavedCompletedOrders().find((o) => o.order_number.toUpperCase() === cleanRef) ?? null
    );
  },

  async lookupOrderByNumber(orderNumber: string, email: string): Promise<OrderWithItems | null> {
    const cleanOrderNum = orderNumber.trim().toUpperCase();
    const cleanEmail = email.trim().toLowerCase();

    const localSavedMatch = this.getSavedCompletedOrders().find(
      (o) =>
        o.order_number.toUpperCase() === cleanOrderNum &&
        o.customer_email.toLowerCase() === cleanEmail
    );
    if (localSavedMatch) {
      return localSavedMatch;
    }

    const supabase = getSupabaseClient();
    if (supabase) {
      const { data, error } = await supabase.rpc('lookup_order_by_number', {
        p_order_number: cleanOrderNum,
        p_email: cleanEmail,
      });
      if (error) throw new Error(error.message);
      return (data as OrderWithItems | null) ?? null;
    }

    const orders = await this.fetchOrdersWithItems();
    return (
      orders.find(
        (o) =>
          o.order_number.toUpperCase() === cleanOrderNum &&
          o.customer_email.toLowerCase() === cleanEmail
      ) ?? null
    );
  },

  async fetchOrdersWithItems(): Promise<OrderWithItems[]> {
    const supabase = getSupabaseClient();
    if (supabase) {
      const [ordRes, itemRes, prodRes] = await Promise.all([
        supabase.from('orders').select('*').order('created_at', { ascending: false }),
        supabase.from('order_items').select('*'),
        supabase.from('products').select('*'),
      ]);
      if (ordRes.error) throw new Error(ordRes.error.message);
      const db: LocalDatabase = {
        categories: [],
        vehicles: [],
        products: (prodRes.data ?? []) as Product[],
        product_fitments: [],
        part_cross_references: [],
        orders: (ordRes.data ?? []) as Order[],
        order_items: (itemRes.data ?? []) as OrderItem[],
        user_vehicles: {},
      };
      return hydrateOrders(db);
    }
    return hydrateOrders(loadLocalDb());
  },

  async upsertProduct(payload: ProductFormPayload): Promise<Product> {
    const supabase = getSupabaseClient();
    if (supabase) {
      const productRow = {
        ...(payload.id ? { id: payload.id } : {}),
        title: payload.title,
        slug: payload.slug,
        sku: payload.sku,
        mpn: payload.mpn,
        brand: payload.brand,
        category_id: payload.category_id,
        price_usd: payload.price_usd,
        cost_usd: payload.cost_usd,
        stock_qty: payload.stock_qty,
        weight_lbs: payload.weight_lbs,
        fitment_type: payload.fitment_type,
        core_charge_usd: payload.core_charge_usd,
        is_hazmat: payload.is_hazmat,
        specs: payload.specs,
        image_url: payload.image_url,
        description: payload.description,
      };

      const { data: savedProd, error } = await supabase
        .from('products')
        .upsert(productRow, { onConflict: 'sku' })
        .select()
        .single();
      if (error) throw new Error(error.message);

      const saved = savedProd as Product;

      await supabase.from('part_cross_references').delete().eq('product_id', saved.id);
      if (payload.cross_references.length > 0) {
        const { error: refErr } = await supabase.from('part_cross_references').insert(
          payload.cross_references.map((r) => ({
            product_id: saved.id,
            reference_number: r.reference_number,
            brand_name: r.brand_name,
          }))
        );
        if (refErr) throw new Error(refErr.message);
      }

      await supabase.from('product_fitments').delete().eq('product_id', saved.id);
      if (payload.fitment_type === 'vehicle_specific' && payload.fitments.length > 0) {
        const { error: fitErr } = await supabase.from('product_fitments').insert(
          payload.fitments.map((f) => ({
            product_id: saved.id,
            vehicle_id: f.vehicle_id,
            fitment_notes: f.fitment_notes,
          }))
        );
        if (fitErr) throw new Error(fitErr.message);
      }

      return saved;
    }

    const db = loadLocalDb();
    const existingIdx = db.products.findIndex(
      (p) => (payload.id && p.id === payload.id) || p.sku.toLowerCase() === payload.sku.toLowerCase()
    );
    const id = existingIdx >= 0 ? db.products[existingIdx].id : generateUuid();
    const created_at =
      existingIdx >= 0 ? db.products[existingIdx].created_at : new Date().toISOString();

    const product: Product = {
      id,
      title: payload.title,
      slug: payload.slug,
      sku: payload.sku,
      mpn: payload.mpn,
      brand: payload.brand,
      category_id: payload.category_id,
      price_usd: payload.price_usd,
      cost_usd: payload.cost_usd,
      stock_qty: payload.stock_qty,
      weight_lbs: payload.weight_lbs,
      fitment_type: payload.fitment_type,
      core_charge_usd: payload.core_charge_usd,
      is_hazmat: payload.is_hazmat,
      specs: payload.specs,
      image_url: payload.image_url,
      description: payload.description,
      created_at,
    };

    if (existingIdx >= 0) {
      db.products[existingIdx] = product;
    } else {
      db.products.unshift(product);
    }

    db.part_cross_references = db.part_cross_references.filter((cr) => cr.product_id !== id);
    payload.cross_references.forEach((r) => {
      db.part_cross_references.push({
        id: generateUuid(),
        product_id: id,
        reference_number: r.reference_number,
        brand_name: r.brand_name,
      });
    });

    db.product_fitments = db.product_fitments.filter((f) => f.product_id !== id);
    if (payload.fitment_type === 'vehicle_specific') {
      payload.fitments.forEach((f) => {
        db.product_fitments.push({
          id: generateUuid(),
          product_id: id,
          vehicle_id: f.vehicle_id,
          fitment_notes: f.fitment_notes,
        });
      });
    }

    saveLocalDb(db);
    return product;
  },

  async deleteProduct(productId: string): Promise<void> {
    const supabase = getSupabaseClient();
    if (supabase) {
      const { error } = await supabase.from('products').delete().eq('id', productId);
      if (error) throw new Error(error.message);
      return;
    }
    const db = loadLocalDb();
    db.products = db.products.filter((p) => p.id !== productId);
    db.product_fitments = db.product_fitments.filter((f) => f.product_id !== productId);
    db.part_cross_references = db.part_cross_references.filter((c) => c.product_id !== productId);
    saveLocalDb(db);
  },

  async batchUpsertProducts(rows: ProductFormPayload[]): Promise<number> {
    let count = 0;
    for (const row of rows) {
      await this.upsertProduct(row);
      count += 1;
    }
    return count;
  },

  async uploadProductImage(file: File): Promise<string> {
    const supabase = getSupabaseClient();
    if (supabase) {
      const ext = file.name.split('.').pop() ?? 'jpg';
      const safeName = `${Date.now()}-${Math.random().toString(36).slice(2, 8)}.${ext}`;
      const { error } = await supabase.storage
        .from('product-images')
        .upload(safeName, file, { cacheControl: '3600', upsert: false });
      if (error) throw new Error(error.message);
      const { data } = supabase.storage.from('product-images').getPublicUrl(safeName);
      return data.publicUrl;
    }

    // Local preview mode: convert file to Data URL
    return await new Promise<string>((resolve, reject) => {
      const reader = new FileReader();
      reader.onload = () => {
        if (typeof reader.result === 'string') {
          resolve(reader.result);
        } else {
          reject(new Error('Failed to encode image file.'));
        }
      };
      reader.onerror = () => reject(new Error('Failed to read image file.'));
      reader.readAsDataURL(file);
    });
  },

  async updateOrderFulfillment(
    orderId: string,
    updates: {
      status?: OrderStatus;
      tracking_carrier?: TrackingCarrier | null;
      tracking_number?: string | null;
      core_return_status?: CoreReturnStatus;
    }
  ): Promise<Order> {
    const supabase = getSupabaseClient();
    if (supabase) {
      const { data, error } = await supabase
        .from('orders')
        .update(updates)
        .eq('id', orderId)
        .select()
        .single();
      if (error) throw new Error(error.message);
      return data as Order;
    }
    const db = loadLocalDb();
    const order = db.orders.find((o) => o.id === orderId);
    if (!order) throw new Error('Order not found.');
    Object.assign(order, updates);
    saveLocalDb(db);
    return order;
  },

  async getSessionState(adminBearerToken: string | null): Promise<AuthSessionState> {
    const supabase = getSupabaseClient();
    if (!supabase) {
      if (!adminBearerToken) {
        return { userId: null, email: null, role: null };
      }
      try {
        const res = await fetch('/api/admin/auth/verify', {
          headers: { Authorization: `Bearer ${adminBearerToken}` },
        });
        if (res.ok) {
          return { userId: 'operator', email: 'operator@apexparts.us', role: 'admin' };
        }
      } catch {
        // ignore network errors
      }
      return { userId: null, email: null, role: null };
    }

    const { data } = await supabase.auth.getSession();
    const user = data.session?.user ?? null;
    if (!user) {
      return { userId: null, email: null, role: null };
    }

    const { data: roleRow } = await supabase
      .from('user_roles')
      .select('role')
      .eq('user_id', user.id)
      .maybeSingle();

    return {
      userId: user.id,
      email: user.email ?? null,
      role: (roleRow as { role?: UserRoleType } | null)?.role ?? 'customer',
    };
  },

  async getAdminAuthStatus(): Promise<{ passcodeConfigured: boolean; claimed: boolean }> {
    const res = await fetch('/api/admin/auth/status');
    if (!res.ok) {
      throw new Error('Unable to check operator authentication status.');
    }
    return (await res.json()) as { passcodeConfigured: boolean; claimed: boolean };
  },

  async claimAdminPasscode(password: string): Promise<string> {
    const res = await fetch('/api/admin/auth/claim', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ password }),
    });
    const payload = (await res.json()) as { token?: string; error?: string };
    if (!res.ok || !payload.token) {
      throw new Error(payload.error ?? 'Failed to set admin passcode.');
    }
    return payload.token;
  },

  async loginAdminPasscode(password: string): Promise<string> {
    const res = await fetch('/api/admin/auth/login', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ password }),
    });
    const payload = (await res.json()) as { token?: string; error?: string };
    if (!res.ok || !payload.token) {
      throw new Error(payload.error ?? 'Invalid admin credentials.');
    }
    return payload.token;
  },

  async signInWithPassword(email: string, password: string): Promise<void> {
    const supabase = getSupabaseClient();
    if (!supabase) {
      throw new Error('Supabase Auth is not configured in this environment.');
    }
    const { error } = await supabase.auth.signInWithPassword({ email, password });
    if (error) throw new Error(error.message);
  },

  async signOut(adminBearerToken: string | null): Promise<void> {
    if (adminBearerToken) {
      try {
        await fetch('/api/admin/auth/logout', {
          method: 'POST',
          headers: { Authorization: `Bearer ${adminBearerToken}` },
        });
      } catch {
        // ignore logout network errors
      }
    }
    const supabase = getSupabaseClient();
    if (supabase) {
      await supabase.auth.signOut();
    }
  },
};

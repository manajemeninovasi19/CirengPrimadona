import React, { createContext, useContext, useEffect, useMemo, useState } from 'react';
import {
  User,
  onAuthStateChanged,
  signInWithPopup,
  signOut,
} from 'firebase/auth';
import {
  collection,
  deleteDoc,
  doc,
  getDoc,
  getDocs,
  onSnapshot,
  query,
  serverTimestamp,
  setDoc,
  updateDoc,
  where,
  writeBatch,
} from 'firebase/firestore';
import {
  DEWI_AVATAR_URL,
  INITIAL_PRODUCTS,
  INITIAL_SETTINGS,
  INITIAL_TRANSACTIONS,
} from '../data/seedData';
import {
  OperationType,
  auth,
  db,
  googleProvider,
  handleFirestoreError,
} from '../firebase';
import {
  CartItem,
  PaymentMethod,
  Product,
  ScreenId,
  StoreSettings,
  Transaction,
  UserProfile,
} from '../types/pos';
import { formatIndoDate, formatIndoTime } from '../utils/whatsappShare';

interface ToastState {
  message: string;
  type: 'success' | 'info' | 'error';
  visible: boolean;
}

export interface NewCashierInput {
  name: string;
  email?: string;
  shiftName: string;
  shiftHours: string;
  avatarUrl?: string;
}

interface PosContextValue {
  authReady: boolean;
  authLoading: boolean;
  firebaseUser: User | null;
  activeScreen: ScreenId;
  setActiveScreen: (screen: ScreenId) => void;
  user: UserProfile | null;
  cashiers: UserProfile[];
  addCashier: (input: NewCashierInput) => void;
  switchCashier: (cashierId: string) => void;
  deleteCashier: (cashierId: string) => void;
  loginWithGoogle: () => Promise<void>;
  updateUserProfile: (next: Partial<UserProfile>) => void;
  logout: () => Promise<void>;
  products: Product[];
  addProduct: (product: Omit<Product, 'id'>) => void;
  updateProduct: (product: Product) => void;
  deleteProduct: (id: string) => void;
  adjustStock: (id: string, newStock: number) => void;
  cart: CartItem[];
  addToCart: (product: Product) => void;
  updateCartQty: (productId: string, delta: number) => void;
  removeFromCart: (productId: string) => void;
  clearCart: () => void;
  resetCartAfterSale: () => void;
  transactions: Transaction[];
  completeCheckout: (
    method: PaymentMethod,
    cashTendered?: number
  ) => Transaction | null;
  settings: StoreSettings;
  updateSettings: (next: Partial<StoreSettings>) => void;
  resetAllDemoData: () => void;
  toast: ToastState;
  showToast: (message: string, type?: 'success' | 'info' | 'error') => void;
  lowStockProducts: Product[];
}

const STORAGE_KEYS = {
  CART: 'cp_pos_cart_v3',
  ACTIVE_CASHIER_ID: 'cp_pos_active_cashier_id_v1',
};

const INITIAL_CART: CartItem[] = [];

const PosContext = createContext<PosContextValue | undefined>(undefined);

function loadStorage<T>(key: string, fallback: T): T {
  try {
    const raw = localStorage.getItem(key);
    if (!raw) return fallback;
    return JSON.parse(raw) as T;
  } catch {
    return fallback;
  }
}

function clampStr(value: string | undefined, maxLen: number, fallback = ''): string {
  const clean = (value ?? fallback).trim();
  return clean.slice(0, maxLen);
}

function stripUndefined<T extends Record<string, unknown>>(obj: T): Record<string, unknown> {
  const out: Record<string, unknown> = {};
  Object.entries(obj).forEach(([k, v]) => {
    if (v !== undefined) {
      out[k] = v;
    }
  });
  return out;
}

export const PosProvider: React.FC<{ children: React.ReactNode }> = ({
  children,
}) => {
  const [firebaseUser, setFirebaseUser] = useState<User | null>(null);
  const [authReady, setAuthReady] = useState<boolean>(false);
  const [authLoading, setAuthLoading] = useState<boolean>(false);
  const [firestoreError, setFirestoreError] = useState<Error | null>(null);

  const [activeScreen, setActiveScreen] = useState<ScreenId>('dashboard');
  const [cashiers, setCashiers] = useState<UserProfile[]>([]);
  const [activeCashierId, setActiveCashierId] = useState<string>(() =>
    loadStorage<string>(STORAGE_KEYS.ACTIVE_CASHIER_ID, '')
  );

  const [products, setProducts] = useState<Product[]>(INITIAL_PRODUCTS);
  const [transactions, setTransactions] = useState<Transaction[]>(INITIAL_TRANSACTIONS);
  const [settings, setSettings] = useState<StoreSettings>(INITIAL_SETTINGS);
  const [cart, setCart] = useState<CartItem[]>(() =>
    loadStorage<CartItem[]>(STORAGE_KEYS.CART, INITIAL_CART)
  );

  const [toast, setToast] = useState<ToastState>({
    message: '',
    type: 'success',
    visible: false,
  });

  if (firestoreError) {
    throw firestoreError;
  }

  const showToast = (
    message: string,
    type: 'success' | 'info' | 'error' = 'success'
  ) => {
    setToast({ message, type, visible: true });
  };

  useEffect(() => {
    if (!toast.visible) return;
    const t = setTimeout(() => {
      setToast((prev) => ({ ...prev, visible: false }));
    }, 2800);
    return () => clearTimeout(t);
  }, [toast.visible, toast.message]);

  useEffect(() => {
    try {
      localStorage.setItem(STORAGE_KEYS.CART, JSON.stringify(cart));
    } catch {
      // ignore storage quota errors
    }
  }, [cart]);

  useEffect(() => {
    try {
      localStorage.setItem(
        STORAGE_KEYS.ACTIVE_CASHIER_ID,
        JSON.stringify(activeCashierId)
      );
    } catch {
      // ignore
    }
  }, [activeCashierId]);

  // Subscribe to Firebase Auth state
  useEffect(() => {
    const unsubscribe = onAuthStateChanged(auth, (nextUser) => {
      setFirebaseUser(nextUser);
      setAuthReady(true);
      if (!nextUser) {
        setCashiers([]);
        setProducts(INITIAL_PRODUCTS);
        setTransactions(INITIAL_TRANSACTIONS);
        setSettings(INITIAL_SETTINGS);
      } else {
        setActiveScreen((prev) => (prev === 'login' ? 'dashboard' : prev));
      }
    });
    return () => unsubscribe();
  }, []);

  // Bootstrap parent user document & subscribe to user-scoped Firestore collections
  useEffect(() => {
    if (!authReady || !firebaseUser) return;

    const uid = firebaseUser.uid;
    let cancelled = false;
    let unsubSettings: (() => void) | undefined;
    let unsubProducts: (() => void) | undefined;
    let unsubCashiers: (() => void) | undefined;
    let unsubTransactions: (() => void) | undefined;

    const bootstrapAndSubscribe = async () => {
      try {
        const userDocPath = `users/${uid}`;
        const userRef = doc(db, 'users', uid);
        const userSnap = await getDoc(userRef);

        const displayName = clampStr(
          firebaseUser.displayName || firebaseUser.email?.split('@')[0] || 'Owner POS',
          100,
          'Owner POS'
        );
        const email = clampStr(firebaseUser.email || 'user@primadona.id', 160);
        const photoUrl = clampStr(firebaseUser.photoURL || '', 200000);

        if (!userSnap.exists()) {
          await setDoc(
            userRef,
            stripUndefined({
              uid,
              displayName,
              email,
              photoUrl: photoUrl || undefined,
              createdAt: serverTimestamp(),
              updatedAt: serverTimestamp(),
            })
          );
        } else {
          await updateDoc(
            userRef,
            stripUndefined({
              displayName,
              email,
              photoUrl: photoUrl || undefined,
              updatedAt: serverTimestamp(),
            })
          );
        }

        if (cancelled) return;

        // Ensure default store settings document exists
        const settingsPath = `users/${uid}/store/settings`;
        const settingsRef = doc(db, 'users', uid, 'store', 'settings');
        const settingsSnap = await getDoc(settingsRef);
        if (!settingsSnap.exists()) {
          await setDoc(settingsRef, {
            ownerId: uid,
            storeName: clampStr(INITIAL_SETTINGS.storeName, 100),
            branchName: clampStr(INITIAL_SETTINGS.branchName, 100),
            address: clampStr(INITIAL_SETTINGS.address, 250),
            phone: clampStr(INITIAL_SETTINGS.phone, 40),
            logoUrl: clampStr(INITIAL_SETTINGS.logoUrl, 350000),
            shiftName: clampStr(INITIAL_SETTINGS.shiftName, 60),
            shiftHours: clampStr(INITIAL_SETTINGS.shiftHours, 60),
            dailyTarget: Math.max(0, Number(INITIAL_SETTINGS.dailyTarget) || 0),
            monthlyTarget: Math.max(0, Number(INITIAL_SETTINGS.monthlyTarget) || 0),
            createdAt: serverTimestamp(),
            updatedAt: serverTimestamp(),
          });
        }

        if (cancelled) return;

        // Ensure at least one primary cashier profile exists from Google account
        const cashiersPath = `users/${uid}/cashiers`;
        const cashiersRef = collection(db, 'users', uid, 'cashiers');
        const existingCashiers = await getDocs(
          query(cashiersRef, where('ownerId', '==', uid))
        );
        if (existingCashiers.empty) {
          const primaryCashierId = 'kasir_primary';
          await setDoc(doc(db, 'users', uid, 'cashiers', primaryCashierId), {
            ownerId: uid,
            name: displayName,
            email,
            role: 'kasir',
            roleTitle: `Kasir ${INITIAL_SETTINGS.shiftName}`,
            shift: INITIAL_SETTINGS.shiftHours,
            avatarUrl: clampStr(photoUrl || DEWI_AVATAR_URL, 350000),
            createdAt: serverTimestamp(),
            updatedAt: serverTimestamp(),
          });
        }

        if (cancelled) return;

        // Listen to settings
        unsubSettings = onSnapshot(
          settingsRef,
          (snap) => {
            if (!snap.exists()) return;
            const d = snap.data();
            setSettings({
              ...INITIAL_SETTINGS,
              storeName: String(d.storeName || INITIAL_SETTINGS.storeName),
              branchName: String(d.branchName || INITIAL_SETTINGS.branchName),
              address: String(d.address ?? INITIAL_SETTINGS.address),
              phone: String(d.phone ?? INITIAL_SETTINGS.phone),
              logoUrl: String(d.logoUrl || INITIAL_SETTINGS.logoUrl),
              shiftName: String(d.shiftName || INITIAL_SETTINGS.shiftName),
              shiftHours: String(d.shiftHours || INITIAL_SETTINGS.shiftHours),
              dailyTarget: Number(d.dailyTarget ?? 0),
              monthlyTarget: Number(d.monthlyTarget ?? 0),
              pb1Enabled: false,
            });
          },
          (error) => {
            try {
              handleFirestoreError(error, OperationType.GET, settingsPath);
            } catch (err) {
              setFirestoreError(err as Error);
            }
          }
        );

        // Listen to products
        const productsPath = `users/${uid}/products`;
        const productsQ = query(
          collection(db, 'users', uid, 'products'),
          where('ownerId', '==', uid)
        );
        unsubProducts = onSnapshot(
          productsQ,
          (snap) => {
            const nextProducts: Product[] = snap.docs
              .map((docSnap) => {
                const d = docSnap.data();
                return {
                  id: docSnap.id,
                  sku: String(d.sku || ''),
                  name: String(d.name || ''),
                  shortDesc: String(d.shortDesc || ''),
                  category: d.category || 'goreng',
                  categoryLabel: String(d.categoryLabel || 'Cireng Goreng'),
                  badgeText: d.badgeText ? String(d.badgeText) : undefined,
                  badgeVariant: d.badgeVariant || undefined,
                  price: Number(d.price || 0),
                  hpp: Number(d.hpp || 0),
                  stock: Number(d.stock || 0),
                  unit: String(d.unit || 'porsi'),
                  minStock: Number(d.minStock ?? 5),
                  imageUrl: String(d.imageUrl || ''),
                  featuredInPos: Boolean(d.featuredInPos),
                  _createdMs: d.createdAt?.toMillis ? d.createdAt.toMillis() : 0,
                };
              })
              .sort((a, b) => b._createdMs - a._createdMs)
              .map(({ _createdMs: _unused, ...rest }) => rest);
            setProducts(nextProducts);
          },
          (error) => {
            try {
              handleFirestoreError(error, OperationType.LIST, productsPath);
            } catch (err) {
              setFirestoreError(err as Error);
            }
          }
        );

        // Listen to cashiers
        const cashiersQ = query(
          collection(db, 'users', uid, 'cashiers'),
          where('ownerId', '==', uid)
        );
        unsubCashiers = onSnapshot(
          cashiersQ,
          (snap) => {
            const list: UserProfile[] = snap.docs.map((docSnap) => {
              const d = docSnap.data();
              return {
                id: docSnap.id,
                name: String(d.name || displayName),
                email: String(d.email || email),
                role: d.role === 'owner' ? 'owner' : 'kasir',
                roleTitle: String(d.roleTitle || 'Kasir Shift Pagi'),
                shift: String(d.shift || '07:00 - 15:00'),
                avatarUrl: String(d.avatarUrl || photoUrl || DEWI_AVATAR_URL),
              };
            });
            setCashiers(list);
          },
          (error) => {
            try {
              handleFirestoreError(error, OperationType.LIST, cashiersPath);
            } catch (err) {
              setFirestoreError(err as Error);
            }
          }
        );

        // Listen to transactions
        const trxPath = `users/${uid}/transactions`;
        const trxQ = query(
          collection(db, 'users', uid, 'transactions'),
          where('ownerId', '==', uid)
        );
        unsubTransactions = onSnapshot(
          trxQ,
          (snap) => {
            const list: Transaction[] = snap.docs
              .map((docSnap) => {
                const d = docSnap.data();
                return {
                  id: docSnap.id,
                  code: String(d.code || ''),
                  timestamp: String(d.timestamp || ''),
                  displayTime: String(d.displayTime || ''),
                  displayDate: String(d.displayDate || ''),
                  cashierName: String(d.cashierName || 'Kasir'),
                  method: d.method === 'qris' ? 'qris' : 'cash',
                  methodLabel: String(d.methodLabel || 'Cash / Tunai'),
                  referenceCode: d.referenceCode ? String(d.referenceCode) : undefined,
                  items: Array.isArray(d.items) ? d.items : [],
                  subtotal: Number(d.subtotal || 0),
                  tax: Number(d.tax || 0),
                  total: Number(d.total || 0),
                  cashTendered:
                    d.cashTendered !== undefined ? Number(d.cashTendered) : undefined,
                  changeAmount:
                    d.changeAmount !== undefined ? Number(d.changeAmount) : undefined,
                  status: d.status === 'Selesai' ? 'Selesai' : 'Sukses',
                  channel:
                    d.channel === 'Takeaway' || d.channel === 'GoFood'
                      ? d.channel
                      : 'Kasir',
                  relativeTimeLabel: d.relativeTimeLabel
                    ? String(d.relativeTimeLabel)
                    : undefined,
                } as Transaction;
              })
              .sort(
                (a, b) =>
                  new Date(b.timestamp).getTime() - new Date(a.timestamp).getTime()
              );
            setTransactions(list);
          },
          (error) => {
            try {
              handleFirestoreError(error, OperationType.LIST, trxPath);
            } catch (err) {
              setFirestoreError(err as Error);
            }
          }
        );
      } catch (error) {
        try {
          handleFirestoreError(error, OperationType.WRITE, `users/${uid}`);
        } catch (err) {
          setFirestoreError(err as Error);
        }
      }
    };

    void bootstrapAndSubscribe();

    return () => {
      cancelled = true;
      unsubSettings?.();
      unsubProducts?.();
      unsubCashiers?.();
      unsubTransactions?.();
    };
  }, [authReady, firebaseUser]);

  const user = useMemo<UserProfile | null>(() => {
    if (!firebaseUser) return null;
    const found = cashiers.find((c) => c.id === activeCashierId);
    if (found) return found;
    if (cashiers.length > 0) return cashiers[0];
    return {
      id: firebaseUser.uid,
      name:
        firebaseUser.displayName ||
        firebaseUser.email?.split('@')[0] ||
        'Pengguna Google',
      email: firebaseUser.email || '',
      role: 'owner',
      roleTitle: `Kasir ${settings.shiftName}`,
      shift: settings.shiftHours,
      avatarUrl: firebaseUser.photoURL || DEWI_AVATAR_URL,
    };
  }, [firebaseUser, cashiers, activeCashierId, settings.shiftName, settings.shiftHours]);

  const loginWithGoogle = async () => {
    setAuthLoading(true);
    try {
      const cred = await signInWithPopup(auth, googleProvider);
      setActiveScreen('dashboard');
      showToast(
        `Selamat datang, ${cred.user.displayName || cred.user.email || 'Pengguna'}!`,
        'success'
      );
    } catch (error: unknown) {
      const code =
        typeof error === 'object' && error !== null && 'code' in error
          ? String((error as { code?: string }).code)
          : '';
      if (code === 'auth/popup-closed-by-user' || code === 'auth/cancelled-popup-request') {
        showToast('Login Google dibatalkan.', 'info');
      } else if (code === 'auth/popup-blocked') {
        showToast('Popup Google diblokir browser. Izinkan popup untuk login.', 'error');
      } else {
        showToast('Gagal masuk dengan akun Google. Silakan coba lagi.', 'error');
      }
    } finally {
      setAuthLoading(false);
    }
  };

  const logout = async () => {
    try {
      await signOut(auth);
      setActiveScreen('login');
      showToast('Anda telah keluar dari akun Google.', 'info');
    } catch {
      showToast('Gagal keluar dari sesi.', 'error');
    }
  };

  const updateUserProfile = (next: Partial<UserProfile>) => {
    if (!firebaseUser || !user) return;
    const uid = firebaseUser.uid;
    const targetCashier = cashiers.find((c) => c.id === user.id);
    if (!targetCashier) return;

    const updated = { ...targetCashier, ...next };
    const path = `users/${uid}/cashiers/${targetCashier.id}`;
    void updateDoc(doc(db, 'users', uid, 'cashiers', targetCashier.id), {
      name: clampStr(updated.name, 100, 'Kasir'),
      email: clampStr(updated.email, 160),
      role: updated.role === 'owner' ? 'owner' : 'kasir',
      roleTitle: clampStr(updated.roleTitle, 80, 'Kasir Shift Pagi'),
      shift: clampStr(updated.shift, 60, '07:00 - 15:00'),
      avatarUrl: clampStr(updated.avatarUrl || DEWI_AVATAR_URL, 350000),
      updatedAt: serverTimestamp(),
    }).catch((error) => {
      handleFirestoreError(error, OperationType.UPDATE, path);
    });
  };

  const addCashier = (input: NewCashierInput) => {
    if (!firebaseUser) return;
    const cleanName = clampStr(input.name, 100);
    if (!cleanName) {
      showToast('Nama kasir wajib diisi.', 'error');
      return;
    }
    const uid = firebaseUser.uid;
    const cleanShiftName = clampStr(input.shiftName, 40, 'Shift Pagi');
    const cleanShiftHours = clampStr(input.shiftHours, 60, '07:00 - 15:00');
    const cashierId = `kasir_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`;
    const email = clampStr(
      input.email ||
        `${cleanName.toLowerCase().replace(/[^a-z0-9]+/g, '.')}@primadona.id`,
      160
    );
    const path = `users/${uid}/cashiers/${cashierId}`;

    void setDoc(doc(db, 'users', uid, 'cashiers', cashierId), {
      ownerId: uid,
      name: cleanName,
      email,
      role: 'kasir',
      roleTitle: clampStr(`Kasir ${cleanShiftName}`, 80),
      shift: cleanShiftHours,
      avatarUrl: clampStr(input.avatarUrl || DEWI_AVATAR_URL, 350000),
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    })
      .then(() => {
        showToast(`Kasir "${cleanName}" berhasil ditambahkan!`, 'success');
      })
      .catch((error) => {
        handleFirestoreError(error, OperationType.CREATE, path);
      });
  };

  const switchCashier = (cashierId: string) => {
    if (!firebaseUser) return;
    const target = cashiers.find((c) => c.id === cashierId);
    if (!target) return;
    setActiveCashierId(cashierId);
    const derivedShiftName = target.roleTitle.replace(/^Kasir\s+/i, '').trim();
    if (derivedShiftName || target.shift) {
      const uid = firebaseUser.uid;
      const settingsPath = `users/${uid}/store/settings`;
      void updateDoc(doc(db, 'users', uid, 'store', 'settings'), {
        shiftName: clampStr(derivedShiftName || settings.shiftName, 60),
        shiftHours: clampStr(target.shift || settings.shiftHours, 60),
        updatedAt: serverTimestamp(),
      }).catch((error) => {
        handleFirestoreError(error, OperationType.UPDATE, settingsPath);
      });
    }
    showToast(`Kasir aktif diganti ke ${target.name}.`, 'success');
  };

  const deleteCashier = (cashierId: string) => {
    if (!firebaseUser) return;
    if (cashiers.length <= 1) {
      showToast('Minimal harus ada 1 kasir aktif.', 'error');
      return;
    }
    const target = cashiers.find((c) => c.id === cashierId);
    const uid = firebaseUser.uid;
    const path = `users/${uid}/cashiers/${cashierId}`;
    void deleteDoc(doc(db, 'users', uid, 'cashiers', cashierId))
      .then(() => {
        if (activeCashierId === cashierId) {
          const next = cashiers.find((c) => c.id !== cashierId);
          if (next) setActiveCashierId(next.id);
        }
        if (target) {
          showToast(`Kasir "${target.name}" dihapus dari daftar.`, 'info');
        }
      })
      .catch((error) => {
        handleFirestoreError(error, OperationType.DELETE, path);
      });
  };

  const addProduct = (productInput: Omit<Product, 'id'>) => {
    if (!firebaseUser) return;
    const uid = firebaseUser.uid;
    const productId = `prod_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`;
    const path = `users/${uid}/products/${productId}`;

    const payload = stripUndefined({
      ownerId: uid,
      sku: clampStr(productInput.sku, 60, `SKU-${Date.now()}`),
      name: clampStr(productInput.name, 120, 'Produk Baru'),
      shortDesc: clampStr(productInput.shortDesc, 250),
      category: productInput.category || 'goreng',
      categoryLabel: clampStr(productInput.categoryLabel, 80, 'Cireng Goreng'),
      badgeText: productInput.badgeText ? clampStr(productInput.badgeText, 40) : undefined,
      badgeVariant: productInput.badgeVariant,
      price: Math.max(0, Number(productInput.price) || 0),
      hpp: Math.max(0, Number(productInput.hpp) || 0),
      stock: Math.max(0, Number(productInput.stock) || 0),
      unit: clampStr(productInput.unit, 30, 'porsi'),
      minStock: Math.max(0, Number(productInput.minStock) || 0),
      imageUrl: clampStr(productInput.imageUrl || '', 350000),
      featuredInPos: Boolean(productInput.featuredInPos),
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });

    void setDoc(doc(db, 'users', uid, 'products', productId), payload)
      .then(() => {
        showToast(`Produk "${productInput.name}" berhasil ditambahkan!`, 'success');
      })
      .catch((error) => {
        handleFirestoreError(error, OperationType.CREATE, path);
      });
  };

  const updateProduct = (updated: Product) => {
    if (!firebaseUser) return;
    const uid = firebaseUser.uid;
    const path = `users/${uid}/products/${updated.id}`;

    const payload = stripUndefined({
      sku: clampStr(updated.sku, 60, 'SKU'),
      name: clampStr(updated.name, 120, 'Produk'),
      shortDesc: clampStr(updated.shortDesc, 250),
      category: updated.category || 'goreng',
      categoryLabel: clampStr(updated.categoryLabel, 80, 'Cireng Goreng'),
      badgeText: updated.badgeText ? clampStr(updated.badgeText, 40) : undefined,
      badgeVariant: updated.badgeVariant,
      price: Math.max(0, Number(updated.price) || 0),
      hpp: Math.max(0, Number(updated.hpp) || 0),
      stock: Math.max(0, Number(updated.stock) || 0),
      unit: clampStr(updated.unit, 30, 'porsi'),
      minStock: Math.max(0, Number(updated.minStock) || 0),
      imageUrl: clampStr(updated.imageUrl || '', 350000),
      featuredInPos: Boolean(updated.featuredInPos),
      updatedAt: serverTimestamp(),
    });

    void updateDoc(doc(db, 'users', uid, 'products', updated.id), payload)
      .then(() => {
        showToast(`Perubahan pada "${updated.name}" disimpan.`, 'success');
      })
      .catch((error) => {
        handleFirestoreError(error, OperationType.UPDATE, path);
      });
  };

  const deleteProduct = (id: string) => {
    if (!firebaseUser) return;
    const uid = firebaseUser.uid;
    const target = products.find((p) => p.id === id);
    const path = `users/${uid}/products/${id}`;
    setCart((prev) => prev.filter((c) => c.productId !== id));

    void deleteDoc(doc(db, 'users', uid, 'products', id))
      .then(() => {
        if (target) {
          showToast(`"${target.name}" dihapus dari katalog.`, 'info');
        }
      })
      .catch((error) => {
        handleFirestoreError(error, OperationType.DELETE, path);
      });
  };

  const adjustStock = (id: string, newStock: number) => {
    if (!firebaseUser) return;
    const uid = firebaseUser.uid;
    const safeStock = Math.max(0, Number(newStock) || 0);
    const target = products.find((p) => p.id === id);
    const path = `users/${uid}/products/${id}`;

    void updateDoc(doc(db, 'users', uid, 'products', id), {
      stock: safeStock,
      updatedAt: serverTimestamp(),
    })
      .then(() => {
        if (target) {
          showToast(
            `Stok ${target.name} diperbarui menjadi ${safeStock} ${target.unit}.`,
            'success'
          );
        }
      })
      .catch((error) => {
        handleFirestoreError(error, OperationType.UPDATE, path);
      });
  };

  const addToCart = (product: Product) => {
    if (product.stock <= 0) {
      showToast(`Stok ${product.name} sedang habis!`, 'error');
      return;
    }
    if (cart.length >= 50 && !cart.some((c) => c.productId === product.id)) {
      showToast('Maksimal 50 jenis produk per transaksi.', 'error');
      return;
    }
    setCart((prev) => {
      const existing = prev.find((c) => c.productId === product.id);
      if (existing) {
        if (existing.qty >= product.stock) {
          showToast(
            `Stok maksimal ${product.name} tercapai (${product.stock}).`,
            'error'
          );
          return prev;
        }
        return prev.map((c) =>
          c.productId === product.id ? { ...c, qty: c.qty + 1 } : c
        );
      }
      return [
        {
          productId: product.id,
          sku: product.sku,
          name: product.name,
          price: product.price,
          hpp: product.hpp,
          qty: 1,
        },
        ...prev,
      ];
    });
    showToast(`+1 ${product.name} masuk keranjang`, 'success');
  };

  const updateCartQty = (productId: string, delta: number) => {
    setCart((prev) =>
      prev
        .map((c) => {
          if (c.productId !== productId) return c;
          const nextQty = c.qty + delta;
          if (nextQty <= 0) return null;
          const prod = products.find((p) => p.id === productId);
          if (prod && nextQty > prod.stock) {
            showToast(`Stok ${prod.name} tersisa ${prod.stock}.`, 'error');
            return c;
          }
          return { ...c, qty: nextQty };
        })
        .filter((x): x is CartItem => x !== null)
    );
  };

  const removeFromCart = (productId: string) => {
    setCart((prev) => prev.filter((c) => c.productId !== productId));
  };

  const clearCart = () => {
    setCart([]);
  };

  const resetCartAfterSale = () => {
    setCart([]);
  };

  const completeCheckout = (
    method: PaymentMethod,
    cashTendered?: number
  ): Transaction | null => {
    if (!firebaseUser) {
      showToast('Silakan login dengan Google terlebih dahulu.', 'error');
      return null;
    }
    if (cart.length === 0) {
      showToast('Keranjang belanja masih kosong.', 'error');
      return null;
    }

    const uid = firebaseUser.uid;
    const boundedCart = cart.slice(0, 50);
    const subtotal = boundedCart.reduce((sum, item) => sum + item.price * item.qty, 0);
    const tax = 0;
    const total = subtotal;

    const methodLabels: Record<PaymentMethod, string> = {
      cash: 'Cash / Tunai',
      qris: 'QRIS',
    };

    const nextNumber = transactions.length + 1;
    const padded = String(nextNumber).padStart(3, '0');
    const now = new Date();
    const trxId = `trx_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`;

    const newTrx: Transaction = {
      id: trxId,
      code: `#CP-${padded}`,
      timestamp: now.toISOString(),
      displayTime: formatIndoTime(now),
      displayDate: formatIndoDate(now),
      cashierName: clampStr(user?.name || 'Kasir', 100),
      method,
      methodLabel: methodLabels[method],
      referenceCode:
        method === 'qris'
          ? `QRIS-${Math.floor(10000000 + Math.random() * 89999999)}`
          : undefined,
      items: boundedCart.map((c) =>
        stripUndefined({
          productId: c.productId,
          name: c.name,
          qty: c.qty,
          price: c.price,
          hpp: c.hpp,
          note: c.note,
        }) as unknown as Transaction['items'][number]
      ),
      subtotal,
      tax,
      total,
      cashTendered: method === 'cash' ? cashTendered || total : undefined,
      changeAmount:
        method === 'cash' && cashTendered
          ? Math.max(0, cashTendered - total)
          : 0,
      status: 'Sukses',
      channel: 'Kasir',
      relativeTimeLabel: 'Baru saja',
    };

    const batch = writeBatch(db);
    const trxRef = doc(db, 'users', uid, 'transactions', trxId);
    batch.set(
      trxRef,
      stripUndefined({
        ownerId: uid,
        code: newTrx.code,
        timestamp: newTrx.timestamp,
        displayTime: newTrx.displayTime,
        displayDate: newTrx.displayDate,
        cashierName: newTrx.cashierName,
        method: newTrx.method,
        methodLabel: newTrx.methodLabel,
        referenceCode: newTrx.referenceCode,
        items: newTrx.items,
        subtotal: newTrx.subtotal,
        tax: newTrx.tax,
        total: newTrx.total,
        cashTendered: newTrx.cashTendered,
        changeAmount: newTrx.changeAmount,
        status: newTrx.status,
        channel: newTrx.channel,
        relativeTimeLabel: newTrx.relativeTimeLabel,
        createdAt: serverTimestamp(),
      })
    );

    boundedCart.forEach((bought) => {
      const prod = products.find((p) => p.id === bought.productId);
      if (prod) {
        const prodRef = doc(db, 'users', uid, 'products', prod.id);
        batch.update(prodRef, {
          stock: Math.max(0, prod.stock - bought.qty),
          updatedAt: serverTimestamp(),
        });
      }
    });

    const batchPath = `users/${uid}/transactions/${trxId}`;
    void batch.commit().catch((error) => {
      handleFirestoreError(error, OperationType.WRITE, batchPath);
    });

    setCart([]);
    return newTrx;
  };

  const updateSettings = (next: Partial<StoreSettings>) => {
    if (!firebaseUser) return;
    const uid = firebaseUser.uid;
    const settingsPath = `users/${uid}/store/settings`;
    const merged = { ...settings, ...next };

    const updatePayload = stripUndefined({
      storeName: clampStr(merged.storeName, 100, 'Cireng Primadona'),
      branchName: clampStr(merged.branchName, 100, 'Cabang Utama'),
      address: clampStr(merged.address, 250),
      phone: clampStr(merged.phone, 40),
      logoUrl: clampStr(merged.logoUrl || INITIAL_SETTINGS.logoUrl, 350000),
      shiftName: clampStr(merged.shiftName, 60, 'Shift Pagi'),
      shiftHours: clampStr(merged.shiftHours, 60, '07:00 - 15:00'),
      dailyTarget: Math.max(0, Number(merged.dailyTarget) || 0),
      monthlyTarget: Math.max(0, Number(merged.monthlyTarget) || 0),
      updatedAt: serverTimestamp(),
    });

    void updateDoc(doc(db, 'users', uid, 'store', 'settings'), updatePayload)
      .then(() => {
        if ((next.shiftName !== undefined || next.shiftHours !== undefined) && user) {
          const targetCashier = cashiers.find((c) => c.id === user.id);
          if (targetCashier) {
            void updateDoc(doc(db, 'users', uid, 'cashiers', targetCashier.id), {
              roleTitle:
                targetCashier.role === 'kasir'
                  ? clampStr(`Kasir ${merged.shiftName}`, 80)
                  : targetCashier.roleTitle,
              shift:
                targetCashier.role === 'kasir'
                  ? clampStr(merged.shiftHours, 60)
                  : targetCashier.shift,
              updatedAt: serverTimestamp(),
            }).catch((error) => {
              handleFirestoreError(
                error,
                OperationType.UPDATE,
                `users/${uid}/cashiers/${targetCashier.id}`
              );
            });
          }
        }
        showToast('Pengaturan toko berhasil diperbarui.', 'success');
      })
      .catch((error) => {
        handleFirestoreError(error, OperationType.UPDATE, settingsPath);
      });
  };

  const resetAllDemoData = () => {
    if (!firebaseUser) return;
    const uid = firebaseUser.uid;
    const batch = writeBatch(db);

    products.forEach((p) => {
      batch.delete(doc(db, 'users', uid, 'products', p.id));
    });
    transactions.forEach((t) => {
      batch.delete(doc(db, 'users', uid, 'transactions', t.id));
    });

    const settingsRef = doc(db, 'users', uid, 'store', 'settings');
    batch.update(settingsRef, {
      storeName: clampStr(INITIAL_SETTINGS.storeName, 100),
      branchName: clampStr(INITIAL_SETTINGS.branchName, 100),
      address: clampStr(INITIAL_SETTINGS.address, 250),
      phone: clampStr(INITIAL_SETTINGS.phone, 40),
      logoUrl: clampStr(INITIAL_SETTINGS.logoUrl, 350000),
      shiftName: clampStr(INITIAL_SETTINGS.shiftName, 60),
      shiftHours: clampStr(INITIAL_SETTINGS.shiftHours, 60),
      dailyTarget: 0,
      monthlyTarget: 0,
      updatedAt: serverTimestamp(),
    });

    setCart([]);
    void batch
      .commit()
      .then(() => {
        showToast('Data dikembalikan ke kondisi awal (0 transaksi).', 'info');
      })
      .catch((error) => {
        handleFirestoreError(error, OperationType.WRITE, `users/${uid}`);
      });
  };

  const lowStockProducts = useMemo(
    () => products.filter((p) => p.stock <= p.minStock),
    [products]
  );

  return (
    <PosContext.Provider
      value={{
        authReady,
        authLoading,
        firebaseUser,
        activeScreen,
        setActiveScreen,
        user,
        cashiers,
        addCashier,
        switchCashier,
        deleteCashier,
        loginWithGoogle,
        updateUserProfile,
        logout,
        products,
        addProduct,
        updateProduct,
        deleteProduct,
        adjustStock,
        cart,
        addToCart,
        updateCartQty,
        removeFromCart,
        clearCart,
        resetCartAfterSale,
        transactions,
        completeCheckout,
        settings,
        updateSettings,
        resetAllDemoData,
        toast,
        showToast,
        lowStockProducts,
      }}
    >
      {children}
    </PosContext.Provider>
  );
};

export function usePos(): PosContextValue {
  const ctx = useContext(PosContext);
  if (!ctx) {
    throw new Error('usePos must be used within a PosProvider');
  }
  return ctx;
}

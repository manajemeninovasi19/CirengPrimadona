import React, { useEffect, useRef, useState } from 'react';
import { AppImage } from '../components/AppImage';
import { usePos } from '../context/PosContext';
import { BRAND_LOGO_URL, DEWI_AVATAR_URL } from '../data/seedData';
import { readImageFileAsDataUrl } from '../utils/imageUpload';

export const SettingsScreen: React.FC = () => {
  const {
    settings,
    updateSettings,
    resetAllDemoData,
    user,
    firebaseUser,
    cashiers,
    addCashier,
    switchCashier,
    deleteCashier,
    updateUserProfile,
    logout,
    showToast,
  } = usePos();

  const [storeName, setStoreName] = useState(settings.storeName);
  const [branchName, setBranchName] = useState(settings.branchName);
  const [address, setAddress] = useState(settings.address);
  const [phone, setPhone] = useState(settings.phone);
  const [shiftName, setShiftName] = useState(settings.shiftName);
  const [shiftHours, setShiftHours] = useState(settings.shiftHours);
  const [cashierName, setCashierName] = useState(user?.name || 'Kasir');

  // Add Cashier Modal state
  const [addCashierOpen, setAddCashierOpen] = useState(false);
  const [newCashierName, setNewCashierName] = useState('');
  const [newCashierEmail, setNewCashierEmail] = useState('');
  const [newCashierShiftName, setNewCashierShiftName] = useState('Shift Pagi');
  const [newCashierShiftHours, setNewCashierShiftHours] = useState('07:00 - 15:00');
  const [newCashierAvatar, setNewCashierAvatar] = useState('');

  const avatarInputRef = useRef<HTMLInputElement>(null);
  const logoInputRef = useRef<HTMLInputElement>(null);
  const newCashierAvatarRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    setShiftName(settings.shiftName);
    setShiftHours(settings.shiftHours);
  }, [settings.shiftName, settings.shiftHours]);

  useEffect(() => {
    if (user?.name) {
      setCashierName(user.name);
    }
  }, [user?.id, user?.name]);

  const handleAvatarUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    try {
      const dataUrl = await readImageFileAsDataUrl(file, 400, 0.85);
      updateUserProfile({ avatarUrl: dataUrl });
      showToast('Foto profil kasir berhasil diperbarui dari galeri!', 'success');
    } catch (err) {
      showToast(
        err instanceof Error ? err.message : 'Gagal mengganti foto profil.',
        'error'
      );
    } finally {
      e.target.value = '';
    }
  };

  const handleLogoUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    try {
      const dataUrl = await readImageFileAsDataUrl(file, 400, 0.9);
      updateSettings({ logoUrl: dataUrl });
      showToast('Logo gerai berhasil diperbarui dari galeri!', 'success');
    } catch (err) {
      showToast(
        err instanceof Error ? err.message : 'Gagal mengganti logo gerai.',
        'error'
      );
    } finally {
      e.target.value = '';
    }
  };

  const handleNewCashierAvatarUpload = async (
    e: React.ChangeEvent<HTMLInputElement>
  ) => {
    const file = e.target.files?.[0];
    if (!file) return;
    try {
      const dataUrl = await readImageFileAsDataUrl(file, 400, 0.85);
      setNewCashierAvatar(dataUrl);
      showToast('Foto kasir baru diambil dari galeri.', 'success');
    } catch (err) {
      showToast(
        err instanceof Error ? err.message : 'Gagal memuat foto kasir.',
        'error'
      );
    } finally {
      e.target.value = '';
    }
  };

  const handleSave = (e: React.FormEvent) => {
    e.preventDefault();
    const cleanShiftName = shiftName.trim() || settings.shiftName;
    const cleanShiftHours = shiftHours.trim() || settings.shiftHours;
    const cleanCashierName = cashierName.trim() || user?.name || 'Kasir';

    updateSettings({
      storeName: storeName.trim() || settings.storeName,
      branchName: branchName.trim() || settings.branchName,
      address: address.trim() || settings.address,
      phone: phone.trim() || settings.phone,
      shiftName: cleanShiftName,
      shiftHours: cleanShiftHours,
      pb1Enabled: false,
    });

    updateUserProfile({
      name: cleanCashierName,
      shift: cleanShiftHours,
      roleTitle: user?.role === 'owner' ? user.roleTitle : `Kasir ${cleanShiftName}`,
    });
  };

  const handleCreateCashier = (e: React.FormEvent) => {
    e.preventDefault();
    if (!newCashierName.trim()) return;
    addCashier({
      name: newCashierName,
      email: newCashierEmail,
      shiftName: newCashierShiftName,
      shiftHours: newCashierShiftHours,
      avatarUrl: newCashierAvatar,
    });
    setNewCashierName('');
    setNewCashierEmail('');
    setNewCashierShiftName('Shift Pagi');
    setNewCashierShiftHours('07:00 - 15:00');
    setNewCashierAvatar('');
    setAddCashierOpen(false);
  };

  return (
    <div className="w-full px-4 py-4 space-y-4 pb-8">
      <div className="flex items-center justify-between">
        <div>
          <h1 className="text-[20px] font-bold text-on-surface">Pengaturan Toko &amp; POS</h1>
          <p className="text-xs text-on-surface-variant">
            Konfigurasi logo, gerai, daftar kasir, serta shift &amp; foto kasir
          </p>
        </div>
      </div>

      <form onSubmit={handleSave} className="flex flex-col gap-4">
        <div className="space-y-4">
          <div className="bg-surface-container-lowest rounded-2xl p-5 shadow-xs space-y-4">
            <h2 className="text-base font-bold text-on-surface">Identitas Gerai &amp; Shift Kasir</h2>

            {/* Logo Gerai / Cireng Primadona */}
            <div className="flex items-center gap-3.5 p-3 rounded-xl bg-surface-container-low">
              <div className="w-16 h-16 rounded-xl bg-surface-container-lowest p-1.5 flex items-center justify-center shrink-0 overflow-hidden shadow-xs">
                <AppImage
                  src={settings.logoUrl || BRAND_LOGO_URL}
                  alt={`Logo ${settings.storeName}`}
                  className="w-full h-full object-contain rounded-lg"
                  fallbackIcon="storefront"
                />
              </div>
              <div className="flex-1 min-w-0 space-y-1.5">
                <div className="text-xs font-bold text-on-surface">Logo Gerai / Brand</div>
                <div className="flex flex-wrap items-center gap-2">
                  <input
                    ref={logoInputRef}
                    type="file"
                    accept="image/*"
                    onChange={handleLogoUpload}
                    className="hidden"
                  />
                  <button
                    type="button"
                    onClick={() => logoInputRef.current?.click()}
                    className="h-9 px-3 rounded-lg bg-surface-container-lowest text-primary text-xs font-bold shadow-xs hover:bg-primary hover:text-on-primary transition-colors inline-flex items-center gap-1.5"
                  >
                    <span className="material-symbols-outlined text-[16px]">photo_library</span>
                    <span>Ganti Logo dari Galeri</span>
                  </button>
                  {settings.logoUrl && settings.logoUrl !== BRAND_LOGO_URL && (
                    <button
                      type="button"
                      onClick={() => {
                        updateSettings({ logoUrl: BRAND_LOGO_URL });
                        showToast('Logo dikembalikan ke logo default.', 'info');
                      }}
                      className="h-9 px-2.5 rounded-lg text-xs font-semibold text-error hover:bg-error-container/50 transition-colors"
                    >
                      Reset Default
                    </button>
                  )}
                </div>
                <p className="text-[11px] text-on-surface-variant">
                  Tampil di header kasir, sidebar, dan halaman login.
                </p>
              </div>
            </div>

            <div className="grid grid-cols-2 gap-3">
              <div>
                <label className="text-xs font-semibold text-on-surface block mb-1">
                  Nama Gerai
                </label>
                <input
                  type="text"
                  value={storeName}
                  onChange={(e) => setStoreName(e.target.value)}
                  className="w-full h-11 px-3 rounded-xl bg-surface-container-low text-sm outline-none focus:ring-2 focus:ring-primary"
                />
              </div>
              <div>
                <label className="text-xs font-semibold text-on-surface block mb-1">
                  Cabang
                </label>
                <input
                  type="text"
                  value={branchName}
                  onChange={(e) => setBranchName(e.target.value)}
                  className="w-full h-11 px-3 rounded-xl bg-surface-container-low text-sm outline-none focus:ring-2 focus:ring-primary"
                />
              </div>
            </div>

            <div>
              <label className="text-xs font-semibold text-on-surface block mb-1">
                Alamat Outlet
              </label>
              <input
                type="text"
                value={address}
                onChange={(e) => setAddress(e.target.value)}
                className="w-full h-11 px-3.5 rounded-xl bg-surface-container-low text-sm outline-none focus:ring-2 focus:ring-primary"
              />
            </div>

            <div className="space-y-3">
              <div>
                <label className="text-xs font-semibold text-on-surface block mb-1">
                  Telepon / WA
                </label>
                <input
                  type="text"
                  value={phone}
                  onChange={(e) => setPhone(e.target.value)}
                  className="w-full h-11 px-3.5 rounded-xl bg-surface-container-low text-sm outline-none focus:ring-2 focus:ring-primary"
                />
              </div>
              <div>
                <label className="text-xs font-semibold text-on-surface block mb-1">
                  Shift Kasir
                </label>
                <input
                  type="text"
                  value={shiftName}
                  onChange={(e) => setShiftName(e.target.value)}
                  placeholder="Shift Pagi / Siang / Malam"
                  className="w-full h-11 px-3.5 rounded-xl bg-surface-container-low text-sm outline-none focus:ring-2 focus:ring-primary"
                />
              </div>
              <div>
                <label className="text-xs font-semibold text-on-surface block mb-1">
                  Jam Shift
                </label>
                <input
                  type="text"
                  value={shiftHours}
                  onChange={(e) => setShiftHours(e.target.value)}
                  placeholder="07:00 - 15:00"
                  className="w-full h-11 px-3.5 rounded-xl bg-surface-container-low text-sm font-mono outline-none focus:ring-2 focus:ring-primary"
                />
              </div>
            </div>

            {/* Quick Shift Presets */}
            <div className="flex flex-wrap items-center gap-2 pt-0.5">
              <span className="text-[11px] font-semibold text-on-surface-variant">
                Preset Shift:
              </span>
              {[
                { name: 'Shift Pagi', hours: '07:00 - 15:00' },
                { name: 'Shift Siang', hours: '11:00 - 19:00' },
                { name: 'Shift Malam', hours: '15:00 - 22:00' },
              ].map((preset) => (
                <button
                  key={preset.name}
                  type="button"
                  onClick={() => {
                    setShiftName(preset.name);
                    setShiftHours(preset.hours);
                  }}
                  className={`px-2.5 py-1 rounded-lg text-[11px] font-semibold transition-colors ${
                    shiftName === preset.name
                      ? 'bg-primary text-on-primary'
                      : 'bg-surface-container-low text-on-surface hover:bg-surface-container'
                  }`}
                >
                  {preset.name} ({preset.hours})
                </button>
              ))}
            </div>

            <div className="pt-2 flex justify-end">
              <button
                type="submit"
                className="h-11 px-5 rounded-xl bg-primary text-on-primary text-sm font-bold hover:bg-primary-container transition-colors"
              >
                Simpan Pengaturan
              </button>
            </div>
          </div>

          {/* Manajemen Daftar Kasir & Tambah Kasir */}
          <div className="bg-surface-container-lowest rounded-2xl p-5 shadow-xs space-y-3.5">
            <div className="flex items-center justify-between gap-2">
              <div>
                <h2 className="text-base font-bold text-on-surface">
                  Daftar Kasir ({cashiers.length})
                </h2>
                <p className="text-xs text-on-surface-variant">
                  Tambah kasir baru atau ganti kasir yang sedang bertugas
                </p>
              </div>
              <button
                type="button"
                onClick={() => setAddCashierOpen(true)}
                className="h-10 px-3.5 rounded-xl bg-primary text-on-primary text-xs font-bold flex items-center gap-1.5 hover:bg-primary-container transition-colors shrink-0"
              >
                <span className="material-symbols-outlined text-[18px]">person_add</span>
                <span>Tambah Kasir</span>
              </button>
            </div>

            <div className="space-y-2">
              {cashiers.map((c) => {
                const isActive = user?.id === c.id;
                return (
                  <div
                    key={c.id}
                    className={`p-3 rounded-xl flex items-center justify-between gap-3 transition-colors ${
                      isActive
                        ? 'bg-primary-fixed/40 ring-1 ring-primary/30'
                        : 'bg-surface-container-low'
                    }`}
                  >
                    <div className="flex items-center gap-3 min-w-0">
                      <div className="w-10 h-10 rounded-full overflow-hidden shrink-0">
                        <AppImage
                          src={c.avatarUrl || DEWI_AVATAR_URL}
                          alt={c.name}
                          className="w-full h-full object-cover"
                          fallbackIcon="person"
                        />
                      </div>
                      <div className="min-w-0">
                        <div className="text-sm font-bold text-on-surface truncate flex items-center gap-1.5">
                          <span>{c.name}</span>
                          {isActive && (
                            <span className="px-1.5 py-0.5 rounded bg-tertiary text-on-tertiary text-[10px] font-bold">
                              Aktif
                            </span>
                          )}
                        </div>
                        <div className="text-[11px] text-on-surface-variant truncate">
                          {c.roleTitle} · {c.shift}
                        </div>
                      </div>
                    </div>

                    <div className="flex items-center gap-1.5 shrink-0">
                      {!isActive && (
                        <button
                          type="button"
                          onClick={() => switchCashier(c.id)}
                          className="h-8 px-3 rounded-lg bg-surface-container-lowest text-primary text-xs font-bold shadow-xs hover:bg-primary hover:text-on-primary transition-colors"
                        >
                          Aktifkan
                        </button>
                      )}
                      {cashiers.length > 1 && (
                        <button
                          type="button"
                          title="Hapus Kasir"
                          onClick={() => deleteCashier(c.id)}
                          className="w-8 h-8 rounded-lg bg-error-container/50 text-error hover:bg-error-container flex items-center justify-center transition-colors"
                        >
                          <span className="material-symbols-outlined text-[16px]">delete</span>
                        </button>
                      )}
                    </div>
                  </div>
                );
              })}
            </div>
          </div>
        </div>

        <div className="space-y-4">
          {/* Profil Kasir: Edit Nama & Foto Profil dari Galeri */}
          <div className="bg-surface-container-low rounded-2xl p-5 space-y-3.5">
            <div className="flex items-center justify-between gap-2">
              <div className="flex items-center gap-3 min-w-0">
                <div className="w-12 h-12 rounded-full overflow-hidden shrink-0 ring-2 ring-surface-container-lowest">
                  <AppImage
                    src={user?.avatarUrl || DEWI_AVATAR_URL}
                    alt={user?.name || 'Profil Kasir'}
                    className="w-full h-full object-cover"
                    fallbackIcon="person"
                  />
                </div>
                <div className="min-w-0">
                  <div className="text-sm font-bold text-on-surface truncate">
                    Profil Kasir Aktif
                  </div>
                  <div className="text-xs text-on-surface-variant truncate">
                    {user?.name} ({user?.roleTitle})
                  </div>
                  {firebaseUser?.email && (
                    <div className="text-[11px] text-primary font-medium truncate">
                      Google: {firebaseUser.email}
                    </div>
                  )}
                </div>
              </div>
              <button
                type="button"
                onClick={() => {
                  void logout();
                }}
                className="px-3.5 py-2 rounded-xl bg-error-container text-on-error-container text-xs font-bold hover:bg-error hover:text-on-error transition-colors shrink-0"
              >
                Logout Google
              </button>
            </div>

            <div className="space-y-2.5 pt-1">
              <div>
                <label className="text-xs font-semibold text-on-surface block mb-1">
                  Nama Kasir
                </label>
                <input
                  type="text"
                  value={cashierName}
                  onChange={(e) => setCashierName(e.target.value)}
                  className="w-full h-10 px-3 rounded-xl bg-surface-container-lowest text-sm outline-none focus:ring-2 focus:ring-primary"
                />
              </div>

              <div className="flex items-center gap-2">
                <input
                  ref={avatarInputRef}
                  type="file"
                  accept="image/*"
                  onChange={handleAvatarUpload}
                  className="hidden"
                />
                <button
                  type="button"
                  onClick={() => avatarInputRef.current?.click()}
                  className="flex-1 h-10 px-3 rounded-xl bg-surface-container-lowest text-primary text-xs font-bold shadow-xs hover:bg-primary hover:text-on-primary transition-colors flex items-center justify-center gap-1.5"
                >
                  <span className="material-symbols-outlined text-[16px]">photo_library</span>
                  <span>Ganti Foto Profil dari Galeri</span>
                </button>
              </div>
            </div>

            <button
              type="button"
              onClick={resetAllDemoData}
              className="w-full h-10 rounded-xl bg-surface-container-lowest text-on-surface-variant hover:text-on-surface text-xs font-semibold transition-colors"
            >
              Reset Data ke Awal (0 Transaksi)
            </button>
          </div>
        </div>
      </form>

      {/* Modal Tambah Kasir Baru */}
      {addCashierOpen && (
        <div
          className="fixed inset-0 z-50 bg-inverse-surface/50 backdrop-blur-sm flex items-center justify-center p-4"
          onClick={() => setAddCashierOpen(false)}
        >
          <div
            className="w-full max-w-md bg-surface-container-lowest rounded-3xl p-5 shadow-2xl space-y-4"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-center justify-between">
              <h3 className="text-lg font-bold text-on-surface">Tambah Kasir Baru</h3>
              <button
                type="button"
                onClick={() => setAddCashierOpen(false)}
                className="w-9 h-9 rounded-full bg-surface-container flex items-center justify-center text-on-surface-variant"
              >
                <span className="material-symbols-outlined text-[18px]">close</span>
              </button>
            </div>

            <form onSubmit={handleCreateCashier} className="space-y-3">
              {/* Foto Kasir dari Galeri */}
              <div className="flex items-center gap-3 p-3 rounded-xl bg-surface-container-low">
                <div className="w-14 h-14 rounded-full overflow-hidden bg-surface-container shrink-0">
                  <AppImage
                    src={newCashierAvatar || DEWI_AVATAR_URL}
                    alt="Foto Kasir Baru"
                    className="w-full h-full object-cover"
                    fallbackIcon="person"
                  />
                </div>
                <div className="flex-1 min-w-0">
                  <input
                    ref={newCashierAvatarRef}
                    type="file"
                    accept="image/*"
                    onChange={handleNewCashierAvatarUpload}
                    className="hidden"
                  />
                  <button
                    type="button"
                    onClick={() => newCashierAvatarRef.current?.click()}
                    className="h-9 px-3 rounded-lg bg-surface-container-lowest text-primary text-xs font-bold shadow-xs hover:bg-primary hover:text-on-primary transition-colors inline-flex items-center gap-1.5"
                  >
                    <span className="material-symbols-outlined text-[16px]">photo_library</span>
                    <span>Pilih Foto dari Galeri</span>
                  </button>
                  <p className="text-[11px] text-on-surface-variant mt-1">
                    Opsional: ambil foto profil kasir baru.
                  </p>
                </div>
              </div>

              <div>
                <label className="text-xs font-semibold text-on-surface block mb-1">
                  Nama Lengkap Kasir
                </label>
                <input
                  type="text"
                  required
                  value={newCashierName}
                  onChange={(e) => setNewCashierName(e.target.value)}
                  placeholder="Contoh: Siti Rahmawati"
                  className="w-full h-11 px-3.5 rounded-xl bg-surface-container-low text-sm outline-none focus:ring-2 focus:ring-primary"
                />
              </div>

              <div>
                <label className="text-xs font-semibold text-on-surface block mb-1">
                  Email / Kontak Kasir (Opsional)
                </label>
                <input
                  type="text"
                  value={newCashierEmail}
                  onChange={(e) => setNewCashierEmail(e.target.value)}
                  placeholder="kasir.sore@primadona.id"
                  className="w-full h-11 px-3.5 rounded-xl bg-surface-container-low text-sm outline-none focus:ring-2 focus:ring-primary"
                />
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="text-xs font-semibold text-on-surface block mb-1">
                    Shift Kasir
                  </label>
                  <input
                    type="text"
                    required
                    value={newCashierShiftName}
                    onChange={(e) => setNewCashierShiftName(e.target.value)}
                    placeholder="Shift Siang"
                    className="w-full h-11 px-3.5 rounded-xl bg-surface-container-low text-sm outline-none focus:ring-2 focus:ring-primary"
                  />
                </div>
                <div>
                  <label className="text-xs font-semibold text-on-surface block mb-1">
                    Jam Shift
                  </label>
                  <input
                    type="text"
                    required
                    value={newCashierShiftHours}
                    onChange={(e) => setNewCashierShiftHours(e.target.value)}
                    placeholder="11:00 - 19:00"
                    className="w-full h-11 px-3.5 rounded-xl bg-surface-container-low text-sm font-mono outline-none focus:ring-2 focus:ring-primary"
                  />
                </div>
              </div>

              <div className="flex gap-2 pt-2">
                <button
                  type="button"
                  onClick={() => setAddCashierOpen(false)}
                  className="flex-1 h-11 rounded-xl bg-surface-container text-on-surface text-sm font-semibold"
                >
                  Batal
                </button>
                <button
                  type="submit"
                  className="flex-1 h-11 rounded-xl bg-primary text-on-primary text-sm font-bold hover:bg-primary-container"
                >
                  Simpan Kasir
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
};

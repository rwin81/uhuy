import React, { useState, useEffect, useMemo, useRef } from 'react';
import { VOUCHERS } from '../constants';
import { CartItem, MenuItem, PaymentMethod } from '../types';
import { ShoppingCart, Plus, Minus, X, Percent, QrCode, Banknote, Timer, Sparkles, Flame, Heart, Tag, ShoppingBag, Utensils, CalendarClock, Loader2, ZoomIn, ArrowRight } from 'lucide-react';

interface CustomerAppProps {
  onPlaceOrder: (items: CartItem[], total: number, discount: number, voucherCode: string | undefined, payment: PaymentMethod, customerName: string, tableNumber: string) => void;
  existingOrders: any[];
}

export const CustomerApp: React.FC<CustomerAppProps> = ({ onPlaceOrder }) => {
  // --- STATE VIEW ---
  const [view, setView] = useState<'LANDING' | 'MENU'>('LANDING');

  // --- STATE DATA ---
  const [cart, setCart] = useState<CartItem[]>([]);
  const [customerName, setCustomerName] = useState('');
  const [tableNumber, setTableNumber] = useState('');
  const [selectedCategory, setSelectedCategory] = useState<string>('ALL');
  
  const [isCartOpen, setIsCartOpen] = useState(false);
  const [voucherCode, setVoucherCode] = useState('');
  const [appliedVoucher, setAppliedVoucher] = useState<any>(null);
  const [paymentMethod, setPaymentMethod] = useState<PaymentMethod>(PaymentMethod.CASH);
  const [showQrisModal, setShowQrisModal] = useState(false);
  
  const [orderType, setOrderType] = useState<'DINE_IN' | 'TAKE_AWAY'>('DINE_IN');
  const [isPreOrder, setIsPreOrder] = useState(false);
  const [preOrderDate, setPreOrderDate] = useState('');
  const [preOrderTime, setPreOrderTime] = useState('');

  const [menuData, setMenuData] = useState<MenuItem[]>([]);
  const [isLoading, setIsLoading] = useState(true);
  const [previewImage, setPreviewImage] = useState<string | null>(null);

  const menuRef = useRef<HTMLDivElement>(null);

  const [config, setConfig] = useState({
    PROMO_TITLE: '', PROMO_DESC: '', PROMO_END_DATE: '',
    PROMO_DISCOUNT_TYPE: 'PERCENT', PROMO_DISCOUNT_VALUE: 0,
    IDS_PROMO: [] as string[], IDS_BESTSELLER: [] as string[], IDS_FAVORITE: [] as string[]
  });

  // --- FETCH DATA (GOOGLE SHEET) ---
  useEffect(() => {
    // Pastikan URL ini benar milik Web App Google Script Anda
    const GAS_URL = "https://script.google.com/macros/s/AKfycbxMu05Z6_9dr89TC3WXebY1LYWQ7vqxgPSn5etb83pYQ_F8MwXfgEn4MEk9bawKDDZZ/exec";
    
    fetch(GAS_URL)
      .then(res => res.json())
      .then(data => {
        const parseIds = (str: any) => str ? String(str).split(',').map(s => s.trim()) : [];
        setConfig({
          PROMO_TITLE: data.config.PROMO_TITLE || "Promo Spesial",
          PROMO_DESC: data.config.PROMO_DESC || "",
          PROMO_END_DATE: data.config.PROMO_END_DATE || "",
          PROMO_DISCOUNT_TYPE: data.config.PROMO_DISCOUNT_TYPE || 'PERCENT',
          PROMO_DISCOUNT_VALUE: Number(data.config.PROMO_DISCOUNT_VALUE) || 0,
          IDS_PROMO: parseIds(data.config.IDS_PROMO),
          IDS_BESTSELLER: parseIds(data.config.IDS_BESTSELLER),
          IDS_FAVORITE: parseIds(data.config.IDS_FAVORITE)
        });

        if (data.menu && Array.isArray(data.menu)) {
            const cleanMenu = data.menu.map((item: any) => ({
                ...item,
                category: item.category ? item.category.trim() : 'Lainnya'
            }));
            setMenuData(cleanMenu);
        }
        setIsLoading(false);
      })
      .catch(err => { console.error("Gagal ambil data:", err); setIsLoading(false); });
  }, []);

  // --- CATEGORY FILTER ---
  const dynamicCategories = useMemo(() => {
      const cats = new Set(menuData.map(item => item.category));
      return ['ALL', ...Array.from(cats)];
  }, [menuData]);

  // --- PRICE LOGIC ---
  const getFinalPrice = (item: MenuItem | CartItem) => {
    const isPromo = config.IDS_PROMO.includes(String(item.id));
    if (isPromo && config.PROMO_DISCOUNT_TYPE === 'BOGO') return item.price; 
    if (isPromo && config.PROMO_DISCOUNT_VALUE > 0) {
        if (config.PROMO_DISCOUNT_TYPE === 'PERCENT') return item.price - (item.price * (config.PROMO_DISCOUNT_VALUE / 100));
        else if (config.PROMO_DISCOUNT_TYPE === 'FIXED') return Math.max(0, item.price - config.PROMO_DISCOUNT_VALUE);
    }
    return item.price;
  };

  const getPromoLabel = (itemId: string) => {
      const isPromo = config.IDS_PROMO.includes(itemId);
      if (!isPromo) return null;
      if (config.PROMO_DISCOUNT_TYPE === 'BOGO') return "BUY 1 GET 1";
      if (config.PROMO_DISCOUNT_TYPE === 'PERCENT') return `HEMAT ${config.PROMO_DISCOUNT_VALUE}%`;
      return `HEMAT Rp${(config.PROMO_DISCOUNT_VALUE/1000)}k`;
  };

  // --- CART OPERATIONS ---
  const addToCart = (item: MenuItem) => {
    setCart(prev => {
      const existing = prev.find(i => i.id === item.id);
      if (existing) return prev.map(i => i.id === item.id ? { ...i, quantity: i.quantity + 1 } : i);
      return [...prev, { ...item, quantity: 1, notes: '' }];
    });
  };
  const updateQuantity = (itemId: string, delta: number) => setCart(prev => prev.map(i => i.id === itemId ? { ...i, quantity: Math.max(0, i.quantity + delta) } : i).filter(i => i.quantity > 0));
  const updateNotes = (itemId: string, newNotes: string) => setCart(prev => prev.map(i => i.id === itemId ? { ...i, notes: newNotes } : i));
  const subtotal = cart.reduce((sum, item) => sum + (getFinalPrice(item) * item.quantity), 0);
  const discount = useMemo(() => {
    if (!appliedVoucher) return 0;
    if (appliedVoucher.type === 'DISCOUNT') {
        const targetItem = cart.find(i => i.id === appliedVoucher.targetMenuItemId);
        if(targetItem) return (getFinalPrice(targetItem) * targetItem.quantity) * appliedVoucher.value;
    }
    return 0;
  }, [cart, appliedVoucher, config]);
  const total = subtotal - discount;

  const handleApplyVoucher = () => {
    const voucher = VOUCHERS.find(v => v.code === voucherCode);
    if (voucher) { setAppliedVoucher(voucher); alert(`Voucher ${voucher.code} berhasil dipasang!`); } 
    else { alert('Voucher tidak ditemukan'); setAppliedVoucher(null); }
  };

  const handlePreSubmit = () => {
    if (!customerName) return alert('Mohon isi nama pemesan');
    if (orderType === 'DINE_IN' && !isPreOrder && !tableNumber) return alert('Mohon isi nomor meja');
    if (isPreOrder && (!preOrderDate || !preOrderTime)) return alert('Mohon lengkapi Tanggal & Jam.');
    if (cart.length === 0) return alert('Keranjang masih kosong');
    paymentMethod === PaymentMethod.QRIS ? setShowQrisModal(true) : confirmOrder();
  };

  const confirmOrder = () => {
    const finalCartItems = cart.map(item => ({ ...item, price: getFinalPrice(item) }));
    let finalTableNum = tableNumber;
    if (orderType === 'TAKE_AWAY') finalTableNum = 'TAKE AWAY';
    if (isPreOrder) finalTableNum = `PO: ${preOrderDate} (${preOrderTime})`;

    onPlaceOrder(finalCartItems, total, discount, appliedVoucher?.code, paymentMethod, customerName, finalTableNum);
    
    if (paymentMethod === PaymentMethod.QRIS) {
        const nomorAdmin = "6285854203343"; 
        const itemsList = cart.map(item => {
            const finalPrice = getFinalPrice(item);
            const isPromo = item.price !== finalPrice;
            return `- ${item.name} (${item.quantity}x) @ ${finalPrice.toLocaleString()} ${isPromo ? '*(PROMO)*' : ''} ${item.notes ? `_Catatan: ${item.notes}_` : ''}`;
        }).join('%0A');
        
        let headerPesan = isPreOrder ? `📅 *PRE-ORDER* (${preOrderDate} ${preOrderTime})` : (orderType === 'DINE_IN' ? `Meja: *${tableNumber}*` : `📦 *TAKE AWAY*`);
        const pesan = `Halo Admin Fantasteak!%0A%0ASaya sudah bayar QRIS.%0A` + `Nama: *${customerName}*%0A` + `${headerPesan}%0A%0A` + `*Pesanan:*%0A${itemsList}%0A%0A` + `Total: *Rp ${total.toLocaleString()}*%0A%0A` + `Mohon diproses. Terima kasih!`;
        window.open(`https://wa.me/${nomorAdmin}?text=${pesan}`, '_blank');
    }
    setCart([]); setIsCartOpen(false); setShowQrisModal(false); setAppliedVoucher(null); setCustomerName(''); setTableNumber(''); setVoucherCode(''); setIsPreOrder(false);
    alert('Pesanan berhasil dibuat!');
  };

  // --- TAMPILAN 1: LANDING PAGE (COVER MEWAH) ---
  if (view === 'LANDING') {
      return (
          // Background Merah Maroon (#690707)
          <div className="min-h-screen bg-[#690707] flex flex-col items-center justify-center p-6 relative overflow-hidden text-center">
              
              {/* Pattern Overlay */}
              <div className="absolute inset-0 opacity-5 bg-[url('https://www.transparenttextures.com/patterns/food.png')]"></div>

              <div className="relative z-10 w-full max-w-sm space-y-8 animate-in zoom-in duration-700">
                  
                  {/* LOGO & TAGLINE */}
                  <div className="space-y-2">
                    <img src="/Fantasteak.png" alt="Fantasteak Logo" className="w-64 mx-auto object-contain drop-shadow-lg" />
                    <p className="text-white text-base font-medium tracking-wide">Petualangan Rasa, Teman Bercerita</p>
                  </div>

                  {/* PROMO BOX DINAMIS (Isinya dari Google Sheet) */}
                  <div className="border border-white/40 bg-gradient-to-br from-[#8a1c1c] to-[#500505] rounded-xl p-5 shadow-2xl relative overflow-hidden group">
                      <div className="flex items-center justify-between relative z-10">
                          <div className="text-left text-white space-y-1">
                             <h3 className="font-bold text-lg leading-tight">PROMO SPESIAL!</h3>
                             {/* Judul Promo dari Sheet (misal: DISKON 20%) */}
                             <p className="text-2xl font-black text-yellow-400 uppercase leading-none">
                                {config.PROMO_TITLE || "DISKON SPESIAL"}
                             </p>
                             {/* Keterangan Promo dari Sheet */}
                             <p className="text-xs font-medium opacity-90 uppercase">
                                {config.PROMO_DESC || "UNTUK SEMUA MENU"}
                             </p>
                          </div>
                          {/* Logo Kecil di Box */}
                           <div className="bg-white/10 p-2 rounded-full backdrop-blur-sm">
                              <img src="/Fantasteak.png" className="w-12 h-12 object-contain" />
                           </div>
                      </div>
                  </div>

                  {/* TOMBOL BUKA MENU (Gradient Oranye) */}
                  <button 
                    onClick={() => setView('MENU')}
                    className="w-full bg-gradient-to-r from-orange-500 to-amber-600 text-white py-4 rounded-full font-bold text-lg shadow-lg shadow-orange-900/50 hover:scale-105 transition-transform flex items-center justify-center gap-2"
                  >
                      Buka Buku Menu <ArrowRight size={20} />
                  </button>
                  
                  <p className="text-xs text-white/40 mt-8">© 2026 Fantasteak Digital Menu</p>
              </div>
          </div>
      );
  }

  // --- TAMPILAN 2: MENU UTAMA ---
  const filteredMenu = selectedCategory === 'ALL' ? menuData : menuData.filter(item => item.category === selectedCategory);

  return (
    <div className="pb-32 min-h-screen bg-gray-50">
      <div ref={menuRef} className="bg-white p-4 sticky top-0 z-40 shadow-sm space-y-3 scroll-mt-4">
        <div className="flex justify-between items-center">
            {/* LOGO KIRI DIHAPUS, ganti teks biasa */}
            <h1 className="text-xl font-bold text-gray-800">Daftar Menu</h1>
            
            {appliedVoucher && <span className="text-xs bg-green-100 text-green-800 px-2 py-1 rounded-full flex items-center gap-1"><Percent size={10}/> Voucher Aktif</span>}
        </div>
        
        {config.PROMO_END_DATE && (
          <div className="relative overflow-hidden bg-gradient-to-r from-red-700 to-red-900 rounded-2xl p-5 text-white shadow-lg animate-in slide-in-from-top duration-700">
              <div className="absolute top-0 right-0 p-2 opacity-20"><Sparkles size={80} /></div>
              <div className="relative z-10 pr-24"> 
                  <div className="flex items-center gap-2 mb-2">
                      <span className="bg-yellow-400 text-red-900 text-[10px] font-black px-2 py-0.5 rounded-full animate-pulse flex items-center gap-1"><Timer size={10} /> FLASH SALE</span>
                      <span className="text-xs font-medium text-red-100">Berakhir: {config.PROMO_END_DATE}</span>
                  </div>
                  <h3 className="font-bold text-2xl leading-tight mb-1">{config.PROMO_TITLE}</h3>
                  <p className="text-sm text-red-100 opacity-90">{config.PROMO_DESC}</p>
              </div>
              
              {/* LOGO DI BANNER MENU SEBELAH KANAN (BESAR) */}
              <img src="/Fantasteak.png" alt="Fantasteak" className="h-20 absolute right-2 top-1/2 -translate-y-1/2 object-contain drop-shadow-md bg-white/10 p-1 rounded-lg backdrop-blur-sm" />
          </div>
        )}
        
        <div className="flex gap-2 overflow-x-auto no-scrollbar pb-1">
          {dynamicCategories.map(cat => (
            <button key={cat} onClick={() => setSelectedCategory(cat)} className={`px-4 py-2 rounded-full text-sm font-medium whitespace-nowrap transition-colors ${selectedCategory === cat ? 'bg-primary text-white shadow-md' : 'bg-gray-100 text-gray-600 hover:bg-gray-200'}`}>{cat === 'ALL' ? 'Semua Menu' : cat}</button>
          ))}
        </div>
      </div>

      {isLoading ? (
          <div className="flex flex-col items-center justify-center py-20 text-gray-400"><Loader2 size={40} className="animate-spin mb-2" /><p className="text-sm">Sedang mengambil menu terbaru...</p></div>
      ) : (
          <div className="p-4 grid grid-cols-1 md:grid-cols-2 gap-4">
            {filteredMenu.map(item => {
                const itemIdStr = String(item.id);
                const isPromo = config.IDS_PROMO.includes(itemIdStr);
                const isBestSeller = config.IDS_BESTSELLER.includes(itemIdStr);
                const isFavorite = config.IDS_FAVORITE.includes(itemIdStr);
                const finalPrice = getFinalPrice(item);
                const promoLabel = getPromoLabel(itemIdStr);
                return (
                  <div key={item.id} className="bg-white rounded-xl overflow-hidden shadow-sm flex border border-gray-100 relative group">
                    <div className="absolute top-2 left-2 z-10 flex flex-col gap-1">
                        {isBestSeller && <span className="bg-orange-500 text-white text-[10px] font-bold px-2 py-1 rounded-full shadow-lg flex items-center gap-1 animate-bounce"><Flame size={10} fill="white" /> BEST SELLER</span>}
                        {isFavorite && <span className="bg-pink-500 text-white text-[10px] font-bold px-2 py-1 rounded-full shadow-lg flex items-center gap-1"><Heart size={10} fill="white" /> FAVORIT</span>}
                    </div>
                    {isPromo && promoLabel && (<div className="absolute top-2 right-2 z-10"><span className="bg-red-600 text-white text-[10px] font-bold px-2 py-1 rounded-full shadow-lg flex items-center gap-1 animate-pulse"><Tag size={10} /> {promoLabel}</span></div>)}
                    <div className="w-28 h-28 bg-gray-200 relative cursor-pointer" onClick={() => setPreviewImage(item.image)}>
                        <img src={item.image} alt={item.name} className="w-full h-full object-cover transition-transform duration-500 group-hover:scale-110" />
                        {!item.available && <div className="absolute inset-0 bg-black/60 flex items-center justify-center text-white text-xs font-bold">HABIS</div>}
                    </div>
                    <div className="p-3 flex-1 flex flex-col justify-between">
                      <div><h3 className="font-bold text-gray-800 line-clamp-1">{item.name}</h3><p className="text-xs text-gray-500 line-clamp-2 mt-1">{item.description}</p></div>
                      <div className="flex justify-between items-end mt-2">
                        <div className="flex flex-col">
                            {isPromo && config.PROMO_DISCOUNT_TYPE !== 'BOGO' ? (<><span className="text-[10px] text-gray-400 line-through">Rp {item.price.toLocaleString()}</span><span className="font-bold text-red-600">Rp {finalPrice.toLocaleString()}</span></>) : (<span className="font-bold text-primary">Rp {item.price.toLocaleString()}</span>)}
                        </div>
                        <button onClick={() => addToCart(item)} disabled={!item.available} className="bg-primary text-white w-8 h-8 rounded-lg disabled:bg-gray-300 flex items-center justify-center shadow-lg shadow-red-200 active:scale-95 transition"><Plus size={18} /></button>
                      </div>
                    </div>
                  </div>
                );
            })}
          </div>
      )}

      {cart.length > 0 && (
        <div className="fixed bottom-6 left-4 right-4 z-20">
          <button onClick={() => setIsCartOpen(true)} className="w-full bg-gray-900 text-white p-4 rounded-xl shadow-2xl flex justify-between items-center animate-in slide-in-from-bottom-5">
            <div className="flex items-center gap-3">
              <div className="bg-primary w-8 h-8 rounded-full flex items-center justify-center text-sm font-bold">{cart.reduce((a, b) => a + b.quantity, 0)}</div>
              <div className="text-left"><div className="font-bold text-sm">Keranjang</div><div className="text-xs text-gray-400">{cart.length} item</div></div>
            </div>
            <span className="font-bold text-lg">Rp {total.toLocaleString()}</span>
          </button>
        </div>
      )}

      {isCartOpen && (
        <div className="fixed inset-0 bg-black/50 z-50 flex items-end sm:items-center justify-center p-0 sm:p-4 backdrop-blur-sm">
          <div className="bg-white w-full max-w-md h-[90vh] sm:h-auto sm:rounded-2xl rounded-t-2xl flex flex-col shadow-2xl animate-in slide-in-from-bottom-10">
            <div className="p-4 border-b flex justify-between items-center bg-gray-50 rounded-t-2xl">
              <h2 className="text-lg font-bold flex items-center gap-2"><ShoppingCart size={20}/> Konfirmasi Pesanan</h2>
              <button onClick={() => setIsCartOpen(false)} className="p-2 hover:bg-gray-200 rounded-full"><X size={20}/></button>
            </div>
            <div className="flex-1 overflow-y-auto p-4 space-y-5">
                <div className="bg-blue-50 p-1 rounded-xl flex">
                    <button onClick={() => setOrderType('DINE_IN')} className={`flex-1 py-2 text-sm font-bold rounded-lg flex items-center justify-center gap-2 transition-all ${orderType === 'DINE_IN' ? 'bg-white shadow-sm text-blue-600' : 'text-gray-500'}`}><Utensils size={16}/> Makan di Sini</button>
                    <button onClick={() => setOrderType('TAKE_AWAY')} className={`flex-1 py-2 text-sm font-bold rounded-lg flex items-center justify-center gap-2 transition-all ${orderType === 'TAKE_AWAY' ? 'bg-white shadow-sm text-blue-600' : 'text-gray-500'}`}><ShoppingBag size={16}/> Bawa Pulang</button>
                </div>
                <div className="grid grid-cols-1 gap-3">
                    <div><label className="text-xs font-bold text-gray-500 mb-1 block">Nama Pemesan</label><input type="text" className="w-full p-3 bg-gray-50 border border-gray-200 rounded-lg focus:ring-2 focus:ring-primary focus:outline-none" value={customerName} onChange={(e) => setCustomerName(e.target.value)} /></div>
                    {orderType === 'DINE_IN' && !isPreOrder && (<div><label className="text-xs font-bold text-gray-500 mb-1 block">Nomor Meja</label><input type="number" className="w-full p-3 bg-gray-50 border border-gray-200 rounded-lg text-center font-bold focus:ring-2 focus:ring-primary focus:outline-none" value={tableNumber} onChange={(e) => setTableNumber(e.target.value)} /></div>)}
                </div>
                <div className="bg-purple-50 p-3 rounded-xl border border-purple-100 transition-all">
                    <label className="flex items-center gap-2 cursor-pointer"><input type="checkbox" checked={isPreOrder} onChange={(e) => setIsPreOrder(e.target.checked)} className="w-5 h-5 text-purple-600 rounded focus:ring-purple-500" /><span className="font-bold text-purple-900 text-sm flex items-center gap-2"><CalendarClock size={16}/> Pesan untuk Nanti / Acara?</span></label>
                    {isPreOrder && (<div className="grid grid-cols-2 gap-3 mt-3 animate-in slide-in-from-top duration-300"><div><label className="text-xs font-bold text-gray-500 mb-1 block">Tanggal Acara</label><input type="date" value={preOrderDate} onChange={e => setPreOrderDate(e.target.value)} className="w-full p-2 bg-white border border-gray-300 rounded-lg text-sm" /></div><div><label className="text-xs font-bold text-gray-500 mb-1 block">Jam Acara</label><input type="time" value={preOrderTime} onChange={e => setPreOrderTime(e.target.value)} className="w-full p-2 bg-white border border-gray-300 rounded-lg text-sm" /></div><div className="col-span-2 text-[10px] text-purple-600 italic">*Admin akan mengonfirmasi ketersediaan slot melalui WhatsApp.</div></div>)}
                </div>
                <div className="space-y-4">{cart.map(item => { const finalPrice = getFinalPrice(item); return (<div key={item.id} className="flex flex-col gap-2 border-b border-dashed pb-4 last:border-0"><div className="flex justify-between items-start"><div className="flex-1"><h4 className="font-bold text-gray-800">{item.name}</h4><p className="text-sm text-primary font-medium">{item.price !== finalPrice ? (<><span className="line-through text-gray-400 mr-2">Rp {item.price.toLocaleString()}</span><span className="text-red-600 font-bold">Rp {finalPrice.toLocaleString()}</span></>) : (`Rp ${item.price.toLocaleString()}`)}</p></div><div className="flex items-center gap-3 bg-gray-50 rounded-lg p-1"><button onClick={() => updateQuantity(item.id, -1)} className="p-1 hover:bg-white rounded shadow-sm"><Minus size={14}/></button><span className="w-6 text-center text-sm font-bold">{item.quantity}</span><button onClick={() => updateQuantity(item.id, 1)} className="p-1 hover:bg-white rounded shadow-sm"><Plus size={14}/></button></div></div><input type="text" placeholder="Catatan..." className="text-sm p-2 bg-gray-50 rounded border border-gray-100 w-full" value={item.notes} onChange={(e) => updateNotes(item.id, e.target.value)} /></div>)})}</div>
                <div className="bg-orange-50 p-3 rounded-xl border border-orange-100"><div className="flex gap-2"><input type="text" placeholder="Punya Kode Promo?" className="border border-orange-200 p-2 rounded-lg flex-1 uppercase text-sm" value={voucherCode} onChange={(e) => setVoucherCode(e.target.value.toUpperCase())} /><button onClick={handleApplyVoucher} className="bg-orange-500 text-white px-4 rounded-lg text-sm font-bold shadow-md shadow-orange-200">Pakai</button></div></div>
                <div className="bg-white p-3 rounded-xl border border-gray-200"><label className="text-xs font-bold text-gray-500 mb-2 block">Metode Pembayaran</label><div className="grid grid-cols-2 gap-3"><button onClick={() => setPaymentMethod(PaymentMethod.CASH)} className={`p-3 rounded-lg border flex flex-col items-center gap-2 transition-all ${paymentMethod === PaymentMethod.CASH ? 'bg-primary/10 border-primary text-primary' : 'bg-gray-50 border-gray-200 text-gray-400 hover:bg-gray-100'}`}><Banknote size={20} /><span className="text-sm font-bold">Bayar di Kasir</span></button><button onClick={() => setPaymentMethod(PaymentMethod.QRIS)} className={`p-3 rounded-lg border flex flex-col items-center gap-2 transition-all ${paymentMethod === PaymentMethod.QRIS ? 'bg-primary/10 border-primary text-primary' : 'bg-gray-50 border-gray-200 text-gray-400 hover:bg-gray-100'}`}><QrCode size={20} /><span className="text-sm font-bold">Scan QRIS</span></button></div></div>
            </div>
            <div className="p-4 border-t bg-gray-50 space-y-3 rounded-b-2xl"><div className="space-y-1"><div className="flex justify-between text-sm text-gray-600"><span>Subtotal</span><span>Rp {subtotal.toLocaleString()}</span></div>{discount > 0 && (<div className="flex justify-between text-sm text-green-600 font-medium"><span>Diskon Voucher</span><span>- Rp {discount.toLocaleString()}</span></div>)}</div><div className="flex justify-between font-black text-xl text-gray-800 border-t pt-2 border-dashed border-gray-300"><span>Total Bayar</span><span>Rp {total.toLocaleString()}</span></div><button onClick={handlePreSubmit} className="w-full bg-primary text-white py-4 rounded-xl font-bold text-lg shadow-lg shadow-red-200 hover:bg-red-700 transition transform active:scale-98">Pesan Sekarang</button></div>
          </div>
        </div>
      )}

      {showQrisModal && (
        <div className="fixed inset-0 bg-black/80 z-[60] flex items-center justify-center p-4"><div className="bg-white p-6 rounded-2xl w-full max-w-sm text-center space-y-4 animate-in zoom-in"><div className="flex justify-between items-center"><h3 className="font-bold text-lg">Scan QRIS</h3><button onClick={() => setShowQrisModal(false)}><X /></button></div><div className="bg-white p-2 rounded-xl border border-gray-200 flex items-center justify-center h-auto"><img src="/qris.jpeg" alt="Scan QRIS" className="w-full max-h-96 object-contain rounded-lg" /></div><div className="text-left bg-blue-50 p-3 rounded-lg text-sm text-blue-800"><p className="font-bold">Total: Rp {total.toLocaleString()}</p><p className="text-xs mt-1">Silakan scan dan tunjukkan bukti bayar ke kasir.</p></div><button onClick={confirmOrder} className="w-full bg-primary text-white py-3 rounded-xl font-bold shadow-lg">Saya Sudah Bayar</button></div></div>
      )}
      
      {previewImage && (<div className="fixed inset-0 z-[70] bg-black/90 flex items-center justify-center p-4 backdrop-blur-sm animate-in fade-in duration-300" onClick={() => setPreviewImage(null)}><div className="relative max-w-2xl w-full"><img src={previewImage} className="w-full max-h-[80vh] object-contain rounded-xl shadow-2xl" /><button className="absolute -top-12 right-0 text-white hover:text-red-500 transition-colors bg-black/50 p-2 rounded-full"><X size={32}/></button></div></div>)}
    </div>
  );
};
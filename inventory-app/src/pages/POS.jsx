import React, { useState, useMemo, useEffect, useRef, useCallback } from 'react';
import { useSearchParams } from 'react-router-dom';
import { useData } from '../contexts/DataContext';
import { useSettings } from '../contexts/SettingsContext';
import { FaTrash, FaShoppingCart, FaSearch, FaTimes, FaCheck, FaCheckCircle, FaExpand, FaFilePdf, FaFlask, FaPrint, FaBarcode, FaUndo, FaPlus, FaMinus } from 'react-icons/fa';
import { Timestamp, doc, updateDoc, increment } from 'firebase/firestore';
import ConfirmDialog from '../components/shared/ConfirmDialog';
import BarcodeScanner from '../components/shared/BarcodeScanner';
import Modal, { CancelButton, PrimaryButton } from '../components/shared/Modal';
import { useToast } from '../components/shared/Toast';
import { generateInvoice } from '../utils/invoice';
import { nextInvoiceNumber } from '../utils/numbers';
import { db } from '../firebase/firebase';
import { productImage, onImageError, monoStyle, mutedStyle, numStyle } from '../ui';

function escapeHtml(str) {
  if (!str) return '';
  return String(str)
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#039;');
}

const lbl = { fontSize:12, fontWeight:600, color:'var(--text-muted)', textTransform:'uppercase', letterSpacing:'0.5px' };
const inp = { padding:'9px 12px', border:'1.5px solid var(--border)', borderRadius:'var(--radius-sm)', fontSize:13,
  outline:'none', width:'100%', boxSizing:'border-box', fontFamily:'inherit',
  transition:'border-color var(--dur-fast) var(--ease)',
  background:'var(--bg-input)', color:'var(--text-primary)' };

export default function POS() {
  const { products, customers, resellers, addSale, adjustStock, updateOrder, getOrder, loading } = useData();
  const { settings } = useSettings();
  const [searchParams, setSearchParams] = useSearchParams();
  const [searchTerm, setSearchTerm] = useState('');
  const [cart, setCart] = useState([]);
  const [cartMaximized, setCartMaximized] = useState(false);
  const [selectedCustomer, setSelectedCustomer] = useState(null);
  const [selectedReseller, setSelectedReseller] = useState(null);
  const [activeOrder, setActiveOrder] = useState(null);
  const [discount, setDiscount] = useState(0);
  const [shippingFee, setShippingFee] = useState('');
  const [paymentMethod, setPaymentMethod] = useState('Cash');
  const [saleDate, setSaleDate] = useState(new Date().toISOString().split('T')[0]);
  const [customerType, setCustomerType] = useState('retail');
  const [clearConfirm, setClearConfirm] = useState(false);
  const [processing, setProcessing] = useState(false);
  const [successSale, setSuccessSale] = useState(null);
  const [downloading, setDownloading] = useState(false);
  const [selectedIdx, setSelectedIdx] = useState(0);
  const [testerKitOpen, setTesterKitOpen] = useState(false);
  const [testerKitPcs, setTesterKitPcs] = useState(settings.testerKit.pcs);
  const [testerKitPrice, setTesterKitPrice] = useState('');
  const searchRef = useRef(null);
  const checkoutRef = useRef(null);
  const [showScanner, setShowScanner] = useState(false);
  const [hasDraft, setHasDraft] = useState(false);
  const [orderLoading, setOrderLoading] = useState(false);

  const { showToast } = useToast();

  // Restore cart and customer type from localStorage on mount
  useEffect(() => {
    try {
      const savedType = localStorage.getItem('pos-customer-type');
      if (savedType === 'retail' || savedType === 'reseller') {
        setCustomerType(savedType);
      }
      const saved = localStorage.getItem('pos-cart');
      if (saved) {
        const parsed = JSON.parse(saved);
        if (Array.isArray(parsed) && parsed.length > 0) {
          const validated = parsed.filter(item => item && item.id && item.name && typeof item.price === 'number');
          if (validated.length > 0) {
            setCart(validated);
            setHasDraft(true);
            showToast('Draft cart restored', 'info');
          } else {
            localStorage.removeItem('pos-cart');
          }
        }
      }
    } catch { localStorage.removeItem('pos-cart'); }
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // Persist cart to localStorage on every change
  useEffect(() => {
    if (cart.length > 0) {
      localStorage.setItem('pos-cart', JSON.stringify(cart));
    } else {
      localStorage.removeItem('pos-cart');
    }
  }, [cart]);

  // Persist customer type to localStorage
  useEffect(() => {
    localStorage.setItem('pos-customer-type', customerType);
  }, [customerType]);

  const handleBarcodeScan = (code) => {
    const found = products.find(p =>
      p.BatchNumber?.toLowerCase() === code.toLowerCase() ||
      p.SKU?.toLowerCase() === code.toLowerCase() ||
      p.id?.toLowerCase() === code.toLowerCase()
    );
    if (found) {
      if ((found.Stock || 0) > 0) {
        addToCart(found);
        showToast(`Added: ${found.Name}`, 'success');
      } else {
        showToast(`${found.Name} is out of stock`, 'error');
      }
    } else {
      showToast(`No product found for barcode: ${code}`, 'error');
    }
  };

  const filteredProducts = useMemo(() => {
    return products.filter(p =>
      (p.Name?.toLowerCase().includes(searchTerm.toLowerCase()) ||
      p.Brand?.toLowerCase().includes(searchTerm.toLowerCase())) &&
      (p.Stock || 0) > 0
    );
  }, [products, searchTerm]);

  const subtotal = useMemo(() => cart.reduce((sum, item) => sum + (item.price * item.quantity), 0), [cart]);
  const discountAmount = useMemo(() => (subtotal * discount) / 100, [subtotal, discount]);
  const shippingFeeAmount = useMemo(() => {
    const v = parseFloat(shippingFee);
    return (!isNaN(v) && v > 0) ? v : 0;
  }, [shippingFee]);
  const total = useMemo(() => subtotal - discountAmount + shippingFeeAmount, [subtotal, discountAmount, shippingFeeAmount]);

  useEffect(() => {
    const handler = (e) => {
      if (e.target.tagName === 'INPUT' || e.target.tagName === 'SELECT' || e.target.tagName === 'TEXTAREA') return;
      if (e.key === '/') { e.preventDefault(); searchRef.current?.focus(); }
      if (e.key === 'ArrowDown') { e.preventDefault(); setSelectedIdx(i => Math.min(i + 1, filteredProducts.length - 1)); }
      if (e.key === 'ArrowUp') { e.preventDefault(); setSelectedIdx(i => Math.max(i - 1, 0)); }
      if (e.key === 'Enter' && filteredProducts[selectedIdx]) { addToCart(filteredProducts[selectedIdx]); }
      if (e.key === 'Delete' && cart.length > 0) { removeFromCart(cart[cart.length - 1].id); }
      if (e.key === 'F2') { e.preventDefault(); checkoutRef.current?.click(); }
    };
    window.addEventListener('keydown', handler);
    return () => window.removeEventListener('keydown', handler);
  }, [filteredProducts, selectedIdx, cart]);

  const posOrderId = searchParams.get('posOrder');
  const reorderOrderId = searchParams.get('reorderOrder');

  // Single source of truth for POS pricing across adding items and switching customer type/reseller.
  const priceForProduct = useCallback((product, type, reseller) => {
    const basePrice = type === 'reseller'
      ? (product.ResellerPrice || product.SellingPrice || product.Price || 0)
      : (product.SellingPrice || product.Price || 0);
    const discountRate = type === 'reseller' && reseller
      ? (Number(reseller.DiscountRate) || 0) / 100
      : 0;
    return { price: basePrice * (1 - discountRate), basePrice, discountRate };
  }, []);

  // Re-price an existing cart in place so changing customer type/reseller keeps the items and quantities.
  const repriceCart = useCallback((type, reseller, items) => items.map(item => {
    if (item.isTesterKit) return item;
    const product = products.find(p => p.id === item.id);
    return product ? { ...item, ...priceForProduct(product, type, reseller) } : item;
  }), [products, priceForProduct]);

  const loadOrderIntoCart = useCallback((order, { isReorder = false } = {}) => {
    const items = Array.isArray(order.items) ? order.items
      : (Array.isArray(order.order_items) ? order.order_items : (Array.isArray(order.Items) ? order.Items : []));
    const newCart = items.map((it, idx) => {
      const name = it.name || it.Name || it.perfumeName || it.ProductName || `Item ${idx + 1}`;
      const brand = it.brand || it.Brand || '';
      const quantity = Math.max(1, Number(it.quantity || it.Quantity || it.qty || 1));
      const price = Number(it.price || it.Price || it.SellingPrice || it.unit_price || it.UnitPrice || 0);
      const productId = it.productId || it.ProductId || it.product_id || it.id;
      const product = (productId && products.find(p => p.id === String(productId))) || products.find(p =>
        String(p.Name || '').trim().toLowerCase() === String(name).trim().toLowerCase());
      return {
        id: product ? product.id : `order-item-${idx}`,
        name,
        brand: brand || (product ? product.Brand : ''),
        price,
        quantity,
        maxStock: product ? (product.Stock || 0) : 9999,
      };
    });
    setCart(newCart);
    setActiveOrder({
      id: order.id,
      OrderNumber: order.OrderNumber || order.orderNumber || '',
      customerName: order.customerName || order.CustomerName || order.customer?.name || order.fullName || order.name || '',
      phone: order.phone || order.customerPhone || order.CustomerPhone || order.customer?.phone || '',
      email: order.email || order.customerEmail || order.CustomerEmail || order.customer?.email || '',
      address: order.customerAddress || order.CustomerAddress || order.customer?.address || [order.address, order.city, order.province, order.zipCode].filter(Boolean).join(', '),
      notes: order.notes || '',
      isReorder,
    });
    // Website reseller orders are flagged with isReseller/resellerEmail. Carry that
    // context into POS so the sale is not recorded as a retail sale.
    const orderIsReseller = order.isReseller === true
      || Boolean(order.resellerEmail)
      || String(order.customerType || order.CustomerType || '').toLowerCase() === 'reseller';
    const orderEmail = String(order.resellerEmail || order.email || order.customerEmail || order.CustomerEmail || '').trim().toLowerCase();
    const orderName = String(order.customerName || order.CustomerName || order.customer?.name || order.fullName || '').trim().toLowerCase();
    const matchedReseller = orderIsReseller
      ? resellers.find(r =>
          (orderEmail && String(r.Email || r.email || '').trim().toLowerCase() === orderEmail)
          || (orderName && String(r.Name || r.name || '').trim().toLowerCase() === orderName)) || null
      : null;

    setCustomerType(orderIsReseller ? 'reseller' : 'retail');
    setSelectedReseller(matchedReseller);
    setSelectedCustomer(null);
    setHasDraft(false);
    setDiscount(0);
    setShippingFee('');
  }, [products, resellers]);

  useEffect(() => {
    const orderId = posOrderId || reorderOrderId;
    const isReorder = !posOrderId && Boolean(reorderOrderId);
    if (!orderId || loading) { setOrderLoading(false); return; }
    let cancelled = false;
    setOrderLoading(true);
    (async () => {
      try {
        const order = await getOrder(orderId);
        if (cancelled) return;
        if (!order) {
          showToast('Order not found');
        } else if (!isReorder && (order.posHandled === true || order.fulfilled === true || ['cancelled', 'delivered', 'shipped'].includes(String(order.status || '').toLowerCase()))) {
          showToast('This order is no longer available for POS completion', 'error');
        } else {
          loadOrderIntoCart(order, { isReorder });
          showToast(isReorder
            ? `Order ${order.OrderNumber || order.id.slice(0, 8)} copied to POS for reorder`
            : `Order ${order.OrderNumber || order.id.slice(0, 8)} loaded`, 'success');
        }
      } catch (error) {
        console.error('Error loading order:', error);
        showToast('Failed to load order');
      } finally {
        if (!cancelled) {
          setSearchParams({}, { replace: true });
          setOrderLoading(false);
        }
      }
    })();
    return () => { cancelled = true; };
  }, [posOrderId, reorderOrderId, loading, getOrder, loadOrderIntoCart, setSearchParams]);

  const addToCart = (product) => {
    const existingItem = cart.find(item => item.id === product.id);
    if (existingItem) {
      if (existingItem.quantity >= (product.Stock || 0)) {
        showToast('Not enough stock available');
        return;
      }
      setCart(cart.map(item =>
        item.id === product.id ? { ...item, quantity: item.quantity + 1 } : item
      ));
    } else {
      setCart([...cart, {
        id: product.id, name: product.Name, brand: product.Brand,
        quantity: 1, maxStock: product.Stock || 0,
        ...priceForProduct(product, customerType, selectedReseller)
      }]);
    }
  };

  const removeFromCart = (productId) => setCart(cart.filter(item => item.id !== productId));

  const updateQuantity = (productId, newQuantity) => {
    const item = cart.find(i => i.id === productId);
    if (newQuantity > item.maxStock) { showToast('Not enough stock available'); return; }
    if (newQuantity <= 0) { removeFromCart(productId); return; }
    setCart(cart.map(item => item.id === productId ? { ...item, quantity: newQuantity } : item));
  };

  const kitInCart = cart.find(i => i.id === 'tester-kit');
  const testerKitProduct = products.find(p =>
    p.id === 'tester-kit' || /tester\s*kit/i.test(p.Name || '') || /tester\s*kit/i.test(p.SKU || ''));

  const openTesterKitDialog = () => {
    setTesterKitPcs(kitInCart?.pcs ?? 100);
    setTesterKitPrice(kitInCart ? String(kitInCart.price) : '');
    setTesterKitOpen(true);
  };

  const confirmTesterKit = () => {
    const pcs = Math.max(1, parseInt(testerKitPcs, 10) || 1);
    const price = parseFloat(testerKitPrice);
    if (isNaN(price) || price <= 0) { showToast('Enter a valid price'); return; }
    const line = { id: 'tester-kit', name: 'Tester Kit', pcs, price, quantity: 1, maxStock: 9999, isTesterKit: true };
    setCart(prev => prev.some(item => item.id === 'tester-kit')
      ? prev.map(item => item.id === 'tester-kit' ? { ...item, pcs, price } : item)
      : [...prev, line]);
    setTesterKitOpen(false);
  };

  const handleCheckout = async () => {
    if (cart.length === 0) { showToast('Cart is empty'); return; }
    if (customerType === 'reseller' && !selectedReseller) { showToast('Please select a reseller'); return; }
    if (!saleDate || isNaN(new Date(saleDate).getTime())) { showToast('Enter a valid sale date'); return; }
    setProcessing(true);
    try {
      const invoiceNumber = await nextInvoiceNumber(db);
      const saleData = {
        SaleDate: Timestamp.fromDate(new Date(saleDate)),
        InvoiceNumber: invoiceNumber,
        CustomerId: customerType === 'retail' ? (selectedCustomer?.id || null) : null,
        ResellerId: customerType === 'reseller' ? selectedReseller.id : null,
        Subtotal: subtotal, Discount: discountAmount, Total: total,
        ShippingFee: shippingFeeAmount,
        PaymentMethod: paymentMethod,
        Items: cart.map(item => item.isTesterKit
          ? { ProductId: 'tester-kit', ProductName: 'Tester Kit', Quantity: 1,
              UnitPrice: item.price, Subtotal: item.price, Pcs: item.pcs }
          : { ProductId: item.id, ProductName: item.name,
              Quantity: item.quantity, UnitPrice: item.price,
              Subtotal: item.price * item.quantity })
      };
      const stockDeltas = cart
        .filter(item => !item.isTesterKit && products.some(p => p.id === item.id))
        .map(item => ({ productId: item.id, delta: -item.quantity }));
      const saleId = await addSale(saleData, { stockDeltas });
      const orderForSale = activeOrder;
      const customerInfo = orderForSale
        ? { Name: orderForSale.customerName || 'Walk-in Customer', Phone: orderForSale.phone || '', Address: orderForSale.address || '', Notes: orderForSale.notes || '' }
        : customerType === 'retail'
          ? { Name: selectedCustomer?.Name || 'Walk-in Customer', Phone: selectedCustomer?.Phone || '', Address: selectedCustomer?.Address || '', Notes: selectedCustomer?.Notes || '' }
          : { Name: selectedReseller?.Name || '', Phone: selectedReseller?.Phone || '', Address: selectedReseller?.Address || '', Notes: selectedReseller?.Notes || '' };
      const invoiceRecord = {
        id: saleId,
        InvoiceNumber: invoiceNumber,
        SaleDate: saleData.SaleDate,
        CustomerType: customerType,
        CustomerName: customerInfo.Name,
        CustomerPhone: customerInfo.Phone,
        CustomerAddress: customerInfo.Address,
        CustomerNotes: customerInfo.Notes,
        Subtotal: subtotal,
        Discount: discountAmount,
        ShippingFee: shippingFeeAmount,
        Total: total,
        PaymentMethod: paymentMethod,
        Items: saleData.Items,
        orderId: orderForSale ? orderForSale.id : null,
        orderNumber: orderForSale ? (orderForSale.OrderNumber || null) : null
      };
      if (orderForSale) {
        if (!orderForSale.isReorder) {
          try {
            await updateOrder(orderForSale.id, {
              posHandled: true,
              posHandledAt: new Date().toISOString(),
              fulfilled: true,
            });
          } catch (error) {
            console.error('Error marking order handled:', error);
          }
        }
        setActiveOrder(null);
      }

      // F3.1: Loyalty points auto-earn
      if (customerType === 'retail' && selectedCustomer) {
        try {
          const earnRate = Number(settings.loyaltyEarnRate) || 1;
          const pointsEarned = Math.floor(total / earnRate);
          if (pointsEarned > 0) {
            const customerRef = doc(db, 'customers', selectedCustomer.id);
            const newTotal = (Number(selectedCustomer.LoyaltyPoints) || 0) + pointsEarned;
            await updateDoc(customerRef, { LoyaltyPoints: increment(pointsEarned) });
            const tiers = settings.loyaltyTiers || {};
            const vip = tiers.VIP ?? 200;
            const gold = tiers.Gold ?? 100;
            const silver = tiers.Silver ?? 50;
            let tierLabel = 'Member';
            if (newTotal >= vip) tierLabel = 'VIP';
            else if (newTotal >= gold) tierLabel = 'Gold';
            else if (newTotal >= silver) tierLabel = 'Silver';
            // Update tier in Firestore
            await updateDoc(customerRef, { LoyaltyTier: tierLabel });
            showToast(`Customer earned ${pointsEarned} points (${newTotal} total — ${tierLabel})`, 'success');
          }
        } catch (error) {
          console.error('Error updating loyalty points:', error);
        }
      }

      setSuccessSale(invoiceRecord);
      setCartMaximized(false);
      showToast('Sale completed!', 'success');
      setCart([]); setSelectedCustomer(null); setSelectedReseller(null);
      setDiscount(0); setShippingFee(''); setPaymentMethod('Cash'); setSaleDate(new Date().toISOString().split('T')[0]); setSearchTerm('');
      setHasDraft(false); localStorage.removeItem('pos-cart'); localStorage.removeItem('pos-customer-type');
    } catch (error) {
      console.error('Error completing sale:', error);
      showToast('Failed to complete sale');
    } finally { setProcessing(false); }
  };

  const downloadInvoice = async () => {
    if (!successSale) return;
    setDownloading(true);
    try {
      await generateInvoice(successSale, { orderId: successSale.orderId || undefined, orderNumber: successSale.orderNumber || undefined });
    }
    catch (error) { console.error('Error generating invoice:', error); showToast('Failed to generate invoice PDF'); }
    finally { setDownloading(false); }
  };

  const printReceipt = () => {
    if (!successSale) return;
    const receiptContent = `
      <html>
      <head>
        <title>SCNT Vault Receipt</title>
        <style>
          @media print {
            body { width: 72mm; margin: 0; padding: 0; font-family: Arial, Helvetica, sans-serif; font-size: 10pt; }
            .receipt { width: 72mm; padding: 0; }
            .center { text-align: center; }
            .bold { font-weight: bold; }
            .mono { font-family: 'Courier New', Courier, monospace; font-variant-numeric: tabular-nums; }
            .line { border-top: 1px dashed #000; margin: 8px 0; }
            .item { display: flex; justify-content: space-between; margin: 4px 0; }
            .total { font-weight: bold; font-size: 12pt; margin-top: 8px; }
          }
        </style>
      </head>
      <body>
        <div class="receipt">
          <div class="center bold">SCNT Vault</div>
          <div class="center mono">${escapeHtml(new Date().toLocaleString())}</div>
          <div class="center">Invoice #<span class="mono">${escapeHtml(successSale.InvoiceNumber || successSale.id)}</span></div>
          <div class="line"></div>
          <div class="item"><span>Customer:</span><span>${escapeHtml(successSale.CustomerName || 'Walk-in')}</span></div>
          <div class="item"><span>Payment:</span><span>${escapeHtml(successSale.PaymentMethod || 'Cash')}</span></div>
          <div class="line"></div>
          ${(successSale.Items || []).map(item => `
            <div class="item">
              <span>${escapeHtml(item.ProductName || 'Product')} x<span class="mono">${escapeHtml(String(item.Quantity))}</span></span>
              <span class="mono">₱${(item.Subtotal || 0).toLocaleString()}</span>
            </div>
          `).join('')}
          <div class="line"></div>
          <div class="item"><span>Subtotal:</span><span class="mono">₱${(successSale.Subtotal || 0).toLocaleString()}</span></div>
          ${successSale.Discount ? `<div class="item"><span>Discount:</span><span class="mono">-₱${successSale.Discount.toLocaleString()}</span></div>` : ''}
          ${successSale.ShippingFee ? `<div class="item"><span>Shipping:</span><span class="mono">₱${successSale.ShippingFee.toLocaleString()}</span></div>` : ''}
          <div class="item total"><span>TOTAL:</span><span class="mono">₱${(successSale.Total || 0).toLocaleString()}</span></div>
          <div class="line"></div>
          <div class="center">Thank you!</div>
          <div class="center">SCNT Vault</div>
        </div>
        <script>
          window.onload = function() { window.print(); }
        </script>
      </body>
      </html>
    `;
    const printWindow = window.open('', '_blank', 'width=400,height=600');
    printWindow.document.write(receiptContent);
    printWindow.document.close();
  };

  if (loading) return (
    <div style={{ display:'flex', justifyContent:'center', alignItems:'center', height:'60vh' }}>
      <div className="spinner" />
    </div>
  );

  return (
    <div style={{ fontVariantNumeric:'tabular-nums' }}>

      {/* Header */}
      <div style={{ display:'flex', justifyContent:'space-between', alignItems:'flex-start',
        gap:16, flexWrap:'wrap', marginBottom:24 }}>
        <div>
          <h1 style={{ fontSize:28, fontWeight:700, color:'var(--text-primary)', lineHeight:1.2 }}>
            Point of sale
          </h1>
          <p style={{ ...mutedStyle, fontSize:13, marginTop:6 }}>
            Build a sale, apply a discount and checkout.{' '}
            {filteredProducts.length} product{filteredProducts.length !== 1 ? 's' : ''} available
          </p>
          {orderLoading && (
            <div role="status" style={{ display:'flex', alignItems:'center', gap:8, marginTop:8,
              fontSize:13, color:'var(--text-muted)' }}>
              <span className="spinner" aria-hidden="true"
                style={{ width:14, height:14, borderWidth:2, flex:'none' }} />
              Loading order…
            </div>
          )}
        </div>
      </div>

      {/* Main layout */}
      <div className="pos-layout" style={{ display:'grid', gridTemplateColumns:'1fr 400px', gap:20, alignItems:'start' }}>

        {/* Products Panel */}
        <div style={{ background:'var(--bg-card)', borderRadius:'var(--radius-lg)',
          border:'1px solid var(--border)', padding:20,
          display:'flex', flexDirection:'column', overflow:'hidden',
          height:'calc(100vh - 160px)' }}>
          {/* Search */}
          <div style={{ background:'var(--bg-secondary)', borderRadius:'var(--radius-md)', padding:'10px 16px',
            display:'flex', alignItems:'center', gap:10, marginBottom:16, border:'1px solid var(--border)' }}>
            <FaSearch aria-hidden="true" style={{ color:'var(--text-muted)', fontSize:14 }} />
            <input ref={searchRef} value={searchTerm} onChange={e => { setSearchTerm(e.target.value); setSelectedIdx(0); }}
              placeholder="Search products... ( / )"
              style={{ flex:1, border:'none', outline:'none', fontSize:13, color:'var(--text-primary)', background:'transparent' }} />
            {searchTerm && (
              <button onClick={() => setSearchTerm('')} aria-label="Clear search"
                style={{ background:'none', border:'none', cursor:'pointer', color:'var(--text-muted)', padding:4, display:'flex' }}>
                <FaTimes aria-hidden="true" style={{ fontSize:14 }} />
              </button>
            )}
            <button onClick={() => setShowScanner(true)} aria-label="Scan barcode"
              style={{ background:'none', border:'none', cursor:'pointer', color:'var(--accent)', padding:4, display:'flex', alignItems:'center' }}
              title="Scan barcode">
              <FaBarcode aria-hidden="true" style={{ fontSize:16 }} />
            </button>
          </div>

          {/* Product grid */}
          <div style={{ flex:1, overflowY:'auto', display:'grid',
            gridTemplateColumns:'repeat(auto-fill, minmax(200px, 1fr))', gap:16,
            gridAutoRows:'minmax(260px, auto)' }}>
            {/* Tester Kit card — always visible, pinned at top */}
            <div onClick={openTesterKitDialog} role="button" tabIndex={0}
              onKeyDown={e => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); openTesterKitDialog(); } }}
              style={{ minHeight:260, borderRadius:'var(--radius-lg)', cursor:'pointer', position:'relative',
                background:'var(--bg-secondary)', border:'1px solid var(--border)',
                display:'flex', flexDirection:'column', alignItems:'center', justifyContent:'center',
                gap:10, padding:16, transition:'border-color var(--dur-fast) var(--ease)' }}
              onMouseEnter={e => { e.currentTarget.style.borderColor='var(--accent)'; }}
              onMouseLeave={e => { e.currentTarget.style.borderColor='var(--border)'; }}>
              {testerKitProduct?.ImagePath || testerKitProduct?.Image ? (
                <img src={productImage(testerKitProduct.ImagePath || testerKitProduct.Image)} alt="Tester Kit"
                  onError={onImageError} style={{ width:96, height:120, objectFit:'contain' }} />
              ) : (
                <FaFlask aria-hidden="true" style={{ fontSize:32, color:'var(--accent-ink, var(--accent-dark))' }} />
              )}
              <div style={{ fontSize:15, fontWeight:700, color:'var(--text-primary)', textAlign:'center' }}>Tester Kit</div>
              <div style={{ fontSize:12, color:'var(--text-muted)', textAlign:'center' }}>Package — set pcs &amp; price</div>
              {kitInCart && (
                <div style={{ position:'absolute', top:8, right:8, padding:'3px 10px',
                  borderRadius:'var(--radius-pill)', background:'var(--accent-dim)',
                  color:'var(--accent-ink, var(--accent-dark))', fontSize:11, fontWeight:700 }}>
                  {kitInCart.pcs} pcs
                </div>
              )}
            </div>
            {filteredProducts.length === 0 ? (
              <div style={{ textAlign:'center', padding:'40px 20px', color:'var(--text-muted)', gridColumn:'1/-1', fontSize:14 }}>
                {searchTerm ? 'No products match your search' : 'No products in stock'}
              </div>
            ) : filteredProducts.map((product, idx) => {
              const price = customerType === 'reseller'
                ? (product.ResellerPrice || product.SellingPrice || product.Price || 0)
                : (product.SellingPrice || product.Price || 0);
              const inCart = cart.find(i => i.id === product.id);
              const imgSrc = productImage(product.ImagePath || product.Image);
              return (
                <div key={product.id} onClick={() => addToCart(product)}
                  style={{ background:'var(--bg-card)', borderRadius:'var(--radius-lg)', overflow:'hidden', cursor:'pointer',
                    border:`1px solid ${inCart ? 'var(--accent)' : idx === selectedIdx ? 'var(--text-secondary)' : 'var(--border)'}`,
                    transition:'border-color var(--dur-fast) var(--ease)', position:'relative' }}
                  onMouseEnter={e => { e.currentTarget.style.borderColor='var(--accent)'; }}
                  onMouseLeave={e => { e.currentTarget.style.borderColor = inCart
                    ? 'var(--accent)' : idx === selectedIdx ? 'var(--text-secondary)' : 'var(--border)'; }}
                >
                  <div style={{ background:'var(--bg-secondary)', height:170, display:'flex', alignItems:'center', justifyContent:'center', padding:10 }}>
                    <img src={imgSrc} alt={product.Name}
                      style={{ maxHeight:'100%', maxWidth:'100%', objectFit:'contain' }}
                      onError={onImageError} />
                  </div>
                  <div style={{ padding:'12px 14px 14px' }}>
                    <div style={{ fontSize:14, fontWeight:700, color:'var(--text-primary)', lineHeight:1.3, marginBottom:2,
                      display:'-webkit-box', WebkitBoxOrient:'vertical', WebkitLineClamp:2, overflow:'hidden' }}>
                      {product.Name}
                    </div>
                    <div style={{ fontSize:12, color:'var(--text-muted)', marginBottom:6, lineHeight:1.35 }}>
                      {product.Brand}
                    </div>
                    <div style={{ display:'flex', justifyContent:'space-between', alignItems:'center', gap:8 }}>
                      <span style={{ fontSize:15, fontWeight:700, color:'var(--accent-ink, var(--accent-dark))' }}>
                        ₱{price.toLocaleString()}
                      </span>
                      <span style={{ fontSize:11, fontWeight:600, padding:'2px 8px', borderRadius:'var(--radius-pill)',
                        background:'var(--bg-secondary)', color: (product.Stock || 0) > 10 ? 'var(--text-muted)' : 'var(--danger)' }}>
                        {product.Stock || 0} left
                      </span>
                    </div>
                  </div>
                  {inCart && (
                    <div style={{ position:'absolute', top:8, right:8, width:22, height:22,
                      borderRadius:'50%', background:'var(--accent)', color:'var(--light)',
                      fontSize:11, fontWeight:700, display:'flex', alignItems:'center', justifyContent:'center' }}>
                      {inCart.quantity}
                    </div>
                  )}
                </div>
              );
            })}
          </div>
        </div>

        {/* Cart Panel */}
        <div style={{ background:'var(--bg-card)', borderRadius:'var(--radius-lg)',
          border:'1px solid var(--border)', padding:20,
          display:'flex', flexDirection:'column', overflow:'hidden',
          height:'calc(100vh - 160px)' }}>

          {/* Cart header */}
          <div style={{ display:'flex', justifyContent:'space-between', alignItems:'center', gap:8, marginBottom:16 }}>
            <div style={{ display:'flex', alignItems:'center', gap:8, fontWeight:700, fontSize:16, color:'var(--text-primary)' }}>
              <FaShoppingCart aria-hidden="true" style={{ color:'var(--accent)', fontSize:16 }} /> Cart
              {cart.length > 0 && (
                <span style={{ fontSize:12, fontWeight:400, color:'var(--text-muted)' }}>
                  {cart.reduce((s, i) => s + i.quantity, 0)} items
                </span>
              )}
              {hasDraft && cart.length > 0 && (
                <span style={{ fontSize:11, padding:'2px 8px', borderRadius:'var(--radius-pill)',
                  background:'var(--warning-bg)', color:'var(--warning)', fontWeight:700 }}>
                  Draft
                </span>
              )}
            </div>
            <div style={{ display:'flex', gap:12 }}>
              {cart.length > 0 && (
                <button onClick={() => setCartMaximized(true)} aria-label="Maximize cart" title="Maximize cart"
                  style={{ padding:'4px 6px', background:'none', color:'var(--accent)', border:'none',
                    borderRadius:'var(--radius-sm)', fontSize:12, fontWeight:600, cursor:'pointer',
                    display:'flex', alignItems:'center', gap:6 }}>
                  <FaExpand aria-hidden="true" style={{ fontSize:12 }} /> Maximize
                </button>
              )}
              {cart.length > 0 && (
                <button onClick={() => { setCart([]); setHasDraft(false); localStorage.removeItem('pos-cart'); localStorage.removeItem('pos-customer-type'); showToast('Draft cleared', 'info'); }}
                  style={{ padding:'4px 6px', background:'none', color:'var(--warning)', border:'none',
                    borderRadius:'var(--radius-sm)', fontSize:12, fontWeight:600, cursor:'pointer',
                    display:'flex', alignItems:'center', gap:6 }}>
                  <FaUndo aria-hidden="true" style={{ fontSize:12 }} /> Clear Draft
                </button>
              )}
              {cart.length > 0 && (
                <button onClick={() => setClearConfirm(true)}
                  style={{ padding:'4px 6px', background:'none', color:'var(--text-muted)', border:'none',
                    borderRadius:'var(--radius-sm)', fontSize:12, fontWeight:600, cursor:'pointer' }}>
                  Clear
                </button>
              )}
            </div>
          </div>

          {/* Customer type */}
          <div style={{ marginBottom:12 }}>
            <label style={lbl}>Customer Type</label>
            <select value={customerType}
              onChange={e => {
                const nextType = e.target.value;
                setCustomerType(nextType);
                setCart(prev => repriceCart(nextType, nextType === 'reseller' ? selectedReseller : null, prev));
              }}
              style={inp}>
              <option value="retail">Retail Customer</option>
              <option value="reseller">Reseller / Wholesale</option>
            </select>
          </div>

          {/* Customer / Reseller select */}
          {customerType === 'retail' ? (
            <div style={{ marginBottom:12 }}>
              <label style={lbl}>Customer (Optional)</label>
              <select value={selectedCustomer?.id || ''}
                onChange={e => setSelectedCustomer(customers.find(c => c.id === e.target.value) || null)}
                style={inp}>
                <option value="">Walk-in Customer</option>
                {customers.map(c => <option key={c.id} value={c.id}>{c.Name}</option>)}
              </select>
            </div>
          ) : (
            <div style={{ marginBottom:12 }}>
              <label style={lbl}>Reseller <span style={{ color:'var(--danger)' }}>*</span></label>
              <select value={selectedReseller?.id || ''}
                onChange={e => {
                  const newReseller = resellers.find(r => r.id === e.target.value) || null;
                  setSelectedReseller(newReseller);
                  setCart(prev => repriceCart('reseller', newReseller, prev));
                }}
                style={inp}>
                <option value="">Select Reseller</option>
                {resellers.filter(r => r.IsActive !== false).map(r => <option key={r.id} value={r.id}>{r.Name}</option>)}
              </select>
            </div>
          )}

          {activeOrder && (
            <div style={{ background:'var(--accent-dim)', borderRadius:'var(--radius-md)',
              padding:'12px 14px', marginBottom:12, fontSize:12,
              color:'var(--accent-ink, var(--accent-dark))' }}>
              <div style={{ fontWeight:700, marginBottom:4 }}>
                Order {activeOrder.OrderNumber || activeOrder.id.slice(0, 8)} loaded
              </div>
              <div style={{ color:'var(--text-secondary)', lineHeight:1.5, overflowWrap:'anywhere' }}>
                {activeOrder.customerName}{activeOrder.phone ? ` — ${activeOrder.phone}` : ''}
              </div>
            </div>
          )}

          {/* Cart items */}
          <div style={{ flex:1, overflowY:'auto', margin:'8px 0' }}>
            {cart.length === 0 ? (
              <div style={{ textAlign:'center', padding:'40px 20px', color:'var(--text-muted)', fontSize:14 }}>
                Cart is empty
              </div>
            ) : cart.map(item => (
              <div key={item.id} style={{ background:'var(--bg-secondary)', borderRadius:'var(--radius-md)', padding:'12px 14px', marginBottom:8,
                border:'1px solid var(--line-soft)' }}>
                <div style={{ display:'flex', justifyContent:'space-between', alignItems:'flex-start', gap:8, marginBottom:8 }}>
                  <div style={{ minWidth:0, flex:1 }}>
                    <div style={{ fontSize:13, fontWeight:700, color:'var(--text-primary)', marginBottom:2, lineHeight:1.35,
                      display:'-webkit-box', WebkitBoxOrient:'vertical', WebkitLineClamp:2, overflow:'hidden' }}>{item.name}</div>
                    {item.isTesterKit
                      ? <div style={{ fontSize:11, fontWeight:700, color:'var(--accent)' }}>Package</div>
                      : <div style={{ fontSize:11, color:'var(--text-muted)' }}>{item.brand}</div>}
                  </div>
                  <button onClick={() => removeFromCart(item.id)} aria-label={`Remove ${item.name}`}
                    style={{ background:'none', border:'none', cursor:'pointer', color:'var(--text-muted)', padding:4, flexShrink:0 }}
                    onMouseEnter={e => e.currentTarget.style.color='var(--danger)'}
                    onMouseLeave={e => e.currentTarget.style.color='var(--text-muted)'}>
                    <FaTrash aria-hidden="true" style={{ fontSize:12 }} />
                  </button>
                </div>
                <div style={{ display:'flex', justifyContent:'space-between', alignItems:'center' }}>
                  {item.isTesterKit ? (
                    <div style={{ display:'flex', alignItems:'center', gap:6 }}>
                      <span style={{ fontSize:11, fontWeight:700, padding:'4px 12px', borderRadius:'var(--radius-pill)',
                        background:'var(--accent-dim)', color:'var(--accent-ink, var(--accent-dark))' }}>
                        {item.pcs} pcs
                      </span>
                    </div>
                  ) : (
                  <div style={{ display:'flex', alignItems:'center', gap:6 }}>
                    <button onClick={() => updateQuantity(item.id, item.quantity - 1)} aria-label={`Decrease quantity of ${item.name}`}
                      style={{ width:28, height:28, border:'1px solid var(--border)', background:'var(--bg-card)',
                        borderRadius:'var(--radius-sm)', cursor:'pointer', color:'var(--text-primary)',
                        display:'flex', alignItems:'center', justifyContent:'center' }}>
                      <FaMinus aria-hidden="true" style={{ fontSize:12 }} />
                    </button>
                    <input type="number" value={item.quantity} min={1} max={item.maxStock}
                      aria-label={`Quantity of ${item.name}`}
                      onChange={e => updateQuantity(item.id, parseInt(e.target.value) || 1)}
                      style={{ width:44, textAlign:'center', padding:4, border:'1px solid var(--border)',
                        borderRadius:'var(--radius-sm)', fontSize:13, fontWeight:700, outline:'none',
                        background:'var(--bg-input)', color:'var(--text-primary)' }} />
                    <button onClick={() => updateQuantity(item.id, item.quantity + 1)} aria-label={`Increase quantity of ${item.name}`}
                      style={{ width:28, height:28, border:'1px solid var(--border)', background:'var(--bg-card)',
                        borderRadius:'var(--radius-sm)', cursor:'pointer', color:'var(--text-primary)',
                        display:'flex', alignItems:'center', justifyContent:'center' }}>
                      <FaPlus aria-hidden="true" style={{ fontSize:12 }} />
                    </button>
                  </div>
                  )}
                  <span style={{ fontSize:14, fontWeight:800, color:'var(--text-primary)' }}>
                    ₱{(item.price * item.quantity).toLocaleString()}
                  </span>
                </div>
              </div>
            ))}
          </div>

          {/* Payment details */}
          {cart.length > 0 && (
            <div style={{ marginTop:16, display:'flex', flexDirection:'column', gap:12 }}>
              <div style={{ display:'grid', gridTemplateColumns:'1fr 1fr', gap:10 }}>
                <div>
                  <label style={lbl}>Discount (%)</label>
                  <input type="number" min={0} max={100} value={discount}
                    onChange={e => setDiscount(Math.min(100, Math.max(0, parseFloat(e.target.value) || 0)))}
                    style={inp} />
                </div>
                <div>
                  <label style={lbl}>Payment</label>
                  <select value={paymentMethod} onChange={e => setPaymentMethod(e.target.value)} style={inp}>
                    {settings.paymentMethods.map(m => <option key={m}>{m}</option>)}
                  </select>
                </div>
              </div>
              <div>
                <label style={lbl}>Shipping Fee (₱)</label>
                <input type="number" min={0} step="0.01" value={shippingFee} placeholder="0"
                  onChange={e => setShippingFee(e.target.value)}
                  style={inp} />
              </div>
              <div>
                <label style={lbl}>Sale Date</label>
                <input type="date" value={saleDate} onChange={e => setSaleDate(e.target.value)} style={inp} />
              </div>

              {/* Totals */}
              <div style={{ display:'flex', flexDirection:'column', gap:6, marginTop:4 }}>
                <div style={{ display:'flex', justifyContent:'space-between', gap:8, fontSize:13, color:'var(--text-muted)' }}>
                  <span>Subtotal</span><span style={{ fontWeight:600 }}>₱{subtotal.toLocaleString()}</span>
                </div>
                {customerType === 'reseller' && selectedReseller && Number(selectedReseller.DiscountRate) > 0
                  && cart.some(item => !item.isTesterKit && item.discountRate) && (
                  <div style={{ display:'flex', justifyContent:'space-between', gap:8, fontSize:13,
                    color:'var(--accent-ink, var(--accent-dark))' }}>
                    <span>Reseller discount: -{selectedReseller.DiscountRate}%</span>
                    <span style={{ fontWeight:600 }}>
                      -₱{cart.reduce((s, item) => {
                        if (item.isTesterKit || !item.discountRate) return s;
                        return s + (item.basePrice * item.discountRate * item.quantity);
                      }, 0).toLocaleString()}
                    </span>
                  </div>
                )}
                <div style={{ display:'flex', justifyContent:'space-between', gap:8, fontSize:13, color:'var(--danger)' }}>
                  <span>Discount ({discount}%)</span><span style={{ fontWeight:600 }}>-₱{discountAmount.toLocaleString()}</span>
                </div>
                {shippingFeeAmount > 0 && (
                  <div style={{ display:'flex', justifyContent:'space-between', gap:8, fontSize:13, color:'var(--text-muted)' }}>
                    <span>Shipping Fee</span><span style={{ fontWeight:600 }}>₱{shippingFeeAmount.toLocaleString()}</span>
                  </div>
                )}
                <div style={{ display:'flex', justifyContent:'space-between', gap:8, fontSize:20, fontWeight:700,
                  color:'var(--text-primary)', marginTop:6 }}>
                  <span>Total</span><span style={{ color:'var(--accent-ink, var(--accent-dark))' }}>₱{total.toLocaleString()}</span>
                </div>
              </div>

              {/* Checkout button — the single strongest action on this page */}
              <button ref={checkoutRef} onClick={handleCheckout} disabled={processing}
                style={{ width:'100%', padding:'12px 0', marginTop:12,
                  background: processing ? 'var(--border)' : 'var(--accent)',
                  color: processing ? 'var(--text-muted)' : 'var(--light)',
                  border:'none', borderRadius:'var(--radius-md)', fontSize:14, fontWeight:700,
                  cursor: processing ? 'not-allowed' : 'pointer',
                  display:'flex', alignItems:'center', justifyContent:'center', gap:8 }}>
                {processing ? 'Processing...' : <><FaCheck aria-hidden="true" style={{ fontSize:14 }} /> Complete Sale</>}
              </button>
            </div>
          )}
        </div>
      </div>

      <ConfirmDialog isOpen={clearConfirm} onClose={() => setClearConfirm(false)}
        onConfirm={() => { setCart([]); setActiveOrder(null); setClearConfirm(false); setHasDraft(false); localStorage.removeItem('pos-cart'); localStorage.removeItem('pos-customer-type'); }}
        title="Clear Cart?" message="Remove all items from the cart?" confirmLabel="Clear Cart" />

      <BarcodeScanner
        isOpen={showScanner}
        onClose={() => setShowScanner(false)}
        onScan={handleBarcodeScan}
      />

      <Modal isOpen={testerKitOpen} onClose={() => setTesterKitOpen(false)} title="Configure Tester Kit"
        icon={<FaFlask aria-hidden="true" style={{ fontSize: 16 }} />} maxWidth={400}>
        <Modal.Body>
          <p style={{ fontSize:13, color:'var(--text-muted)', margin:'0 0 16px', lineHeight:1.5 }}>
            Set the piece count and fixed price for the tester package. Price is the flat line total — pcs is display only.
          </p>
          <label style={lbl}>Pcs</label>
          <input type="number" min={1} value={testerKitPcs}
            onChange={e => setTesterKitPcs(e.target.value)}
            style={{ ...inp, marginBottom:14 }} />
          <label style={lbl}>Price (₱)</label>
          <input type="number" min={0} step="0.01" value={testerKitPrice} placeholder="0"
            onChange={e => setTesterKitPrice(e.target.value)} style={inp} />
        </Modal.Body>
        <Modal.Footer>
          <CancelButton onClick={() => setTesterKitOpen(false)} />
          <PrimaryButton onClick={confirmTesterKit}>Confirm</PrimaryButton>
        </Modal.Footer>
      </Modal>

      {/* Maximized cart — wide view with full product details and quantities */}
      <Modal isOpen={cartMaximized} onClose={() => setCartMaximized(false)}
        title={`Cart — ${cart.reduce((s, i) => s + i.quantity, 0)} item${cart.reduce((s, i) => s + i.quantity, 0) === 1 ? '' : 's'}`}
        icon={<FaShoppingCart aria-hidden="true" style={{ fontSize:16 }} />} maxWidth={960}>
        <div style={{ padding:'16px 20px' }}>
          {(customerType === 'reseller' || selectedCustomer || activeOrder) && (
            <div style={{ display:'flex', flexWrap:'wrap', gap:8, marginBottom:14, fontSize:12 }}>
              <span style={{ padding:'4px 10px', borderRadius:'var(--radius-pill)', background:'var(--bg-secondary)', color:'var(--text-secondary)', fontWeight:600 }}>
                {customerType === 'reseller' ? 'Reseller' : 'Retail'}
              </span>
              {selectedCustomer && (
                <span style={{ padding:'4px 10px', borderRadius:'var(--radius-pill)', background:'var(--bg-secondary)', color:'var(--text-secondary)' }}>
                  {selectedCustomer.Name}
                </span>
              )}
              {selectedReseller && (
                <span style={{ padding:'4px 10px', borderRadius:'var(--radius-pill)', background:'var(--bg-secondary)', color:'var(--text-secondary)' }}>
                  {selectedReseller.Name}
                </span>
              )}
              {activeOrder && (
                <span style={{ padding:'4px 10px', borderRadius:'var(--radius-pill)', background:'var(--accent-dim)', color:'var(--accent-ink, var(--accent-dark))', fontWeight:600 }}>
                  Order {activeOrder.OrderNumber || activeOrder.id.slice(0, 8)}
                </span>
              )}
            </div>
          )}

          {cart.length === 0 ? (
            <div style={{ textAlign:'center', padding:'48px 20px', color:'var(--text-muted)', fontSize:14 }}>
              Cart is empty
            </div>
          ) : (
            <div style={{ overflowX:'auto' }}>
            <table className="data-table" style={{ width:'100%' }}>
              <thead>
                <tr>
                  <th>Product</th>
                  <th style={numStyle}>Unit Price</th>
                  <th style={{ ...numStyle, minWidth:130 }}>Qty</th>
                  <th style={numStyle}>Subtotal</th>
                  <th aria-label="Remove" />
                </tr>
              </thead>
              <tbody>
                {cart.map(item => {
                  const prod = products.find(p => p.id === item.id);
                  const rawImage = item.isTesterKit
                    ? (testerKitProduct?.ImagePath || testerKitProduct?.Image)
                    : (prod?.ImagePath || prod?.Image);
                  return (
                    <tr key={item.id}>
                      <td style={{ minWidth:220 }}>
                        <div style={{ display:'flex', alignItems:'center', gap:12 }}>
                          <div style={{ width:52, height:60, flexShrink:0, borderRadius:8, padding:4,
                            background:'var(--bg-secondary)', display:'flex', alignItems:'center', justifyContent:'center' }}>
                            {rawImage ? (
                              <img src={productImage(rawImage)} alt="" onError={onImageError}
                                style={{ maxWidth:'100%', maxHeight:'100%', objectFit:'contain' }} />
                            ) : (
                              <FaFlask aria-hidden="true" style={{ fontSize:18, color:'var(--accent)' }} />
                            )}
                          </div>
                          <div style={{ minWidth:0 }}>
                            <div style={{ fontSize:14, fontWeight:700, color:'var(--text-primary)', lineHeight:1.4, overflowWrap:'anywhere' }}>
                              {item.name}
                            </div>
                            <div style={{ fontSize:12, color:'var(--text-muted)', marginTop:2 }}>
                              {item.isTesterKit ? `Package — ${item.pcs} pcs` : (item.brand || prod?.Brand || '—')}
                            </div>
                          </div>
                        </div>
                      </td>
                      <td style={{ ...numStyle, fontWeight:600, whiteSpace:'nowrap' }}>₱{item.price.toLocaleString()}</td>
                      <td>
                        {item.isTesterKit ? (
                          <div style={{ ...numStyle, fontWeight:600 }}>1</div>
                        ) : (
                          <div style={{ display:'flex', alignItems:'center', justifyContent:'flex-end', gap:6 }}>
                            <button onClick={() => updateQuantity(item.id, item.quantity - 1)}
                              aria-label={`Decrease quantity of ${item.name}`}
                              style={{ width:28, height:28, border:'1px solid var(--border)', background:'var(--bg-card)',
                                borderRadius:'var(--radius-sm)', cursor:'pointer', color:'var(--text-primary)',
                                display:'flex', alignItems:'center', justifyContent:'center' }}>
                              <FaMinus aria-hidden="true" style={{ fontSize:12 }} />
                            </button>
                            <input type="number" value={item.quantity} min={1} max={item.maxStock}
                              aria-label={`Quantity of ${item.name}`}
                              onChange={e => updateQuantity(item.id, parseInt(e.target.value, 10) || 1)}
                              style={{ width:48, textAlign:'center', padding:4, border:'1px solid var(--border)',
                                borderRadius:'var(--radius-sm)', fontSize:13, fontWeight:700, outline:'none',
                                background:'var(--bg-input)', color:'var(--text-primary)' }} />
                            <button onClick={() => updateQuantity(item.id, item.quantity + 1)}
                              aria-label={`Increase quantity of ${item.name}`}
                              style={{ width:28, height:28, border:'1px solid var(--border)', background:'var(--bg-card)',
                                borderRadius:'var(--radius-sm)', cursor:'pointer', color:'var(--text-primary)',
                                display:'flex', alignItems:'center', justifyContent:'center' }}>
                              <FaPlus aria-hidden="true" style={{ fontSize:12 }} />
                            </button>
                          </div>
                        )}
                      </td>
                      <td style={{ ...numStyle, fontWeight:700, whiteSpace:'nowrap' }}>₱{(item.price * item.quantity).toLocaleString()}</td>
                      <td style={{ textAlign:'right' }}>
                        <button onClick={() => removeFromCart(item.id)} aria-label={`Remove ${item.name}`} title="Remove"
                          style={{ background:'none', border:'none', cursor:'pointer', color:'var(--text-muted)', padding:6 }}>
                          <FaTrash aria-hidden="true" style={{ fontSize:14 }} />
                        </button>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
            </div>
          )}
        </div>

        {cart.length > 0 && (
          <div style={{ padding:'16px 20px', borderTop:'1px solid var(--line-soft)', background:'var(--bg-secondary)' }}>
            <div style={{ display:'flex', flexDirection:'column', gap:6, maxWidth:360, marginLeft:'auto' }}>
              <div style={{ display:'flex', justifyContent:'space-between', gap:8, fontSize:13, color:'var(--text-muted)' }}>
                <span>Subtotal</span><span style={{ fontWeight:600 }}>₱{subtotal.toLocaleString()}</span>
              </div>
              {customerType === 'reseller' && selectedReseller && Number(selectedReseller.DiscountRate) > 0
                && cart.some(item => !item.isTesterKit && item.discountRate) && (
                <div style={{ display:'flex', justifyContent:'space-between', gap:8, fontSize:13,
                  color:'var(--accent-ink, var(--accent-dark))' }}>
                  <span>Reseller discount: -{selectedReseller.DiscountRate}%</span>
                  <span style={{ fontWeight:600 }}>
                    -₱{cart.reduce((s, item) => {
                      if (item.isTesterKit || !item.discountRate) return s;
                      return s + (item.basePrice * item.discountRate * item.quantity);
                    }, 0).toLocaleString()}
                  </span>
                </div>
              )}
              <div style={{ display:'flex', justifyContent:'space-between', gap:8, fontSize:13, color:'var(--danger)' }}>
                <span>Discount ({discount}%)</span><span style={{ fontWeight:600 }}>-₱{discountAmount.toLocaleString()}</span>
              </div>
              {shippingFeeAmount > 0 && (
                <div style={{ display:'flex', justifyContent:'space-between', gap:8, fontSize:13, color:'var(--text-muted)' }}>
                  <span>Shipping Fee</span><span style={{ fontWeight:600 }}>₱{shippingFeeAmount.toLocaleString()}</span>
                </div>
              )}
              <div style={{ display:'flex', justifyContent:'space-between', gap:8, fontSize:20, fontWeight:700,
                color:'var(--text-primary)', marginTop:6 }}>
                <span>Total</span><span style={{ color:'var(--accent-ink, var(--accent-dark))' }}>₱{total.toLocaleString()}</span>
              </div>
              <button onClick={handleCheckout} disabled={processing}
                style={{ width:'100%', padding:'11px 0', marginTop:10,
                  background: processing ? 'var(--border)' : 'var(--accent)',
                  color: processing ? 'var(--text-muted)' : 'var(--light)',
                  border:'none', borderRadius:'var(--radius-md)', fontSize:14, fontWeight:700,
                  cursor: processing ? 'not-allowed' : 'pointer',
                  display:'flex', alignItems:'center', justifyContent:'center', gap:8 }}>
                {processing ? 'Processing...' : <><FaCheck aria-hidden="true" style={{ fontSize:14 }} /> Complete Sale</>}
              </button>
            </div>
          </div>
        )}
      </Modal>

      <Modal isOpen={!!successSale} onClose={() => setSuccessSale(null)} title="Sale Completed"
        icon={<FaCheckCircle aria-hidden="true" style={{ fontSize: 16 }} />} maxWidth={420}>
        <div style={{ padding: 28, textAlign: 'center' }}>
          <div style={{ width: 56, height: 56, borderRadius: '50%', background: 'var(--success-bg)',
            display: 'flex', alignItems: 'center', justifyContent: 'center', margin: '0 auto 16px' }}>
            <FaCheck aria-hidden="true" style={{ fontSize: 24, color: 'var(--success)' }} />
          </div>
          <div style={{ fontSize: 16, fontWeight: 700, color: 'var(--text-primary)', marginBottom: 6 }}>Sale Completed!</div>
          <div style={{ fontSize: 13, color: 'var(--text-muted)', marginBottom: 24, lineHeight: 1.5 }}>
            Invoice #<span style={monoStyle}>{successSale?.InvoiceNumber || successSale?.id}</span> is ready. Download the PDF invoice below.
          </div>
          <div style={{ display: 'flex', gap: 16, justifyContent: 'center', alignItems: 'center', flexWrap: 'wrap' }}>
            <button onClick={downloadInvoice} disabled={downloading}
              style={{ padding: '9px 20px', background: downloading ? 'var(--border)' : 'var(--accent)',
                color: downloading ? 'var(--text-muted)' : 'var(--light)', border: 'none',
                borderRadius: 'var(--radius-sm)', fontSize: 13, fontWeight: 700,
                cursor: downloading ? 'not-allowed' : 'pointer',
                display: 'flex', alignItems: 'center', gap: 8 }}>
              <FaFilePdf aria-hidden="true" style={{ fontSize: 14 }} />
              {downloading ? 'Generating...' : 'Download Invoice (PDF)'}
            </button>
            <button onClick={printReceipt}
              style={{ padding: '9px 4px', background: 'none', border: 'none', color: 'var(--text-secondary)',
                fontSize: 13, fontWeight: 600, cursor: 'pointer',
                display: 'flex', alignItems: 'center', gap: 6 }}>
              <FaPrint aria-hidden="true" style={{ fontSize: 14 }} /> Print Receipt
            </button>
            <button onClick={() => setSuccessSale(null)}
              style={{ padding: '9px 4px', background: 'none', border: 'none', color: 'var(--text-muted)',
                fontSize: 13, fontWeight: 600, cursor: 'pointer' }}>
              Done
            </button>
          </div>
        </div>
      </Modal>
    </div>
  );
}

import React, { useState } from 'react';
import {
  ShoppingCart,
  PackagePlus,
  Receipt,
  Wallet,
  LogOut,
  ArrowRight,
  ArrowLeft,
  ChevronRight,
  Lock,
  User,
  Activity,
  Award
} from 'lucide-react';
import { Business, Product, TeamMember, Transaction, CartItem } from '../types';

interface EmployeeDashboardProps {
  currentUser: TeamMember;
  businesses: Business[];
  products: Product[];
  transactions: Transaction[];
  onAddTransaction: (tx: Partial<Transaction>) => void;
  onLogout: () => void;
  onShowToast: (msg: string, isError?: boolean) => void;
}

type Mode = 'menu' | 'sale' | 'restock' | 'expense' | 'cash_count';

export default function EmployeeDashboard({
  currentUser,
  businesses,
  products,
  transactions,
  onAddTransaction,
  onLogout,
  onShowToast,
}: EmployeeDashboardProps) {
  const [mode, setMode] = useState<Mode>('menu');

  // Active Branch derived
  const activeBranch = businesses.find((b) => b.id === currentUser.bizId);
  const isBranchLocked = currentUser.status === 'suspended' || !activeBranch || activeBranch.status === 'inactive';

  // --- Sub-modes States ---
  // 1. Record Sale State
  const [cart, setCart] = useState<{ [productId: string]: number }>({});
  
  // 2. Add Stock State
  const [selectedProdToRestock, setSelectedProdToRestock] = useState<Product | null>(null);
  const [restockQty, setRestockQty] = useState<number | ''>('');
  const [restockCost, setRestockCost] = useState<number | ''>('');

  // 3. Log Expense State
  const [expenseAmt, setExpenseAmt] = useState<number | ''>('');
  const [expenseCat, setExpenseCat] = useState('Fuel');

  // 4. Drawer reconciliation State
  const [cashActual, setCashActual] = useState<number | ''>('');

  const formatCurrency = (val: number) => {
    return 'KSh ' + (val || 0).toLocaleString('en-US');
  };

  const getBranchProducts = () => {
    return products.filter((p) => p.bizId === currentUser.bizId);
  };

  // Calculate drawer expected cash from transaction history
  const getExpectedDrawerCash = () => {
    if (!currentUser.bizId) return 0;
    
    // Sum everything since last drawer count
    let totalSales = 0;
    let totalExpenses = 0;

    // Filter branch transactions sorted by date
    const branchTxs = transactions
      .filter((t) => t.bizId === currentUser.bizId)
      .sort((a, b) => new Date(b.time).getTime() - new Date(a.time).getTime());

    // Find the latest cash_count
    const lastCountIdx = branchTxs.findIndex((t) => t.type === 'cash_count');
    const relevantTxs = lastCountIdx !== -1 ? branchTxs.slice(0, lastCountIdx) : branchTxs;

    relevantTxs.forEach((t) => {
      if (t.type === 'sale') totalSales += t.amount;
      if (t.type === 'expense') totalExpenses += t.amount;
    });

    return totalSales - totalExpenses;
  };

  // Recent activity logged globally by this cash register attendant today
  const getStaffRecentTxs = () => {
    return transactions
      .filter((t) => t.userId === currentUser.id && t.bizId === currentUser.bizId)
      .sort((a, b) => new Date(b.time).getTime() - new Date(a.time).getTime())
      .slice(0, 5);
  };

  // Handlers for Sale Cart Operations
  const handleCartChange = (prodId: string, change: number) => {
    const prod = products.find((p) => p.id === prodId);
    if (!prod) return;

    const currentQty = cart[prodId] || 0;
    let nextQty = currentQty + change;
    if (nextQty < 0) nextQty = 0;
    if (nextQty > prod.stock) {
      onShowToast(`Only ${prod.stock} items left in stock`, true);
      nextQty = prod.stock;
    }

    setCart({
      ...cart,
      [prodId]: nextQty,
    });
  };

  const salesCartTotal = () => {
    let sum = 0;
    Object.keys(cart).forEach((id) => {
      const p = products.find((prod) => prod.id === id);
      if (p) {
        sum += (cart[id] || 0) * p.price;
      }
    });
    return sum;
  };

  const handleSaleSubmit = () => {
    const activeProducts = getBranchProducts();
    const cartItems: CartItem[] = [];
    let itemsCount = 0;
    let saleAmt = 0;

    Object.keys(cart).forEach((id) => {
      const qty = cart[id] || 0;
      if (qty > 0) {
        const prod = activeProducts.find((p) => p.id === id);
        if (prod) {
          cartItems.push({
            id: prod.id,
            name: prod.name,
            qty,
            price: prod.price,
          });
          itemsCount += qty;
          saleAmt += qty * prod.price;
        }
      }
    });

    if (saleAmt <= 0) {
      onShowToast("Select at least 1 item to sell", true);
      return;
    }

    onAddTransaction({
      type: 'sale',
      amount: saleAmt,
      bizId: currentUser.bizId,
      userId: currentUser.id,
      items: itemsCount,
      cart: cartItems,
    });

    onShowToast(`Sale saved: ${formatCurrency(saleAmt)}`);
    setCart({});
    setMode('menu');
  };

  // Add Stock Handler
  const handleRestockSubmit = () => {
    if (!selectedProdToRestock) return;
    if (restockQty === '' || Number(restockQty) <= 0 || restockCost === '' || Number(restockCost) < 0) {
      onShowToast('Enter stock amount and total cost', true);
      return;
    }

    onAddTransaction({
      type: 'expense',
      amount: Number(restockCost),
      bizId: currentUser.bizId,
      userId: currentUser.id,
      category: 'Stock',
      details: `Added ${restockQty}x ${selectedProdToRestock.name}`,
    });

    // Update local product stock directly on product list (handled in parent, we notify transaction)
    onShowToast(`Stock added: ${restockQty}x ${selectedProdToRestock.name}`);
    setMode('menu');
    setSelectedProdToRestock(null);
  };

  // Log Expense Handler
  const handleExpenseSubmit = () => {
    if (expenseAmt === '' || Number(expenseAmt) <= 0) {
      onShowToast('Enter spending amount', true);
      return;
    }

    onAddTransaction({
      type: 'expense',
      amount: Number(expenseAmt),
      bizId: currentUser.bizId,
      userId: currentUser.id,
      category: expenseCat,
      details: `Recorded operational cost: ${expenseCat}`,
    });

    onShowToast(`Saved expense of ${formatCurrency(Number(expenseAmt))}`);
    setMode('menu');
    setExpenseAmt('');
  };

  // Drawer Reconciliation Handler
  const handleReconcileSubmit = () => {
    if (cashActual === '' || Number(cashActual) < 0) {
      onShowToast('Enter cash amount in drawer', true);
      return;
    }

    const countedVal = Number(cashActual);
    const predictedVal = getExpectedDrawerCash();

    // Trigger reconciliation transaction to record expected reset
    onAddTransaction({
      type: 'cash_count',
      amount: countedVal,
      bizId: currentUser.bizId,
      userId: currentUser.id,
      details: `Physical register drawer audit completed.`,
    });

    onShowToast('Cash audit saved.', false);
    setMode('menu');
    setCashActual('');
  };

  // --- RENDERING ROUTER ---

  // LOCKED SCENARIO
  if (isBranchLocked) {
    return (
      <div className="min-h-screen bg-slate-50 flex flex-col justify-center items-center p-6">
        <div className="bg-white border border-slate-200 p-8 rounded-2xl max-w-sm w-full text-center shadow-xl shadow-slate-900/5 space-y-5 animate-slide-up">
          <div className="w-16 h-16 bg-rose-50 border border-rose-100 text-rose-500 rounded-2xl flex items-center justify-center mx-auto">
            <Lock className="w-8 h-8" />
          </div>
          <div className="space-y-1">
            <h3 className="font-bold text-slate-900 text-lg">Locked</h3>
            <p className="text-slate-550 text-xs leading-relaxed">
              Your shop or cashier account is locked. Please contact the administrator.
            </p>
          </div>
          <button
            onClick={onLogout}
            className="w-full bg-slate-900 text-white font-bold py-3 text-xs uppercase tracking-wider rounded-xl hover:bg-slate-850 cursor-pointer transition shadow-sm"
          >
            Go to Login
          </button>
        </div>
      </div>
    );
  }

  return (
    <div className="min-h-screen bg-slate-50 flex flex-col pb-24">
      {/* Header Profile Dashboard */}
      <div className="bg-white px-6 py-6 shadow-xs border-b border-slate-200/60 sticky top-0 z-30">
        <div className="max-w-2xl mx-auto flex items-center justify-between">
          <div className="min-w-0">
            <h2 className="text-xl md:text-2xl font-extrabold text-slate-950 truncate leading-tight">
              {activeBranch.name}
            </h2>
            <div className="flex items-center gap-1.5 text-slate-500 text-xs mt-1.5 font-bold uppercase tracking-wider">
              <User className="w-4 h-4 text-slate-400" /> {currentUser.name} <span className="text-slate-300">•</span>{' '}
              {currentUser.role}
            </div>
          </div>
          <button
            onClick={onLogout}
            className="p-2 bg-slate-50 text-slate-500 hover:text-rose-600 hover:bg-rose-50 rounded-xl transition border border-slate-200/50 cursor-pointer shadow-xs"
          >
            <LogOut className="w-5 h-5" />
          </button>
        </div>
      </div>

      {/* Main interaction workspace */}
      <div className="px-4 py-6 flex-1 max-w-2xl mx-auto w-full space-y-6">
        {mode === 'menu' && (
          <>
            {/* Quick action grid buttons */}
            <div className="grid grid-cols-2 gap-4">
              <button
                onClick={() => setMode('sale')}
                className="bg-white p-5 rounded-2xl border border-slate-200 flex flex-col items-center justify-center gap-3 cursor-pointer hover:border-emerald-300 hover:shadow-lg hover:shadow-emerald-50/10 active:scale-98 transition group h-36"
              >
                <div className="w-12 h-12 bg-emerald-50 text-emerald-600 rounded-xl flex items-center justify-center group-hover:bg-emerald-100 transition border border-emerald-100/50">
                  <ShoppingCart className="w-6 h-6" />
                </div>
                <span className="font-extrabold text-slate-850 text-xs uppercase tracking-wider">
                  Sell
                </span>
              </button>

              <button
                onClick={() => setMode('restock')}
                className="bg-white p-5 rounded-2xl border border-slate-200 flex flex-col items-center justify-center gap-3 cursor-pointer hover:border-blue-300 hover:shadow-lg hover:shadow-blue-50/10 active:scale-98 transition group h-36"
              >
                <div className="w-12 h-12 bg-blue-50 text-blue-600 rounded-xl flex items-center justify-center group-hover:bg-blue-100 transition border border-blue-100/50">
                  <PackagePlus className="w-6 h-6" />
                </div>
                <span className="font-extrabold text-slate-850 text-xs uppercase tracking-wider">
                  Stock
                </span>
              </button>

              <button
                onClick={() => setMode('expense')}
                className="bg-white p-5 rounded-2xl border border-slate-200 flex flex-col items-center justify-center gap-3 cursor-pointer hover:border-rose-300 hover:shadow-lg hover:shadow-rose-50/10 active:scale-98 transition group h-36"
              >
                <div className="w-12 h-12 bg-rose-50 text-rose-600 rounded-xl flex items-center justify-center group-hover:bg-rose-100 transition border border-rose-100/50">
                  <Receipt className="w-6 h-6" />
                </div>
                <span className="font-extrabold text-slate-850 text-xs uppercase tracking-wider">
                  Expense
                </span>
              </button>

              <button
                onClick={() => setMode('cash_count')}
                className="bg-white p-5 rounded-2xl border border-slate-200 flex flex-col items-center justify-center gap-3 cursor-pointer hover:border-slate-400 hover:shadow-lg hover:shadow-slate-50/10 active:scale-98 transition group h-36"
              >
                <div className="w-12 h-12 bg-slate-50 text-slate-600 rounded-xl flex items-center justify-center group-hover:bg-slate-100 transition border border-slate-200/50">
                  <Wallet className="w-6 h-6" />
                </div>
                <span className="font-extrabold text-slate-850 text-xs uppercase tracking-wider">
                  Cash Audit
                </span>
              </button>
            </div>

            {/* Quick Stats Summary for attendant reassurance */}
            <div className="bg-slate-900 text-white rounded-2xl p-5 shadow-lg border border-slate-800 flex justify-between items-center relative overflow-hidden">
              <div className="space-y-1 z-10">
                <p className="text-[9px] font-bold text-slate-400 uppercase tracking-widest leading-none">
                  Expected Cash
                </p>
                <h3 className="text-xl font-black text-white">{formatCurrency(getExpectedDrawerCash())}</h3>
              </div>
              <div className="w-9 h-9 rounded-xl bg-white/10 flex items-center justify-center shrink-0 border border-white/5 z-10">
                <Wallet className="text-white w-4 h-4" />
              </div>
            </div>

            {/* Local Attendant History logs */}
            <div className="space-y-3">
              <h3 className="text-xs font-bold text-slate-400 uppercase tracking-widest flex items-center gap-1.5 border-b border-slate-200 pb-2">
                <Activity className="w-4 h-4 text-slate-450" /> Your Actions
              </h3>
              <div className="space-y-2">
                {getStaffRecentTxs().map((tx) => {
                  const isSale = tx.type === 'sale';
                  const isExpense = tx.type === 'expense';
                  return (
                     <div
                      key={tx.id}
                      className="bg-white p-4 border border-slate-200 rounded-xl shadow-xs flex justify-between items-center hover:bg-slate-50/50 transition"
                    >
                      <div>
                        <p className="text-xs font-bold text-slate-800 capitalize">
                          {isSale ? 'Sale' : isExpense ? `Expense: ${tx.category}` : 'Audit'}
                        </p>
                        <p className="text-[9px] text-slate-400 font-bold uppercase tracking-wider mt-1 pb-0.5">
                          {new Date(tx.time).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}
                        </p>
                      </div>
                      <span
                        className={`text-sm font-extrabold ${
                          isSale
                            ? 'text-emerald-600 animate-pulse'
                            : isExpense
                            ? 'text-rose-650'
                            : 'text-slate-800'
                        }`}
                      >
                        {isSale ? '+' : isExpense ? '-' : ''} {formatCurrency(tx.amount)}
                      </span>
                    </div>
                  );
                })}
                {getStaffRecentTxs().length === 0 && (
                  <p className="text-xs text-slate-400 italic text-center py-6">
                    No transactions generated during this login shift.
                  </p>
                )}
              </div>
            </div>
          </>
        )}

        {/* --- OPERATION VIEWPORTS --- */}

        {/* 1. SALES SHEETS WORKSPACE */}
        {mode === 'sale' && (
          <div className="space-y-4 animate-slide-up">
            <div className="flex justify-between items-center">
              <button
                onClick={() => setMode('menu')}
                className="flex items-center gap-1.5 text-xs font-bold text-slate-600 hover:text-slate-900 cursor-pointer"
              >
                <ArrowLeft className="w-4 h-4" /> Back
              </button>
              <span className="text-xs font-bold uppercase tracking-widest text-slate-400 bg-white border border-slate-200 px-3 py-1 rounded-full">
                New Sale
              </span>
            </div>

            {/* Product selection grid cards */}
            <div className="space-y-3">
              {getBranchProducts().map((p) => {
                const qty = cart[p.id] || 0;
                return (
                  <div
                    key={p.id}
                    className="bg-white border border-slate-200 rounded-2xl p-4 flex items-center justify-between shadow-xs hover:border-slate-350 transition"
                  >
                    <div className="min-w-0 pr-3">
                      <h4 className="font-bold text-slate-950 text-sm md:text-base leading-tight truncate">{p.name}</h4>
                      <div className="flex items-center gap-2 mt-1.5">
                        <span className="text-xs font-extrabold text-blue-600">
                          {formatCurrency(p.price)}
                        </span>
                        <span className="text-slate-300 text-[10px] select-none">•</span>
                        <span className="text-[10px] text-slate-450 uppercase font-bold tracking-wider">
                          Stock: {p.stock}
                        </span>
                      </div>
                    </div>

                    {/* Incremental Selector */}
                    <div className="flex items-center gap-3 bg-slate-50 p-1 rounded-xl border border-slate-200 shrink-0">
                      <button
                        onClick={() => handleCartChange(p.id, -1)}
                        className="w-8.5 h-8.5 bg-white text-slate-900 border border-slate-200 flex items-center justify-center text-md font-bold active:bg-slate-100 transition rounded-lg cursor-pointer"
                      >
                        -
                      </button>
                      <span className="w-5 text-center font-extrabold text-slate-900 text-sm">{qty}</span>
                      <button
                        onClick={() => handleCartChange(p.id, 1)}
                        className="w-8.5 h-8.5 bg-white text-slate-900 border border-slate-200 flex items-center justify-center text-md font-bold active:bg-slate-100 transition rounded-lg cursor-pointer"
                      >
                        +
                      </button>
                    </div>
                  </div>
                );
              })}
              {getBranchProducts().length === 0 && (
                <p className="text-center text-slate-400 italic py-10">No products configured for this branch.</p>
              )}
            </div>

            {/* Fixed footer summary panel */}
            <div className="bg-white border border-slate-200 p-4 rounded-2xl shadow-lg space-y-3">
              <div className="flex justify-between items-end">
                <span className="text-xs font-bold text-slate-400 uppercase tracking-widest">
                  Total
                </span>
                <span className="text-xl md:text-2xl font-black text-slate-950">
                  {formatCurrency(salesCartTotal())}
                </span>
              </div>
              <button
                onClick={handleSaleSubmit}
                className="w-full bg-slate-950 hover:bg-slate-905 text-white font-bold py-3 text-xs uppercase tracking-wider rounded-xl transition cursor-pointer text-center shadow-md"
              >
                Save Sale
              </button>
            </div>
          </div>
        )}

        {/* 2. REPLENISH CATALOG SELECTION */}
        {mode === 'restock' && (
          <div className="space-y-4 animate-slide-up">
            <div className="flex justify-between items-center">
              <button
                onClick={() => {
                  setMode('menu');
                  setSelectedProdToRestock(null);
                }}
                className="flex items-center gap-1.5 text-xs font-bold text-slate-600 hover:text-slate-900 cursor-pointer"
              >
                <ArrowLeft className="w-4 h-4" /> Back
              </button>
              <span className="text-xs font-bold uppercase tracking-widest text-slate-400 bg-white border border-slate-200 px-3 py-1 rounded-full">
                Add Stock
              </span>
            </div>

            {/* List products step */}
            {!selectedProdToRestock ? (
              <div className="space-y-2.5">
                <p className="text-xs text-slate-500 font-medium">Choose product:</p>
                {getBranchProducts().map((p) => {
                  return (
                    <div
                      key={p.id}
                      onClick={() => setSelectedProdToRestock(p)}
                      className="bg-white border border-slate-200 rounded-xl p-4 flex justify-between items-center cursor-pointer hover:border-blue-400 hover:bg-blue-50/5 transition shadow-xs"
                    >
                      <div>
                        <h4 className="font-bold text-slate-900 text-sm md:text-base leading-tight">{p.name}</h4>
                        <p className="text-[10px] text-slate-450 mt-1 uppercase font-bold tracking-wider">
                          Stock: {p.stock}
                        </p>
                      </div>
                      <span className="text-xs font-bold text-blue-600 flex items-center gap-1">
                        Stock <ChevronRight className="w-4 h-4" />
                      </span>
                    </div>
                  );
                })}
              </div>
            ) : (
              // Stock input step
              <div className="bg-white border border-slate-200 p-5 rounded-2xl shadow-xs space-y-4">
                <div className="flex justify-between items-center border-b border-slate-100 pb-2.5">
                  <h4 className="font-bold text-slate-900 text-sm">Stock: {selectedProdToRestock.name}</h4>
                  <button
                    onClick={() => setSelectedProdToRestock(null)}
                    className="text-xs font-bold text-blue-600 cursor-pointer"
                  >
                    Change Item
                  </button>
                </div>

                <div className="space-y-4">
                  <div>
                    <label className="block text-[10px] font-bold text-slate-400 uppercase tracking-widest mb-1.5">
                      Stock amount
                    </label>
                    <input
                      type="number"
                      required
                      min="1"
                      className="w-full border border-slate-200 p-3 text-lg font-bold text-slate-900 text-center rounded-xl bg-slate-50 focus:bg-white focus:border-slate-350 outline-none"
                      placeholder="e.g. 50"
                      value={restockQty}
                      onChange={(e) => setRestockQty(e.target.value === '' ? '' : Number(e.target.value))}
                    />
                  </div>

                  <div>
                    <label className="block text-[10px] font-bold text-slate-400 uppercase tracking-widest mb-1.5">
                      Total Cost (KSh)
                    </label>
                    <input
                      type="number"
                      required
                      min="0"
                      className="w-full border border-slate-200 p-3 text-lg font-bold text-slate-900 text-center rounded-xl bg-slate-50 focus:bg-white focus:border-slate-350 outline-none"
                      placeholder="e.g. 15000"
                      value={restockCost}
                      onChange={(e) => setRestockCost(e.target.value === '' ? '' : Number(e.target.value))}
                    />
                  </div>

                  <button
                    onClick={handleRestockSubmit}
                    className="w-full bg-slate-950 text-white font-bold py-3 text-xs uppercase tracking-wider rounded-xl hover:bg-slate-900 transition cursor-pointer shadow-md mt-2"
                  >
                    Save Stock
                  </button>
                </div>
              </div>
            )}
          </div>
        )}

        {/* 3. LOG OPERATIONAL OUTFLOW EXPENSE */}
        {mode === 'expense' && (
          <div className="space-y-4 animate-slide-up">
            <div className="flex justify-between items-center">
              <button
                onClick={() => setMode('menu')}
                className="flex items-center gap-1.5 text-xs font-bold text-slate-600 hover:text-slate-900 cursor-pointer"
              >
                <ArrowLeft className="w-4 h-4" /> Back
              </button>
              <span className="text-xs font-bold uppercase tracking-widest text-slate-400 bg-white border border-slate-200 px-3 py-1 rounded-full">
                Expense
              </span>
            </div>

            <div className="bg-white border border-slate-200 p-5 rounded-2xl shadow-xs space-y-6">
              <div>
                <label className="block text-[10px] font-bold text-slate-400 uppercase tracking-widest mb-1.5 text-center">
                  Amount spent
                </label>
                <div className="relative max-w-xs mx-auto">
                  <span className="absolute left-4 top-1/2 -translate-y-1/2 text-slate-450 font-bold text-base">
                    KSh
                  </span>
                  <input
                    type="number"
                    required
                    min="1"
                    placeholder="0"
                    className="w-full border border-slate-200 text-slate-950 text-2xl font-black focus:border-slate-900 outline-none pl-14 p-3.5 rounded-xl shadow-xs text-center"
                    value={expenseAmt}
                    onChange={(e) => setExpenseAmt(e.target.value === '' ? '' : Number(e.target.value))}
                  />
                </div>
              </div>

              <div>
                <label className="block text-[10px] font-bold text-slate-400 uppercase tracking-widest mb-3">
                  Category
                </label>
                <div className="grid grid-cols-2 gap-3 pb-2">
                  {['Fuel', 'Transport', 'Utilities', 'Maintenance', 'Rent', 'Other'].map((c) => {
                    const isSelected = expenseCat === c;
                    return (
                      <button
                        key={c}
                        type="button"
                        onClick={() => setExpenseCat(c)}
                        className={`p-3 rounded-xl border font-bold text-xs uppercase tracking-wider cursor-pointer shadow-xs transition ${
                          isSelected
                            ? 'bg-slate-950 border-slate-950 text-white'
                            : 'bg-white border-slate-200 text-slate-700 hover:bg-slate-50'
                        }`}
                      >
                        {c}
                      </button>
                    );
                  })}
                </div>
              </div>

              <button
                onClick={handleExpenseSubmit}
                className="w-full bg-slate-950 text-white font-bold py-3 text-xs uppercase tracking-wider rounded-xl hover:bg-slate-900 transition cursor-pointer shadow-md"
              >
                Save Expense
              </button>
            </div>
          </div>
        )}

        {/* 4. RECONCILE DRAWER PHYSICAL COUNT */}
        {mode === 'cash_count' && (
          <div className="space-y-4 animate-slide-up">
            <div className="flex justify-between items-center">
              <button
                onClick={() => setMode('menu')}
                className="flex items-center gap-1.5 text-xs font-bold text-slate-600 hover:text-slate-900 cursor-pointer"
              >
                <ArrowLeft className="w-4 h-4" /> Back
              </button>
              <span className="text-xs font-bold uppercase tracking-widest text-slate-400 bg-white border border-slate-200 px-3 py-1 rounded-full">
                Cash Audit
              </span>
            </div>

            <div className="bg-white border border-slate-200 p-5 rounded-2xl shadow-xs space-y-6 text-center">
              <div className="space-y-1">
                <h4 className="font-bold text-slate-900 text-base">Cash Audit</h4>
                <p className="text-xs text-slate-500 leading-relaxed font-sans px-4">
                  Count the cash in your drawer and enter it below.
                </p>
              </div>

              <div>
                <label className="block text-[10px] font-bold text-slate-400 uppercase tracking-widest mb-1.5">
                   Cash in Drawer (KSh)
                </label>
                <div className="relative max-w-xs mx-auto">
                  <span className="absolute left-5 top-1/2 -translate-y-1/2 text-slate-450 font-bold text-base">
                    KSh
                  </span>
                  <input
                    type="number"
                    required
                    min="0"
                    placeholder="0"
                    className="w-full border border-slate-200 text-slate-950 text-2xl font-black focus:border-slate-900 outline-none pl-15 p-3.5 rounded-xl shadow-xs text-center"
                    value={cashActual}
                    onChange={(e) => setCashActual(e.target.value === '' ? '' : Number(e.target.value))}
                  />
                </div>
              </div>

              {/* Informative predicted message to guide the user */}
              <div className="bg-slate-50 border border-slate-200 p-3 rounded-xl max-w-xs mx-auto text-left space-y-1">
                <span className="text-[9px] uppercase font-bold text-slate-400 tracking-wider">
                  Expected Cash
                </span>
                <p className="text-xs text-slate-700 font-bold">
                  Expected Cash: {formatCurrency(getExpectedDrawerCash())}
                </p>
              </div>

              <button
                onClick={handleReconcileSubmit}
                className="w-full max-w-xs mx-auto block bg-slate-950 text-white font-bold py-3 text-xs uppercase tracking-wider rounded-xl hover:bg-slate-900 transition cursor-pointer shadow-md"
              >
                Save Audit
              </button>
            </div>
          </div>
        )}
      </div>
    </div>
  );
}

'use client';

import React from 'react';
import { useCart } from '@/context/CartContext';
import { useRouter } from 'next/navigation';
import { useToast } from '@/components/ui/Toast';

export default function CartPage() {
  const { cartItems, incrementQty, decrementQty, removeItem, clearCart } = useCart();
  const router = useRouter();
  const { showToast } = useToast();

  const total = cartItems.reduce((sum, item) => {
    return sum + item.unitPrice * item.qty;
  }, 0);

  const delivery = 0;
  const grandTotal = total + delivery;

  return (
    <div
      style={{
        maxWidth: 1100,
        margin: '0 auto',
        padding: '20px 16px',
      }}
    >
      {/* HEADER */}
      <h1 style={{ fontSize: 28, fontWeight: 800, marginBottom: 12 }}>Your Cart</h1>

      <button
        onClick={() => router.push('/products')}
        style={{
          marginBottom: 24,
          padding: '6px 14px',
          background: '#f3f4f6',
          borderRadius: 8,
          cursor: 'pointer',
        }}
      >
        ← Back to Shop
      </button>

      {cartItems.length === 0 && <p>Your cart is empty.</p>}

      {cartItems.length > 0 && (
        <div
          style={{
            display: 'flex',
            gap: 24,
            flexWrap: 'wrap',
          }}
        >
          {/* CART ITEMS */}
          <div style={{ flex: '2 1 500px' }}>
            {cartItems.map(item => {
              const maxQty = item.stock
                ? Math.floor(item.stock / item.piecesPerUnit)
                : Infinity;

              const isMaxed = item.qty >= maxQty;

              return (
                <div
                  key={`${item._id}-${item.unitName}`}
                  style={{
                    display: 'flex',
                    gap: 16,
                    alignItems: 'center',
                    background: '#fff',
                    padding: 16,
                    borderRadius: 12,
                    marginBottom: 16,
                    boxShadow: '0 4px 10px rgba(0,0,0,0.06)',
                    flexWrap: 'wrap',
                  }}
                >
                  {/* IMAGE */}
                  <img
                    src={item.image || '/images/placeholder.png'}
                    alt={item.name}
                    style={{
                      width: 70,
                      height: 70,
                      objectFit: 'cover',
                      borderRadius: 8,
                    }}
                  />

                  {/* DETAILS */}
                  <div style={{ flex: 1, minWidth: 160 }}>
                    <h3 style={{ marginBottom: 4 }}>
                      {item.name} ({item.unitName})
                    </h3>

                    <div style={{ fontWeight: 600 }}>
                      KSh {item.unitPrice.toLocaleString()}
                    </div>

                    {/* QTY */}
                    <div
                      style={{
                        marginTop: 8,
                        display: 'flex',
                        gap: 8,
                        alignItems: 'center',
                      }}
                    >
                      <button onClick={() => decrementQty(item._id, item.unitName)}>
                        −
                      </button>

                      <span>{item.qty}</span>

                      <button
                        onClick={() => incrementQty(item._id, item.unitName)}
                        disabled={isMaxed}
                        style={{
                          opacity: isMaxed ? 0.4 : 1,
                          cursor: isMaxed ? 'not-allowed' : 'pointer',
                        }}
                      >
                        +
                      </button>
                    </div>

                    {isMaxed && (
                      <div style={{ fontSize: 12, color: '#dc2626' }}>
                        Max stock reached
                      </div>
                    )}
                  </div>

                  {/* REMOVE */}
                  <button
                    onClick={() => {
                      removeItem(item._id, item.unitName);
                      showToast('Item removed');
                    }}
                    style={{
                      background: '#ef4444',
                      color: '#fff',
                      borderRadius: 6,
                      padding: '6px 12px',
                      cursor: 'pointer',
                    }}
                  >
                    Remove
                  </button>
                </div>
              );
            })}
          </div>

          {/* ORDER SUMMARY */}
          <div
            style={{
              flex: '1 1 260px',
              background: '#fff',
              padding: 20,
              borderRadius: 12,
              boxShadow: '0 4px 10px rgba(0,0,0,0.06)',
              height: 'fit-content',
            }}
          >
            <h2 style={{ marginBottom: 16 }}>Order Summary</h2>

            <div
              style={{
                display: 'flex',
                justifyContent: 'space-between',
                marginBottom: 6,
              }}
            >
              <span>Subtotal</span>
              <span>KSh {total.toLocaleString()}</span>
            </div>

            <div
              style={{
                display: 'flex',
                justifyContent: 'space-between',
                marginBottom: 10,
              }}
            >
              <span>Delivery</span>
              <span>KSh {delivery}</span>
            </div>

            <hr />

            <div
              style={{
                display: 'flex',
                justifyContent: 'space-between',
                fontWeight: 700,
                fontSize: 18,
                marginTop: 12,
              }}
            >
              <span>Total</span>
              <span>KSh {grandTotal.toLocaleString()}</span>
            </div>

            <button
              onClick={() => router.push('/checkout')}
              style={{
                width: '100%',
                marginTop: 18,
                padding: 12,
                background: '#16a34a',
                color: '#fff',
                fontWeight: 700,
                borderRadius: 8,
                cursor: 'pointer',
              }}
            >
              Proceed to Checkout
            </button>

            <button
              onClick={() => {
                clearCart();
                showToast('Cart cleared');
              }}
              style={{
                width: '100%',
                marginTop: 10,
                padding: 10,
                background: '#ef4444',
                color: '#fff',
                borderRadius: 8,
                cursor: 'pointer',
              }}
            >
              Clear Cart
            </button>

            <p
              style={{
                fontSize: 12,
                textAlign: 'center',
                marginTop: 10,
                color: '#6b7280',
              }}
            >
              Secure checkout • M-Pesa • Card
            </p>
          </div>
        </div>
      )}
    </div>
  );
}

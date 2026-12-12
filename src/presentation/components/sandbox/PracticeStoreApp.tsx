import { useEffect, useImperativeHandle, useRef, useState, forwardRef } from 'react';
import type { PlaywrightSandboxRuntime } from '../../../core/sandbox/playwrightRuntime';
import { IconShoppingBag } from '../icons/AppIcons';

export interface PracticeStoreHandle {
  resetStore: () => void;
  advanceClock: (seconds: number) => void;
  resetClock: () => void;
}

interface PracticeStoreAppProps {
  readonly runtimeRef: React.RefObject<PlaywrightSandboxRuntime | null>;
}

const STRIPE_IFRAME_HTML = `<!doctype html>
<html>
<body style="margin:0;padding:8px;font-family:system-ui,sans-serif;background:transparent;">
  <label style="display:block;font-size:11px;font-weight:600;color:#64748b;margin-bottom:4px;">
    Card Number (Inside Stripe iframe)
  </label>
  <input
    type="text"
    placeholder="Card number"
    style="width:100%;box-sizing:border-box;padding:6px 8px;border:1px solid #cbd5e1;border-radius:6px;font-size:12px;"
  />
</body>
</html>`;

function formatMMSS(totalSeconds: number): string {
  const clamped = Math.max(0, totalSeconds);
  const mins = Math.floor(clamped / 60);
  const secs = clamped % 60;
  return `${String(mins).padStart(2, '0')}:${String(secs).padStart(2, '0')}`;
}

export const PracticeStoreApp = forwardRef<PracticeStoreHandle, PracticeStoreAppProps>(
  function PracticeStoreApp({ runtimeRef }, ref) {
    const [cartCount, setCartCount] = useState(0);
    const [promoInput, setPromoInput] = useState('');
    const [discountText, setDiscountText] = useState('');
    const [shippingMethod, setShippingMethod] = useState('standard');
    const [countdownSecs, setCountdownSecs] = useState(15 * 60);
    const [orderStatus, setOrderStatus] = useState<'idle' | 'confirmed' | 'error'>('idle');
    const [alertMessage, setAlertMessage] = useState('');
    const [busy, setBusy] = useState(false);

    const shadowHostRef = useRef<HTMLDivElement>(null);
    const onExpressBuyRef = useRef<() => void>(() => {});

    useImperativeHandle(ref, () => ({
      resetStore: () => {
        setCartCount(0);
        setPromoInput('');
        setDiscountText('');
        setShippingMethod('standard');
        setCountdownSecs(15 * 60);
        setOrderStatus('idle');
        setAlertMessage('');
        setBusy(false);
      },
      advanceClock: (seconds: number) => {
        setCountdownSecs((prev) => Math.max(0, prev - seconds));
      },
      resetClock: () => {
        setCountdownSecs(15 * 60);
      },
    }));

    const addOneToCart = async (productName: string) => {
      setBusy(true);
      const rt = runtimeRef.current;
      try {
        const res = rt
          ? await rt.dispatchFetch(
              { url: '/api/cart/add', method: 'POST', body: JSON.stringify({ productName }) },
              () =>
                new Promise((resolve) =>
                  setTimeout(() => resolve({ status: 200, body: JSON.stringify({ ok: true }) }), 280),
                ),
            )
          : { status: 200, body: '{}' };
        if (res.status < 400) {
          setCartCount((c) => c + 1);
        }
      } catch (err) {
        setOrderStatus('error');
        setAlertMessage(err instanceof Error ? err.message : 'Network error');
      } finally {
        setBusy(false);
      }
    };

    onExpressBuyRef.current = () => {
      void addOneToCart('Express Item');
    };

    // Mount open Shadow DOM custom widget once
    useEffect(() => {
      const host = shadowHostRef.current;
      if (!host || host.shadowRoot) return;
      const shadow = host.attachShadow({ mode: 'open' });
      const btn = document.createElement('button');
      btn.type = 'button';
      btn.textContent = 'Express Buy';
      btn.style.cssText =
        'padding:6px 12px;border-radius:6px;border:1px solid #6d28d9;background:#f5f3ff;color:#6d28d9;font-weight:700;font-size:12px;cursor:pointer;';
      btn.addEventListener('click', () => onExpressBuyRef.current());
      shadow.appendChild(btn);
    }, []);

    const handleApplyPromo = async () => {
      const rt = runtimeRef.current;
      const res = rt
        ? await rt.dispatchFetch(
            { url: '/api/promo', method: 'POST', body: JSON.stringify({ code: promoInput }) },
            () =>
              new Promise((resolve) =>
                setTimeout(
                  () =>
                    resolve(
                      promoInput.trim().toUpperCase() === 'SAVE20'
                        ? { status: 200, body: JSON.stringify({ discount: '-$25.99' }) }
                        : { status: 400, body: JSON.stringify({ error: 'Invalid code' }) },
                    ),
                  150,
                ),
              ),
          )
        : { status: 200, body: JSON.stringify({ discount: '-$25.99' }) };

      if (res.status === 200) {
        const parsed = JSON.parse(res.body) as { discount?: string };
        setDiscountText(parsed.discount ?? '-$25.99');
      }
    };

    const handleClearCart = async () => {
      const rt = runtimeRef.current;
      const accepted = rt
        ? await rt.dispatchDialog('confirm', 'Remove all items?')
        : window.confirm('Remove all items?');
      if (accepted) {
        setCartCount(0);
      }
    };

    const handlePayNow = async () => {
      setOrderStatus('idle');
      setAlertMessage('');
      const rt = runtimeRef.current;
      try {
        const res = rt
          ? await rt.dispatchFetch(
              { url: '/api/payments/process', method: 'POST', body: JSON.stringify({ shippingMethod }) },
              () =>
                new Promise((resolve) =>
                  setTimeout(() => resolve({ status: 200, body: JSON.stringify({ success: true }) }), 150),
                ),
            )
          : { status: 200, body: JSON.stringify({ success: true }) };

        const data = JSON.parse(res.body || '{}') as { success?: boolean; message?: string };
        if (res.status >= 400 || data.success === false) {
          setOrderStatus('error');
          setAlertMessage(data.message ?? 'Payment failed');
          return;
        }
        setOrderStatus('confirmed');
      } catch (err) {
        setOrderStatus('error');
        setAlertMessage(err instanceof Error ? err.message : 'Payment aborted');
      }
    };

    return (
      <div className="sandbox-store">
        <div className="sandbox-store-header">
          <div>
            <strong className="ui-inline-stat" style={{ justifyContent: 'flex-start', marginBottom: 0 }}>
              <IconShoppingBag size={15} />
              <span>Practice Store</span>
            </strong>
            <span className="sandbox-store-sub">Live Interactive Target DOM</span>
          </div>
          <div className="sandbox-store-badges">
            <span className="sandbox-timer-pill" data-testid="countdown">
              {formatMMSS(countdownSecs)}
            </span>
            <span className="sandbox-cart-pill">
              Cart: <strong data-testid="cart-count">{cartCount}</strong>
            </span>
          </div>
        </div>

        {countdownSecs === 0 && (
          <div className="sandbox-alert sandbox-alert-warn">Reservation expired</div>
        )}

        <div className="sandbox-products-grid">
          <div className="sandbox-product-card" data-testid="product-card">
            <div className="sandbox-product-title">Wireless Headphones</div>
            <div className="sandbox-product-price">$129.99</div>
            <button
              type="button"
              className="sandbox-btn-primary"
              disabled={busy}
              onClick={() => void addOneToCart('Wireless Headphones')}
            >
              Add to Cart
            </button>
          </div>
          <div className="sandbox-product-card" data-testid="product-card">
            <div className="sandbox-product-title">Mechanical Keyboard</div>
            <div className="sandbox-product-price">$89.99</div>
            <button
              type="button"
              className="sandbox-btn-primary"
              disabled={busy}
              onClick={() => void addOneToCart('Mechanical Keyboard')}
            >
              Add to Cart
            </button>
          </div>
        </div>

        <div className="sandbox-row-box">
          <span className="sandbox-row-label">Shadow DOM Widget:</span>
          <div ref={shadowHostRef} data-testid="shadow-widget" />
          <button
            type="button"
            className="sandbox-btn-secondary"
            onClick={() => void handleClearCart()}
          >
            Clear Cart
          </button>
        </div>

        <div className="sandbox-row-box">
          <input
            type="text"
            className="sandbox-input"
            placeholder="Promo code"
            value={promoInput}
            onChange={(e) => setPromoInput(e.target.value)}
          />
          <button type="button" className="sandbox-btn-secondary" onClick={() => void handleApplyPromo()}>
            Apply
          </button>
          {discountText && (
            <span className="sandbox-discount">
              Discount applied: <strong data-testid="discount-amount">{discountText}</strong>
            </span>
          )}
        </div>

        <div className="sandbox-row-box">
          <label htmlFor="sb-shipping" className="sandbox-row-label">
            Shipping Method
          </label>
          <select
            id="sb-shipping"
            className="sandbox-select"
            value={shippingMethod}
            onChange={(e) => setShippingMethod(e.target.value)}
          >
            <option value="standard">Standard ($5.99)</option>
            <option value="express">Express ($15.99)</option>
          </select>
        </div>

        <div className="sandbox-iframe-wrap">
          <iframe
            title="Stripe"
            className="sandbox-stripe-iframe"
            srcDoc={STRIPE_IFRAME_HTML}
          />
        </div>

        <div className="sandbox-checkout-footer">
          <button
            type="button"
            className="sandbox-btn-pay"
            onClick={() => void handlePayNow()}
          >
            Pay Now
          </button>
          {orderStatus === 'confirmed' && (
            <span className="sandbox-alert sandbox-alert-success">Order Confirmed</span>
          )}
          {orderStatus === 'error' && (
            <span role="alert" className="sandbox-alert sandbox-alert-error">
              {alertMessage}
            </span>
          )}
        </div>
      </div>
    );
  },
);

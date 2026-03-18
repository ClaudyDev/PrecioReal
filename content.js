/* ─── Section A: Country Config & Selectors ──────────────────────────── */

var COUNTRY_CONFIG = {
  mx: { domain: 'mercadolibre.com.mx', prefix: 'MLM', flag: '🇲🇽', currency: 'MXN', thousandSep: ',', decimalSep: '.' },
  ar: { domain: 'mercadolibre.com.ar', prefix: 'MLA', flag: '🇦🇷', currency: 'ARS', thousandSep: '.', decimalSep: ',' },
  co: { domain: 'mercadolibre.com.co', prefix: 'MCO', flag: '🇨🇴', currency: 'COP', thousandSep: '.', decimalSep: ',' },
  cl: { domain: 'mercadolibre.cl',     prefix: 'MLC', flag: '🇨🇱', currency: 'CLP', thousandSep: '.', decimalSep: ',' },
};

var ML_SELECTORS = {
  productContainer: '.ui-pdp-container, .ui-pdp',
  currentPrice: '.andes-money-amount__fraction, .price-tag-fraction',
  currentPriceCents: '.andes-money-amount__cents, .price-tag-cents',
  currencySymbol: '.andes-money-amount__currency-symbol',
  originalPrice: '.ui-pdp-price__original-value .andes-money-amount__fraction, .price-tag__disabled .andes-money-amount__fraction',
  discountBadge: '.ui-pdp-price__second-line__label, .andes-money-amount__discount',
  variantSelector: '.ui-pdp-variations, .ui-pdp-variations__picker',
  selectedVariant: '.ui-pdp-variations__selected-label, .ui-pdp-variation--selected',
  productTitle: '.ui-pdp-title, h1.ui-pdp-title',
  productImage: '.ui-pdp-image, .ui-pdp-gallery__figure img',
  addToCartArea: '.ui-pdp-action--primary, [class*="buy-action"]',
};

/* ─── Section B: Utility Functions ────────────────────────────────────── */

function detectCountry() {
  var host = window.location.hostname;
  if (host.includes('mercadolibre.com.mx')) return 'mx';
  if (host.includes('mercadolibre.com.ar')) return 'ar';
  if (host.includes('mercadolibre.com.co')) return 'co';
  if (host.includes('mercadolibre.cl')) return 'cl';
  return null;
}

function isProductPage() {
  var path = window.location.pathname;
  // ML has two URL formats:
  // 1. /MLM-123456-slug (older/direct)
  // 2. /product-slug/p/MLM65352981 (current canonical)
  return /(MLM|MLA|MCO|MLC)-?\d{5,}/.test(path);
}

function extractProductId() {
  var match = window.location.pathname.match(/(MLM|MLA|MCO|MLC)-?(\d{5,})/);
  if (!match) return null;
  // Normalize to prefix-number format (e.g., MLM-65352981)
  return match[1] + '-' + match[2];
}

function parseMLPrice(text) {
  var match = text.match(/\$\s?([\d.,\s]+)/);
  if (!match) return null;
  var numStr = match[1].replace(/[.,\s]/g, '');
  var price = parseInt(numStr, 10);
  if (isNaN(price) || price <= 0 || price > 100000000000) return null;
  return price;
}

function formatPrice(price, countryCode) {
  var config = COUNTRY_CONFIG[countryCode];
  if (!config) return '$ ' + price;
  var str = price.toString();
  var sep = config.thousandSep;
  var formatted = str.replace(/\B(?=(\d{3})+(?!\d))/g, sep);
  return '$ ' + formatted;
}

function normalizeVariantKey(text) {
  if (!text || text.trim() === '') return 'default';
  return text.trim().replace(/\s+/g, ' ').toLowerCase();
}

function getSelectedVariant() {
  var selected = document.querySelector(ML_SELECTORS.selectedVariant);
  if (selected) return selected.textContent.trim();
  return 'default';
}

/* ─── Section C: Price Scraping ───────────────────────────────────────── */

function scrapePriceData() {
  var currentPrice = null;

  // Strategy 1: Use ML fraction element (Andes component), skipping original price containers
  var fractionEls = document.querySelectorAll(ML_SELECTORS.currentPrice);
  for (var k = 0; k < fractionEls.length; k++) {
    if (fractionEls[k].closest('.ui-pdp-price__original-value, .price-tag__disabled')) continue;
    var fraction = fractionEls[k].textContent.replace(/[.,\s]/g, '');
    currentPrice = parseInt(fraction, 10);
    if (isNaN(currentPrice) || currentPrice <= 0 || currentPrice > 100000000000) { currentPrice = null; continue; }
    break;
  }

  // Strategy 2: Container regex scan
  if (!currentPrice) {
    var container = document.querySelector(ML_SELECTORS.productContainer);
    if (container) {
      var matches = container.textContent.match(/\$\s?[\d.,\s]+/g);
      if (matches) {
        for (var i = 0; i < matches.length; i++) {
          var parsed = parseMLPrice(matches[i]);
          if (parsed) { currentPrice = parsed; break; }
        }
      }
    }
  }

  // Strategy 3: Full page regex (last resort)
  if (!currentPrice) {
    var bodyMatches = document.body.textContent.match(/\$\s?[\d.,\s]+/g);
    if (bodyMatches) {
      for (var j = 0; j < bodyMatches.length; j++) {
        var bodyParsed = parseMLPrice(bodyMatches[j]);
        if (bodyParsed) { currentPrice = bodyParsed; break; }
      }
    }
  }

  if (!currentPrice) return null;

  // Original price (optional — only present on discounted items)
  var origPrice = null;
  var origEl = document.querySelector(ML_SELECTORS.originalPrice);
  if (origEl) {
    var origFraction = origEl.textContent.replace(/[.,\s]/g, '');
    origPrice = parseInt(origFraction, 10);
    if (isNaN(origPrice) || origPrice <= 0 || origPrice > 100000000000) origPrice = null;
  }

  // Product title
  var productTitle = '';
  var titleEl = document.querySelector(ML_SELECTORS.productTitle);
  if (titleEl) productTitle = titleEl.textContent.trim();
  if (!productTitle) {
    var h1 = document.querySelector('h1');
    if (h1) productTitle = h1.textContent.trim();
  }
  if (!productTitle) productTitle = document.title.split(' - ')[0].split(' | ')[0] || 'Producto desconocido';

  // Product image
  var productImage = '';
  var imageEl = document.querySelector(ML_SELECTORS.productImage);
  if (imageEl) productImage = imageEl.src || imageEl.getAttribute('data-src') || '';

  // Selected variant
  var selectedVariant = getSelectedVariant();

  return {
    price: currentPrice,
    originalPrice: origPrice,
    title: productTitle,
    image: productImage,
    variant: normalizeVariantKey(selectedVariant),
    hasDiscount: origPrice !== null && origPrice > currentPrice,
  };
}

/* ─── Section D: State Variables ──────────────────────────────────────── */

var currentUrl = '';
var currentCountry = null;
var variantObserver = null;
var urlPollInterval = null;
var initTimeout = null;
var isEnabled = true;
var hasSeenFirstRun = false;
var priceHistory = {};
var lastVisitData = {};
var countedFakeProducts = {};

/* ─── Section E: SPA Navigation ─────────────────────────────────────── */

function startUrlPolling() {
  if (urlPollInterval) return;
  currentUrl = window.location.href;
  urlPollInterval = setInterval(function() {
    if (window.location.href !== currentUrl) {
      currentUrl = window.location.href;
      onUrlChange();
    }
  }, 500);
  window.addEventListener('popstate', onUrlChange);
}

function stopUrlPolling() {
  if (urlPollInterval) {
    clearInterval(urlPollInterval);
    urlPollInterval = null;
  }
  window.removeEventListener('popstate', onUrlChange);
}

function onUrlChange() {
  currentUrl = window.location.href;
  teardownProductPage();
  // Clear badge when leaving a product page within ML
  chrome.runtime.sendMessage({ type: 'SET_BADGE', text: '', color: '' }, function() {
    if (chrome.runtime.lastError) { /* suppress */ }
  });
  initTimeout = setTimeout(function() {
    initTimeout = null;
    if (isProductPage()) {
      initProductPage();
    }
  }, 1000);
}

/* ─── Section F: Teardown ───────────────────────────────────────────── */

function teardownProductPage() {
  if (initTimeout) {
    clearTimeout(initTimeout);
    initTimeout = null;
  }
  document.querySelectorAll('.pr-badge, .pr-chart-container, .pr-watch-btn, .pr-price-change, .pr-first-run-tooltip, .pr-tracking-msg').forEach(function(el) {
    el.remove();
  });
  if (variantObserver) {
    variantObserver.disconnect();
    variantObserver = null;
  }
}

/* ─── Section G: initProductPage ────────────────────────────────────── */

function initProductPage() {
  currentCountry = detectCountry();
  var country = currentCountry;
  var productId = extractProductId();

  var priceData = scrapePriceData();

  if (!priceData) {
    console.warn('[PrecioReal] No se pudieron encontrar los elementos de precio. Es posible que la plataforma se haya actualizado.');
    chrome.runtime.sendMessage({ type: 'SET_BADGE', text: '!', color: '#F5A623' }, function() {
      if (chrome.runtime.lastError) { /* suppress */ }
    });
    return;
  }

  var variant = priceData.variant;
  var storageKey = country + ':' + productId + ':' + variant;

  chrome.runtime.sendMessage({
    type: 'PRICE_RECORDED',
    country: country,
    productId: productId,
    variant: variant,
    price: priceData.price,
    originalPrice: priceData.originalPrice,
    name: priceData.title,
    image: priceData.image,
    url: window.location.href,
  }, function(response) {
    if (chrome.runtime.lastError) { /* suppress */ }
  });

  chrome.storage.local.get({ prices: {}, lastVisit: {} }, function(state) {
    if (chrome.runtime.lastError) { /* suppress */ }
    var keyHistory = (state.prices && state.prices[storageKey]) || [];
    priceHistory[storageKey] = keyHistory;
    lastVisitData[storageKey] = (state.lastVisit && state.lastVisit[storageKey]) || null;

    var result = analyzeDiscount(priceData, keyHistory);
    injectDiscountBadge(result);
    injectPriceChart(keyHistory, priceData.variant);
    injectWatchButton(priceData, country, productId, priceData.variant);
    injectPriceChangeIndicator(priceData.price, storageKey);

    if (!hasSeenFirstRun) {
      showFirstRunTooltip();
    }

    observeVariantChanges();
  });
}

/* ─── Section H: Variant Change Observer ────────────────────────────── */

function observeVariantChanges() {
  var variantArea = document.querySelector(ML_SELECTORS.variantSelector);
  if (!variantArea) return;
  var debounceTimer = null;
  variantObserver = new MutationObserver(function(mutations, observer) {
    clearTimeout(debounceTimer);
    debounceTimer = setTimeout(function() {
      if (variantObserver !== observer) return;
      teardownProductPage();
      initProductPage();
    }, 300);
  });
  variantObserver.observe(variantArea, { childList: true, subtree: true, attributes: true });
}

/* ─── Section K: First-Run Tooltip ──────────────────────────────────── */

function showFirstRunTooltip() {
  if (hasSeenFirstRun) return;
  var tooltip = document.createElement('div');
  tooltip.className = 'pr-first-run-tooltip';
  tooltip.setAttribute('role', 'alert');
  var message = document.createElement('p');
  message.textContent = '\u00A1PrecioReal est\u00E1 activo! Rastrearemos el precio de este producto y te alertaremos sobre descuentos falsos. Haz clic en el \u00EDcono de la extensi\u00F3n para ver tu lista de vigilancia.';
  message.style.margin = '0';
  tooltip.appendChild(message);
  var dismissBtn = document.createElement('button');
  dismissBtn.textContent = 'Entendido';
  dismissBtn.addEventListener('click', function() { tooltip.remove(); });
  tooltip.appendChild(dismissBtn);
  document.body.appendChild(tooltip);
  chrome.storage.local.set({ hasSeenFirstRun: true });
  hasSeenFirstRun = true;
}

/* ─── Section L: Discount Analysis ─────────────────────────────────── */

function analyzeDiscount(priceData, history) {
  if (!priceData.hasDiscount) return null;

  var uniqueDates = {};
  history.forEach(function(e) { uniqueDates[e.date] = true; });
  if (Object.keys(uniqueDates).length < 7) return 'neutral';

  var sum = 0;
  var lowest = Infinity;
  history.forEach(function(e) { sum += e.price; if (e.price < lowest) lowest = e.price; });
  var avg = sum / history.length;

  if (priceData.price >= avg) return 'fake';

  if (history.length >= 14) {
    var originalEverSold = history.some(function(e) {
      return Math.abs(e.price - priceData.originalPrice) / priceData.originalPrice < 0.05;
    });
    if (!originalEverSold) return 'fake';
  }

  if (priceData.price < lowest || priceData.price < avg * 0.9) return 'real';

  // Price is below average but above 90% — modest but real discount
  return 'real';
}

/* ─── Section M: UI Insertion Helpers ───────────────────────────────── */

function findPriceAnchor() {
  var el = document.querySelector(ML_SELECTORS.currentPrice);
  if (el) return el;
  var walker = document.createTreeWalker(document.body, NodeFilter.SHOW_TEXT, null, false);
  while (walker.nextNode()) {
    var text = walker.currentNode.textContent;
    if (/\$\s?[\d.,]{3,}/.test(text)) {
      var parent = walker.currentNode.parentElement;
      if (parent && parent.offsetHeight > 0 && parent.offsetHeight < 100) {
        return parent;
      }
    }
  }
  return null;
}

function findInsertionPoint() {
  var addToCart = document.querySelector(ML_SELECTORS.addToCartArea);
  if (addToCart) return { target: addToCart.parentElement, ref: addToCart.nextSibling };
  var container = document.querySelector(ML_SELECTORS.productContainer);
  if (container) return { target: container, ref: null };
  var anchor = findPriceAnchor();
  if (anchor && anchor.parentElement) return { target: anchor.parentElement, ref: null };
  return null;
}

/* ─── Badge Injection ──────────────────────────────────────────────── */

function injectDiscountBadge(result) {
  if (!result) return;
  var priceEl = findPriceAnchor();
  if (!priceEl) return;

  var badge = document.createElement('span');
  badge.className = 'pr-badge';

  if (result === 'real') {
    badge.classList.add('pr-badge--real');
    badge.textContent = 'Descuento Real \u2713';
    badge.setAttribute('aria-label', 'Descuento Real');
  } else if (result === 'fake') {
    badge.classList.add('pr-badge--fake');
    badge.textContent = 'Descuento Falso \u2717';
    badge.setAttribute('aria-label', 'Descuento Falso');
  } else {
    badge.classList.add('pr-badge--neutral');
    badge.textContent = 'Datos Insuficientes';
    badge.setAttribute('aria-label', 'Datos Insuficientes');
  }

  priceEl.parentElement.insertBefore(badge, priceEl.nextSibling);

  if (result === 'fake') {
    var fakeKey = detectCountry() + ':' + extractProductId();
    if (!countedFakeProducts[fakeKey]) {
      countedFakeProducts[fakeKey] = true;
      chrome.runtime.sendMessage({
        type: 'FAKE_DISCOUNT_DETECTED',
        productId: extractProductId(),
        country: detectCountry(),
      }, function() { if (chrome.runtime.lastError) { /* suppress */ } });
    }
  }
}

/* ─── Section N: Price Change Indicator ─────────────────────────────── */

function injectPriceChangeIndicator(currentPrice, storageKey) {
  var lastVisit = lastVisitData[storageKey];
  if (!lastVisit) return;
  var diff = currentPrice - lastVisit.price;
  if (diff === 0) return;

  var priceEl = findPriceAnchor();
  if (!priceEl) return;

  var indicator = document.createElement('span');
  indicator.className = 'pr-price-change';
  if (diff < 0) {
    indicator.classList.add('pr-price-change--down');
    indicator.textContent = '\u2193 ' + formatPrice(Math.abs(diff), currentCountry) + ' desde tu \u00FAltima visita';
  } else {
    indicator.classList.add('pr-price-change--up');
    indicator.textContent = '\u2191 ' + formatPrice(diff, currentCountry) + ' desde tu \u00FAltima visita';
  }
  priceEl.parentElement.appendChild(indicator);
}

/* ─── Section O: Watch Button ────────────────────────────────────────── */

function injectWatchButton(priceData, country, productId, variant) {
  var insertion = findInsertionPoint();
  if (!insertion) return;

  var btn = document.createElement('button');
  btn.className = 'pr-watch-btn';

  chrome.storage.local.get({ watchlist: [] }, function(state) {
    var isWatched = state.watchlist.some(function(item) {
      return item.productId === productId && item.variant === variant;
    });

    if (isWatched) {
      btn.classList.add('pr-watch-btn--active');
      btn.textContent = 'Vigilando \u2713';
    } else {
      btn.textContent = '\uD83D\uDC41 Vigilar Precio';
    }

    btn.addEventListener('click', function() {
      if (btn.classList.contains('pr-watch-btn--active')) {
        chrome.runtime.sendMessage({
          type: 'WATCHLIST_REMOVE',
          productId: productId,
          variant: variant,
        }, function() {
          if (chrome.runtime.lastError) return;
          btn.classList.remove('pr-watch-btn--active');
          btn.textContent = '\uD83D\uDC41 Vigilar Precio';
        });
      } else {
        chrome.runtime.sendMessage({
          type: 'WATCHLIST_ADD',
          productId: productId,
          country: country,
          name: priceData.title,
          image: priceData.image,
          url: window.location.href,
          addedPrice: priceData.price,
          variant: variant,
        }, function(response) {
          if (chrome.runtime.lastError) return;
          if (response && response.success) {
            btn.classList.add('pr-watch-btn--active');
            btn.textContent = 'Vigilando \u2713';
          } else if (response && response.error === 'limit') {
            btn.textContent = 'M\u00E1x. 50 productos';
            setTimeout(function() { btn.textContent = '\uD83D\uDC41 Vigilar Precio'; }, 2000);
          }
        });
      }
    });

    if (insertion.ref) {
      insertion.target.insertBefore(btn, insertion.ref);
    } else {
      insertion.target.appendChild(btn);
    }
  });
}

/* ─── Section P: Price History Chart ────────────────────────────────── */

function injectPriceChart(history, currentVariant) {
  if (!history || history.length < 2) {
    var msg = document.createElement('div');
    msg.className = 'pr-tracking-msg';
    msg.textContent = 'Comenzando a rastrear precio...';
    var anchor = findPriceAnchor();
    if (anchor && anchor.parentElement) {
      anchor.parentElement.appendChild(msg);
    }
    return;
  }

  var container = document.createElement('div');
  container.className = 'pr-chart-container';

  var toggle = document.createElement('button');
  toggle.className = 'pr-chart-toggle';
  toggle.textContent = 'Ver Historial de Precios \u25BC';
  container.appendChild(toggle);

  var chartWrapper = document.createElement('div');
  chartWrapper.style.display = 'none';
  container.appendChild(chartWrapper);

  var canvas = document.createElement('canvas');
  canvas.className = 'pr-chart-canvas';
  canvas.width = 480;
  canvas.height = 150;
  chartWrapper.appendChild(canvas);

  var prices = history.map(function(e) { return e.price; });
  var minPrice = Math.min.apply(null, prices);
  var maxPrice = Math.max.apply(null, prices);

  var labels = document.createElement('div');
  labels.className = 'pr-chart-labels';
  var lowSpan = document.createElement('span');
  lowSpan.textContent = 'Precio m\u00E1s bajo: ' + formatPrice(minPrice, currentCountry);
  labels.appendChild(lowSpan);
  var highSpan = document.createElement('span');
  highSpan.textContent = 'Precio m\u00E1s alto: ' + formatPrice(maxPrice, currentCountry);
  labels.appendChild(highSpan);
  labels.setAttribute('aria-label', 'Historial de precios: m\u00E1s bajo ' + formatPrice(minPrice, currentCountry) + ', m\u00E1s alto ' + formatPrice(maxPrice, currentCountry));
  chartWrapper.appendChild(labels);

  toggle.addEventListener('click', function() {
    var isHidden = chartWrapper.style.display === 'none';
    chartWrapper.style.display = isHidden ? 'block' : 'none';
    toggle.textContent = isHidden ? 'Ocultar Historial de Precios \u25B2' : 'Ver Historial de Precios \u25BC';
    if (isHidden) drawChart(canvas, history);
  });

  var chartAnchor = findPriceAnchor();
  if (chartAnchor && chartAnchor.parentElement) {
    chartAnchor.parentElement.appendChild(container);
  }
}

function drawChart(canvas, history) {
  var ctx = canvas.getContext('2d');
  var width = canvas.width;
  var height = canvas.height;
  var padding = { top: 15, right: 15, bottom: 25, left: 65 };

  ctx.clearRect(0, 0, width, height);

  var prices = history.map(function(e) { return e.price; });
  var minPrice = Math.min.apply(null, prices);
  var maxPrice = Math.max.apply(null, prices);
  var priceRange = maxPrice - minPrice || 1;

  var chartWidth = width - padding.left - padding.right;
  var chartHeight = height - padding.top - padding.bottom;

  // Axes
  ctx.strokeStyle = '#E0E0E0';
  ctx.lineWidth = 1;
  ctx.beginPath();
  ctx.moveTo(padding.left, padding.top);
  ctx.lineTo(padding.left, height - padding.bottom);
  ctx.lineTo(width - padding.right, height - padding.bottom);
  ctx.stroke();

  // Y-axis labels
  ctx.fillStyle = '#757575';
  ctx.font = '10px -apple-system, sans-serif';
  ctx.textAlign = 'right';
  ctx.fillText(formatPrice(maxPrice, currentCountry), padding.left - 5, padding.top + 10);
  ctx.fillText(formatPrice(minPrice, currentCountry), padding.left - 5, height - padding.bottom - 2);

  // X-axis labels
  ctx.textAlign = 'center';
  ctx.fillText(history[0].date.slice(5), padding.left + 10, height - 5);
  ctx.fillText(history[history.length - 1].date.slice(5), width - padding.right - 10, height - 5);

  // Price line — ML blue instead of CekDiskon red
  ctx.strokeStyle = '#3483FA';
  ctx.lineWidth = 2;
  ctx.beginPath();
  var divisor = history.length > 1 ? history.length - 1 : 1;
  history.forEach(function(entry, i) {
    var x = padding.left + (i / divisor) * chartWidth;
    var y = padding.top + chartHeight - ((entry.price - minPrice) / priceRange) * chartHeight;
    if (i === 0) ctx.moveTo(x, y);
    else ctx.lineTo(x, y);
  });
  ctx.stroke();

  // Current price dot (last point)
  var lastEntry = history[history.length - 1];
  var lastX = padding.left + chartWidth;
  var lastY = padding.top + chartHeight - ((lastEntry.price - minPrice) / priceRange) * chartHeight;
  ctx.beginPath();
  ctx.arc(lastX, lastY, 4, 0, Math.PI * 2);
  ctx.fillStyle = '#3483FA';
  ctx.fill();
}

/* ─── Section I: Message Handler ────────────────────────────────────── */

function handleMessage(message, sender, sendResponse) {
  if (message.type === 'GET_PAGE_STATUS') {
    if (!isProductPage()) {
      sendResponse({ status: 'not_on_product' });
      return true;
    }
    var priceData = scrapePriceData();
    sendResponse({
      status: 'on_product',
      hasData: priceData !== null,
      country: detectCountry(),
    });
    return true;
  }
  return true;
}

/* ─── Section J: Main Init ───────────────────────────────────────────── */

function init() {
  currentCountry = detectCountry();

  if (!currentCountry) return;

  chrome.runtime.onMessage.addListener(handleMessage);

  chrome.storage.local.get({
    settings: { enabled: true },
    hasSeenFirstRun: false,
    prices: {},
    lastVisit: {},
    usageCount: 0,
  }, function(state) {
    isEnabled = state.settings.enabled;
    hasSeenFirstRun = state.hasSeenFirstRun;
    priceHistory = state.prices;
    lastVisitData = state.lastVisit;

    if (!isEnabled) return;

    chrome.storage.local.set({ usageCount: (state.usageCount || 0) + 1 });

    startUrlPolling();

    if (isProductPage()) {
      initTimeout = setTimeout(function() {
        initTimeout = null;
        initProductPage();
      }, 1500);
    }
  });

  chrome.storage.onChanged.addListener(function(changes) {
    if (changes.settings && changes.settings.newValue) {
      isEnabled = changes.settings.newValue.enabled;
      if (!isEnabled) {
        teardownProductPage();
        stopUrlPolling();
      } else {
        startUrlPolling();
        if (isProductPage()) initProductPage();
      }
    }
  });
}

init();
